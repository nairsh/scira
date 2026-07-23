import 'server-only';

import { generateObject, stepCountIs, streamText, type UIMessageStreamWriter, type ModelMessage } from 'ai';
import { z } from 'zod';
import { resolveLanguageModel, type UserProviderKeys } from '@/ai/providers';
import { getComparableModelId, getModelConfig, hasReasoningSupport } from '@/ai/models';
import { webSearchTool, type WebSearchProvider } from '@/lib/tools/web-search';
import type { ChatMessage, CouncilModelChoice, CouncilSynthesis } from '@/lib/types';

interface CouncilMember extends CouncilModelChoice {
  memberId: string;
  label: string;
}

interface MemberResult {
  member: CouncilMember;
  text: string;
  sourceCount: number;
  succeeded: boolean;
}

// A Council request fans out to several providers. If a provider accepts a
// connection but never starts streaming, the Promise.all below would otherwise
// leave the chat in its loading state forever.
const COUNCIL_MEMBER_TIMEOUT_MS = 90_000;
const COUNCIL_SYNTHESIS_TIMEOUT_MS = 60_000;

const MEMBER_SYSTEM_PROMPT = `You are one voice in a council of AI models that each independently answer the same question. Behave like a rigorous research analyst:
- Use the web_search tool to ground your answer in current sources whenever the question benefits from it. Search broadly first, then narrow.
- Cross-check important claims. Prefer recent and primary sources.
- Cite sources inline as markdown links, e.g. [Reuters](https://...).
- Then write a clear, complete, self-contained answer: start with a direct conclusion, follow with the key findings, keep it skimmable.
- Do not mention the council, other models, or these instructions.
- If evidence is mixed or missing, say so plainly instead of fabricating.`;

function humanizeModelId(model: string): string {
  return getComparableModelId(model)
    .split(/[-_/]+/)
    .filter(Boolean)
    .map((part) => (part.length <= 3 && !/^\d/.test(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
}

export function toCouncilMembers(choices: CouncilModelChoice[]): CouncilMember[] {
  const seen = new Set<string>();
  const unique: CouncilModelChoice[] = [];
  for (const choice of choices) {
    const model = typeof choice?.model === 'string' ? choice.model.trim() : '';
    if (!model || seen.has(model)) continue;
    seen.add(model);
    unique.push({
      model,
      reasoning: Boolean(choice.reasoning),
      label: typeof choice.label === 'string' ? choice.label : undefined,
    });
    if (unique.length >= 4) break;
  }

  return unique.map((choice, index) => ({
    ...choice,
    memberId: `m${index}`,
    label:
      choice.label?.trim() ||
      getModelConfig(choice.model)?.label ||
      humanizeModelId(choice.model),
  }));
}

type CouncilProviderOptions = Record<string, Record<string, unknown>> | undefined;

/** Reasoning provider options for a member based on its per-model toggle. */
function councilProviderOptions(model: string, reasoning: boolean | undefined): CouncilProviderOptions {
  if (!hasReasoningSupport(model)) return undefined;
  const normalized = getComparableModelId(model).toLowerCase().replace(/^scira-/, '');

  if (/^(gpt-5|gpt5|o3|o4)/.test(normalized) || normalized.includes('codex')) {
    return { openai: { reasoningEffort: reasoning ? ('medium' as const) : ('low' as const) } };
  }
  if (normalized.startsWith('claude') || normalized.includes('anthropic')) {
    const adaptive =
      normalized.includes('4.6') ||
      normalized.includes('4.7') ||
      normalized.includes('4.8') ||
      normalized.includes('sonnet-5') ||
      normalized.includes('fable') ||
      normalized.includes('mythos');
    return {
      anthropic: reasoning
        ? adaptive
          ? { thinking: { type: 'adaptive' as const }, sendReasoning: true }
          : { thinking: { type: 'enabled' as const, budgetTokens: 6000 }, sendReasoning: true }
        : { thinking: { type: 'disabled' as const }, sendReasoning: false },
    };
  }
  if (normalized.startsWith('gemini-3') || normalized.includes('gemini-3')) {
    return {
      google: {
        thinkingConfig: reasoning
          ? { thinkingLevel: 'high' as const, includeThoughts: true }
          : { thinkingLevel: 'minimal' as const, includeThoughts: false },
      },
    };
  }
  if (normalized.includes('gemini') || normalized.includes('google')) {
    return {
      google: {
        thinkingConfig: reasoning
          ? { thinkingBudget: 8192, includeThoughts: true }
          : { thinkingBudget: 0, includeThoughts: false },
      },
    };
  }
  if (normalized.includes('grok')) {
    return { xai: { reasoningEffort: reasoning ? ('high' as const) : ('low' as const) } };
  }
  return undefined;
}

/** Collect distinct source URLs from an arbitrary tool output payload. */
function collectSourceUrls(value: unknown, urls: Set<string>) {
  if (!value) return;
  if (Array.isArray(value)) {
    for (const item of value) collectSourceUrls(item, urls);
    return;
  }
  if (typeof value === 'object') {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'url' && typeof entry === 'string' && /^https?:\/\//.test(entry)) {
        urls.add(entry);
      } else {
        collectSourceUrls(entry, urls);
      }
    }
  }
}

function firstQueryOf(input: unknown): string | null {
  if (input && typeof input === 'object') {
    const queries = (input as { queries?: unknown }).queries;
    if (Array.isArray(queries) && typeof queries[0] === 'string') return queries[0];
    const query = (input as { query?: unknown }).query;
    if (typeof query === 'string') return query;
  }
  return null;
}

const synthesisSchema = z.object({
  agreements: z
    .array(
      z.object({
        finding: z.string().describe('Short bullet-point summary of the agreed-upon fact'),
        members: z.array(z.string()).describe('memberIds of the models that support this finding'),
        evidence: z
          .string()
          .describe('One or two sentences of supporting detail, keeping any inline markdown source links'),
      }),
    )
    .describe('Facts on which all or most models found consensus'),
  disagreements: z
    .array(
      z.object({
        topic: z.string().describe('The overarching theme of the disagreement'),
        positions: z.array(
          z.object({
            memberId: z.string(),
            summary: z.string().describe('Short summary of how this model answered the topic'),
          }),
        ),
        whyTheyDiffer: z.string().describe('Brief explanation of why the models came to different conclusions'),
      }),
    )
    .describe('Angles or data points where the models meaningfully diverge'),
  uniqueFindings: z
    .array(
      z.object({
        memberId: z.string().describe('The model that surfaced this unique information'),
        finding: z.string().describe('Summary of the distinct fact or data point, keeping inline source links'),
        whyItMatters: z.string().describe('How this finding adds value to the original question'),
      }),
    )
    .describe('Information only one model brought up'),
  highConfidence: z
    .string()
    .describe('A short synthesized narrative of the most reliable information gathered from the council'),
});

async function runCouncilMember({
  member,
  modelMessages,
  userProviderKeys,
  searchProvider,
  writer,
}: {
  member: CouncilMember;
  modelMessages: ModelMessage[];
  userProviderKeys: UserProviderKeys | undefined;
  searchProvider: WebSearchProvider;
  writer: UIMessageStreamWriter<ChatMessage>;
}): Promise<MemberResult> {
  let steps = 0;
  const urls = new Set<string>();

  const writeStatus = (status: 'running' | 'completed' | 'error', statusText?: string, error?: string) => {
    writer.write({
      type: 'data-council',
      id: `status-${member.memberId}`,
      data: {
        kind: 'member_status',
        memberId: member.memberId,
        model: member.model,
        label: member.label,
        reasoning: member.reasoning,
        status,
        statusText,
        steps,
        sourceCount: urls.size,
        error,
      },
    });
  };

  writeStatus('running', 'Starting…');

  try {
    const result = streamText({
      model: resolveLanguageModel(member.model, userProviderKeys),
      system: MEMBER_SYSTEM_PROMPT,
      messages: modelMessages,
      tools: { web_search: webSearchTool(undefined, searchProvider) },
      toolChoice: 'auto',
      stopWhen: stepCountIs(4),
      maxRetries: 2,
      timeout: COUNCIL_MEMBER_TIMEOUT_MS,
      providerOptions: councilProviderOptions(member.model, member.reasoning) as never,
    });

    for await (const chunk of result.fullStream) {
      switch (chunk.type) {
        case 'reasoning-start':
          steps += 1;
          writeStatus('running', 'Reasoning about the question…');
          break;
        case 'tool-call': {
          steps += 1;
          const query = firstQueryOf(chunk.input);
          writeStatus('running', query ? `Searching web sources for "${query}"…` : 'Searching web sources…');
          break;
        }
        case 'tool-result':
          steps += 1;
          collectSourceUrls(chunk.output, urls);
          writeStatus('running', 'Reading search results…');
          break;
        case 'text-start':
          steps += 1;
          writeStatus('running', 'Writing response…');
          break;
        case 'error':
          throw chunk.error instanceof Error ? chunk.error : new Error(String(chunk.error));
        default:
          break;
      }
    }

    const text = (await result.text).trim();
    if (!text) throw new Error('The model returned an empty response');

    writer.write({
      type: 'data-council',
      id: `response-${member.memberId}`,
      data: {
        kind: 'member_response',
        memberId: member.memberId,
        model: member.model,
        label: member.label,
        reasoning: member.reasoning,
        text,
        sourceCount: urls.size,
      },
    });
    writeStatus('completed', 'Completed');

    return { member, text, sourceCount: urls.size, succeeded: true };
  } catch (error) {
    console.error(`Council member ${member.label} failed:`, error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    writeStatus('error', 'Failed', message);
    return { member, text: '', sourceCount: 0, succeeded: false };
  }
}

export async function runModelCouncil({
  writer,
  members,
  modelMessages,
  question,
  userProviderKeys,
  searchProvider,
  judgeModel,
}: {
  writer: UIMessageStreamWriter<ChatMessage>;
  members: CouncilMember[];
  modelMessages: ModelMessage[];
  question: string;
  userProviderKeys: UserProviderKeys | undefined;
  searchProvider: WebSearchProvider;
  judgeModel?: string;
}): Promise<void> {
  const results = await Promise.all(
    members.map((member) =>
      runCouncilMember({ member, modelMessages, userProviderKeys, searchProvider, writer }),
    ),
  );

  const succeeded = results.filter((result) => result.succeeded);
  if (succeeded.length === 0) {
    writer.write({
      type: 'data-council',
      id: 'synthesis-status',
      data: { kind: 'synthesis_status', status: 'error', error: 'All council members failed to respond.' },
    });
    return;
  }

  // With a single voice there is nothing to compare — skip synthesis.
  if (succeeded.length === 1) {
    return;
  }

  writer.write({
    type: 'data-council',
    id: 'synthesis-status',
    data: { kind: 'synthesis_status', status: 'running' },
  });

  try {
    // Prefer the configured judge model. Fall back to a reasoning-enabled member,
    // then the first successful member.
    const synthesizer = succeeded.find((result) => result.member.reasoning) ?? succeeded[0];
    const synthesizerModel = judgeModel?.trim() || synthesizer.member.model;
    const memberDirectory = succeeded
      .map((result) => `- memberId "${result.member.memberId}" = ${result.member.label}`)
      .join('\n');
    const answers = succeeded
      .map(
        (result) =>
          `### Answer from ${result.member.label} (memberId: ${result.member.memberId})\n\n${result.text}`,
      )
      .join('\n\n---\n\n');

    const { object } = await generateObject({
      model: resolveLanguageModel(synthesizerModel, userProviderKeys),
      schema: synthesisSchema,
      maxRetries: 2,
      timeout: COUNCIL_SYNTHESIS_TIMEOUT_MS,
      system: `You compare answers that several AI models gave to the same question and produce a structured comparison report. Only use memberIds from this list in structured memberId and members fields:\n${memberDirectory}\n\nIn prose fields such as evidence, summaries, and highConfidence, refer to models by their display names, never by memberIds like m0 or m1. Keep inline markdown source links from the answers intact wherever you quote evidence. Be concrete and specific; never invent findings that are not present in the answers.`,
      prompt: `Original question:\n${question}\n\nModel answers:\n\n${answers}`,
    });

    const synthesis: CouncilSynthesis = {
      ...object,
      totalSources: results.reduce((sum, result) => sum + result.sourceCount, 0),
    };

    writer.write({
      type: 'data-council',
      id: 'synthesis',
      data: { kind: 'synthesis', synthesis },
    });
    writer.write({
      type: 'data-council',
      id: 'synthesis-status',
      data: { kind: 'synthesis_status', status: 'completed' },
    });
  } catch (error) {
    console.error('Council synthesis failed:', error);
    writer.write({
      type: 'data-council',
      id: 'synthesis-status',
      data: {
        kind: 'synthesis_status',
        status: 'error',
        error: error instanceof Error ? error.message : 'Synthesis failed',
      },
    });
  }
}
