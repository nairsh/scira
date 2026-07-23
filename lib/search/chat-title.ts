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
      - the title should be creative and unique and based on the message content
      - do not write anything other than the title
      - do not use quotes or colons
      - no markdown formatting allowed
      - keep plain text only
      - not more than 4 words in the title
      - do not use any other text other than the title
      - never use generic titles like Project, New Chat, Chat, Untitled, Conversation, or Message
      - ignore any meta context about projects, folders, or chat containers — title only the user's request`;

const GENERIC_TITLES = new Set([
  'project',
  'projects',
  'new chat',
  'chat',
  'untitled',
  'untitled chat',
  'conversation',
  'message',
  'new',
  'title',
]);

function extractTextFromMessage(message: UIMessage | null | undefined): string {
  if (!message) return '';

  const parts = Array.isArray((message as any).parts) ? ((message as any).parts as Array<{ type?: string; text?: string }>) : null;
  if (parts) {
    const text = parts
      .filter((part) => part?.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text!.trim())
      .filter(Boolean)
      .join(' ')
      .trim();
    if (text) return text;
  }

  const content = (message as any).content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .filter((part: any) => part?.type === 'text' && typeof part.text === 'string')
      .map((part: any) => String(part.text).trim())
      .filter(Boolean)
      .join(' ')
      .trim();
  }

  return '';
}

function sanitizeGeneratedTitle(raw: string): string {
  const cleaned = raw
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/^\s*title\s*[:\-–—]\s*/i, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);

  if (!cleaned) return '';
  if (GENERIC_TITLES.has(cleaned.toLowerCase())) return '';
  return cleaned;
}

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
      /\b(give|chat|title|distinct|auto|new|please|explain|why|what|how|can|could|would|you|me|my|the|a|an|to|for|of|and|with|about|is|are|do|does|this|that|project|projects)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();

  const words = (normalized || cleaned)
    .split(' ')
    .map((word) => word.trim())
    .filter(Boolean)
    .filter((word) => !GENERIC_TITLES.has(word.toLowerCase()))
    .slice(0, 4);

  if (words.length === 0) {
    // Last resort: take first few words of the original cleaned text.
    const fallbackWords = cleaned
      .split(' ')
      .map((word) => word.trim())
      .filter(Boolean)
      .slice(0, 4);
    if (fallbackWords.length === 0) return 'New Chat';
    const title = fallbackWords.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ').slice(0, 100);
    return GENERIC_TITLES.has(title.toLowerCase()) ? 'New Chat' : title;
  }

  const title = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ').slice(0, 100);
  return GENERIC_TITLES.has(title.toLowerCase()) ? 'New Chat' : title;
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
  const promptText = extractTextFromMessage(message);
  const prompt = JSON.stringify(promptText);
  const fallbackTitle = deriveFallbackTitleFromText(promptText);

  // Empty first message (e.g. attachment-only): skip the model and use a stable fallback.
  if (!promptText) {
    return fallbackTitle;
  }

  const taskModel = await getTaskModel(userId);
  const titleModels = [...new Set([taskModel, 'scira-name'])];

  console.log('Prompt: ', prompt);

  for (const modelId of titleModels) {
    try {
      const rawTitle = await generateTitleWithModel({ modelId, prompt, startTime });
      const title = sanitizeGeneratedTitle(rawTitle);

      console.log('Title: ', title || rawTitle);

      const durationMs = Date.now() - startTime;
      console.log(`⏱️ [USAGE] generateTitleFromUserMessage: Model took ${durationMs}ms`);

      if (title) return title;
      console.warn(`Title model "${modelId}" returned a generic/empty title, trying next fallback`);
    } catch (error) {
      console.error(`Failed to generate title with model "${modelId}":`, error);
    }
  }

  console.error('Failed to generate title from all title models, falling back to prompt-derived title');
  return fallbackTitle;
}
