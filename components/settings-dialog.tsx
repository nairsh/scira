'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs as KumoTabs } from '@cloudflare/kumo';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useSyncedPreferences } from '@/hooks/use-synced-preferences';
import {
  getUserMessageCount,
  getSubDetails,
  getExtremeSearchUsageCount,
  getAgentModeUsageCountAction,
  getAnthropicUsageCountAction,
  getGoogleUsageCountAction,
  getHistoricalUsage,
  getCustomInstructions,
  saveCustomInstructions,
  deleteCustomInstructionsAction,
  createConnectorAction,
  listUserConnectorsAction,
  deleteConnectorAction,
  manualSyncConnectorAction,
  getConnectorSyncStatusAction,
} from '@/app/actions';
import { AGENT_MODE_MONTHLY_LIMIT, SEARCH_LIMITS } from '@/lib/constants';
import { authClient, betterauthClient } from '@/lib/auth-client';
import { all } from 'better-all';
import { getBetterAllOptions } from '@/lib/better-all';
import {
  MagnifyingGlassIcon,
  LightningIcon,
  CalendarIcon,
  TrashIcon,
  FloppyDiskIcon,
  ArrowClockwiseIcon,
  RobotIcon,
} from '@phosphor-icons/react';

import {
  ChevronDown,
  ExternalLink,
  GripVertical,
  Sparkles,
  Check,
  X,
  AlertCircle,
  Settings,
  Trash2,
  Save,
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo, useCallback, useRef, type ComponentType } from 'react';
import { allSettled as betterAllSettled } from 'better-all';
import { sileo } from 'sileo';
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { getAllMemories, deleteMemory, MemoryItem } from '@/lib/memory-actions';
import { Loader2, Search, Zap, Pencil, Plus, MoreHorizontal, Link2Off } from 'lucide-react';
import { getSearchGroups, type SearchGroupId } from '@/lib/utils';
import { models, PROVIDERS, getModelProvider, type ModelProvider } from '@/ai/models';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { useIsProUser } from '@/contexts/user-context';
import { SciraLogo } from './logos/scira-logo';
import { ThemeSwitcher } from './theme-switcher';
import Image from 'next/image';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import {
  Crown02Icon,
  UserAccountIcon,
  Analytics01Icon,
  Settings02Icon,
  Brain02Icon,
  GlobalSearchIcon,
  ConnectIcon,
  InformationCircleIcon,
  Rocket01Icon,
  Attachment01Icon,
} from '@hugeicons/core-free-icons';
import { CONNECTOR_CONFIGS, CONNECTOR_ICONS, type ConnectorProvider } from '@/lib/connectors';
// Custom visx-based chart components
import { AreaChart as CustomAreaChart } from '@/components/charts/area-chart';
import { Area as CustomArea } from '@/components/charts/area';
import { Grid } from '@/components/charts/grid';
import { ChartTooltip as CustomChartTooltip } from '@/components/charts/tooltip';
import type { TooltipRow } from '@/components/charts/tooltip/tooltip-content';
import { Input } from '@/components/ui/input';
import { ModelSelectorDialog } from '@/components/ui/model-selector';

// Re-export extracted sections for backwards compatibility
export { UsageSection } from '@/components/settings/usage-section';
export { UploadsSection } from '@/components/settings/uploads-section';
export { McpSection } from '@/components/settings/mcp-section';
export { ConnectorsSection } from '@/components/settings/connectors-section';

// Import them for use within SettingsDialog
import { UsageSection } from '@/components/settings/usage-section';
import { UploadsSection } from '@/components/settings/uploads-section';
import { McpSection } from '@/components/settings/mcp-section';
import { ConnectorsSection } from '@/components/settings/connectors-section';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: any;
  subscriptionData?: any;
  isProUser?: boolean;
  isProStatusLoading?: boolean;
  isCustomInstructionsEnabled?: boolean;
  setIsCustomInstructionsEnabledAction?: (value: boolean | ((val: boolean) => boolean)) => void;
  initialTab?: string;
}

// Component for Profile Information
export function ProfileSection({ user, subscriptionData, isProUser, isProStatusLoading }: any) {
  const { isProUser: fastProStatus, isLoading: fastProLoading } = useIsProUser();
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Use comprehensive Pro status from user data (includes both Polar + DodoPayments)
  const isProUserActive: boolean = user?.isProUser || fastProStatus || false;
  const showProLoading: boolean = Boolean(fastProLoading || isProStatusLoading);

  return (
    <div className="space-y-5">
      {/* Profile Header */}
      <div className={cn('flex items-center gap-4', isMobile ? 'pb-2' : 'pb-3')}>
        <Avatar
          className={cn(
            'ring-2 ring-border/50 ring-offset-2 ring-offset-background',
            isMobile ? 'h-16 w-16' : 'h-20 w-20',
          )}
        >
          <AvatarImage src={user?.image || ''} />
          <AvatarFallback className={isMobile ? 'text-base' : 'text-lg'}>
            {user?.name
              ? user.name
                  .split(' ')
                  .map((n: string) => n[0])
                  .join('')
                  .toUpperCase()
              : 'U'}
          </AvatarFallback>
        </Avatar>
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className={cn('font-semibold truncate', isMobile ? 'text-base' : 'text-lg')}>{user?.name}</h3>
            {showProLoading ? (
              <Skeleton className="h-5 w-12" />
            ) : (
              isProUserActive && (
                <span
                  className={cn(
                    'font-baumans! px-2 pt-0.5 pb-1.5 inline-flex leading-4 items-center rounded-lg shadow-sm border-transparent ring-1 ring-ring/35 ring-offset-1 ring-offset-background text-xs shrink-0',
                    'bg-linear-to-br from-secondary/25 via-primary/20 to-accent/25 text-foreground',
                    'dark:bg-linear-to-br dark:from-primary dark:via-secondary dark:to-primary dark:text-foreground',
                  )}
                >
                  {user?.isMaxUser ? 'max' : 'pro'}
                </span>
              )
            )}
          </div>
          <p className={cn('text-muted-foreground break-all', isMobile ? 'text-xs' : 'text-sm')}>{user?.email}</p>
        </div>
      </div>

      {/* Account Details */}
      <div className={isMobile ? 'space-y-2.5' : 'space-y-3'}>
        <div className="flex items-center gap-2 mb-2">
          <span className="font-pixel-grid text-xs text-muted-foreground/50">01</span>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Account Details</h4>
        </div>
        <div
          className={cn(
            'rounded-lg border border-border/60',
            isMobile ? 'divide-y divide-border/40' : 'divide-y divide-border/40',
          )}
        >
          <div className={cn(isMobile ? 'p-3' : 'p-4')}>
            <Label className="font-pixel text-xs text-muted-foreground/50 uppercase tracking-[0.12em]">Full Name</Label>
            <p className="text-sm font-medium mt-1">{user?.name || 'Not provided'}</p>
          </div>
          <div className={cn(isMobile ? 'p-3' : 'p-4')}>
            <Label className="font-pixel text-xs text-muted-foreground/50 uppercase tracking-[0.12em]">
              Email Address
            </Label>
            <p className="text-sm font-medium mt-1 break-all">{user?.email || 'Not provided'}</p>
          </div>
        </div>

        <div className={cn('rounded-lg bg-muted/30 border border-border/40', isMobile ? 'p-2.5' : 'p-3')}>
          <p className={cn('text-muted-foreground', isMobile ? 'text-[11px]' : 'text-xs')}>
            Profile information is managed through your authentication provider. Contact support to update your details.
          </p>
        </div>
      </div>
    </div>
  );
}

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

export function SubscriptionSection({ subscriptionData, isProUser, user }: any) {
  const [isManagingSubscription, setIsManagingSubscription] = useState(false);
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Use data from user object (already cached)
  const dodoProStatus = user?.dodoProStatus || null;

  // Fetch Polar orders using React Query
  const { data: polarOrders, isLoading: polarOrdersLoading } = useQuery({
    queryKey: ['polarOrders', user?.id],
    queryFn: async () => {
      try {
        const ordersResponse = await authClient.customer.orders.list({
          fetchOptions: {
            query: {
              page: 1,
              limit: 10,
            },
          },
        });
        return ordersResponse.data;
      } catch (error) {
        console.log('Failed to fetch Polar orders:', error);
        return null;
      }
    },
    enabled: !!user?.id,
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });

  // Fetch Dodo subscriptions using React Query
  const { data: dodoSubscriptions, isLoading: dodoSubscriptionsLoading } = useQuery({
    queryKey: ['dodoSubscriptions', user?.id],
    queryFn: async () => {
      try {
        const { data, error } = await betterauthClient.dodopayments.customer.subscriptions.list();
        if (error) {
          console.log('Failed to fetch Dodo subscriptions:', error);
          return null;
        }
        console.log('Dodo subscriptions response:', data);
        return data;
      } catch (error) {
        console.log('Failed to fetch Dodo subscriptions:', error);
        return null;
      }
    },
    enabled: !!user?.id,
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });

  // Get the most recent active dodo subscription for pricing info
  const activeDodoSub =
    user?.subscriptionHistory?.find((sub: any) => sub.status === 'active') || user?.subscriptionHistory?.[0];

  // Normalize dodo subscriptions: prefer live API data, fall back to DB subscription history
  const dodoApiList: any[] = dodoSubscriptions
    ? Array.isArray(dodoSubscriptions)
      ? dodoSubscriptions
      : dodoSubscriptions.items || []
    : [];
  const dodoList: any[] =
    dodoApiList.length > 0
      ? dodoApiList
      : (user?.subscriptionHistory || []).map((sub: any) => ({
          id: sub.id,
          created_at: sub.createdAt,
          currency: sub.currency,
          recurring_pre_tax_amount: sub.amount,
          status: sub.status,
        }));
  const polarList: any[] = getPolarOrders(polarOrders);
  const polarFallback = getPolarFallbackOrders(user);
  const polarHistory = polarList.length > 0 ? polarList : polarFallback;
  const hasAnyBillingHistory = dodoList.length > 0 || polarHistory.length > 0;

  // Format currency amount from smallest unit (cents/paise) to display string
  const formatSubAmount = (amount: number, currency: string) => {
    const code = currency?.toUpperCase() || 'USD';
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(amount / 100);
    } catch {
      return `${(amount / 100).toFixed(2)} ${code}`;
    }
  };

  function getPolarOrders(orders: any): any[] {
    if (!orders) return [];
    if (Array.isArray(orders)) return orders;
    if (Array.isArray(orders.items)) return orders.items;
    if (Array.isArray(orders.result?.items)) return orders.result.items;
    if (Array.isArray(orders.data?.items)) return orders.data.items;
    return [];
  }

  function getPolarFallbackOrders(currentUser: any): any[] {
    const subscription = currentUser?.polarSubscription;
    if (!subscription) return [];
    const createdAt =
      subscription.currentPeriodStart ||
      subscription.createdAt ||
      subscription.current_period_start ||
      subscription.created_at ||
      null;
    return [
      {
        id: subscription.id || `polar-sub-${currentUser?.id || 'current'}`,
        createdAt,
        totalAmount: subscription.amount,
        currency: subscription.currency,
        status: subscription.status,
        product: {
          name: 'Scira Pro',
        },
      },
    ];
  }

  function getPolarOrderDate(order: any): Date | null {
    const value = order?.createdAt ?? order?.created_at ?? order?.created;
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function getPolarOrderAmount(order: any): number | null {
    const value = order?.totalAmount ?? order?.total_amount ?? order?.amount_total ?? order?.amount ?? order?.total;
    return typeof value === 'number' ? value : null;
  }

  function getPolarOrderCurrency(order: any): string {
    return (order?.currency ?? order?.currency_code ?? order?.currencyCode ?? 'USD').toString();
  }

  function getPolarOrderTitle(order: any): string {
    return order?.product?.name ?? order?.product?.title ?? order?.product_name ?? order?.name ?? 'Subscription';
  }

  function getPolarOrderStatus(order: any): string {
    return (order?.status ?? order?.payment_status ?? 'recurring').toString().replace(/_/g, ' ');
  }

  const handleManageSubscription = async () => {
    // Determine the subscription source
    const getProAccessSource = () => {
      if (hasActiveSubscription) return 'polar';
      if (hasDodoProStatus) return 'dodo';
      return null;
    };

    const proSource = getProAccessSource();

    console.log('proSource', proSource);

    try {
      setIsManagingSubscription(true);

      console.log('Settings Dialog - Provider source:', proSource);
      console.log('User dodoProStatus:', user?.dodoProStatus);
      console.log('User full object keys:', Object.keys(user || {}));

      if (proSource === 'dodo') {
        // Use DodoPayments portal for DodoPayments users
        console.log('Opening DodoPayments portal');
        console.log('User object for DodoPayments:', {
          id: user?.id,
          email: user?.email,
          dodoProStatus: user?.dodoProStatus,
          isProUser: user?.isProUser,
        });
        await betterauthClient.dodopayments.customer.portal();
      } else {
        // Use Polar portal for Polar subscribers
        console.log('Opening Polar portal');
        await authClient.customer.portal({});
      }
    } catch (error) {
      console.error('Subscription management error:', error);

      if (proSource === 'dodo') {
        sileo.error({
          title: 'Unable to access DodoPayments portal',
          description: 'Please contact support at zaid@scira.ai',
          icon: <AlertCircle className="h-4 w-4" />,
        });
      } else {
        sileo.error({
          title: 'Failed to open subscription management',
          description: 'Please try again',
          icon: <X className="h-4 w-4" />,
        });
      }
    } finally {
      setIsManagingSubscription(false);
    }
  };

  // Check for active status from either source
  const hasActiveSubscription =
    subscriptionData?.hasSubscription && subscriptionData?.subscription?.status === 'active';
  const hasDodoProStatus = dodoProStatus?.isProUser || (user?.proSource === 'dodo' && user?.isProUser);
  const isProUserActive = hasActiveSubscription || hasDodoProStatus;
  const subscription = subscriptionData?.subscription;

  // Check if DodoPayments Pro is expiring soon (within 7 days)
  const getDaysUntilExpiration = () => {
    if (!dodoProStatus?.expiresAt) return null;
    const now = new Date();
    const expiresAt = new Date(dodoProStatus.expiresAt);
    const diffTime = expiresAt.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const daysUntilExpiration = getDaysUntilExpiration();
  const isExpiringSoon = daysUntilExpiration !== null && daysUntilExpiration <= 7 && daysUntilExpiration > 0;

  return (
    <div className={isMobile ? 'space-y-3' : 'space-y-4'}>
      {isProUserActive ? (
        <div className={isMobile ? 'space-y-2' : 'space-y-3'}>
          <div className={cn('bg-primary text-primary-foreground rounded-xl', isMobile ? 'p-4' : 'p-5')}>
            <div className={cn('flex items-start justify-between', isMobile ? 'mb-3' : 'mb-4')}>
              <div className="flex items-center gap-2.5">
                <div className={cn('bg-primary-foreground/15 rounded-lg', isMobile ? 'p-1.5' : 'p-2')}>
                  <HugeiconsIcon icon={Crown02Icon} size={isMobile ? 16 : 18} color="currentColor" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className={cn('font-semibold', isMobile ? 'text-sm' : 'text-base')}>
                    Scira{' '}
                    <span className="font-pixel text-xs uppercase tracking-wider">
                      {user?.isMaxUser ? 'Max' : 'Pro'}
                    </span>
                  </h3>
                  <p className={cn('opacity-80', isMobile ? 'text-[10px]' : 'text-xs')}>
                    {hasActiveSubscription
                      ? subscription?.status === 'active'
                        ? 'Active subscription'
                        : subscription?.status || 'Unknown'
                      : 'Active membership'}
                  </p>
                </div>
              </div>
              <span className="font-pixel text-[11px] bg-primary-foreground/15 text-primary-foreground px-2 py-1 rounded-md uppercase tracking-wider">
                Active
              </span>
            </div>
            <div className={cn('opacity-90 mb-4', isMobile ? 'text-[11px]' : 'text-xs')}>
              <p className="mb-1.5">Unlimited access to all premium features</p>
              {hasActiveSubscription && subscription && (
                <div className="flex gap-4 text-[10px] opacity-75">
                  <span>
                    ${(subscription.amount / 100).toFixed(2)}/{subscription.recurringInterval}
                  </span>
                  <span>Next billing: {new Date(subscription.currentPeriodEnd).toLocaleDateString()}</span>
                </div>
              )}
              {hasDodoProStatus && !hasActiveSubscription && (
                <div className="space-y-1">
                  <div className="flex gap-4 text-[10px] opacity-75">
                    <span>
                      {activeDodoSub
                        ? `${formatSubAmount(activeDodoSub.amount, activeDodoSub.currency)}/${activeDodoSub.interval?.toLowerCase() || 'month'}`
                        : 'Pro subscription'}{' '}
                      (auto-renews)
                    </span>
                  </div>
                  {dodoProStatus?.expiresAt && (
                    <div className="text-[10px] opacity-75">
                      <span>Next billing: {new Date(dodoProStatus.expiresAt).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
            {(hasActiveSubscription || hasDodoProStatus) && (
              <Button
                variant="secondary"
                onClick={handleManageSubscription}
                className={cn('w-full rounded-lg', isMobile ? 'h-8 text-xs' : 'h-9')}
                disabled={isManagingSubscription}
              >
                {isManagingSubscription ? (
                  <Loader2 className={isMobile ? 'h-3 w-3 mr-1.5' : 'h-3.5 w-3.5 mr-2'} />
                ) : (
                  <ExternalLink className={isMobile ? 'h-3 w-3 mr-1.5' : 'h-3.5 w-3.5 mr-2'} />
                )}
                {isManagingSubscription ? 'Opening...' : 'Manage Billing'}
              </Button>
            )}
          </div>

          {/* Expiration Warning for DodoPayments */}
          {isExpiringSoon && (
            <div
              className={cn(
                'bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg',
                isMobile ? 'p-3' : 'p-4',
              )}
            >
              <div className="flex items-start gap-2">
                <div className={cn('bg-yellow-100 dark:bg-yellow-900/40 rounded', isMobile ? 'p-1' : 'p-1.5')}>
                  <HugeiconsIcon
                    icon={Crown02Icon}
                    size={isMobile ? 14 : 16}
                    color="currentColor"
                    strokeWidth={1.5}
                    className={cn('text-yellow-600 dark:text-yellow-500')}
                  />
                </div>
                <div className="flex-1">
                  <h4
                    className={cn(
                      'font-semibold text-yellow-800 dark:text-yellow-200',
                      isMobile ? 'text-xs' : 'text-sm',
                    )}
                  >
                    Pro Access Expiring Soon
                  </h4>
                  <p
                    className={cn(
                      'text-yellow-700 dark:text-yellow-300',
                      isMobile ? 'text-[11px] mt-1' : 'text-xs mt-1',
                    )}
                  >
                    Your Pro access expires in {daysUntilExpiration} {daysUntilExpiration === 1 ? 'day' : 'days'}. Renew
                    now to continue enjoying unlimited features.
                  </p>
                  <Button
                    asChild
                    size="sm"
                    className={cn(
                      'mt-2 bg-yellow-600 hover:bg-yellow-700 text-white',
                      isMobile ? 'h-7 text-xs' : 'h-8',
                    )}
                  >
                    <Link href="/pricing">Renew Pro Access</Link>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={isMobile ? 'space-y-2' : 'space-y-3'}>
          <div
            className={cn(
              'text-center border border-dashed border-border/60 rounded-xl bg-muted/10',
              isMobile ? 'p-5' : 'p-8',
            )}
          >
            <div className="mx-auto w-12 h-12 rounded-xl bg-muted/50 flex items-center justify-center mb-4">
              <HugeiconsIcon
                icon={Crown02Icon}
                size={24}
                color="currentColor"
                strokeWidth={1.5}
                className="text-muted-foreground"
              />
            </div>
            <h3 className={cn('font-semibold mb-1', isMobile ? 'text-sm' : 'text-base')}>No Active Plan</h3>
            <p className={cn('text-muted-foreground mb-5', isMobile ? 'text-[11px]' : 'text-xs')}>
              Upgrade to <span className="font-pixel text-xs uppercase tracking-wider">Pro</span> for unlimited access
            </p>
            <div className="space-y-2 max-w-xs mx-auto">
              <Button asChild size="sm" className={cn('w-full rounded-lg', isMobile ? 'h-9 text-xs' : 'h-10')}>
                <Link href="/pricing">
                  <HugeiconsIcon
                    icon={Crown02Icon}
                    size={isMobile ? 12 : 14}
                    color="currentColor"
                    strokeWidth={1.5}
                    className={isMobile ? 'mr-1.5' : 'mr-2'}
                  />
                  Upgrade to Pro
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="sm"
                className={cn('w-full rounded-lg', isMobile ? 'h-8 text-xs' : 'h-9')}
              >
                <Link href="/pricing">Compare Plans</Link>
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className={isMobile ? 'space-y-2' : 'space-y-3'}>
        <div className="flex items-center gap-2">
          <span className="font-pixel-grid text-xs text-muted-foreground/50">02</span>
          <h4 className={cn('font-semibold', isMobile ? 'text-xs' : 'text-sm')}>Billing History</h4>
        </div>
        {polarOrdersLoading || dodoSubscriptionsLoading ? (
          <div className={cn('border rounded-lg flex items-center justify-center', isMobile ? 'p-3 h-16' : 'p-4 h-20')}>
            <Loader2 className={cn(isMobile ? 'w-3.5 h-3.5' : 'w-4 h-4', 'animate-spin')} />
          </div>
        ) : (
          <div className="space-y-2">
            {/* Show Dodo subscriptions */}
            {dodoList.length > 0 && (
              <>
                {dodoList.slice(0, 3).map((subscription: any) => (
                  <div key={subscription.id} className={cn('bg-muted/30 rounded-lg', isMobile ? 'p-2.5' : 'p-3')}>
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className={cn('font-medium truncate', isMobile ? 'text-xs' : 'text-sm')}>
                          Scira Pro (DodoPayments)
                        </p>
                        <div className="flex items-center gap-2">
                          <p className={cn('text-muted-foreground', isMobile ? 'text-[10px]' : 'text-xs')}>
                            {new Date(subscription.created_at).toLocaleDateString()}
                          </p>
                          <Badge variant="secondary" className="text-[8px] px-1 py-0">
                            {subscription.currency?.toUpperCase() || 'USD'}
                          </Badge>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={cn('font-semibold block', isMobile ? 'text-xs' : 'text-sm')}>
                          {subscription.recurring_pre_tax_amount
                            ? formatSubAmount(subscription.recurring_pre_tax_amount, subscription.currency || 'USD')
                            : '—'}
                        </span>
                        <span className={cn('text-muted-foreground', isMobile ? 'text-[9px]' : 'text-xs')}>
                          {subscription.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* Show Polar orders */}
            {polarHistory.length > 0 && (
              <>
                {polarHistory.slice(0, 3).map((order: any) => {
                  const orderDate = getPolarOrderDate(order);
                  const orderAmount = getPolarOrderAmount(order);
                  const orderCurrency = getPolarOrderCurrency(order);
                  return (
                    <div key={order.id} className={cn('bg-muted/30 rounded-lg', isMobile ? 'p-2.5' : 'p-3')}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <p className={cn('font-medium truncate', isMobile ? 'text-xs' : 'text-sm')}>
                            {getPolarOrderTitle(order)}
                          </p>
                          <div className="flex items-center gap-2">
                            <p className={cn('text-muted-foreground', isMobile ? 'text-[10px]' : 'text-xs')}>
                              {orderDate ? orderDate.toLocaleDateString() : '—'}
                            </p>
                            <Badge variant="secondary" className="text-[8px] px-1 py-0">
                              {orderCurrency.toUpperCase()}
                            </Badge>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className={cn('font-semibold block', isMobile ? 'text-xs' : 'text-sm')}>
                            {orderAmount !== null ? formatSubAmount(orderAmount, orderCurrency) : '—'}
                          </span>
                          <span className={cn('text-muted-foreground', isMobile ? 'text-[9px]' : 'text-xs')}>
                            {getPolarOrderStatus(order)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {/* Show message if no billing history */}
            {!hasAnyBillingHistory && (
              <div
                className={cn(
                  'border rounded-lg text-center bg-muted/20 flex items-center justify-center',
                  isMobile ? 'p-4 h-16' : 'p-6 h-20',
                )}
              >
                <p className={cn('text-muted-foreground', isMobile ? 'text-[11px]' : 'text-xs')}>
                  No billing history yet
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Uploads ────────────────────────────────────────────────────────────────

export function MemoriesSection() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingMemoryIds, setDeletingMemoryIds] = useState<Set<string>>(new Set());

  const {
    data: memoriesData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: memoriesLoading,
  } = useInfiniteQuery({
    queryKey: ['memories'],
    queryFn: async ({ pageParam }) => {
      const pageNumber = pageParam as number;
      return await getAllMemories(pageNumber);
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const hasMore = lastPage.memories.length >= 20;
      return hasMore ? Number(lastPage.memories[lastPage.memories.length - 1]?.id) : undefined;
    },
    staleTime: 1000 * 60 * 5,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMemory,
    onSuccess: (_, memoryId) => {
      setDeletingMemoryIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(memoryId);
        return newSet;
      });
      queryClient.invalidateQueries({ queryKey: ['memories'] });
      sileo.success({
        title: 'Memory deleted successfully',
        description: 'The memory has been removed',
        icon: <Trash2 className="h-4 w-4" />,
      });
    },
    onError: (_, memoryId) => {
      setDeletingMemoryIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(memoryId);
        return newSet;
      });
      sileo.error({
        title: 'Failed to delete memory',
        description: 'Please try again',
        icon: <X className="h-4 w-4" />,
      });
    },
  });

  const handleDeleteMemory = (id: string) => {
    setDeletingMemoryIds((prev) => new Set(prev).add(id));
    deleteMutation.mutate(id);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }).format(date);
  };

  const getMemoryContent = (memory: MemoryItem): string => {
    if (memory.summary) return memory.summary;
    if (memory.title) return memory.title;
    if (memory.memory) return memory.memory;
    if (memory.name) return memory.name;
    return 'No content available';
  };

  const displayedMemories = memoriesData?.pages.flatMap((page) => page.memories) || [];

  const totalMemories = memoriesData?.pages.reduce((acc, page) => acc + page.memories.length, 0) || 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-pixel-grid text-xs text-muted-foreground/50">01</span>
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold tabular-nums">{totalMemories}</span>{' '}
            {totalMemories === 1 ? 'memory' : 'memories'} stored
          </p>
        </div>
      </div>

      <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1 scrollbar-w-1 scrollbar-track-transparent scrollbar-thumb-muted-foreground/20 hover:scrollbar-thumb-muted-foreground/30">
        {memoriesLoading && !displayedMemories.length ? (
          <div className="flex justify-center items-center h-32">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : displayedMemories.length === 0 ? (
          <div className="flex flex-col justify-center items-center h-36 border border-dashed border-border/60 rounded-xl bg-muted/10">
            <div className="w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center mb-3">
              <HugeiconsIcon icon={Brain02Icon} className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">No memories found</p>
            <p className="text-[11px] text-muted-foreground/60 mt-1">
              Memories are created automatically from your conversations
            </p>
          </div>
        ) : (
          <>
            {displayedMemories.map((memory: MemoryItem) => (
              <div
                key={memory.id}
                className="group relative p-3.5 rounded-xl border border-border/60 bg-card/30 hover:bg-card/60 transition-all"
              >
                <div className="pr-8">
                  {memory.title && <h4 className="text-sm font-medium mb-1 text-foreground">{memory.title}</h4>}
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    {memory.content || getMemoryContent(memory)}
                  </p>
                  <div className="flex items-center gap-3 text-[10px] text-muted-foreground mt-2.5">
                    <div className="flex items-center gap-1">
                      <CalendarIcon className="h-3 w-3" />
                      <span>{formatDate(memory.createdAt || memory.created_at || '')}</span>
                    </div>
                    {memory.type && (
                      <span className="font-pixel text-[11px] text-muted-foreground/50 uppercase tracking-wider">
                        {memory.type}
                      </span>
                    )}
                    {memory.status && memory.status !== 'done' && (
                      <div className="px-1.5 py-0.5 bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200 rounded text-[9px] font-medium">
                        {memory.status}
                      </div>
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDeleteMemory(memory.id)}
                  disabled={deletingMemoryIds.has(memory.id)}
                  className={cn(
                    'absolute right-2 top-2 h-6 w-6 text-muted-foreground hover:text-destructive',
                    'opacity-0 group-hover:opacity-100 transition-opacity',
                    'touch-manipulation', // Better touch targets on mobile
                  )}
                  style={{ opacity: 1 }} // Always visible on mobile
                >
                  {deletingMemoryIds.has(memory.id) ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <TrashIcon className="h-3 w-3" />
                  )}
                </Button>
              </div>
            ))}

            {hasNextPage && !searchQuery.trim() && (
              <div className="pt-2 flex justify-center">
                <Button
                  variant="outline"
                  onClick={() => fetchNextPage()}
                  disabled={!hasNextPage || isFetchingNextPage}
                  size="sm"
                  className="h-8"
                >
                  {isFetchingNextPage ? (
                    <>
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    'Load More'
                  )}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex items-center gap-2 justify-center">
        <p className="text-xs text-muted-foreground">powered by</p>
        <Image src="/supermemory.svg" alt="Memories" className="invert dark:invert-0" width={140} height={140} />
      </div>
    </div>
  );
}

// Component for Connectors
export function SettingsDialog({
  open,
  onOpenChange,
  user,
  subscriptionData,
  isProUser,
  isProStatusLoading,
  isCustomInstructionsEnabled,
  setIsCustomInstructionsEnabledAction,
  initialTab = 'profile',
}: SettingsDialogProps) {
  const [currentTab, setCurrentTab] = useState(initialTab);
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Reset tab when initialTab changes or when dialog opens
  useEffect(() => {
    if (open) {
      setCurrentTab(initialTab);
    }
  }, [open, initialTab]);
  // Dynamically stabilize drawer height on mobile when the virtual keyboard opens (PWA/iOS)
  const [mobileDrawerPxHeight, setMobileDrawerPxHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!isMobile || !open) {
      setMobileDrawerPxHeight(null);
      return;
    }

    const updateHeight = () => {
      try {
        // Prefer VisualViewport for accurate height when keyboard is open
        const visualHeight = (window as any).visualViewport?.height ?? window.innerHeight;
        const computed = Math.min(600, Math.round(visualHeight * 0.85));
        setMobileDrawerPxHeight(computed);
      } catch {
        setMobileDrawerPxHeight(null);
      }
    };

    updateHeight();
    const vv: VisualViewport | undefined = (window as any).visualViewport;
    vv?.addEventListener('resize', updateHeight);
    window.addEventListener('orientationchange', updateHeight);

    return () => {
      vv?.removeEventListener('resize', updateHeight);
      window.removeEventListener('orientationchange', updateHeight);
    };
  }, [isMobile, open]);

  const mcpEnabled = process.env.NEXT_PUBLIC_MCP_ENABLED === 'true';

  const tabItems = [
    {
      value: 'profile',
      label: 'Account',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={UserAccountIcon} className={className} />,
    },
    {
      value: 'usage',
      label: 'Usage',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Analytics01Icon} className={className} />,
    },
    {
      value: 'subscription',
      label: 'Plan',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Crown02Icon} className={className} />,
    },
    {
      value: 'preferences',
      label: 'Preferences',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Settings02Icon} className={className} />,
    },
    {
      value: 'connectors',
      label: 'Connectors',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={ConnectIcon} className={className} />,
    },
    ...(mcpEnabled
      ? [
          {
            value: 'mcp',
            label: 'MCP',
            icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={ConnectIcon} className={className} />,
          },
        ]
      : []),
    {
      value: 'uploads',
      label: 'Uploads',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Attachment01Icon} className={className} />,
    },
  ].map((item, index) => ({ ...item, number: String(index + 1).padStart(2, '0') }));

  const contentSections = (
    <>
      {currentTab === 'profile' && (
        <ProfileSection
          user={user}
          subscriptionData={subscriptionData}
          isProUser={isProUser}
          isProStatusLoading={isProStatusLoading}
        />
      )}

      {currentTab === 'usage' && <UsageSection user={user} />}

      {currentTab === 'subscription' && (
        <SubscriptionSection subscriptionData={subscriptionData} isProUser={isProUser} user={user} />
      )}

      {currentTab === 'preferences' && (
        <PreferencesSection
          user={user}
          isCustomInstructionsEnabled={isCustomInstructionsEnabled}
          setIsCustomInstructionsEnabledAction={setIsCustomInstructionsEnabledAction}
        />
      )}

      {currentTab === 'connectors' && <ConnectorsSection user={user} />}

      {currentTab === 'mcp' && <McpSection user={user} isProUser={isProUser} />}

      {currentTab === 'uploads' && <UploadsSection />}
    </>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          className="h-[85vh] max-h-[600px] p-0 data-vaul-drawer:transition-none overflow-hidden"
          style={{
            height: mobileDrawerPxHeight ?? undefined,
            maxHeight: mobileDrawerPxHeight ?? undefined,
          }}
        >
          <div className="flex flex-col h-full max-h-full">
            {/* Header */}
            <DrawerHeader className="pb-2 px-4 pt-3 shrink-0 border-b border-border/40">
              <DrawerTitle className="text-base font-medium flex items-center gap-2.5">
                <SciraLogo className="size-5" />
                <span>Settings</span>
                <span className="font-pixel text-[11px] text-muted-foreground/50 uppercase tracking-[0.15em]">
                  {tabItems.find((t) => t.value === currentTab)?.number}
                </span>
              </DrawerTitle>
            </DrawerHeader>

            {/* Content area with tabs */}
            <div className="flex-1 flex flex-col overflow-hidden gap-0">
              {/* Tab content */}
              <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pb-4! overscroll-contain scrollbar-w-1! scrollbar-track-transparent! scrollbar-thumb-muted-foreground/20! hover:scrollbar-thumb-muted-foreground/30!">
                {contentSections}
              </div>

              {/* Bottom tab navigation */}
              <div
                className={cn(
                  'border-t border-border/40 bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60 shrink-0',
                  currentTab === 'preferences' || currentTab === 'connectors' || currentTab === 'mcp'
                    ? 'pb-[calc(env(safe-area-inset-bottom)+2.5rem)]'
                    : 'pb-[calc(env(safe-area-inset-bottom)+1rem)]',
                )}
              >
                <div className="w-full py-1.5 mb-2 px-3 sm:px-4 flex gap-1.5 overflow-x-auto scrollbar-none">
                  {tabItems.map((item) => (
                    <button
                      key={item.value}
                      onClick={() => setCurrentTab(item.value)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-0.5 h-16 rounded-lg relative px-3 min-w-16 shrink-0 transition-colors',
                        currentTab === item.value ? 'bg-accent/80' : 'hover:bg-accent/40',
                      )}
                    >
                      <item.icon
                        className={cn(
                          'h-4.5 w-4.5 transition-colors',
                          currentTab === item.value ? 'text-foreground' : 'text-muted-foreground',
                        )}
                      />
                      <span
                        className={cn(
                          'text-[10px] mt-0.5 transition-colors',
                          currentTab === item.value ? 'text-foreground font-medium' : 'text-muted-foreground',
                        )}
                      >
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl! w-full! max-h-[85vh] p-0! gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 m-0! border-b border-border/40">
          <DialogTitle className="text-lg font-semibold tracking-tight flex items-center gap-2.5">
            <SciraLogo className="size-5" color="currentColor" />
            <span>Settings</span>
            <span className="font-pixel text-[11px] text-muted-foreground/50 uppercase tracking-[0.15em]">
              {tabItems.find((t) => t.value === currentTab)?.number}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-1 overflow-hidden">
          <div className="w-52 m-0! border-r border-border/40 overflow-y-auto">
            <div className="p-3 gap-0.5! flex flex-col">
              {tabItems.map((item) => (
                <button
                  key={item.value}
                  onClick={() => setCurrentTab(item.value)}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                    'hover:bg-accent/50',
                    currentTab === item.value
                      ? 'bg-accent text-foreground font-medium'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="font-pixel-grid text-[11px] text-muted-foreground/50 w-3.5">{item.number}</span>
                  <item.icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
            <ScrollArea className="h-[calc(85vh-120px)] scrollbar-w-1! scrollbar-track-transparent! scrollbar-thumb-muted-foreground/20! hover:scrollbar-thumb-muted-foreground/30!">
              <div className="p-6 pb-8">
                <div>{contentSections}</div>
              </div>
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
