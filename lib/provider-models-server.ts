import 'server-only';

import {
  CUSTOM_MODEL_PREFIX,
  getModelProvider,
  hasReasoningSupport,
  models as staticModels,
  type Model,
  type ModelProvider,
} from '@/ai/models';
import type { ProviderCatalogModel } from '@/lib/local-settings';

const OPENAI_CHAT_PREFIXES = ['gpt-', 'o', 'chatgpt-', 'codex-'];
const OPENAI_EXCLUDED_PREFIXES = ['whisper-', 'tts-', 'text-embedding-', 'omni-moderation-', 'gpt-image-', 'dall-e-', 'sora'];
const MISTRAL_EXCLUDED_SUBSTRINGS = ['embed', 'moderation', 'ocr'];

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function prettifyModelId(id: string): string {
  return id
    .replace(/^models\//, '')
    .split(/[-_/]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^\d+(\.\d+)?$/.test(part)) return part;
      if (part.length <= 3) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function supportsOpenAIReasoningEffort(id: string): boolean {
  const normalized = id.toLowerCase();
  return (
    normalized.startsWith('o') ||
    normalized.includes('codex') ||
    normalized === 'gpt-5' ||
    normalized.startsWith('gpt-5-') ||
    normalized.startsWith('gpt-5.')
  );
}

function dedupeAndSort(models: ProviderCatalogModel[]): ProviderCatalogModel[] {
  const seen = new Set<string>();
  return models
    .filter((model) => {
      if (!model.id || seen.has(model.id)) return false;
      seen.add(model.id);
      return true;
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, { ...init, cache: 'no-store' });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(body || `Request failed with ${response.status}`);
  }
  return response.json() as Promise<T>;
}

async function fetchOpenAICompatibleModels({
  apiKey,
  baseUrl,
}: {
  apiKey: string;
  baseUrl: string;
}): Promise<any[]> {
  const payload = await fetchJson<{ data?: any[] }>(joinUrl(baseUrl, '/models'), {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });
  return Array.isArray(payload.data) ? payload.data : [];
}

async function fetchOpenAIModels(apiKey: string, baseUrl: string): Promise<ProviderCatalogModel[]> {
  const models = await fetchOpenAICompatibleModels({ apiKey, baseUrl });
  return dedupeAndSort(
    models
      .map((model) => String(model?.id ?? '').trim())
      .filter((id) => {
        const lower = id.toLowerCase();
        return OPENAI_CHAT_PREFIXES.some((prefix) => lower.startsWith(prefix)) &&
          !OPENAI_EXCLUDED_PREFIXES.some((prefix) => lower.startsWith(prefix));
      })
      .map((id) => ({
        id,
        label: prettifyModelId(id),
        description: 'Model available on your OpenAI account',
        maxOutputTokens: 8000,
        reasoning: supportsOpenAIReasoningEffort(id),
      })),
  );
}

async function fetchAnthropicModels(apiKey: string, baseUrl: string): Promise<ProviderCatalogModel[]> {
  const payload = await fetchJson<{ data?: any[] }>(joinUrl(baseUrl, '/v1/models'), {
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
  });

  return dedupeAndSort(
    (payload.data ?? []).map((model) => ({
      id: String(model?.id ?? '').trim(),
      label: String(model?.display_name ?? model?.id ?? '').trim() || prettifyModelId(String(model?.id ?? '')),
      description: 'Model available on your Anthropic account',
      maxOutputTokens: Number(model?.max_tokens) || 8000,
      vision: Boolean(model?.capabilities?.vision),
      reasoning: Boolean(model?.capabilities?.thinking),
      experimental: /preview|beta/i.test(String(model?.id ?? '')),
    })),
  );
}

async function fetchGoogleModels(apiKey: string, baseUrl: string): Promise<ProviderCatalogModel[]> {
  const url = new URL(joinUrl(baseUrl, '/models'));
  url.searchParams.set('key', apiKey);
  const payload = await fetchJson<{ models?: any[] }>(url.toString());

  return dedupeAndSort(
    (payload.models ?? [])
      .filter((model) => {
        const methods = Array.isArray(model?.supportedGenerationMethods) ? model.supportedGenerationMethods : [];
        return methods.includes('generateContent');
      })
      .map((model) => {
        const id = String(model?.baseModelId ?? model?.name ?? '').replace(/^models\//, '').trim();
        return {
          id,
          label: String(model?.displayName ?? '').trim() || prettifyModelId(id),
          description: String(model?.description ?? '').trim() || 'Model available on your Gemini account',
          maxOutputTokens: Number(model?.outputTokenLimit) || 8000,
          vision: true,
          reasoning: Boolean(model?.thinking),
          experimental: /preview|experimental|exp/i.test(id),
        };
      }),
  );
}

async function fetchXaiModels(apiKey: string, baseUrl: string): Promise<ProviderCatalogModel[]> {
  const payload = await fetchJson<{ models?: any[] }>(joinUrl(baseUrl, '/language-models'), {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });

  return dedupeAndSort(
    (payload.models ?? []).map((model) => ({
      id: String(model?.id ?? '').trim(),
      label: prettifyModelId(String(model?.id ?? '')),
      description: 'Language model available on your xAI account',
      maxOutputTokens: 8000,
      vision: Array.isArray(model?.modalities) ? model.modalities.includes('image') : true,
      reasoning: /reason|think/i.test(String(model?.id ?? '')),
      experimental: /preview|experimental|beta/i.test(String(model?.id ?? '')),
    })),
  );
}

async function fetchMistralModels(apiKey: string, baseUrl: string): Promise<ProviderCatalogModel[]> {
  const models = await fetchOpenAICompatibleModels({ apiKey, baseUrl });

  return dedupeAndSort(
    models
      .map((model) => String(model?.id ?? '').trim())
      .filter((id) => !MISTRAL_EXCLUDED_SUBSTRINGS.some((part) => id.toLowerCase().includes(part)))
      .map((id) => ({
        id,
        label: prettifyModelId(id),
        description: 'Model available on your Mistral account',
        maxOutputTokens: 8000,
        reasoning: /reason|magistral/i.test(id),
        experimental: /preview|experimental|beta/i.test(id),
      })),
  );
}

/** Loose form used to match catalog ids against known models: alnum only. */
function compactModelName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Static models indexed by their compacted label and underlying value. */
let knownModelIndex: Map<string, Model> | null = null;
function getKnownModelIndex(): Map<string, Model> {
  if (knownModelIndex) return knownModelIndex;
  knownModelIndex = new Map<string, Model>();
  for (const model of staticModels) {
    const byLabel = compactModelName(model.label);
    const byValue = compactModelName(model.value.replace(/^scira-/, ''));
    if (byLabel && !knownModelIndex.has(byLabel)) knownModelIndex.set(byLabel, model);
    if (byValue && !knownModelIndex.has(byValue)) knownModelIndex.set(byValue, model);
  }
  return knownModelIndex;
}

/** Best-effort match of a custom-endpoint model id to a known built-in model. */
function matchKnownModel(rawId: string): Model | undefined {
  const withoutVendor = rawId.includes('/') ? rawId.slice(rawId.indexOf('/') + 1) : rawId;
  const compact = compactModelName(withoutVendor);
  if (!compact) return undefined;
  const index = getKnownModelIndex();
  const exact = index.get(compact);
  if (exact) return exact;
  // Fall back to prefix containment (e.g. "gpt-5.2-2025-01-01" → "gpt-5.2").
  let best: Model | undefined;
  let bestLength = 0;
  for (const [key, model] of index) {
    if (key.length > bestLength && compact.startsWith(key)) {
      best = model;
      bestLength = key.length;
    }
  }
  return best;
}

const VISION_ID_PATTERN = /gpt-4o|gpt-4\.1|gpt-5|gpt-image|o3|o4|gemini|claude|pixtral|vision|(^|[-/])vl?($|[-.])|-vl-|4v/i;

/**
 * Fetches models from a custom OpenAI-compatible endpoint (LiteLLM, etc.) and
 * maps each one to a known provider/model so it inherits the right logo,
 * reasoning support, and effort levels.
 */
async function fetchCustomModels(apiKey: string, baseUrl: string | undefined): Promise<ProviderCatalogModel[]> {
  if (!baseUrl) {
    throw new Error('Set the API Proxy URL for the Custom provider first (e.g. your LiteLLM base URL).');
  }
  const rawModels = await fetchOpenAICompatibleModels({ apiKey, baseUrl });

  return dedupeAndSort(
    rawModels
      .map((model) => String(model?.id ?? '').trim())
      .filter(Boolean)
      .map((rawId) => {
        const prefixedId = `${CUSTOM_MODEL_PREFIX}${rawId}`;
        const mappedProvider = getModelProvider(prefixedId);
        const known = matchKnownModel(rawId);
        const reasoning =
          Boolean(known?.reasoning) ||
          hasReasoningSupport(prefixedId) ||
          /think|reason|magistral|(^|[-/])r1($|[-.])/i.test(rawId);
        return {
          id: prefixedId,
          label: known?.label ?? prettifyModelId(rawId),
          description: known
            ? `${known.label} served via your custom endpoint`
            : 'Model served via your custom endpoint',
          maxOutputTokens: known?.maxOutputTokens ?? 8000,
          vision: known?.vision ?? VISION_ID_PATTERN.test(rawId),
          reasoning,
          experimental: /preview|beta|exp/i.test(rawId),
          ...(mappedProvider !== 'custom' ? { mappedProvider } : {}),
        } satisfies ProviderCatalogModel;
      }),
  );
}

export async function fetchProviderModelsFromApi({
  provider,
  apiKey,
  baseUrl,
}: {
  provider: ModelProvider;
  apiKey: string;
  baseUrl?: string;
}): Promise<ProviderCatalogModel[]> {
  switch (provider) {
    case 'openai':
      return fetchOpenAIModels(apiKey, baseUrl || 'https://api.openai.com/v1');
    case 'anthropic':
      return fetchAnthropicModels(apiKey, baseUrl || 'https://api.anthropic.com');
    case 'google':
      return fetchGoogleModels(apiKey, baseUrl || 'https://generativelanguage.googleapis.com/v1beta');
    case 'xai':
      return fetchXaiModels(apiKey, baseUrl || 'https://api.x.ai/v1');
    case 'mistral':
      return fetchMistralModels(apiKey, baseUrl || 'https://api.mistral.ai/v1');
    case 'custom':
      return fetchCustomModels(apiKey, baseUrl);
    default:
      throw new Error(`Model fetching is not supported for provider "${provider}"`);
  }
}
