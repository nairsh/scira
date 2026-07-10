'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Model, ModelProvider } from '@/ai/models';
import { getModelProvider, isCustomModel, models as staticModels } from '@/ai/models';
import {
  fetchProviderModelsAction,
  getProviderKeysAction,
  getProviderModelCatalogsAction,
  getProviderSettingsAction,
  saveProviderKeysAction,
  saveProviderSettingsAction,
} from '@/app/actions';
import {
  type ProviderCatalogModel,
  type ProviderApiKeys,
  type ProviderModelCatalogs,
  type ProviderSettingsMap,
  type ServerConfiguredProviders,
  KEYED_MODEL_PROVIDERS,
  PROVIDER_SETTINGS_STORAGE_KEY,
  isProviderEnabled,
  getStoredProviderSettings,
  setStoredProviderSettings,
} from '@/lib/local-settings';

const PROVIDER_KEYS_QUERY_KEY = ['provider-api-keys'] as const;
const PROVIDER_SETTINGS_QUERY_KEY = ['provider-settings'] as const;
const PROVIDER_MODEL_CATALOGS_QUERY_KEY = ['provider-model-catalogs'] as const;

const EMPTY_KEYS: ProviderApiKeys = {};
const EMPTY_SETTINGS: ProviderSettingsMap = {};
const EMPTY_CATALOGS: ProviderModelCatalogs = {};

/**
 * Per-user provider API keys, stored server-side (encrypted) and cached via
 * React Query. Signature matches the previous localStorage-backed hook so
 * consumers are unchanged: [keys, setKeys, clearKeys].
 */
export function useProviderKeys(): [ProviderApiKeys, (keys: ProviderApiKeys) => void, () => void] {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: PROVIDER_KEYS_QUERY_KEY,
    queryFn: () => getProviderKeysAction(),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const persist = useCallback(
    (next: ProviderApiKeys) => {
      // Optimistic cache update so the UI reflects the change immediately.
      queryClient.setQueryData(PROVIDER_KEYS_QUERY_KEY, next);
      void saveProviderKeysAction(next)
        .catch(() => {})
        .finally(() => {
          queryClient.invalidateQueries({ queryKey: PROVIDER_KEYS_QUERY_KEY });
        });
    },
    [queryClient],
  );

  const setKeys = useCallback((next: ProviderApiKeys) => persist(next), [persist]);
  const clearKeys = useCallback(() => persist({}), [persist]);

  return [data ?? EMPTY_KEYS, setKeys, clearKeys];
}

async function fetchServerConfiguredProviders(): Promise<ServerConfiguredProviders | null> {
  const response = await fetch('/api/settings/providers', { cache: 'no-store' });
  if (!response.ok) return null;
  return response.json();
}

/** Which providers have a key configured on the server via environment variables. */
export function useServerConfiguredProviders() {
  return useQuery({
    queryKey: ['server-configured-providers'],
    queryFn: fetchServerConfiguredProviders,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

/**
 * Combined view of provider availability: a keyed model provider is configured
 * when the user saved a key locally or the server has a real one in its
 * environment. Providers not in KEYED_MODEL_PROVIDERS are served through
 * server-routed backends and are configured when the server reports the AI
 * gateway as available.
 */
export function useConfiguredProviders() {
  const [localKeys] = useProviderKeys();
  const { data: serverProviders, isLoading } = useServerConfiguredProviders();

  const isModelProviderConfigured = useCallback(
    (provider: ModelProvider): boolean => {
      const keyId = KEYED_MODEL_PROVIDERS[provider];
      if (keyId && localKeys[keyId]) return true;
      // While loading (or if the endpoint fails), don't lock models out.
      if (!serverProviders) return isLoading;
      return Boolean(keyId ? serverProviders[keyId] : serverProviders.gateway);
    },
    [localKeys, serverProviders, isLoading],
  );

  return { isModelProviderConfigured, isLoading, localKeys, serverProviders };
}

/** Per-provider enable/model preferences, synced across tabs/components. */
export function useProviderSettings(): [ProviderSettingsMap, (next: ProviderSettingsMap) => void] {
  const queryClient = useQueryClient();
  const [settings, setSettingsState] = useState<ProviderSettingsMap>(() => getStoredProviderSettings());
  const { data } = useQuery({
    queryKey: PROVIDER_SETTINGS_QUERY_KEY,
    queryFn: () => getProviderSettingsAction(),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!data) return;
    const localSettings = getStoredProviderSettings();
    if (Object.keys(data).length === 0 && Object.keys(localSettings).length > 0) {
      void saveProviderSettingsAction(localSettings)
        .catch(() => {})
        .finally(() => {
          queryClient.invalidateQueries({ queryKey: PROVIDER_SETTINGS_QUERY_KEY });
        });
      setSettingsState(localSettings);
      return;
    }
    setStoredProviderSettings(data);
    setSettingsState(data);
  }, [data, queryClient]);

  useEffect(() => {
    setSettingsState(getStoredProviderSettings());

    const handleStorage = (e: StorageEvent) => {
      if (e.key === PROVIDER_SETTINGS_STORAGE_KEY) setSettingsState(getStoredProviderSettings());
    };
    const handleCustom = (e: Event) => {
      if ((e as CustomEvent).detail?.key === PROVIDER_SETTINGS_STORAGE_KEY) setSettingsState(getStoredProviderSettings());
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('localStorage-change', handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('localStorage-change', handleCustom);
    };
  }, []);

  const setSettings = useCallback(
    (next: ProviderSettingsMap) => {
      setStoredProviderSettings(next);
      setSettingsState(getStoredProviderSettings());
      queryClient.setQueryData(PROVIDER_SETTINGS_QUERY_KEY, next);
      void saveProviderSettingsAction(next)
        .catch(() => {})
        .finally(() => {
          queryClient.invalidateQueries({ queryKey: PROVIDER_SETTINGS_QUERY_KEY });
        });
    },
    [queryClient],
  );

  return [settings, setSettings];
}

export function useProviderModelCatalogs() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: PROVIDER_MODEL_CATALOGS_QUERY_KEY,
    queryFn: () => getProviderModelCatalogsAction(),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const refetchProviderModels = useCallback(
    async (provider: ModelProvider) => {
      const result = await fetchProviderModelsAction(provider);
      if (result.success) {
        await queryClient.invalidateQueries({ queryKey: PROVIDER_MODEL_CATALOGS_QUERY_KEY });
      }
      return result;
    },
    [queryClient],
  );

  return {
    ...query,
    data: query.data ?? EMPTY_CATALOGS,
    refetchProviderModels,
  };
}

function catalogModelToUiModel(provider: ModelProvider, model: ProviderCatalogModel): Model {
  const inferredProvider =
    model.mappedProvider ??
    (provider === 'custom' ? getModelProvider(model.id, model.label) : provider);

  return {
    value: model.id,
    label: model.label || model.id,
    description: model.description || `${model.label || model.id} from your ${provider} account`,
    vision: model.vision ?? false,
    reasoning: model.reasoning ?? false,
    experimental: model.experimental ?? false,
    category: 'Custom',
    pdf: false,
    pro: false,
    requiresAuth: true,
    freeUnlimited: false,
    maxOutputTokens: model.maxOutputTokens ?? 8000,
    // Custom-endpoint models display under the provider they were mapped to
    // (OpenAI logo for GPT models, ...); gating still keys off the `custom:`
    // value prefix (see useModelAvailability).
    provider: inferredProvider,
  };
}

export function useAvailableModels(): Model[] {
  const { data: catalogs } = useProviderModelCatalogs();

  return useMemo(() => {
    const keyedProviders = new Set<ModelProvider>(Object.keys(KEYED_MODEL_PROVIDERS) as ModelProvider[]);
    const merged = staticModels.filter((model) => {
      const provider = model.provider || getModelProvider(model.value, model.label);
      if (!keyedProviders.has(provider)) return true;
      return model.value.startsWith('scira-');
    });

    for (const [provider, providerModels] of Object.entries(catalogs) as [ModelProvider, ProviderCatalogModel[]][]) {
      if (!providerModels?.length) continue;
      merged.push(...providerModels.map((model) => catalogModelToUiModel(provider, model)));
    }

    return merged;
  }, [catalogs]);
}

/**
 * Availability rules for the model picker: a model is available when its
 * provider is configured (user key or real server key), the provider hasn't
 * been disabled in Settings, and the model itself hasn't been unchecked.
 */
export function useModelAvailability() {
  const { isModelProviderConfigured, isLoading, localKeys, serverProviders } = useConfiguredProviders();
  const [providerSettings] = useProviderSettings();

  const isProviderActive = useCallback(
    (provider: ModelProvider): boolean => {
      if (!isProviderEnabled(providerSettings[provider])) return false;
      // A custom endpoint may be keyless (e.g. local LiteLLM) — a base URL is
      // enough to count as configured.
      if (provider === 'custom' && providerSettings.custom?.baseUrl?.trim()) return true;
      return isModelProviderConfigured(provider);
    },
    [providerSettings, isModelProviderConfigured],
  );

  const isModelEnabled = useCallback(
    (model: Pick<Model, 'value' | 'label' | 'provider'>): boolean => {
      // Custom-endpoint models may display under their mapped provider, but
      // availability is governed by the Custom provider's settings.
      const provider = isCustomModel(model.value)
        ? 'custom'
        : model.provider || getModelProvider(model.value, model.label);
      if (!isProviderActive(provider)) return false;
      const enabledModels = providerSettings[provider]?.models;
      if (!enabledModels) return true;
      return enabledModels.includes(model.value);
    },
    [isProviderActive, providerSettings],
  );

  return { isProviderActive, isModelEnabled, isModelProviderConfigured, isLoading, localKeys, serverProviders };
}
