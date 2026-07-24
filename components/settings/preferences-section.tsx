'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs as KumoTabs } from '@cloudflare/kumo';
import { Textarea } from '@/components/ui/textarea';
import { useSyncedPreferences } from '@/hooks/use-synced-preferences';
import {
  getCustomInstructions,
  saveCustomInstructions,
  deleteCustomInstructionsAction,
} from '@/app/actions';
import { FloppyDiskIcon, TrashIcon } from '@phosphor-icons/react';

import { ChevronDown, GripVertical, Sparkles, AlertCircle, Trash2, Save, X } from 'lucide-react';
import { useState, useEffect, useMemo, useCallback, useRef, type ComponentType } from 'react';
import { sileo } from 'sileo';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import { getSearchGroups } from '@/lib/utils';
import { models, PROVIDERS, getModelProvider, type ModelProvider } from '@/ai/models';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { ThemeSwitcher } from '@/components/theme-switcher';
import Image from 'next/image';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import { Input } from '@/components/ui/input';
import { ModelSelectorDialog } from '@/components/ui/model-selector';

// Icon components for search providers
const ParallelIcon = ({ className }: { className?: string }) => (
  <Image
    src="/parallel-icon.svg"
    alt="Parallel AI"
    width={16}
    height={16}
    className={cn('bg-white rounded-full p-0.5', className)}
  />
);

const ExaIcon = ({ className }: { className?: string }) => (
  <Image src="/exa-color.svg" alt="Exa" width={16} height={16} className={className} />
);

const FirecrawlIcon = ({ className }: { className?: string }) => (
  <span className={cn('text-base sm:text-lg mb-3! pr-1!', className)}>🔥</span>
);

const TavilyIcon = ({ className }: { className?: string }) => (
  <span className={cn('text-base sm:text-lg mb-3! pr-1!', className)}>🔍</span>
);

// Search Provider Options
const searchProviders = [
  {
    value: 'exa',
    label: 'Exa',
    description: 'Enhanced and faster web search with images and advanced filtering',
    icon: ExaIcon,
    default: true,
  },
  {
    value: 'firecrawl',
    label: 'Firecrawl',
    description: 'Web, news, and image search with content scraping capabilities',
    icon: FirecrawlIcon,
    default: false,
  },
  {
    value: 'parallel',
    label: 'Parallel AI',
    description: 'Base and premium web search along with Firecrawl image search support',
    icon: ParallelIcon,
    default: false,
  },
  {
    value: 'tavily',
    label: 'Tavily',
    description: 'Fast and accurate web search optimized for AI applications',
    icon: TavilyIcon,
    default: false,
  },
] as const;

type AutoRouterRoute = {
  name: string;
  description: string;
  model: string;
};

type AutoRouterConfig = {
  routes: AutoRouterRoute[];
};

function getDefaultAutoRouterRoutes(): AutoRouterRoute[] {
  return [
    {
      name: 'general',
      description: 'General questions and conversations',
      model: 'scira-default',
    },
    {
      name: 'research',
      description: 'Academic research, papers, and scientific topics',
      model: 'scira-gemini-3-flash',
    },
    {
      name: 'code_generation',
      description: 'Generating code, scripts, or programming tasks',
      model: 'scira-qwen-coder-next',
    },
    {
      name: 'writing',
      description: 'Creative writing, documentation, and content creation',
      model: 'scira-kimi-k2.5',
    },
    {
      name: 'analysis',
      description: 'Data analysis, reasoning, and problem solving',
      model: 'scira-gpt-5.2',
    },
  ];
}

// Component for Combined Preferences (Search + Custom Instructions)
export function PreferencesSection({
  user,
  isCustomInstructionsEnabled,
  setIsCustomInstructionsEnabledAction,
}: {
  user: any;
  isCustomInstructionsEnabled?: boolean;
  setIsCustomInstructionsEnabledAction?: (value: boolean | ((val: boolean) => boolean)) => void;
}) {
  const [searchProvider, setSearchProvider] = useSyncedPreferences<'exa' | 'parallel' | 'firecrawl' | 'tavily'>(
    'scira-search-provider',
    'exa',
  );

  const [extremeSearchModel, setExtremeSearchModel] = useSyncedPreferences<
    | 'scira-ext-1'
    | 'scira-ext-2'
    | 'scira-ext-3'
    | 'scira-ext-4'
    | 'scira-ext-5'
    | 'scira-ext-6'
    | 'scira-ext-7'
    | 'scira-ext-8'
  >('scira-extreme-search-model', 'scira-ext-1');

  const [locationMetadataEnabled, setLocationMetadataEnabled] = useSyncedPreferences<boolean>(
    'scira-location-metadata-enabled',
    false,
  );
  const [scrollToLatestOnOpen, setScrollToLatestOnOpen] = useSyncedPreferences<boolean>(
    'scira-scroll-to-latest-on-open',
    false,
  );
  const [autoRouterEnabled, setAutoRouterEnabled] = useSyncedPreferences<boolean>('scira-auto-router-enabled', false);
  const [autoRouterConfig, setAutoRouterConfig] = useSyncedPreferences<AutoRouterConfig>('scira-auto-router-config', {
    routes: getDefaultAutoRouterRoutes(),
  });

  const [content, setContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Customize state: visible modes, mode order, and preferred models
  const dynamicGroups = useMemo(() => getSearchGroups(searchProvider), [searchProvider]);
  const [visibleModes, setVisibleModes] = useSyncedPreferences<string[]>('scira-visible-modes', []);
  const [modeOrder, setModeOrder] = useSyncedPreferences<string[]>('scira-group-order', []);
  const [preferredModels, setPreferredModels] = useSyncedPreferences<string[]>('scira-preferred-models', []);

  // Sort groups by user-defined order (empty = default order), hide canvas unless flag is on
  const sortedGroups = useMemo(() => {
    const canvasEnabled = process.env.NEXT_PUBLIC_CANVAS_ENABLED === 'true';
    const filtered = dynamicGroups.filter((g) => g.show && (g.id !== 'canvas' || canvasEnabled));
    if (!modeOrder || modeOrder.length === 0) return filtered;
    const orderMap = new Map(modeOrder.map((id, i) => [id, i]));
    return [...filtered].sort((a, b) => {
      const ai = orderMap.get(a.id) ?? Infinity;
      const bi = orderMap.get(b.id) ?? Infinity;
      return ai - bi;
    });
  }, [dynamicGroups, modeOrder]);

  // Drag-and-drop state for mode reordering
  const dragIndexRef = useRef<number | null>(null);
  const dragOverIndexRef = useRef<number | null>(null);
  const [modelSearch, setModelSearch] = useState('');

  // Group models by provider for the customize UI
  const modelsByProvider = useMemo(() => {
    const groups = new Map<ModelProvider, typeof models>();
    for (const m of models) {
      const provider = m.provider || getModelProvider(m.value, m.label);
      if (!groups.has(provider)) groups.set(provider, []);
      groups.get(provider)!.push(m);
    }
    return groups;
  }, []);

  const filteredModelsByProvider = useMemo(() => {
    if (!modelSearch.trim()) return modelsByProvider;
    const q = modelSearch.toLowerCase();
    const filtered = new Map<ModelProvider, typeof models>();
    for (const [provider, providerModels] of modelsByProvider) {
      const matching = providerModels.filter(
        (m) =>
          m.label.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.value.toLowerCase().includes(q),
      );
      if (matching.length > 0) filtered.set(provider, matching);
    }
    return filtered;
  }, [modelsByProvider, modelSearch]);

  const enabled = isCustomInstructionsEnabled ?? true;
  const setEnabled = setIsCustomInstructionsEnabledAction ?? (() => {});

  const handleSearchProviderChange = (newProvider: 'exa' | 'parallel' | 'firecrawl' | 'tavily') => {
    setSearchProvider(newProvider);
    sileo.success({
      title: `Search provider changed to ${
        newProvider === 'exa'
          ? 'Exa'
          : newProvider === 'parallel'
            ? 'Parallel AI'
            : newProvider === 'tavily'
              ? 'Tavily'
              : 'Firecrawl'
      }`,
      description: 'This will be used for all future searches',
      icon: <Search className="h-4 w-4" />,
    });
  };

  const extremeSearchModels = [
    { value: 'scira-ext-1' as const, label: 'Grok 4.1 Fast Reasoning' },
    { value: 'scira-ext-2' as const, label: 'GPT-5.4' },
    { value: 'scira-ext-4' as const, label: 'GLM 4.7 Flash' },
    { value: 'scira-ext-5' as const, label: 'Kimi K2.5' },
    { value: 'scira-ext-6' as const, label: 'Gemini 3.1 Pro' },
    { value: 'scira-ext-7' as const, label: 'Qwen 3.5 Flash' },
    { value: 'scira-ext-8' as const, label: 'Grok 4.20 Experimental Beta' },
  ];

  const handleExtremeSearchModelChange = (
    newModel:
      | 'scira-ext-1'
      | 'scira-ext-2'
      | 'scira-ext-4'
      | 'scira-ext-5'
      | 'scira-ext-6'
      | 'scira-ext-7'
      | 'scira-ext-8',
  ) => {
    if (!hasPaidAccess) return;
    setExtremeSearchModel(newModel);
    const label = extremeSearchModels.find((m) => m.value === newModel)?.label ?? newModel;
    sileo.success({
      title: `Research Agent model changed to ${label}`,
      description: 'This will be used for research agent mode',
      icon: <Sparkles className="h-4 w-4" />,
    });
  };

  // Custom Instructions queries and handlers
  const {
    data: customInstructions,
    isLoading: customInstructionsLoading,
    refetch,
  } = useQuery({
    queryKey: ['customInstructions', user?.id],
    queryFn: () => getCustomInstructions(user),
    enabled: !!user,
  });

  useEffect(() => {
    if (customInstructions?.content) {
      setContent(customInstructions.content);
    }
  }, [customInstructions]);

  const handleSave = async () => {
    if (!content.trim()) {
      sileo.error({
        title: 'Please enter some instructions',
        description: 'Custom instructions cannot be empty',
        icon: <AlertCircle className="h-4 w-4" />,
      });
      return;
    }

    setIsSaving(true);
    try {
      const result = await saveCustomInstructions(content);
      if (result.success) {
        sileo.success({
          title: 'Custom instructions saved successfully',
          description: 'Your preferences have been updated',
          icon: <Save className="h-4 w-4" />,
        });
        refetch();
      } else {
        sileo.error({
          title: result.error || 'Failed to save instructions',
          description: 'Please try again',
          icon: <X className="h-4 w-4" />,
        });
      }
    } catch (error) {
      sileo.error({
        title: 'Failed to save instructions',
        description: 'Please try again',
        icon: <X className="h-4 w-4" />,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsSaving(true);
    try {
      const result = await deleteCustomInstructionsAction();
      if (result.success) {
        sileo.success({
          title: 'Custom instructions deleted successfully',
          description: 'Your custom instructions have been removed',
          icon: <Trash2 className="h-4 w-4" />,
        });
        setContent('');
        refetch();
      } else {
        sileo.error({
          title: result.error || 'Failed to delete instructions',
          description: 'Please try again',
          icon: <X className="h-4 w-4" />,
        });
      }
    } catch (error) {
      sileo.error({
        title: 'Failed to delete instructions',
        description: 'Please try again',
        icon: <X className="h-4 w-4" />,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const [preferencesTab, setPreferencesTab] = useState<'general' | 'customize'>('general');
  const isMaxUser = Boolean(user?.isMaxUser);
  const hasPaidAccess = Boolean(user?.isProUser || user?.isMaxUser);

  const updateAutoRouterRoute = useCallback(
    (index: number, update: Partial<AutoRouterRoute>) => {
      setAutoRouterConfig((current: AutoRouterConfig) => {
        const nextRoutes = [...(current?.routes || [])];
        nextRoutes[index] = {
          ...(nextRoutes[index] || { name: '', description: '', model: 'scira-default' }),
          ...update,
        };
        return { routes: nextRoutes };
      });
    },
    [setAutoRouterConfig],
  );

  const addAutoRouterRoute = useCallback(() => {
    setAutoRouterConfig((current: AutoRouterConfig) => ({
      routes: [...(current?.routes || []), { name: '', description: '', model: 'scira-default' }],
    }));
  }, [setAutoRouterConfig]);

  const removeAutoRouterRoute = useCallback(
    (index: number) => {
      setAutoRouterConfig((current: AutoRouterConfig) => ({
        routes: (current?.routes || []).filter((_: AutoRouterRoute, routeIndex: number) => routeIndex !== index),
      }));
    },
    [setAutoRouterConfig],
  );

  return (
    <div>
      <div>
        <KumoTabs
          variant="segmented"
          value={preferencesTab}
          onValueChange={(v) => setPreferencesTab(v as 'general' | 'customize')}
          className="w-full [--color-kumo-tint:var(--accent)] [--color-kumo-base:var(--background)] [--color-kumo-recessed:var(--muted)] [--color-kumo-surface:var(--card)] [--text-color-kumo-default:var(--foreground)] [--text-color-kumo-strong:var(--muted-foreground)] [--text-color-kumo-subtle:var(--muted-foreground)] [--color-kumo-ring:var(--border)]"
          listClassName="w-full [&>button]:flex-1 [&>button]:justify-center"
          tabs={[
            { value: 'general', label: 'General' },
            { value: 'customize', label: 'Customize' },
          ]}
        />

        {/* ── General tab ── */}
        {preferencesTab === 'general' && (
          <div className="mt-4">
            <div className="rounded-xl border border-border/60 divide-y divide-border/40 px-4">
              {/* Theme */}
              <div className="flex items-center justify-between py-3.5 gap-6">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Theme</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Choose a theme for the app</p>
                </div>
                <ThemeSwitcher />
              </div>

              {/* Custom Instructions toggle */}
              <div className="flex items-center justify-between py-3.5 gap-6">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Custom Instructions</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Personalise how the AI responds to you</p>
                </div>
                <Switch id="enable-instructions" checked={enabled} onCheckedChange={setEnabled} />
              </div>

              {/* Custom Instructions editor - inline expand */}
              {enabled && (
                <div className="py-3.5 space-y-2.5">
                  {customInstructionsLoading ? (
                    <Skeleton className="h-20 w-full rounded-lg" />
                  ) : (
                    <Textarea
                      id="instructions"
                      placeholder="e.g. 'Always provide code examples' or 'Keep responses concise and practical'"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      className="min-h-[80px] resize-y text-sm rounded-lg border-border/60"
                      style={{ maxHeight: '25dvh' }}
                      onFocus={(e) => {
                        try {
                          e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                        } catch {}
                      }}
                      disabled={isSaving}
                    />
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      onClick={handleSave}
                      disabled={isSaving || !content.trim() || customInstructionsLoading}
                      size="sm"
                      className="h-7 text-xs rounded-lg px-3"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
                          Saving
                        </>
                      ) : (
                        <>
                          <FloppyDiskIcon className="w-3 h-3 mr-1.5" />
                          Save
                        </>
                      )}
                    </Button>
                    {customInstructions && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleDelete}
                        disabled={isSaving || customInstructionsLoading}
                        size="sm"
                        className="h-7 px-2 rounded-lg"
                      >
                        <TrashIcon className="w-3 h-3" />
                      </Button>
                    )}
                    {customInstructions && !customInstructionsLoading && (
                      <span className="text-[11px] text-muted-foreground/50 ml-auto">
                        Updated {new Date(customInstructions.updatedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Location Metadata toggle */}
              <div className="flex items-center justify-between py-3.5 gap-6">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Location Metadata</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Include approximate location for location-aware answers
                  </p>
                </div>
                <Switch
                  id="location-metadata"
                  checked={locationMetadataEnabled}
                  onCheckedChange={setLocationMetadataEnabled}
                />
              </div>

              <div className="flex items-center justify-between py-3.5 gap-6">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Scroll to Latest Turn</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Jump to the newest messages when opening existing chats
                  </p>
                </div>
                <Switch
                  id="scroll-to-latest-on-open"
                  checked={scrollToLatestOnOpen}
                  onCheckedChange={setScrollToLatestOnOpen}
                />
              </div>

              {/* Search Provider */}
              <div className="flex items-center justify-between py-3.5 gap-6">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Search Provider</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Engine used for web searches</p>
                </div>
                <Select value={searchProvider} onValueChange={(v) => handleSearchProviderChange(v as any)}>
                  <SelectTrigger className="w-[140px] h-8 text-xs rounded-lg shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {searchProviders.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        <div className="flex items-center gap-2">
                          <p.icon className="size-3.5 shrink-0" />
                          <span>{p.label}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Extreme Search Model (Pro only) */}
              <div className="flex items-center justify-between py-3.5 gap-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">Research Agent Model</p>
                    {!hasPaidAccess && (
                      <span className="font-pixel text-xs text-muted-foreground/50 uppercase tracking-wider">Pro</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">Choose which AI model powers extreme agent</p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild disabled={!hasPaidAccess}>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-[240px] h-8 text-xs rounded-lg shrink-0 justify-between font-normal"
                      disabled={!hasPaidAccess}
                    >
                      {extremeSearchModels.find((m) => m.value === (hasPaidAccess ? extremeSearchModel : 'scira-ext-1'))
                        ?.label ?? 'Grok 4.1 Fast Reasoning'}
                      <ChevronDown className="size-3.5 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[280px]">
                    <DropdownMenuRadioGroup
                      value={extremeSearchModel}
                      onValueChange={(v) => handleExtremeSearchModelChange(v as any)}
                    >
                      {extremeSearchModels.map((m) => (
                        <DropdownMenuRadioItem key={m.value} value={m.value} className="text-xs">
                          {m.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Auto Router toggle (Pro only) */}
              <div className="flex items-center justify-between py-3.5 gap-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">Auto Model Router</p>
                    {!hasPaidAccess && (
                      <span className="font-pixel text-xs text-muted-foreground/50 uppercase tracking-wider">Pro</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Route queries to the best model based on intent
                  </p>
                </div>
                <Switch
                  id="auto-router-enabled"
                  checked={hasPaidAccess ? autoRouterEnabled : false}
                  onCheckedChange={(value) => {
                    if (!hasPaidAccess) return;
                    setAutoRouterEnabled(value);
                  }}
                  disabled={!hasPaidAccess}
                />
              </div>

              {/* Auto Router routes - inline expand (paid + enabled only) */}
              {hasPaidAccess && autoRouterEnabled && (
                <div className="py-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground font-medium">Routes</p>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[11px] px-2 rounded-md"
                        onClick={() => setAutoRouterConfig({ routes: getDefaultAutoRouterRoutes() })}
                      >
                        Reset
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 text-[11px] px-2 rounded-md"
                        onClick={addAutoRouterRoute}
                      >
                        + Add
                      </Button>
                    </div>
                  </div>
                  {(autoRouterConfig?.routes || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground/60 py-2">No routes configured.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(autoRouterConfig?.routes || []).map((route: AutoRouterRoute, index: number) => (
                        <div key={index} className="rounded-lg border border-border/50 p-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] text-muted-foreground/50">Route {index + 1}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-5 w-5 text-muted-foreground hover:text-destructive"
                              onClick={() => removeAutoRouterRoute(index)}
                            >
                              <TrashIcon className="h-3 w-3" />
                            </Button>
                          </div>
                          <div className="grid grid-cols-2 gap-2 mb-2">
                            <Input
                              value={route.name}
                              onChange={(e) => updateAutoRouterRoute(index, { name: e.target.value })}
                              placeholder="Name"
                              className="h-7 text-xs rounded-md"
                            />
                            <ModelSelectorDialog
                              selectedModel={route.model}
                              onModelSelect={(v) => updateAutoRouterRoute(index, { model: v })}
                              user={user}
                              isProUser={hasPaidAccess}
                              isMaxUser={isMaxUser}
                              excludeModels={['scira-auto']}
                              className="w-full h-7"
                              compact
                            />
                          </div>
                          <Textarea
                            value={route.description}
                            onChange={(e) => updateAutoRouterRoute(index, { description: e.target.value })}
                            placeholder="Intent description"
                            className="min-h-[40px] text-xs resize-none rounded-md"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Customize tab ── */}
        {preferencesTab === 'customize' && (
          <div className="mt-4 space-y-5">
            {/* Search Modes - toggle visibility & reorder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-medium">Search Modes</p>
                  <p className="text-[11px] text-muted-foreground/50">
                    Drag to reorder, toggle visibility. All shown when none selected.
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {modeOrder.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2 rounded-md"
                      onClick={() => setModeOrder([])}
                    >
                      Reset order
                    </Button>
                  )}
                  {visibleModes.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2 rounded-md"
                      onClick={() => setVisibleModes([])}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-border/60 divide-y divide-border/40 max-h-[300px] overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-muted-foreground/20">
                {sortedGroups.map((group, index) => {
                  const isVisible = visibleModes.length === 0 || visibleModes.includes(group.id);
                  const GroupIcon = group.icon as unknown as ComponentType<{
                    width?: number;
                    height?: number;
                    className?: string;
                  }>;
                  const isComponentIcon = typeof group.icon === 'function';
                  return (
                    <div
                      key={group.id}
                      draggable
                      onDragStart={() => {
                        dragIndexRef.current = index;
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        dragOverIndexRef.current = index;
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const fromIndex = dragIndexRef.current;
                        const toIndex = dragOverIndexRef.current;
                        if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
                        const reordered = [...sortedGroups.map((g) => g.id)];
                        const [moved] = reordered.splice(fromIndex, 1);
                        reordered.splice(toIndex, 0, moved);
                        setModeOrder(reordered);
                        dragIndexRef.current = null;
                        dragOverIndexRef.current = null;
                      }}
                      onDragEnd={() => {
                        dragIndexRef.current = null;
                        dragOverIndexRef.current = null;
                      }}
                      className="flex items-center justify-between py-2.5 px-3 gap-3 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GripVertical size={14} className="shrink-0 text-muted-foreground/40" />
                        {isComponentIcon ? (
                          <GroupIcon width={14} height={14} className="shrink-0 text-muted-foreground" />
                        ) : (
                          <HugeiconsIcon
                            icon={group.icon as any}
                            size={14}
                            color="currentColor"
                            className="shrink-0 text-muted-foreground"
                          />
                        )}
                        <span className="text-xs font-medium truncate">{group.name}</span>
                        {'requirePro' in group && group.requirePro && (
                          <span className="font-pixel text-[11px] text-muted-foreground/50 uppercase tracking-wider shrink-0">
                            Pro
                          </span>
                        )}
                      </div>
                      <Switch
                        checked={isVisible}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            if (visibleModes.length === 0) {
                              setVisibleModes(dynamicGroups.map((g) => g.id));
                            } else {
                              setVisibleModes([...visibleModes, group.id]);
                            }
                          } else {
                            if (visibleModes.length === 0) {
                              setVisibleModes(dynamicGroups.filter((g) => g.id !== group.id).map((g) => g.id));
                            } else {
                              const next = visibleModes.filter((id) => id !== group.id);
                              setVisibleModes(next.length === 0 ? [] : next);
                            }
                          }
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Models - select preferred */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-medium">Preferred Models</p>
                  <p className="text-[11px] text-muted-foreground/50">
                    Select models to show in the picker. All shown when none selected.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {preferredModels.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2 rounded-md"
                      onClick={() => setPreferredModels([])}
                    >
                      Clear ({preferredModels.length})
                    </Button>
                  )}
                </div>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/50" />
                <Input
                  placeholder="Search models..."
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  className="h-8 text-xs rounded-lg pl-8"
                />
              </div>

              {/* Scrollable model list grouped by provider */}
              <div className="rounded-xl border border-border/60 max-h-[400px] overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-muted-foreground/20">
                {Array.from(filteredModelsByProvider.entries()).map(([provider, providerModels]) => (
                  <div key={provider}>
                    {/* Provider header */}
                    <div className="sticky top-0 bg-background/95 backdrop-blur px-4 py-2 border-b border-border/30">
                      <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                        {PROVIDERS[provider]?.name || provider}
                        <span className="text-muted-foreground/40 ml-1.5 font-normal normal-case tracking-normal">
                          {providerModels.filter((m) => preferredModels.includes(m.value)).length > 0 &&
                            `${providerModels.filter((m) => preferredModels.includes(m.value)).length} selected`}
                        </span>
                      </p>
                    </div>
                    {/* Model rows */}
                    <div className="divide-y divide-border/30">
                      {providerModels.map((m) => {
                        const isSelected = preferredModels.includes(m.value);
                        return (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => {
                              if (isSelected) {
                                const next = preferredModels.filter((id) => id !== m.value);
                                setPreferredModels(next);
                              } else {
                                setPreferredModels([...preferredModels, m.value]);
                              }
                            }}
                            className={cn(
                              'w-full flex items-center justify-between py-2 px-4 gap-4 text-left transition-colors',
                              'hover:bg-accent/40',
                              isSelected && 'bg-primary/5',
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium truncate">{m.label}</span>
                                {m.pro && (
                                  <span className="font-pixel text-[11px] text-muted-foreground/50 uppercase tracking-wider shrink-0">
                                    Pro
                                  </span>
                                )}
                                {m.isNew && (
                                  <span className="text-[7px] bg-primary/10 text-primary px-1 py-0.5 rounded font-medium shrink-0">
                                    New
                                  </span>
                                )}
                              </div>
                            </div>
                            <div
                              className={cn(
                                'h-4 w-4 rounded border shrink-0 flex items-center justify-center transition-colors',
                                isSelected ? 'bg-primary border-primary text-primary-foreground' : 'border-border/60',
                              )}
                            >
                              {isSelected && (
                                <svg
                                  className="h-3 w-3"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth={3}
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {filteredModelsByProvider.size === 0 && (
                  <div className="py-8 text-center">
                    <p className="text-xs text-muted-foreground">No models match your search.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
