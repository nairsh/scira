/* eslint-disable @next/next/no-img-element */
// /components/chat-input/model-switcher.tsx
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { sileo } from 'sileo';
import { Button } from '@/components/ui/button';
import {
  models,
  type Model,
  requiresAuthentication,
  requiresProSubscription,
  requiresMaxSubscription,
  hasVisionSupport,
  hasPdfSupport,
  hasReasoningSupport,
  getAcceptedFileTypes,
  shouldBypassRateLimits,
  isModelRestrictedInRegion,
  supportsExtremeMode,
  supportsCanvasMode,
  PROVIDERS,
  getModelProvider,
  getModelConfig,
  isCustomModel,
  type ModelProvider,
} from '@/ai/models';
import {
  X,
  Check,
  CheckIcon,
  Zap,
  ArrowUpRight,
  Search,
  ChevronDown,
  ChevronRight,
  Plus,
  Ghost,
  Star,
  AlertCircle,
  FileText,
  Lock,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PRICING } from '@/lib/constants';
import { LockIcon, Eye, Brain, FilePdf } from '@phosphor-icons/react';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import { Crown02Icon, DocumentAttachmentIcon, StarIcon } from '@hugeicons/core-free-icons';
import { MagicWandIcon } from '@/components/ui/magic-wand-icon';
import { ProcessorIcon } from '@/components/ui/processor-icon';
import { AgentNetworkIcon } from '@/components/icons/agent-network-icon';
import { CaretDownIcon } from '@phosphor-icons/react/dist/ssr';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Kbd } from '@/components/ui/kbd';
import type { CouncilModelChoice } from '@/lib/types';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { useSyncedPreferences } from '@/hooks/use-synced-preferences';
import { useAvailableModels, useModelAvailability, useProviderModelCatalogs } from '@/hooks/use-provider-keys';
import { useIsMobile } from '@/hooks/use-mobile';
import { getUserCountryCode } from '@/app/actions';
import { useWebHaptics } from 'web-haptics/react';
import { ProviderIcon, ProBadge, PROVIDER_ORDER } from '@/components/chat-input/provider-icon';
import type { ModelSwitcherProps } from '@/components/chat-input/types';

function getCredentialProvider(model: Pick<Model, 'value' | 'label' | 'provider'>): ModelProvider {
  return isCustomModel(model.value) ? 'custom' : model.provider || getModelProvider(model.value, model.label);
}

let modelUpgradeDialogModelValueCache: string | null = null;
let modelSwitcherOpenCache = false;
let cachedCountryCode: string | null = null;
let countryCodeRequest: Promise<string | null> | null = null;

async function getCountryCodeOnce(): Promise<string | null> {
  if (cachedCountryCode !== null) return cachedCountryCode;
  if (countryCodeRequest) return countryCodeRequest;

  countryCodeRequest = getUserCountryCode()
    .then((code) => {
      cachedCountryCode = code;
      return code;
    })
    .catch(() => null)
    .finally(() => {
      countryCodeRequest = null;
    });

  return countryCodeRequest;
}

export const ModelSwitcher: React.FC<ModelSwitcherProps> = React.memo(
  ({
    selectedModel,
    setSelectedModel,
    className,
    attachments,
    messages,
    onModelSelect,
    subscriptionData,
    user,
    selectedGroup,
    autoRoutedModel,
    inputRef: externalInputRef,
    multiSelectModels,
    setMultiSelectModels,
    maxMultiSelectModels = 4,
  }) => {
    const isMultiSelectMode = Boolean(multiSelectModels && setMultiSelectModels);
    const isProUser = useMemo(() => Boolean(user?.isProUser), [user?.isProUser]);
    const isMaxUser = useMemo(() => Boolean(user?.isMaxUser), [user?.isMaxUser]);

    const isSubscriptionLoading = useMemo(() => user && !subscriptionData, [user, subscriptionData]);

    // Providers are usable when a key is saved in Settings or configured on the server,
    // the provider is enabled, and the model itself is enabled in Settings.
    const { isModelProviderConfigured, isModelEnabled, isLoading: isAvailabilityLoading } = useModelAvailability();
    const mergedModels = useAvailableModels();
    const { isFetched: catalogsFetched, isFetching: catalogsFetching } = useProviderModelCatalogs();

    const notifyMissingKey = useCallback((providerName: string) => {
      sileo.error({
        title: `${providerName} API key required`,
        description: `Add your ${providerName} API key in Settings to use this model.`,
        button: {
          title: 'Open Settings',
          onClick: () => {
            window.location.href = '/settings?tab=providers';
          },
        },
      });
    }, []);

    const [countryCode, setCountryCode] = useState<string | null>(null);

    // Fetch country code on mount
    useEffect(() => {
      let mounted = true;
      getCountryCodeOnce().then((code) => {
        if (mounted) setCountryCode(code);
      });
      return () => {
        mounted = false;
      };
    }, []);

    // Only models from active providers (enabled + configured key) appear in the picker.
    const availableModels = useMemo(
      () =>
        mergedModels.filter(
          (model) => !isModelRestrictedInRegion(model.value, countryCode || undefined) && isModelEnabled(model),
        ),
      [countryCode, isModelEnabled, mergedModels],
    );

    // If the selected model's provider was disabled or lost its key, fall back
    // to the first available model once availability has settled.
    useEffect(() => {
      if (isAvailabilityLoading || availableModels.length === 0) return;
      if (!availableModels.some((m) => m.value === selectedModel)) {
        setSelectedModel(availableModels[0].value);
      }
    }, [availableModels, isAvailabilityLoading, selectedModel, setSelectedModel]);

    const [showUpgradeDialogState, setShowUpgradeDialogState] = useState(false);
    const [showSignInDialog, setShowSignInDialog] = useState(false);
    const [selectedProModelValue, setSelectedProModelValue] = useState<string | null>(
      () => modelUpgradeDialogModelValueCache,
    );
    const [selectedAuthModel, setSelectedAuthModel] = useState<(typeof models)[0] | null>(null);
    const [openState, setOpenState] = useState(() => modelSwitcherOpenCache);
    const setOpen = useCallback((nextOpen: boolean) => {
      modelSwitcherOpenCache = nextOpen;
      setOpenState(nextOpen);
    }, []);
    const open = openState;
    const showUpgradeDialog = showUpgradeDialogState;

    const setShowUpgradeDialog = useCallback((open: boolean) => {
      setShowUpgradeDialogState(open);
      if (!open) {
        modelUpgradeDialogModelValueCache = null;
        setSelectedProModelValue(null);
      }
    }, []);

    const selectedProModel = useMemo(
      () => models.find((model) => model.value === selectedProModelValue) ?? null,
      [selectedProModelValue],
    );
    const selectedRequiresMax = useMemo(
      () => (selectedProModel ? requiresMaxSubscription(selectedProModel.value) : false),
      [selectedProModel],
    );
    const setSelectedProModel = useCallback((model: (typeof models)[0] | null) => {
      const value = model?.value ?? null;
      modelUpgradeDialogModelValueCache = value;
      setSelectedProModelValue(value);
    }, []);

    useEffect(() => {
      if (!isMaxUser) return;
      setShowUpgradeDialog(false);
      modelUpgradeDialogModelValueCache = null;
      setSelectedProModelValue(null);
    }, [isMaxUser, setShowUpgradeDialog]);

    const isMobile = useIsMobile();
    const haptics = useWebHaptics();

    // ⌘M keyboard shortcut to toggle model switcher
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'm') {
          e.preventDefault();
          setOpen(!modelSwitcherOpenCache);
        }
      };
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, [setOpen]);

    const [searchQuery, setSearchQuery] = useState('');
    const [selectedProvider, setSelectedProvider] = useState<ModelProvider | 'all'>('all');
    const [showScrollIndicator, setShowScrollIndicator] = useState(true);
    const providerSidebarRef = useRef<HTMLDivElement>(null);
    const [focusedIndex, setFocusedIndex] = useState<number>(-1);
    const modelListRef = useRef<HTMLDivElement>(null);

    // Preferred models: only show these in the picker (empty = show all)
    const [preferredModels, setPreferredModels] = useSyncedPreferences<string[]>('scira-preferred-models', []);
    const multiSelectedByModel = useMemo(
      () => new Map((multiSelectModels || []).map((choice) => [choice.model, choice])),
      [multiSelectModels],
    );

    // Drop stale council selections that no longer exist in the picker (e.g. catalog
    // models from a disabled provider, renamed ids, or localStorage leftovers).
    // Those ghosts still counted toward the 4-model cap and were sent to the API.
    useEffect(() => {
      if (!isMultiSelectMode || !multiSelectModels || !setMultiSelectModels) return;
      if (isAvailabilityLoading || !catalogsFetched || catalogsFetching) return;

      const availableIds = new Set(availableModels.map((model) => model.value));
      const seen = new Set<string>();
      const next: CouncilModelChoice[] = [];
      for (const choice of multiSelectModels) {
        if (!choice?.model || typeof choice.model !== 'string') continue;
        if (!availableIds.has(choice.model)) continue;
        if (seen.has(choice.model)) continue;
        seen.add(choice.model);
        next.push({
          model: choice.model,
          reasoning: Boolean(choice.reasoning),
          label: choice.label,
        });
      }

      const unchanged =
        next.length === multiSelectModels.length &&
        next.every((choice, index) => {
          const prev = multiSelectModels[index];
          return (
            prev?.model === choice.model &&
            Boolean(prev?.reasoning) === Boolean(choice.reasoning) &&
            (prev?.label || '') === (choice.label || '')
          );
        });
      if (!unchanged) {
        setMultiSelectModels(next);
      }
    }, [
      availableModels,
      catalogsFetched,
      catalogsFetching,
      isAvailabilityLoading,
      isMultiSelectMode,
      multiSelectModels,
      setMultiSelectModels,
    ]);

    const normalizeText = useCallback((input: string): string => {
      return input
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    }, []);

    const tokenize = useCallback(
      (input: string): string[] => {
        const normalized = normalizeText(input);
        if (!normalized) return [];
        const tokens = normalized.split(/\s+/).filter(Boolean);
        return Array.from(new Set(tokens));
      },
      [normalizeText],
    );

    type SearchIndexEntry = {
      normalized: string;
      labelNorm: string;
      normalizedNoSpace: string;
      labelNoSpace: string;
    };

    const searchIndex = useMemo<Record<string, SearchIndexEntry>>(() => {
      const index: Record<string, SearchIndexEntry> = {};
      for (const m of availableModels) {
        // Get provider name for indexing
        const providerKey = m.provider || getModelProvider(m.value, m.label);
        const providerName = PROVIDERS[providerKey]?.name || '';

        const aggregate = [
          m.label,
          m.description,
          m.category,
          providerName,
          m.value, // Include model ID for exact matches
          m.vision ? 'vision' : '',
          m.reasoning ? 'reasoning' : '',
          m.pdf ? 'pdf' : '',
          m.experimental ? 'experimental' : '',
          m.pro ? 'pro' : '',
          m.requiresAuth ? 'auth' : '',
          m.fast ? 'fast' : '',
        ].join(' ');
        const normalized = normalizeText(aggregate);
        const labelNorm = normalizeText(m.label);
        index[m.value] = {
          normalized,
          labelNorm,
          normalizedNoSpace: normalized.replace(/\s+/g, ''),
          labelNoSpace: labelNorm.replace(/\s+/g, ''),
        };
      }
      return index;
    }, [availableModels, normalizeText]);

    const computeScore = useCallback(
      (modelValue: string, query: string): number => {
        const entry = searchIndex[modelValue];
        if (!entry) return 0;

        const normalizedQuery = normalizeText(query);
        if (!normalizedQuery) return 0;

        let score = 0;

        // Check if the full query matches anywhere
        if (entry.normalized.includes(normalizedQuery)) {
          score += 5;
          // Bonus for label match
          if (entry.labelNorm.includes(normalizedQuery)) {
            score += 5;
          }
          // Bonus for starts with
          if (entry.labelNorm.startsWith(normalizedQuery)) {
            score += 3;
          }
        }

        // Also check individual tokens for partial matches
        const tokens = tokenize(query).filter((t) => t.length >= 1);
        for (const token of tokens) {
          if (entry.labelNorm.includes(token)) {
            score += 3;
          } else if (entry.normalized.includes(token)) {
            score += 1;
          }
        }

        return score;
      },
      [searchIndex, tokenize, normalizeText],
    );

    const escapeHtml = useCallback((input: string): string => {
      return input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }, []);

    const escapeRegExp = useCallback((input: string): string => {
      return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }, []);

    const buildHighlightHtml = useCallback(
      (text: string): string => {
        const q = searchQuery.trim();
        if (!q) return escapeHtml(text);
        const safeText = escapeHtml(text);
        const pattern = new RegExp(`(${escapeRegExp(q)})`, 'gi');
        return safeText.replace(pattern, '<mark class="bg-primary/80 text-primary-foreground rounded px-px">$1</mark>');
      },
      [searchQuery, escapeHtml, escapeRegExp],
    );

    const pricing = useMemo(
      () => ({
        usd: {
          originalPrice: PRICING.PRO_MONTHLY,
          finalPrice: PRICING.PRO_MONTHLY,
          hasDiscount: false,
        },
      }),
      [],
    );

    const isFilePart = useCallback((p: unknown): p is { type: 'file'; mediaType?: string } => {
      return (
        typeof p === 'object' &&
        p !== null &&
        'type' in (p as Record<string, unknown>) &&
        (p as { type: unknown }).type === 'file'
      );
    }, []);

    const hasImageAttachments = useMemo(() => {
      const attachmentHasImage = attachments.some((att) => {
        const ct = att.contentType || att.mediaType || '';
        return ct.startsWith('image/');
      });
      const messagesHaveImage = messages.some((msg) =>
        (msg.parts || []).some(
          (part) => isFilePart(part) && typeof part.mediaType === 'string' && part.mediaType.startsWith('image/'),
        ),
      );
      return attachmentHasImage || messagesHaveImage;
    }, [attachments, messages, isFilePart]);

    const filteredModels = useMemo(() => {
      let filtered = availableModels;

      // Filter by preferred models only when viewing 'all' providers
      // When a specific provider is selected, show all models for that provider
      if (selectedProvider === 'all' && preferredModels && preferredModels.length > 0) {
        const preferredSet = new Set(preferredModels);
        filtered = filtered.filter((model) => preferredSet.has(model.value));
      }

      // Filter by attachment types
      // Note: PDF filtering removed - PDFs are processed via file_query_search tool which works with any model
      if (hasImageAttachments) {
        filtered = filtered.filter((model) => model.vision);
      }

      // Filter by extreme mode
      const isExtremeMode = selectedGroup === 'extreme';
      if (isExtremeMode) {
        filtered = filtered.filter((model) => supportsExtremeMode(model.value));
      }

      // Filter by canvas mode
      if (selectedGroup === 'canvas') {
        filtered = filtered.filter((model) => supportsCanvasMode(model.value));
      }

      // Filter by selected provider
      if (selectedProvider !== 'all') {
        filtered = filtered.filter((model) => {
          const modelProvider = model.provider || getModelProvider(model.value, model.label);
          return modelProvider === selectedProvider;
        });
      }

      // Auto-correct only after subscription state has settled to avoid reload jitter.
      if (
        user !== undefined &&
        !isSubscriptionLoading &&
        selectedGroup === 'canvas' &&
        filtered.length > 0 &&
        !filtered.some((m) => m.value === selectedModel)
      ) {
        const fallback = filtered.find((m) => m.value === 'scira-code') || filtered[0];
        if (fallback) {
          // Defer to avoid state update during render
          queueMicrotask(() => setSelectedModel(fallback.value));
        }
      }

      return filtered;
    }, [
      availableModels,
      preferredModels,
      hasImageAttachments,
      selectedGroup,
      selectedProvider,
      selectedModel,
      setSelectedModel,
      user,
      isSubscriptionLoading,
    ]);

    // Show all models (including Pro) for everyone; locked models will prompt auth/upgrade on click
    const visibleModelsForList = useMemo(() => {
      let modelsToShow = filteredModels;

      // Sort models: favorites first, then by auth/plan status
      // Locked models go last for users who can't access them (free, pro-without-max, or signed-out)
      const shouldSortLockedLast = !user || !isProUser || !isMaxUser;
      const preferredSet = new Set(preferredModels || []);

      if (modelsToShow.length > 0) {
        const favoriteModels: typeof modelsToShow = [];
        const freeModels: typeof modelsToShow = [];
        const lockedModels: typeof modelsToShow = [];
        const regularModels: typeof modelsToShow = [];

        for (const model of modelsToShow) {
          const isFavorite = preferredSet.has(model.value);
          const needsAuth = model.requiresAuth === true;
          const needsPro = requiresProSubscription(model.value) && !isProUser;
          const needsMax = requiresMaxSubscription(model.value) && !isMaxUser;
          const isLocked = needsAuth || needsPro || needsMax;

          if (isFavorite) {
            favoriteModels.push(model);
          } else if (shouldSortLockedLast) {
            if (isLocked) {
              lockedModels.push(model);
            } else {
              freeModels.push(model);
            }
          } else {
            regularModels.push(model);
          }
        }

        if (shouldSortLockedLast) {
          return [...favoriteModels, ...freeModels, ...lockedModels];
        }
        return [...favoriteModels, ...regularModels];
      }

      return modelsToShow;
    }, [filteredModels, selectedProvider, isProUser, isMaxUser, user, preferredModels]);

    const rankedModels = useMemo(() => {
      const query = searchQuery.trim();
      if (!query) return null;
      const preferredSet = new Set(preferredModels || []);
      const scored = filteredModels
        .map((m) => ({ model: m, score: computeScore(m.value, query) }))
        .filter((x) => x.score > 0);

      const normQuery = normalizeText(query);
      scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        // Prioritize favorites
        const aIsFavorite = preferredSet.has(a.model.value) ? 1 : 0;
        const bIsFavorite = preferredSet.has(b.model.value) ? 1 : 0;
        if (bIsFavorite !== aIsFavorite) return bIsFavorite - aIsFavorite;
        const aLabel = normalizeText(a.model.label);
        const bLabel = normalizeText(b.model.label);
        const aExact = aLabel === normQuery ? 1 : 0;
        const bExact = bLabel === normQuery ? 1 : 0;
        if (bExact !== aExact) return bExact - aExact;
        const aStarts = aLabel.startsWith(normQuery) ? 1 : 0;
        const bStarts = bLabel.startsWith(normQuery) ? 1 : 0;
        if (bStarts !== aStarts) return bStarts - aStarts;
        return a.model.label.localeCompare(b.model.label);
      });
      return scored.map((s) => s.model);
    }, [filteredModels, searchQuery, computeScore, normalizeText, preferredModels]);

    const sortedModels = useMemo(() => visibleModelsForList, [visibleModelsForList]);

    const groupedModels = useMemo(
      () =>
        sortedModels.reduce(
          (acc, model) => {
            const category = model.category;
            if (!acc[category]) {
              acc[category] = [];
            }
            acc[category].push(model);
            return acc;
          },
          {} as Record<string, typeof availableModels>,
        ),
      [sortedModels],
    );

    // Persisted ordering: category order and per-category model order
    const [modelCategoryOrder] = useLocalStorage<string[]>(
      'scira-model-category-order',
      isProUser ? ['Pro', 'Experimental', 'Free'] : ['Free', 'Experimental', 'Pro'],
    );
    const [modelOrderMap] = useLocalStorage<Record<string, string[]>>('scira-model-order', {});

    const orderedGroupEntries = useMemo(() => {
      const baseOrder =
        modelCategoryOrder && modelCategoryOrder.length > 0
          ? modelCategoryOrder
          : isProUser
            ? ['Pro', 'Experimental', 'Free']
            : ['Free', 'Experimental', 'Pro'];
      const categoriesPresent = Object.keys(groupedModels);
      const normalizedOrder = [
        ...baseOrder.filter((c) => categoriesPresent.includes(c)),
        ...categoriesPresent.filter((c) => !baseOrder.includes(c)),
      ];
      const preferredSet = new Set(preferredModels || []);
      const normalizedByCategory = normalizedOrder
        .filter((category) => groupedModels[category] && groupedModels[category].length > 0)
        .map((category) => {
          const order = modelOrderMap[category] || [];
          const modelsInCategory = groupedModels[category];
          // Preserve original order when no overrides are set; apply only explicit positions
          const positionById = new Map(order.map((id, idx) => [id, idx] as const));
          const orderedModels = [...modelsInCategory].sort((a, b) => {
            // Prioritize favorites first
            const aIsFavorite = preferredSet.has(a.value) ? 1 : 0;
            const bIsFavorite = preferredSet.has(b.value) ? 1 : 0;
            if (bIsFavorite !== aIsFavorite) return bIsFavorite - aIsFavorite;
            // Then apply custom order if set
            const ia = positionById.get(a.value);
            const ib = positionById.get(b.value);
            if (ia !== undefined && ib !== undefined) return ia - ib;
            if (ia !== undefined) return -1;
            if (ib !== undefined) return 1;
            return 0; // keep insertion order
          });
          return [category, orderedModels] as const;
        });

      if (isProUser) {
        const flat = normalizedByCategory.flatMap(([, ms]) => ms);
        return [['all', flat] as const];
      }

      return normalizedByCategory;
    }, [groupedModels, isProUser, modelCategoryOrder, modelOrderMap, preferredModels]);

    const currentModel = useMemo(
      () => availableModels.find((m) => m.value === selectedModel),
      [availableModels, selectedModel],
    );

    // Auto-switch away from restricted or paid models when necessary
    useEffect(() => {
      if (user === undefined) return;
      if (isSubscriptionLoading) return;

      const currentModelRequiresPro = requiresProSubscription(selectedModel);
      const currentModelRequiresMax = requiresMaxSubscription(selectedModel);
      const currentModelExists = availableModels.find((m) => m.value === selectedModel);
      const isCurrentModelRestricted = isModelRestrictedInRegion(selectedModel, countryCode || undefined);

      // If current model is restricted in user's region, switch to default
      if (isCurrentModelRestricted && selectedModel !== 'scira-default') {
        setSelectedModel('scira-default');
        return;
      }

      // If current model requires max but user is not max, switch to default
      if (user && currentModelExists && currentModelRequiresMax && !isMaxUser && selectedModel !== 'scira-default') {
        setSelectedModel('scira-default');
        return;
      }

      // If current model requires pro but user is not pro, switch to default.
      // Skip this branch for Max-only models because those are handled above.
      if (
        user &&
        currentModelExists &&
        currentModelRequiresPro &&
        !currentModelRequiresMax &&
        !isProUser &&
        selectedModel !== 'scira-default'
      ) {
        setSelectedModel('scira-default');
      }
    }, [selectedModel, isProUser, isMaxUser, isSubscriptionLoading, setSelectedModel, countryCode, user, currentModel]);

    const handleModelChange = useCallback(
      (value: string) => {
        const model = availableModels.find((m) => m.value === value);
        if (!model) return;

        const requiresAuth = requiresAuthentication(model.value) && !user;
        const requiresMax = requiresMaxSubscription(model.value) && !isMaxUser;
        const requiresPro = requiresProSubscription(model.value) && !isProUser;

        if (isSubscriptionLoading) {
          return;
        }

        if (requiresAuth) {
          haptics.trigger('warning');
          setSelectedAuthModel(model);
          setShowSignInDialog(true);
          return;
        }

        if (requiresMax) {
          haptics.trigger('warning');
          setSelectedProModel(model);
          setShowUpgradeDialog(true);
          return;
        }

        if (requiresPro) {
          haptics.trigger('warning');
          setSelectedProModel(model);
          setShowUpgradeDialog(true);
          return;
        }

        const credentialProvider = getCredentialProvider(model);
        if (!isModelProviderConfigured(credentialProvider)) {
          haptics.trigger('warning');
          notifyMissingKey(PROVIDERS[credentialProvider].name);
          return;
        }

        setSelectedModel(model.value.trim());
        haptics.trigger('selection');

        if (onModelSelect) {
          onModelSelect(model);
        }
      },
      [
        availableModels,
        user,
        isProUser,
        isMaxUser,
        isSubscriptionLoading,
        setSelectedModel,
        onModelSelect,
        haptics,
        isModelProviderConfigured,
        notifyMissingKey,
      ],
    );

    const handleMultiModelToggle = useCallback(
      (model: (typeof models)[0]) => {
        if (!setMultiSelectModels) return;
        haptics.trigger('selection');

        setMultiSelectModels((prev) => {
          const current = Array.isArray(prev) ? prev : [];
          if (current.some((choice) => choice.model === model.value)) {
            return current.filter((choice) => choice.model !== model.value);
          }

          if (current.length >= maxMultiSelectModels) {
            haptics.trigger('warning');
            sileo.error({ title: `Model council supports up to ${maxMultiSelectModels} models` });
            return current;
          }

          // Dedupe by model id in case localStorage already has duplicates.
          const withoutDupes = current.filter((choice) => choice.model !== model.value);
          return [...withoutDupes, { model: model.value, reasoning: false, label: model.label }];
        });
      },
      [haptics, maxMultiSelectModels, setMultiSelectModels],
    );

    const handleRemoveMultiModel = useCallback(
      (modelValue: string) => {
        if (!setMultiSelectModels) return;
        haptics.trigger('selection');
        setMultiSelectModels((prev) => {
          const current = Array.isArray(prev) ? prev : [];
          return current.filter((choice) => choice.model !== modelValue);
        });
      },
      [haptics, setMultiSelectModels],
    );

    // Get providers that have models in the current filtered set
    const activeProviders = useMemo(() => {
      const providerSet = new Set<ModelProvider>();
      for (const model of availableModels) {
        const provider = model.provider || getModelProvider(model.value, model.label);
        providerSet.add(provider);
      }
      return PROVIDER_ORDER.filter((p) => p === 'all' || providerSet.has(p as ModelProvider));
    }, [availableModels]);

    // Get model count per provider
    // 'all' count reflects preferred models filter, individual providers show their full count
    const providerModelCounts = useMemo(() => {
      const allBase =
        preferredModels && preferredModels.length > 0
          ? availableModels.filter((m) => preferredModels.includes(m.value))
          : availableModels;
      const counts: Record<string, number> = { all: allBase.length };
      for (const model of availableModels) {
        const provider = model.provider || getModelProvider(model.value, model.label);
        counts[provider] = (counts[provider] || 0) + 1;
      }
      return counts;
    }, [availableModels, preferredModels]);

    // Flat list of models to display (after provider filter applied)
    const displayModels = useMemo(() => {
      const modelsToDisplay = rankedModels && searchQuery.trim() ? rankedModels : visibleModelsForList;
      return modelsToDisplay;
    }, [rankedModels, searchQuery, visibleModelsForList]);

    // Reset focused index when search query, provider, or popover open state changes
    useEffect(() => {
      setFocusedIndex(-1);
    }, [searchQuery, selectedProvider]);

    // When popover opens, focus the currently selected model
    useEffect(() => {
      if (open) {
        const idx = displayModels.findIndex((m) => m.value === selectedModel);
        setFocusedIndex(idx >= 0 ? idx : 0);
      } else {
        setFocusedIndex(-1);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    // Scroll focused model into view
    useEffect(() => {
      if (focusedIndex < 0 || !modelListRef.current) return;
      const items = modelListRef.current.querySelectorAll<HTMLElement>('[data-model-index]');
      const item = items[focusedIndex];
      if (item) {
        item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }, [focusedIndex]);

    // Keyboard handler for model list navigation + provider cycling
    const handleModelListKeyDown = useCallback(
      (e: React.KeyboardEvent) => {
        const count = displayModels.length;

        // ArrowLeft / ArrowRight cycle through provider tabs
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          const providerCount = activeProviders.length;
          if (providerCount === 0) return;
          const currentIdx = activeProviders.indexOf(selectedProvider);
          let nextIdx: number;
          if (e.key === 'ArrowLeft') {
            nextIdx = currentIdx > 0 ? currentIdx - 1 : providerCount - 1;
          } else {
            nextIdx = currentIdx < providerCount - 1 ? currentIdx + 1 : 0;
          }
          setSelectedProvider(activeProviders[nextIdx]);
          // Scroll the provider button into view
          if (providerSidebarRef.current) {
            const buttons = providerSidebarRef.current.querySelectorAll<HTMLElement>('button');
            buttons[nextIdx]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          }
          return;
        }

        if (count === 0) return;

        switch (e.key) {
          case 'ArrowDown': {
            e.preventDefault();
            setFocusedIndex((prev) => (prev < count - 1 ? prev + 1 : 0));
            break;
          }
          case 'ArrowUp': {
            e.preventDefault();
            setFocusedIndex((prev) => (prev > 0 ? prev - 1 : count - 1));
            break;
          }
          case 'Enter': {
            e.preventDefault();
            if (focusedIndex >= 0 && focusedIndex < count) {
              const model = displayModels[focusedIndex];
              const needsAuth = requiresAuthentication(model.value) && !user;
              const needsMax = requiresMaxSubscription(model.value) && !isMaxUser;
              const needsPro = requiresProSubscription(model.value) && !isProUser;

              if (isSubscriptionLoading) return;

              if (needsAuth) {
                setSelectedAuthModel(model);
                setShowSignInDialog(true);
                return;
              }

              if (needsMax) {
                setSelectedProModel(model);
                setShowUpgradeDialog(true);
                return;
              }

              if (needsPro) {
                setSelectedProModel(model);
                setShowUpgradeDialog(true);
                return;
              }

              const credentialProvider = getCredentialProvider(model);
              if (!isModelProviderConfigured(credentialProvider)) {
                notifyMissingKey(PROVIDERS[credentialProvider].name);
                return;
              }

              if (isMultiSelectMode) {
                handleMultiModelToggle(model);
              } else {
                handleModelChange(model.value);
                setOpen(false);
              }
            }
            break;
          }
          case 'Home': {
            e.preventDefault();
            setFocusedIndex(0);
            break;
          }
          case 'End': {
            e.preventDefault();
            setFocusedIndex(count - 1);
            break;
          }
        }
      },
      [
        displayModels,
        focusedIndex,
        user,
        isProUser,
        isMaxUser,
        isSubscriptionLoading,
        handleModelChange,
        handleMultiModelToggle,
        isMultiSelectMode,
        activeProviders,
        selectedProvider,
        isModelProviderConfigured,
        notifyMissingKey,
      ],
    );

    // Model card component
    const renderModelCard = (model: (typeof models)[0], index: number) => {
      const requiresAuth = requiresAuthentication(model.value) && !user;
      const requiresMax = requiresMaxSubscription(model.value) && !isMaxUser;
      const requiresPro = requiresProSubscription(model.value) && !isProUser;
      const isLocked = requiresAuth || requiresPro || requiresMax;
      const modelProvider = model.provider || getModelProvider(model.value, model.label);
      const credentialProvider = getCredentialProvider(model);
      const needsApiKey = !isLocked && !isModelProviderConfigured(credentialProvider);
      const isSelected = isMultiSelectMode ? multiSelectedByModel.has(model.value) : selectedModel === model.value;
      const isAutoRouter = model.value === 'scira-auto';
      const isFocused = focusedIndex === index;

      const handleClick = () => {
        if (isSubscriptionLoading) return;

        if (requiresAuth) {
          setSelectedAuthModel(model);
          setShowSignInDialog(true);
          return;
        }

        if (requiresMax) {
          setSelectedProModel(model);
          setShowUpgradeDialog(true);
          return;
        }

        if (requiresPro) {
          setSelectedProModel(model);
          setShowUpgradeDialog(true);
          return;
        }

        if (needsApiKey) {
          notifyMissingKey(PROVIDERS[credentialProvider].name);
          return;
        }

        if (isMultiSelectMode) {
          handleMultiModelToggle(model);
        } else {
          handleModelChange(model.value);
          setOpen(false);
        }
      };

      return (
        <div
          key={model.value}
          id={`model-option-${model.value}`}
          data-model-index={index}
          role="option"
          aria-selected={isSelected}
          onClick={handleClick}
          onMouseEnter={() => setFocusedIndex(index)}
          className={cn(
            'group flex items-start gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer',
            'transition-all duration-150',
            isLocked ? 'opacity-50 hover:opacity-75' : 'hover:bg-accent/40 active:scale-[0.99]',
            isSelected && !isLocked && 'bg-primary/6 dark:bg-primary/8',
            isFocused && !isLocked && 'bg-accent/50 ring-1 ring-primary/20',
          )}
        >
          {/* Provider Icon */}
          <div
            className={cn(
              'shrink-0 mt-0.5 p-1.5 rounded-md transition-colors duration-150',
              isSelected
                ? 'bg-primary/12 text-primary'
                : 'bg-secondary/60 text-foreground/70 group-hover:bg-secondary/80',
            )}
          >
            {isAutoRouter ? (
              <MagicWandIcon size={isMobile ? 16 : 14} className={cn(isMobile ? 'size-4' : 'size-3.5')} />
            ) : (
              <ProviderIcon provider={modelProvider} size={isMobile ? 16 : 14} className="text-inherit!" />
            )}
          </div>

          {/* Model Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Model Name */}
              <span
                className={cn(
                  'font-medium truncate transition-colors duration-150',
                  isMobile ? 'text-sm' : 'text-xs',
                  isSelected && 'text-primary',
                )}
              >
                {searchQuery && !isMobile ? (
                  <span dangerouslySetInnerHTML={{ __html: buildHighlightHtml(model.label) }} />
                ) : (
                  model.label
                )}
              </span>

              {/* Badges */}
              {requiresMax && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-primary/10 text-primary leading-none">
                  MAX
                </span>
              )}
              {requiresPro && !isProUser && !requiresMax && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-primary/10 text-primary leading-none">
                  PRO
                </span>
              )}
              {requiresAuth && !user && <LockIcon className="size-3 text-muted-foreground/60" />}
              {needsApiKey && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 leading-none">
                      KEY
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    Requires a {PROVIDERS[modelProvider].name} API key — add one in Settings
                  </TooltipContent>
                </Tooltip>
              )}
              {isAutoRouter && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-primary/10 text-primary leading-none">
                  AUTO
                </span>
              )}
              {/* Favorite Star */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const isFav = preferredModels.includes(model.value);
                      if (isFav) {
                        setPreferredModels(preferredModels.filter((id) => id !== model.value));
                      } else {
                        setPreferredModels([...preferredModels, model.value]);
                      }
                    }}
                    className={cn(
                      'inline-flex items-center justify-center p-0.5 rounded transition-colors',
                      preferredModels.includes(model.value)
                        ? 'text-amber-500'
                        : 'text-muted-foreground/30 opacity-0 group-hover:opacity-100',
                      isMobile && 'opacity-100 p-1',
                    )}
                  >
                    <Star className={cn('size-3', preferredModels.includes(model.value) && 'fill-current')} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  {preferredModels.includes(model.value) ? 'Remove from favorites' : 'Add to favorites'}
                </TooltipContent>
              </Tooltip>
            </div>

            {/* Description */}
            <p
              className={cn(
                'text-muted-foreground/70 truncate mt-0.5 leading-snug',
                isMobile ? 'text-xs' : 'text-[10px]',
              )}
            >
              {model.description}
            </p>
          </div>

          {/* Right side: capabilities + check */}
          <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
            {/* Capability Icons */}
            <div className="flex items-center gap-0.5">
              {model.fast && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className={cn('p-0.5 rounded', isMobile && 'p-1')}>
                      <Zap className={cn('text-amber-500/70', isMobile ? 'size-3' : 'size-2.5')} />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    Fast
                  </TooltipContent>
                </Tooltip>
              )}
              {model.vision && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className={cn('p-0.5 rounded', isMobile && 'p-1')}>
                      <Eye className={cn('text-muted-foreground/50', isMobile ? 'size-3' : 'size-2.5')} />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    Vision
                  </TooltipContent>
                </Tooltip>
              )}
              {model.reasoning && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className={cn('p-0.5 rounded', isMobile && 'p-1')}>
                      <Brain className={cn('text-muted-foreground/50', isMobile ? 'size-3' : 'size-2.5')} />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    Reasoning
                  </TooltipContent>
                </Tooltip>
              )}
              {model.pdf && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className={cn('p-0.5 rounded', isMobile && 'p-1')}>
                      <FilePdf className={cn('text-muted-foreground/50', isMobile ? 'size-3' : 'size-2.5')} />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    PDF Support
                  </TooltipContent>
                </Tooltip>
              )}
            </div>

            {/* Selected Check */}
            {isSelected && !isLocked && (
              <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                <Check className="size-2.5 text-primary-foreground" strokeWidth={3} />
              </div>
            )}
          </div>
        </div>
      );
    };

    // Shared command content renderer with provider sidebar
    const renderModelCommandContent = () => (
      <TooltipProvider delayDuration={300}>
        <div className={cn('flex flex-1 min-h-0', isMobile ? 'flex-col' : 'flex-row h-full')}>
          {/* Provider Sidebar */}
          <div
            className={cn(
              'shrink-0 border-border/50 relative',
              isMobile ? 'flex flex-row border-b' : 'flex flex-col w-10 border-r',
            )}
          >
            <div
              ref={providerSidebarRef}
              onScroll={(e) => {
                const target = e.currentTarget;
                const isAtBottom = target.scrollHeight - target.scrollTop <= target.clientHeight + 10;
                setShowScrollIndicator(!isAtBottom);
              }}
              className={cn(
                isMobile
                  ? 'flex flex-row gap-0.5 px-2 py-1.5 overflow-x-auto'
                  : 'flex flex-col gap-0.5 p-1 overflow-y-auto flex-1',
              )}
            >
              {activeProviders.map((provider) => {
                const isAll = provider === 'all';
                const isActive = selectedProvider === provider;
                const count = providerModelCounts[provider] || 0;
                return (
                  <Tooltip key={provider}>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => {
                          haptics.trigger('selection');
                          setSelectedProvider(provider);
                        }}
                        tabIndex={-1}
                        className={cn(
                          'relative flex items-center justify-center rounded-md transition-all duration-150',
                          isMobile ? 'p-2 shrink-0' : 'p-1.5 w-full',
                          isActive
                            ? 'bg-primary/10 text-primary'
                            : 'hover:bg-accent/60 text-foreground/85 hover:text-foreground',
                        )}
                      >
                        <span className="relative">
                          {isAll ? (
                            <HugeiconsIcon icon={StarIcon} size={isMobile ? 16 : 14} />
                          ) : (
                            <ProviderIcon provider={provider as ModelProvider} size={isMobile ? 16 : 14} />
                          )}
                        </span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side={isMobile ? 'bottom' : 'left'} className="text-xs">
                      {isAll
                        ? preferredModels && preferredModels.length > 0
                          ? 'Favorites'
                          : 'All Models'
                        : PROVIDERS[provider as ModelProvider].name}{' '}
                      ({count})
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
            {/* Scroll fade indicator - desktop only */}
            {!isMobile && showScrollIndicator && (
              <div className="absolute bottom-0 left-0 right-0 h-8 pointer-events-none flex items-end justify-center pb-1 transition-opacity duration-300">
                <div className="absolute inset-0 bg-linear-to-t from-background via-background/80 to-transparent" />
                <ChevronDown className="size-3 text-muted-foreground/60 relative z-10 animate-bounce" />
              </div>
            )}
          </div>

          {/* Main Content */}
          <div className="flex flex-col min-w-0 min-h-0 flex-1 overflow-hidden">
            {/* Search Bar */}
            <div className="px-2 pt-2 pb-1.5 shrink-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground/50" />
                <input
                  type="text"
                  placeholder="Search models..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleModelListKeyDown}
                  autoFocus={!isMobile}
                  role="combobox"
                  aria-expanded={true}
                  aria-controls="model-listbox"
                  aria-activedescendant={
                    focusedIndex >= 0 ? `model-option-${displayModels[focusedIndex]?.value}` : undefined
                  }
                  className={cn(
                    'w-full pl-8 pr-3 py-1.5 text-xs rounded-lg',
                    'bg-secondary/30 border border-border/40',
                    'focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40',
                    'placeholder:text-muted-foreground/50',
                    'transition-[box-shadow,border-color] duration-200',
                  )}
                />
              </div>
            </div>

            {/* Provider Header */}
            {selectedProvider !== 'all' && (
              <div className="mx-2 mb-1 px-2 py-1.5 flex items-center gap-2 rounded-md bg-secondary/30 shrink-0">
                <ProviderIcon
                  provider={selectedProvider as ModelProvider}
                  size={13}
                  className="text-muted-foreground/70"
                />
                <span className="text-[11px] font-medium text-muted-foreground">
                  {PROVIDERS[selectedProvider as ModelProvider].name}
                </span>
                <span className="text-[10px] text-muted-foreground/50 ml-auto">
                  {providerModelCounts[selectedProvider] || 0} models
                </span>
              </div>
            )}

            {/* Always list multi-select choices so provider filters can't hide active members */}
            {isMultiSelectMode && (multiSelectModels?.length ?? 0) > 0 && (
              <div className="mx-2 mb-1.5 px-2 py-1.5 rounded-md border border-primary/15 bg-primary/5 shrink-0">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-medium text-primary/80 uppercase tracking-wider">
                    Selected
                  </span>
                  <span className="text-[10px] text-muted-foreground/70 tabular-nums">
                    {multiSelectModels!.length}/{maxMultiSelectModels}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {multiSelectModels!.map((choice) => {
                    const resolved =
                      availableModels.find((model) => model.value === choice.model) ||
                      getModelConfig(choice.model);
                    const label = choice.label || resolved?.label || choice.model;
                    const provider =
                      resolved?.provider || getModelProvider(choice.model, label);
                    const isOrphan = !resolved;
                    return (
                      <button
                        key={choice.model}
                        type="button"
                        onClick={() => handleRemoveMultiModel(choice.model)}
                        title={isOrphan ? `${label} (unavailable — click to remove)` : `Remove ${label}`}
                        className={cn(
                          'inline-flex items-center gap-1 max-w-full pl-1.5 pr-1 py-0.5 rounded-full text-[10px] font-medium',
                          'border transition-colors',
                          isOrphan
                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                            : 'border-border/60 bg-background/80 text-foreground/80 hover:border-destructive/40 hover:text-destructive',
                        )}
                      >
                        <ProviderIcon provider={provider} size={10} className="shrink-0 opacity-80" />
                        <span className="truncate">{label}</span>
                        <X className="size-2.5 shrink-0 opacity-60" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Model List */}
            <div
              ref={modelListRef}
              role="listbox"
              id="model-listbox"
              className="flex-1 overflow-y-auto px-1 py-0.5 min-h-0"
            >
              {displayModels.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 gap-2 px-4 text-center">
                  <Search className="size-5 text-muted-foreground/30" />
                  <p className="text-xs text-muted-foreground/60">
                    {availableModels.length === 0 ? 'No providers configured' : 'No models found'}
                  </p>
                  {availableModels.length === 0 && (
                    <Link href="/settings?tab=providers" className="text-xs text-primary hover:underline">
                      Add a provider API key in Settings
                    </Link>
                  )}
                </div>
              ) : (
                <div className="space-y-px">
                  {searchQuery.trim() && rankedModels && rankedModels.length > 0 && (
                    <div className="px-3 py-1 text-[10px] font-medium text-muted-foreground/60 uppercase tracking-wider">
                      Results
                    </div>
                  )}
                  {displayModels.map((model, index) => renderModelCard(model, index))}
                </div>
              )}
            </div>
          </div>
        </div>
      </TooltipProvider>
    );

    // Common trigger button component
    const currentModelProvider =
      currentModel?.provider || (currentModel ? getModelProvider(currentModel.value, currentModel.label) : undefined);
    const multiSelectedModels = useMemo(
      () =>
        (multiSelectModels || []).map((choice) => {
          const resolved =
            availableModels.find((model) => model.value === choice.model) || getModelConfig(choice.model);
          return {
            value: choice.model,
            label: choice.label || resolved?.label || choice.model,
            provider: resolved?.provider || getModelProvider(choice.model, choice.label || choice.model),
          } satisfies Pick<Model, 'value' | 'label' | 'provider'>;
        }),
      [availableModels, multiSelectModels],
    );

    const TriggerButton = React.forwardRef<
      React.ComponentRef<typeof Button>,
      React.ComponentPropsWithoutRef<typeof Button>
    >((props, ref) => (
      <Button
        ref={ref}
        type="button"
        variant="ghost"
        role="combobox"
        aria-expanded={open}
        size="sm"
        className={cn(
          'flex items-center gap-1.5 px-2.5 h-8 rounded-full',
          'bg-transparent text-foreground',
          'hover:bg-foreground/5! transition-all duration-200',
          'shadow-none',
          className,
        )}
        {...props}
      >
        {/* Mobile: show icon only */}
        <ProcessorIcon size={16} className="sm:hidden block" />

        {/* Desktop: show provider icon + label */}
        {isMultiSelectMode ? (
          <div className="items-center -space-x-1 sm:flex hidden">
            {multiSelectedModels.length === 0 ? (
              <AgentNetworkIcon width={14} height={14} className="text-foreground/70" />
            ) : (
              multiSelectedModels.slice(0, maxMultiSelectModels).map((model) => (
                <span
                  key={model.value}
                  className="flex items-center justify-center size-5 rounded-full bg-background border border-border/60"
                  title={model.label}
                >
                  <ProviderIcon
                    provider={model.provider || getModelProvider(model.value, model.label)}
                    size={11}
                  />
                </span>
              ))
            )}
          </div>
        ) : selectedModel === 'scira-auto' ? (
          <>
            <span className="text-[13px] font-medium sm:hidden">Auto</span>
            {autoRoutedModel ? (
              <div className="items-center gap-1.5 sm:flex hidden">
                {(() => {
                  const routedConfig = getModelConfig(autoRoutedModel.model);
                  const routedProvider =
                    routedConfig?.provider || getModelProvider(autoRoutedModel.model, routedConfig?.label || '');
                  return <ProviderIcon provider={routedProvider} size={14} className="text-foreground/70" />;
                })()}
                <span className="text-[13px] font-medium">
                  {getModelConfig(autoRoutedModel.model)?.label || autoRoutedModel.model}
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                  Auto
                </span>
              </div>
            ) : (
              <div className="items-center gap-1.5 sm:flex hidden">
                <MagicWandIcon size={14} className="text-foreground/70" />
                <span className="text-[13px] font-medium">Auto</span>
              </div>
            )}
          </>
        ) : (
          <div className="items-center gap-1.5 sm:flex hidden">
            {currentModelProvider && (
              <ProviderIcon provider={currentModelProvider} size={14} className="text-foreground/70" />
            )}
            <span className="text-[13px] font-medium">{currentModel?.label}</span>
          </div>
        )}
        <CaretDownIcon
          size={14}
          color="currentColor"
          strokeWidth={1.5}
          className={cn('transition-transform duration-200 opacity-50', open && 'rotate-180')}
        />
      </Button>
    ));

    TriggerButton.displayName = 'TriggerButton';

    // Refocus the main textarea when the model switcher closes (mobile drawer)
    const handleDrawerOpenChange = useCallback(
      (nextOpen: boolean) => {
        setOpen(nextOpen);
        if (nextOpen) haptics.trigger('light');
        if (!nextOpen) {
          requestAnimationFrame(() => {
            externalInputRef?.current?.focus();
          });
        }
      },
      [externalInputRef, haptics],
    );

    const handlePopoverOpenChange = useCallback(
      (nextOpen: boolean) => {
        setOpen(nextOpen);
        if (nextOpen) haptics.trigger('light');
      },
      [haptics],
    );

    return (
      <>
        {isMobile ? (
          <Drawer open={open} onOpenChange={handleDrawerOpenChange}>
            <DrawerTrigger asChild>
              <TriggerButton />
            </DrawerTrigger>
            <DrawerContent className="h-[85vh] flex flex-col">
              <DrawerHeader className="pb-2 shrink-0 p-2">
                <DrawerTitle className="text-left flex items-center gap-2.5 font-medium text-base">
                  <div className="p-1.5 rounded-lg bg-secondary/50">
                    <ProcessorIcon size={18} />
                  </div>
                  Select Model
                </DrawerTitle>
              </DrawerHeader>
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">{renderModelCommandContent()}</div>
            </DrawerContent>
          </Drawer>
        ) : (
          <Popover open={open} onOpenChange={handlePopoverOpenChange}>
            <Tooltip delayDuration={300}>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <TriggerButton />
                </PopoverTrigger>
              </TooltipTrigger>
              {!open && (
                <TooltipContent
                  side="bottom"
                  sideOffset={6}
                  className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
                >
                  <span className="font-medium text-[11px]">Switch model</span>
                  <Kbd className="ml-1.5 h-4 min-w-4 text-[10px]">⌘M</Kbd>
                </TooltipContent>
              )}
            </Tooltip>
            <PopoverContent
              className="w-[90vw] sm:w-[26em] max-w-[26em] h-[300px] p-0 font-sans rounded-lg bg-popover z-40 border border-border/60 shadow-none overflow-hidden"
              align="end"
              side="bottom"
              sideOffset={6}
              avoidCollisions={true}
              collisionPadding={12}
              onOpenAutoFocus={(e) => e.preventDefault()}
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                externalInputRef?.current?.focus();
              }}
            >
              {renderModelCommandContent()}
            </PopoverContent>
          </Popover>
        )}
        {/* Upgrade Dialog */}
        <Dialog
          open={showUpgradeDialog}
          onOpenChange={(nextOpen) => {
            // Prevent lifecycle/cleanup events from auto-closing this dialog.
            // We only allow explicit close actions (e.g. "Not now").
            if (nextOpen) setShowUpgradeDialog(true);
          }}
        >
          <DialogContent
            className="sm:max-w-[400px] p-0 gap-0 overflow-hidden"
            showCloseButton={false}
            onInteractOutside={(event) => event.preventDefault()}
            onFocusOutside={(event) => event.preventDefault()}
          >
            {/* Hero */}
            <div className="relative px-6 pt-8 pb-6 text-center">
              <div className="absolute inset-0 bg-[url('/placeholder.png')] bg-cover bg-center">
                <div className="absolute inset-0 bg-linear-to-t from-background via-background/80 to-background/40" />
              </div>
              <div className="relative z-10">
                {selectedProModel?.label ? (
                  <div className="space-y-1.5">
                    <p className="text-lg font-semibold tracking-tight">{selectedProModel.label}</p>
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="text-xs text-muted-foreground">requires</span>
                      {selectedRequiresMax ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary leading-none uppercase tracking-wider">
                          Max
                        </span>
                      ) : (
                        <ProBadge />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2">
                    <p className="text-3xl font-semibold tracking-tight font-be-vietnam-pro">scira</p>
                    <ProBadge />
                  </div>
                )}

                <div className="flex items-baseline justify-center gap-1.5 mt-4">
                  {selectedRequiresMax ? (
                    <span className="text-2xl font-bold">$60</span>
                  ) : pricing.usd.hasDiscount ? (
                    <>
                      <span className="text-sm text-muted-foreground line-through">${pricing.usd.originalPrice}</span>
                      <span className="text-2xl font-bold">${pricing.usd.finalPrice.toFixed(2)}</span>
                    </>
                  ) : (
                    <span className="text-2xl font-bold">${pricing.usd.finalPrice}</span>
                  )}
                  <span className="font-pixel text-[10px] text-muted-foreground/50 uppercase tracking-wider">/mo</span>
                </div>
              </div>
            </div>

            {/* Features */}
            <div className="px-6 pb-6 space-y-4">
              <div className="rounded-xl border border-border/60 overflow-hidden grid grid-cols-2">
                {(selectedRequiresMax
                  ? [
                      { title: 'All paid features', desc: 'Unlimited searches & more' },
                      { title: 'Claude 4.6 Opus', desc: 'Most advanced Anthropic LLM' },
                      { title: 'Claude 4.6 Opus Thinking', desc: 'With extended reasoning' },
                      { title: 'Claude 4.5 Opus', desc: 'Previous advanced LLM' },
                      { title: 'Claude 4.6 Sonnet', desc: 'Latest Sonnet model' },
                      { title: 'Claude 4.5 Haiku', desc: 'Fast and efficient' },
                      { title: '1M context window', desc: 'For Anthropic models' },
                      { title: 'Canvas support', desc: 'Visualization mode' },
                    ]
                  : [
                      { title: 'All standard AI models', desc: 'GPT-5.2, Gemini 3.1, Grok 4.1' },
                      { title: 'Unlimited searches', desc: 'No daily limits' },
                      { title: 'Research agent', desc: 'Multi-step deep analysis' },
                      { title: 'Voice mode', desc: 'Hands-free conversations' },
                      { title: 'XQL', desc: 'Natural language X search' },
                      { title: 'Lookout', desc: 'Scheduled monitoring' },
                      { title: 'Connectors', desc: 'Drive, Notion, OneDrive' },
                      { title: 'Prompt enhance', desc: 'AI-powered optimization' },
                    ]
                ).map((f, i) => (
                  <div
                    key={f.title}
                    className={cn(
                      'flex items-start gap-2 p-2.5',
                      i % 2 === 0 && 'border-r border-border/40',
                      i < 6 && 'border-b border-border/40',
                    )}
                  >
                    <CheckIcon className="size-3 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium leading-tight">{f.title}</p>
                      <p className="font-pixel text-[8px] text-muted-foreground/50 uppercase tracking-wider mt-0.5">
                        {f.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                onClick={() => {
                  window.location.href = '/pricing';
                }}
                className="w-full rounded-lg h-9"
              >
                {selectedRequiresMax ? 'Upgrade to Max' : 'Upgrade to Pro'}
              </Button>

              {selectedRequiresMax && isProUser && (
                <p className="text-[10px] text-center text-muted-foreground/60 leading-relaxed">
                  Your existing paid subscription will be automatically cancelled once Max is activated.
                </p>
              )}

              <div className="flex items-center justify-center gap-3">
                <p className="font-pixel text-[9px] text-muted-foreground/40 uppercase tracking-wider">
                  Cancel anytime · Secure payment
                </p>
              </div>

              <button
                onClick={() => setShowUpgradeDialog(false)}
                className="w-full text-xs text-muted-foreground/50 hover:text-muted-foreground transition-colors py-1"
              >
                Not now
              </button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Sign In Dialog */}
        <Dialog open={showSignInDialog} onOpenChange={setShowSignInDialog}>
          <DialogContent className="sm:max-w-[400px] p-0 gap-0 overflow-hidden" showCloseButton={false}>
            {/* Hero */}
            <div className="relative px-6 pt-8 pb-6 text-center">
              <div className="absolute inset-0 bg-[url('/placeholder.png')] bg-cover bg-center">
                <div className="absolute inset-0 bg-linear-to-t from-background via-background/80 to-background/40" />
              </div>
              <div className="relative z-10 space-y-1.5">
                <div className="w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-3">
                  <LockIcon className="w-5 h-5 text-muted-foreground" />
                </div>
                <p className="text-lg font-semibold tracking-tight">Sign in required</p>
                {selectedAuthModel?.label && (
                  <p className="font-pixel text-[10px] text-muted-foreground/50 uppercase tracking-wider">
                    for {selectedAuthModel.label}
                  </p>
                )}
              </div>
            </div>

            {/* Features */}
            <div className="px-6 pb-6 space-y-4">
              <div className="rounded-xl border border-border/60 overflow-hidden grid grid-cols-2">
                {[
                  { title: 'Better models', desc: 'GPT-5 Nano and more' },
                  { title: 'Search history', desc: 'Keep conversations' },
                  { title: 'Free to start', desc: 'No payment required' },
                  { title: 'All modes', desc: 'Web, X, Academic...' },
                ].map((f, i) => (
                  <div
                    key={f.title}
                    className={cn(
                      'flex items-start gap-2 p-2.5',
                      i % 2 === 0 && 'border-r border-border/40',
                      i < 2 && 'border-b border-border/40',
                    )}
                  >
                    <CheckIcon className="size-3 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium leading-tight">{f.title}</p>
                      <p className="font-pixel text-[8px] text-muted-foreground/50 uppercase tracking-wider mt-0.5">
                        {f.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                onClick={() => {
                  window.location.href = '/sign-in';
                }}
                className="w-full rounded-lg h-9"
              >
                Sign in
              </Button>

              <button
                onClick={() => setShowSignInDialog(false)}
                className="w-full text-xs text-muted-foreground/50 hover:text-muted-foreground transition-colors py-1"
              >
                Maybe later
              </button>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  },
);

ModelSwitcher.displayName = 'ModelSwitcher';

