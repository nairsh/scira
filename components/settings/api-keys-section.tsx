'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeft, Eye, EyeOff, LayoutGrid, Search, Trash2 } from 'lucide-react';
import { sileo } from 'sileo';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ProviderIcon } from '@/components/ui/model-selector';
import {
  useAvailableModels,
  useModelAvailability,
  useProviderKeys,
  useProviderModelCatalogs,
  useProviderSettings,
} from '@/hooks/use-provider-keys';
import {
  KEYED_MODEL_PROVIDERS,
  PROVIDER_DEFAULT_API_URLS,
  PROVIDER_KEY_FIELDS,
  isProviderEnabled,
  type ProviderKeyField,
  type ProviderKeyId,
} from '@/lib/local-settings';
import { getModelProvider, isCustomModel, PROVIDERS, type Model, type ModelProvider } from '@/ai/models';
import { cn } from '@/lib/utils';

/**
 * All models grouped by UI provider, in registry order. Custom-endpoint
 * models display under their mapped provider elsewhere, but their settings
 * (enable/disable toggles) live under the Custom provider here.
 */
function groupModelsByProvider(models: Model[]): Map<ModelProvider, Model[]> {
  const grouped = new Map<ModelProvider, Model[]>();
  for (const model of models) {
    const provider = isCustomModel(model.value)
      ? 'custom'
      : model.provider || getModelProvider(model.value, model.label);
    const list = grouped.get(provider);
    if (list) list.push(model);
    else grouped.set(provider, [model]);
  }
  return grouped;
}

function StatusDot({ tone, text }: { tone: 'active' | 'server' | 'off'; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span
        className={cn(
          'size-1.5 rounded-full',
          tone === 'active' && 'bg-emerald-500',
          tone === 'server' && 'bg-sky-500',
          tone === 'off' && 'bg-muted-foreground/40',
        )}
      />
      {text}
    </span>
  );
}

function KeyInput({
  field,
  value,
  onSave,
  onClear,
  serverConfigured,
}: {
  field: ProviderKeyField;
  value: string;
  onSave: (value: string) => void;
  onClear: () => void;
  serverConfigured: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [visible, setVisible] = useState(false);
  const looksWrong = Boolean(draft && field.prefix && !draft.trim().startsWith(field.prefix));

  // Keep draft in sync when the stored key changes elsewhere (e.g. Clear all).
  const [lastSaved, setLastSaved] = useState(value);
  if (value !== lastSaved) {
    setLastSaved(value);
    setDraft(value);
  }

  const commit = () => {
    if (draft.trim() === value) return;
    onSave(draft.trim());
  };

  return (
    <div>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Input
            id={`key-${field.id}`}
            type={visible ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            placeholder={serverConfigured ? 'Using server key — enter to override' : field.placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
            }}
            className={cn('pr-9 font-mono text-xs h-9', looksWrong && 'border-amber-500/60')}
          />
          <button
            type="button"
            aria-label={visible ? 'Hide key' : 'Show key'}
            onClick={() => setVisible((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove ${field.label} key`}
            onClick={() => {
              setDraft('');
              onClear();
            }}
            className="size-9 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
      {looksWrong && (
        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
          Doesn&apos;t look like a typical {field.label} key (expected &quot;{field.prefix}…&quot;). It is saved anyway.
        </p>
      )}
      <p className="mt-1.5 text-[11px] text-muted-foreground/70">
        Stored encrypted on the server, scoped to your account.
      </p>
    </div>
  );
}

function ModelToggleList({
  provider,
  providerModels,
}: {
  provider: ModelProvider;
  providerModels: Model[];
}) {
  const [settings, setSettings] = useProviderSettings();
  const prefs = settings[provider] || {};
  const allValues = providerModels.map((m) => m.value);
  const enabledSet = new Set(prefs.models ?? allValues);

  const toggleModel = (value: string, enabled: boolean) => {
    const next = new Set(enabledSet);
    if (enabled) next.add(value);
    else next.delete(value);
    const nextList = allValues.filter((v) => next.has(v));
    setSettings({
      ...settings,
      [provider]: {
        ...prefs,
        // undefined = all enabled, keeps new models enabled by default
        models: nextList.length === allValues.length ? undefined : nextList,
      },
    });
  };

  const setAll = (enabled: boolean) => {
    setSettings({ ...settings, [provider]: { ...prefs, models: enabled ? undefined : [] } });
  };

  return (
    <div className="mt-3 rounded-lg border border-border/50 divide-y divide-border/40">
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          Models · {enabledSet.size}/{providerModels.length} enabled
        </span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setAll(true)} className="text-[11px] text-primary hover:underline">
            All
          </button>
          <button
            type="button"
            onClick={() => setAll(false)}
            className="text-[11px] text-muted-foreground hover:underline"
          >
            None
          </button>
        </div>
      </div>
      <div className="max-h-64 overflow-y-auto divide-y divide-border/30">
        {providerModels.map((model) => (
          <div key={model.value} className="flex items-center justify-between gap-3 px-3 py-2">
            <div className="min-w-0">
              <Label htmlFor={`model-${model.value}`} className="text-xs font-medium leading-none">
                {model.label}
              </Label>
              <p className="text-[11px] text-muted-foreground/70 truncate mt-0.5">{model.description}</p>
            </div>
            <Switch
              id={`model-${model.value}`}
              className="scale-90"
              checked={enabledSet.has(model.value)}
              onCheckedChange={(checked) => toggleModel(model.value, checked)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Status shown for a provider given its key/gateway state. */
function statusFor(
  configured: boolean,
  hasLocalKey: boolean,
  requiresGateway: boolean,
): { tone: 'active' | 'server' | 'off'; text: string } {
  if (!configured) {
    return { tone: 'off', text: requiresGateway ? 'Server gateway not configured' : 'No API key' };
  }
  if (hasLocalKey) return { tone: 'active', text: 'Using your key' };
  return { tone: 'server', text: requiresGateway ? 'Served by server' : 'Server key' };
}

/** Editable API proxy/base URL, falling back to the provider default when blank. */
function BaseUrlInput({
  value,
  placeholder,
  onSave,
}: {
  value: string;
  placeholder?: string;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [lastSaved, setLastSaved] = useState(value);
  if (value !== lastSaved) {
    setLastSaved(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft.trim() === value) return;
    onSave(draft.trim());
  };
  return (
    <Input
      type="url"
      inputMode="url"
      autoComplete="off"
      spellCheck={false}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
      className="font-mono text-xs h-9"
    />
  );
}

/** A summary card in the overview grid; clicking opens the provider's detail. */
function ProviderCard({
  provider,
  keyField,
  providerModels,
  requiresGateway,
  onSelect,
}: {
  provider: ModelProvider;
  keyField?: ProviderKeyField;
  providerModels: Model[];
  requiresGateway: boolean;
  onSelect: (provider: ModelProvider) => void;
}) {
  const [savedKeys] = useProviderKeys();
  const [settings, setSettings] = useProviderSettings();
  const { isModelProviderConfigured } = useModelAvailability();

  const info = PROVIDERS[provider];
  const keyId = keyField?.id as ProviderKeyId | undefined;
  const hasLocalKey = Boolean(keyId && savedKeys[keyId]);
  const configured = isModelProviderConfigured(provider);
  const prefs = settings[provider];
  const enabled = isProviderEnabled(prefs);
  const active = configured && enabled;
  const enabledModelCount = prefs?.models ? prefs.models.length : providerModels.length;
  const status = statusFor(configured, hasLocalKey, requiresGateway);

  const setEnabled = (next: boolean) => {
    setSettings({ ...settings, [provider]: { ...prefs, enabled: next } });
  };

  return (
    <Card
      className={cn(
        'flex flex-col gap-3 p-3.5 shadow-none border-border/60 transition-colors hover:border-border',
        !active && 'opacity-80',
      )}
    >
      <button type="button" onClick={() => onSelect(provider)} className="flex items-center gap-2.5 text-left min-w-0">
        <div className="flex items-center justify-center size-8 rounded-lg bg-secondary/60 text-foreground/80 shrink-0">
          <ProviderIcon provider={provider} size={16} />
        </div>
        <span className="text-sm font-medium leading-none truncate">{info.name}</span>
      </button>
      <div className="flex items-center justify-between gap-2">
        <StatusDot tone={status.tone} text={status.text} />
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] text-muted-foreground/60">
            {enabledModelCount}/{providerModels.length}
          </span>
          <Switch checked={enabled} onCheckedChange={setEnabled} aria-label={`${info.name} enabled`} />
        </div>
      </div>
    </Card>
  );
}

/** Full provider detail: enable toggle, key, proxy URL, and per-model switches. */
function ProviderDetail({
  provider,
  keyField,
  providerModels,
  requiresGateway,
  onBack,
}: {
  provider: ModelProvider;
  keyField?: ProviderKeyField;
  providerModels: Model[];
  requiresGateway: boolean;
  onBack: () => void;
}) {
  const [savedKeys, setKeys] = useProviderKeys();
  const [settings, setSettings] = useProviderSettings();
  const { isModelProviderConfigured, serverProviders } = useModelAvailability();
  const { data: catalogs, refetchProviderModels } = useProviderModelCatalogs();
  const [isFetchingModels, setIsFetchingModels] = useState(false);

  const info = PROVIDERS[provider];
  const keyId = keyField?.id as ProviderKeyId | undefined;
  const hasLocalKey = Boolean(keyId && savedKeys[keyId]);
  const serverConfigured = Boolean(keyId ? serverProviders?.[keyId] : serverProviders?.gateway);
  const configured = isModelProviderConfigured(provider);
  const prefs = settings[provider];
  const enabled = isProviderEnabled(prefs);
  const status = statusFor(configured, hasLocalKey, requiresGateway);
  const defaultUrl = PROVIDER_DEFAULT_API_URLS[provider];
  const fetchedCount = catalogs[provider]?.length ?? 0;

  const setEnabled = (next: boolean) => {
    setSettings({ ...settings, [provider]: { ...prefs, enabled: next } });
  };
  const setBaseUrl = (url: string) => {
    setSettings({ ...settings, [provider]: { ...prefs, baseUrl: url || undefined } });
  };

  return (
    <div>
      <div className="flex items-center gap-3 pb-4 border-b border-border/50">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to all providers"
          className="md:hidden flex items-center justify-center size-8 -ml-1 rounded-md text-muted-foreground hover:bg-secondary"
        >
          <ChevronLeft className="size-4" />
        </button>
        <div className="flex items-center justify-center size-10 rounded-lg bg-secondary/60 text-foreground/80 shrink-0">
          <ProviderIcon provider={provider} size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-base font-semibold leading-tight">{info.name}</div>
          <div className="mt-1">
            <StatusDot tone={status.tone} text={status.text} />
          </div>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} aria-label={`${info.name} enabled`} />
      </div>

      <div className="pt-4 space-y-5">
        {keyField && keyId && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor={`key-${keyField.id}`} className="text-sm font-medium">
                API Key
              </Label>
              <KeyInput
                field={keyField}
                value={savedKeys[keyId] || ''}
                serverConfigured={serverConfigured}
                onSave={(value) => {
                  setKeys({ ...savedKeys, [keyId]: value });
                  sileo.success({ title: `${info.name} key saved` });
                }}
                onClear={() => {
                  const next = { ...savedKeys };
                  delete next[keyId];
                  setKeys(next);
                  sileo.success({ title: `${info.name} key removed` });
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">API Proxy URL</Label>
              <p className="text-[11px] text-muted-foreground/70">
                Must include http(s):// — leave blank to use the default endpoint.
              </p>
              <BaseUrlInput value={prefs?.baseUrl || ''} placeholder={defaultUrl} onSave={setBaseUrl} />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/50 px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-sm font-medium">Provider models</div>
                <p className="text-[11px] text-muted-foreground/70">
                  Fetch the current model list from {info.name} and store it on the server for your account.
                </p>
                {fetchedCount > 0 && (
                  <p className="mt-1 text-[11px] text-muted-foreground/70">{fetchedCount} fetched models stored.</p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!configured || isFetchingModels}
                onClick={async () => {
                  setIsFetchingModels(true);
                  const result = await refetchProviderModels(provider);
                  setIsFetchingModels(false);
                  if (result.success) {
                    sileo.success({
                      title: `${info.name} models updated`,
                      description: `${result.models?.length ?? 0} models fetched`,
                    });
                    return;
                  }
                  sileo.error({ title: `Failed to fetch ${info.name} models`, description: result.error });
                }}
              >
                {isFetchingModels ? 'Fetching…' : 'Fetch models'}
              </Button>
            </div>
          </div>
        )}
        {requiresGateway && !serverConfigured && (
          <p className="text-[11px] text-muted-foreground">
            These models are served through the server&apos;s AI Gateway. Set{' '}
            <code className="font-mono">AI_GATEWAY_API_KEY</code> in the server environment to enable them.
          </p>
        )}
        <ModelToggleList provider={provider} providerModels={providerModels} />
      </div>
    </div>
  );
}

interface RailEntry {
  provider: ModelProvider;
  requiresGateway: boolean;
}

/** Small uppercase group heading used in the provider rail. */
function RailGroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pt-3 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/60">
      {children}
    </div>
  );
}

/** Left rail: search + providers grouped by Enabled / Disabled. */
function ProviderRail({
  entries,
  selected,
  onSelect,
  search,
  setSearch,
  isActive,
}: {
  entries: RailEntry[];
  selected: ModelProvider | null;
  onSelect: (provider: ModelProvider | null) => void;
  search: string;
  setSearch: (value: string) => void;
  isActive: (provider: ModelProvider) => boolean;
}) {
  const filtered = entries.filter((e) => PROVIDERS[e.provider].name.toLowerCase().includes(search.trim().toLowerCase()));
  const enabled = filtered.filter((e) => isActive(e.provider));
  const disabled = filtered.filter((e) => !isActive(e.provider));

  const Row = ({ entry }: { entry: RailEntry }) => (
    <button
      type="button"
      onClick={() => onSelect(entry.provider)}
      className={cn(
        'flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-md text-left transition-colors',
        selected === entry.provider ? 'bg-secondary text-foreground' : 'hover:bg-secondary/50',
      )}
    >
      <div className="flex items-center justify-center size-5 shrink-0">
        <ProviderIcon provider={entry.provider} size={15} />
      </div>
      <span className="text-sm truncate flex-1">{PROVIDERS[entry.provider].name}</span>
      {isActive(entry.provider) && <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />}
    </button>
  );

  return (
    <div className="w-full md:w-56 md:shrink-0 md:border-r md:border-border/50 md:pr-3">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground/60" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search providers…"
          className="pl-8 h-9 text-sm"
        />
      </div>
      <div className="mt-2 max-h-[60vh] overflow-y-auto md:max-h-none">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={cn(
            'flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-md text-left transition-colors',
            selected === null ? 'bg-secondary text-foreground' : 'hover:bg-secondary/50',
          )}
        >
          <LayoutGrid className="size-4 text-muted-foreground shrink-0" />
          <span className="text-sm">All</span>
        </button>
        {enabled.length > 0 && (
          <>
            <RailGroupLabel>Enabled</RailGroupLabel>
            {enabled.map((entry) => (
              <Row key={entry.provider} entry={entry} />
            ))}
          </>
        )}
        {disabled.length > 0 && (
          <>
            <RailGroupLabel>Disabled</RailGroupLabel>
            {disabled.map((entry) => (
              <Row key={entry.provider} entry={entry} />
            ))}
          </>
        )}
        {filtered.length === 0 && (
          <p className="px-2.5 py-4 text-xs text-muted-foreground">No providers match “{search}”.</p>
        )}
      </div>
    </div>
  );
}

/** Two-pane provider settings: rail of providers + overview/detail pane. */
export function ProvidersSection() {
  const availableModels = useAvailableModels();
  const { isModelProviderConfigured } = useModelAvailability();
  const [settings] = useProviderSettings();
  const [selected, setSelected] = useState<ModelProvider | null>(null);
  const [search, setSearch] = useState('');

  const modelsByProvider = useMemo(() => groupModelsByProvider(availableModels), [availableModels]);

  const keyedProviders = useMemo(
    () =>
      (Object.keys(KEYED_MODEL_PROVIDERS) as ModelProvider[]).filter(
        // Keep Custom visible even before any models were fetched, so the
        // endpoint can be configured in the first place.
        (provider) => modelsByProvider.has(provider) || provider === 'custom',
      ),
    [modelsByProvider],
  );

  const routedProviders = useMemo(
    () => Array.from(modelsByProvider.keys()).filter((provider) => !(provider in KEYED_MODEL_PROVIDERS)),
    [modelsByProvider],
  );

  const entries = useMemo<RailEntry[]>(
    () => [
      ...keyedProviders.map((provider) => ({ provider, requiresGateway: false })),
      ...routedProviders.map((provider) => ({ provider, requiresGateway: true })),
    ],
    [keyedProviders, routedProviders],
  );

  const isActive = (provider: ModelProvider) =>
    isModelProviderConfigured(provider) && isProviderEnabled(settings[provider]);

  const keyFieldOf = (provider: ModelProvider) => {
    const keyId = KEYED_MODEL_PROVIDERS[provider];
    return keyId ? PROVIDER_KEY_FIELDS.find((f) => f.id === keyId) : undefined;
  };
  const requiresGatewayOf = (provider: ModelProvider) => !(provider in KEYED_MODEL_PROVIDERS);

  const enabledEntries = entries.filter((e) => isActive(e.provider));
  const disabledEntries = entries.filter((e) => !isActive(e.provider));

  const renderCards = (list: RailEntry[]) => (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((entry) => (
        <ProviderCard
          key={entry.provider}
          provider={entry.provider}
          keyField={keyFieldOf(entry.provider)}
          providerModels={modelsByProvider.get(entry.provider) || []}
          requiresGateway={entry.requiresGateway}
          onSelect={setSelected}
        />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col md:flex-row gap-4 md:gap-5">
      <ProviderRail
        entries={entries}
        selected={selected}
        onSelect={setSelected}
        search={search}
        setSearch={setSearch}
        isActive={isActive}
      />

      <div className="flex-1 min-w-0">
        {selected ? (
          <ProviderDetail
            provider={selected}
            keyField={keyFieldOf(selected)}
            providerModels={modelsByProvider.get(selected) || []}
            requiresGateway={requiresGatewayOf(selected)}
            onBack={() => setSelected(null)}
          />
        ) : (
          <div className="space-y-6">
            {enabledEntries.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">Enabled</h3>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                    {enabledEntries.length}
                  </span>
                </div>
                {renderCards(enabledEntries)}
              </section>
            )}

            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">Disabled</h3>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                  {disabledEntries.length}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Providers are off by default. Enable one (and add its API key) to make its models available in the
                model picker.
              </p>
              {disabledEntries.length > 0 && renderCards(disabledEntries)}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

/** Simple key rows for search/scraping providers (Exa, Firecrawl, Tavily) and Groq. */
export function SearchKeysSection() {
  const [savedKeys, setKeys] = useProviderKeys();
  const { serverProviders } = useModelAvailability();
  const fields = PROVIDER_KEY_FIELDS.filter((f) => f.kind === 'search' || f.id === 'groq');

  return (
    <Card className="p-4 md:p-5 shadow-none border-border/60">
      <div className="mb-3 space-y-1">
        <h3 className="text-sm font-semibold">Search &amp; infrastructure keys</h3>
        <p className="text-xs text-muted-foreground">
          Used for web search, scraping, and retrieval. Keys are stored encrypted on the server, scoped to your account.
        </p>
      </div>
      <div className="divide-y divide-border/50">
        {fields.map((field) => {
          const hasLocalKey = Boolean(savedKeys[field.id]);
          const serverConfigured = Boolean(serverProviders?.[field.id]);
          return (
            <div key={field.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="sm:w-56 shrink-0">
                <Label htmlFor={`key-${field.id}`} className="text-sm font-medium leading-none">
                  {field.label}
                </Label>
                <div className="mt-1">
                  <StatusDot
                    tone={hasLocalKey ? 'active' : serverConfigured ? 'server' : 'off'}
                    text={hasLocalKey ? 'Using your key' : serverConfigured ? 'Server key' : 'No key'}
                  />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <KeyInput
                  field={field}
                  value={savedKeys[field.id] || ''}
                  serverConfigured={serverConfigured}
                  onSave={(value) => {
                    setKeys({ ...savedKeys, [field.id]: value });
                    sileo.success({ title: `${field.label} key saved` });
                  }}
                  onClear={() => {
                    const next = { ...savedKeys };
                    delete next[field.id];
                    setKeys(next);
                    sileo.success({ title: `${field.label} key removed` });
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
