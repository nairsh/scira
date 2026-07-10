import 'server-only';

import { generateText, UIMessage } from 'ai';
import { GoogleGenerativeAIProviderOptions, GoogleLanguageModelOptions } from '@ai-sdk/google';
import { GatewayProviderOptions } from '@ai-sdk/gateway';
import { OpenAIResponsesProviderOptions } from '@ai-sdk/openai';

import { resolveLanguageModel } from '@/ai/providers';
import { getCachedUserPreferencesByUserId } from '@/lib/user-data-server';

async function getTaskModel(userId?: string): Promise<string> {
  if (!userId) return 'scira-name';
  const preferences = await getCachedUserPreferencesByUserId(userId);
  return (preferences?.preferences?.['scira-task-model'] as string | undefined) || 'scira-name';
}

const TITLE_SYSTEM_PROMPT = `You are an expert title generator. You are given a message and you need to generate a short title based on it.

      - you will generate a short 3-4 words title based on the first message a user begins a conversation with
      - the title should creative and unique
      - do not write anything other than the title
      - do not use quotes or colons
      - no markdown formatting allowed
      - keep plain text only
      - not more than 4 words in the title
      - do not use any other text other than the title`;

function deriveFallbackTitleFromText(text: string): string {
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[^\p{L}\p{N}\s'-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'New Chat';

  const normalized = cleaned
    .replace(
      /^(please|can you|could you|would you|help me|i need|i want|tell me|show me|give me|write|draft|summarize|explain)\s+/i,
      '',
    )
    .replace(
      /\b(give|chat|title|distinct|auto|new|please|explain|why|what|how|can|could|would|you|me|my|the|a|an|to|for|of|and|with|about|is|are|do|does|this|that)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();

  const words = (normalized || cleaned)
    .split(' ')
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 4);

  if (words.length === 0) return 'New Chat';

  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ').slice(0, 100);
}

async function generateTitleWithModel({
  modelId,
  prompt,
  startTime,
}: {
  modelId: string;
  prompt: string;
  startTime: number;
}) {
  const { text: title } = await generateText({
    model: resolveLanguageModel(modelId),
    system: TITLE_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
    providerOptions: {
      openai: {
        reasoningEffort: 'minimal',
        reasoningSummary: null,
        textVerbosity: 'low',
        store: false,
        include: ['reasoning.encrypted_content'],
      } satisfies OpenAIResponsesProviderOptions,
      gateway: {
        only: ['vertex', 'google'],
        order: ['vertex', 'google'],
      } satisfies GatewayProviderOptions,
      google: {
        thinkingConfig: {
          thinkingBudget: 0,
          includeThoughts: false,
        },
      } satisfies GoogleGenerativeAIProviderOptions,
      vertex: {
        thinkingConfig: {
          thinkingBudget: 0,
          includeThoughts: false,
        },
      } satisfies GoogleLanguageModelOptions,
    },
    onFinish: (output) => {
      console.log('Title generated: ', output.text);
      console.log('Model Used: ', output.model.modelId);
      const durationMs = Date.now() - startTime;
      console.log(`⏱️ [USAGE] generateTitleFromUserMessage: Model took ${durationMs}ms`);
    },
  });

  return title;
}

export async function generateTitleFromUserMessage({ message, userId }: { message: UIMessage; userId?: string }) {
  const startTime = Date.now();
  const firstTextPart = message.parts.find((part) => part.type === 'text');
  const promptText = firstTextPart && firstTextPart.type === 'text' ? firstTextPart.text : '';
  const prompt = JSON.stringify(promptText);
  const taskModel = await getTaskModel(userId);
  const titleModels = [...new Set([taskModel, 'scira-name'])];

  console.log('Prompt: ', prompt);

  for (const modelId of titleModels) {
    try {
      const title = await generateTitleWithModel({ modelId, prompt, startTime });

      console.log('Title: ', title);

      const durationMs = Date.now() - startTime;
      console.log(`⏱️ [USAGE] generateTitleFromUserMessage: Model took ${durationMs}ms`);

      return title;
    } catch (error) {
      console.error(`Failed to generate title with model "${modelId}":`, error);
    }
  }

  console.error('Failed to generate title from all title models, falling back to prompt-derived title');
  return deriveFallbackTitleFromText(promptText);
}
