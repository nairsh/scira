/* eslint-disable @next/next/no-img-element */
// /components/ui/form-component.tsx
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { sileo } from 'sileo';
import { useDebouncer } from '@tanstack/react-pacer';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import {
  models,
  requiresAuthentication,
  requiresProSubscription,
  getAcceptedFileTypes,
  shouldBypassRateLimits,
  supportsExtremeMode,
  supportsCanvasMode,
} from '@/ai/models';
import { Zap, AlertCircle, Lock } from 'lucide-react';
import { MagicEditIcon } from '@/components/ui/magic-edit-icon';
import { cn, SearchGroup, SearchGroupId, getSearchGroups, SearchProvider } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { getDiscountConfigAction } from '@/app/actions';
import { DiscountConfig } from '@/lib/discount';
import { SEARCH_LIMITS } from '@/lib/constants';
import { GripIcon } from '@/components/ui/grip';
import { AudioLinesIcon } from '@/components/ui/audio-lines';
import TextRotate from '@/components/ui/text-rotate';
import { useLocation } from '@/hooks/use-location';
import { useSyncedPreferences } from '@/hooks/use-synced-preferences';
import { useIsMobile } from '@/hooks/use-mobile';
import type { ConnectorProvider } from '@/lib/connectors';
import { useQueryClient } from '@tanstack/react-query';
import { listUserConnectorsAction } from '@/app/actions';
import { useWebHaptics } from 'web-haptics/react';

// Extracted sub-components and hooks
import {
  ModelSwitcher,
  ReasoningEffortControl,
  AttachmentPreview,
  ArrowUpIcon,
  StopIcon,
  ConnectorSelector,
  McpServerSelector,
  MAX_FILES,
  MAX_INPUT_CHARS,
  MAX_COUNCIL_MODELS,
  ProUpgradeDialog,
  SignInDialog,
  TemporaryChatHint,
  TriggerPopup,
  AutocompleteSuggestions,
  FileDropOverlay,
  PlusMenu,
  ActiveModeBadge,
  useFileUpload,
  useAudioTranscription,
  usePromptEnhance,
  stripTriggerFromInput,
  calculatePricing,
} from '@/components/chat-input';
import type { Attachment, FormComponentProps } from '@/components/chat-input/types';

const FormComponent: React.FC<FormComponentProps> = ({
  chatId,
  user,
  subscriptionData,
  input,
  setInput,
  attachments,
  setAttachments,
  sendMessage,
  fileInputRef,
  inputRef,
  stop,
  selectedModel,
  setSelectedModel,
  reasoningEffort,
  setReasoningEffort,
  resetSuggestedQuestions,
  lastSubmittedQueryRef,
  selectedGroup,
  setSelectedGroup,
  messages,
  status,
  setHasSubmitted,
  isLimitBlocked = false,
  onOpenSettings,
  usageData,
  selectedConnectors = [],
  setSelectedConnectors,
  isTemporaryChatEnabled,
  isTemporaryChat,
  isTemporaryChatLocked,
  setIsTemporaryChatEnabled,
  isMultiAgentModeEnabled = false,
  setIsMultiAgentModeEnabled,
  councilModels = [],
  setCouncilModels,
  autoRoutedModel,
  onBeforeSubmit,
}) => {
  const canvasEnabled = process.env.NEXT_PUBLIC_CANVAS_ENABLED === 'true';
  const mcpEnabled = process.env.NEXT_PUBLIC_MCP_ENABLED === 'true';
  const formQueryClient = useQueryClient();
  const isMounted = useRef(true);
  const isCompositionActive = useRef(false);
  const postSubmitFileInputRef = useRef<HTMLInputElement>(null);

  const [showUpgradeDialog, setShowUpgradeDialog] = useState(false);
  const [showSignInDialog, setShowSignInDialog] = useState(false);
  const [discountConfig, setDiscountConfig] = useState<DiscountConfig | null>(null);

  // Inline trigger popup state: '@' for sources, '/' for modes (extreme/connectors)
  const [triggerPopup, setTriggerPopup] = useState<'@' | '/' | null>(null);
  const [triggerFilter, setTriggerFilter] = useState('');
  const [triggerHighlightIndex, setTriggerHighlightIndex] = useState(0);
  const triggerPopupScrollRef = useRef<HTMLDivElement>(null);

  // Autocomplete suggestions state
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionIndex, setSuggestionIndex] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [plusMenuCanScroll, setPlusMenuCanScroll] = useState(true);
  const plusMenuScrollRef = useRef<HTMLDivElement>(null);
  const [sourcesSubmenuOpen, setSourcesSubmenuOpen] = useState(false);
  const location = useLocation();
  const isMobile = useIsMobile();
  const haptics = useWebHaptics();

  const handlePlusMenuScroll = useCallback(() => {
    const el = plusMenuScrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 12;
    setPlusMenuCanScroll(!atBottom);
  }, []);

  const handlePlusMenuOpenChange = useCallback(
    (nextOpen: boolean) => {
      setPlusMenuOpen(nextOpen);
      if (nextOpen) haptics.trigger('light');
    },
    [haptics],
  );

  // Reset scroll indicator when menu opens
  useEffect(() => {
    if (plusMenuOpen) {
      setPlusMenuCanScroll(true);
      // Check after render if content is actually scrollable
      requestAnimationFrame(() => {
        const el = plusMenuScrollRef.current;
        if (el) {
          setPlusMenuCanScroll(el.scrollHeight > el.clientHeight);
        }
      });
    }
  }, [plusMenuOpen]);

  const isProUser = Boolean(
    user?.isProUser || (subscriptionData?.hasSubscription && subscriptionData.subscription?.status === 'active'),
  );

  const isProcessing = useMemo(() => status === 'submitted' || status === 'streaming', [status]);

  const hasInteracted = useMemo(() => messages.length > 0, [messages.length]);

  // File upload hook
  const {
    isDragging,
    uploadQueue,
    handleFileChange,
    removeAttachment,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handlePaste,
  } = useFileUpload({
    attachments,
    setAttachments,
    selectedModel,
    setSelectedModel,
  });

  // Fetch discount config when needed (used by Pro upgrade dialog + enhance gate)
  const fetchDiscountConfigForm = useCallback(async () => {
    if (discountConfig) return; // Already fetched

    try {
      const config = await getDiscountConfigAction({
        isIndianUser: location.isIndia,
      });
      setDiscountConfig(config as DiscountConfig);
    } catch (error) {
      console.error('Failed to fetch discount config:', error);
    }
  }, [discountConfig, location.isIndia]);

  const handleRequireUpgrade = useCallback(() => {
    fetchDiscountConfigForm();
    setShowUpgradeDialog(true);
  }, [fetchDiscountConfigForm]);

  // Prompt enhance + typewriter hook
  const { isEnhancing, isTypewriting, isEnhancementActive, gripIconRef, handleEnhance } = usePromptEnhance({
    input,
    setInput,
    inputRef,
    isProcessing,
    haptics,
    isMounted,
    isProUser,
    onRequireUpgrade: handleRequireUpgrade,
  });

  // Audio transcription hook
  const { isRecording, audioLinesRef, handleRecord } = useAudioTranscription({
    user,
    setInput,
    setShowSignInDialog,
    haptics,
  });

  // Search groups for the plus menu
  const [searchProvider] = useSyncedPreferences<SearchProvider>('scira-search-provider', 'exa');
  const dynamicSearchGroups = useMemo(() => getSearchGroups(searchProvider), [searchProvider]);
  const [visibleModesOuter] = useSyncedPreferences<string[]>('scira-visible-modes', []);
  const [modeOrderOuter] = useSyncedPreferences<string[]>('scira-group-order', []);
  const isExtreme = selectedGroup === 'extreme';
  const extremeSearchCountExceeded = Boolean(
    !isProUser && usageData && usageData.extremeSearchCount >= SEARCH_LIMITS.EXTREME_SEARCH_LIMIT,
  );

  // Shared helper: sort groups by user-defined order (empty = default order)
  const applyModeOrder = useCallback(
    <T extends { id: string }>(groups: T[]): T[] => {
      if (!modeOrderOuter || modeOrderOuter.length === 0) return groups;
      const orderMap = new Map(modeOrderOuter.map((id, i) => [id, i]));
      return [...groups].sort((a, b) => {
        const ai = orderMap.get(a.id) ?? Infinity;
        const bi = orderMap.get(b.id) ?? Infinity;
        return ai - bi;
      });
    },
    [modeOrderOuter],
  );

  const plusMenuGroups = useMemo(() => {
    let filtered = dynamicSearchGroups.filter((group) => {
      if (!group.show) return false;
      if ('requireAuth' in group && group.requireAuth && !user) return false;
      if (group.id === 'extreme' || group.id === 'canvas' || group.id === 'mcp') return false;
      return true;
    });
    if (visibleModesOuter && visibleModesOuter.length > 0) {
      const modeSet = new Set(visibleModesOuter);
      filtered = filtered.filter((g) => modeSet.has(g.id));
    }
    return applyModeOrder(filtered);
  }, [dynamicSearchGroups, visibleModesOuter, user, applyModeOrder]);

  // Base groups for @ trigger (all visible groups)
  const sourceGroups = useMemo(() => {
    let allVisible = dynamicSearchGroups.filter((group) => {
      if (!group.show) return false;
      if ('requireAuth' in group && group.requireAuth && !user) return false;
      if (group.id === 'extreme' || group.id === 'connectors' || group.id === 'canvas' || group.id === 'mcp')
        return false;
      return true;
    });
    if (visibleModesOuter && visibleModesOuter.length > 0) {
      const modeSet = new Set(visibleModesOuter);
      allVisible = allVisible.filter((g) => modeSet.has(g.id));
    }
    return applyModeOrder(allVisible);
  }, [dynamicSearchGroups, visibleModesOuter, user, applyModeOrder]);

  // Base groups for / trigger (extreme, apps, model council, canvas)
  const modeGroups = useMemo(() => {
    const modeIds = new Set(['extreme', 'council']);
    if (canvasEnabled) modeIds.add('canvas');
    if (mcpEnabled) modeIds.add('mcp');
    const filtered = dynamicSearchGroups.filter((group) => {
      if (!group.show) return false;
      return modeIds.has(group.id);
    });
    const order = ['extreme', 'mcp', 'council', 'canvas'];
    return filtered.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }, [dynamicSearchGroups, canvasEnabled, mcpEnabled]);

  useEffect(() => {
    if (!setIsMultiAgentModeEnabled) return;
    if (selectedGroup === 'council') {
      if (!isEnhancing && !isTypewriting) {
        setIsMultiAgentModeEnabled(true);
      }
      return;
    }
    setIsMultiAgentModeEnabled(false);
  }, [selectedGroup, isEnhancing, isTypewriting, setIsMultiAgentModeEnabled]);

  // Active group list based on which trigger is open
  const triggerBaseGroups = triggerPopup === '/' ? modeGroups : sourceGroups;

  const filteredTriggerGroups = useMemo(() => {
    if (!triggerFilter) return triggerBaseGroups;
    const lower = triggerFilter.toLowerCase();
    return triggerBaseGroups.filter((g) => g.name.toLowerCase().includes(lower) || g.id.toLowerCase().includes(lower));
  }, [triggerBaseGroups, triggerFilter]);

  // Whether the temp/private toggle appears in the / trigger popup (only before chat starts)
  const showTempInTrigger = useMemo(() => {
    if (triggerPopup !== '/') return false;
    if (!user || hasInteracted) return false;
    if (!triggerFilter) return true;
    const lower = triggerFilter.toLowerCase();
    return 'temporary'.includes(lower) || 'private'.includes(lower);
  }, [triggerPopup, user, hasInteracted, triggerFilter]);

  const showMultiAgentInTrigger = useMemo(() => {
    if (triggerPopup !== '/') return false;
    if (!user || !setIsMultiAgentModeEnabled) return false;
    const isAlreadyInModeGroups = filteredTriggerGroups.some((group) => group.id === 'council');
    if (isAlreadyInModeGroups) return false;
    if (!triggerFilter) return true;
    const lower = triggerFilter.toLowerCase();
    return 'council'.includes(lower) || 'model council'.includes(lower) || 'compare'.includes(lower);
  }, [triggerPopup, user, setIsMultiAgentModeEnabled, triggerFilter, filteredTriggerGroups]);

  const triggerTotalItems =
    filteredTriggerGroups.length + (showMultiAgentInTrigger ? 1 : 0) + (showTempInTrigger ? 1 : 0);

  // Reset highlight when filter or trigger changes
  useEffect(() => {
    setTriggerHighlightIndex(0);
  }, [triggerFilter, triggerPopup]);

  // Auto-scroll highlighted item into view
  useEffect(() => {
    if (!triggerPopup) return;
    const container = triggerPopupScrollRef.current;
    if (!container) return;
    const item = container.querySelector(`[data-at-index="${triggerHighlightIndex}"]`);
    if (item) {
      item.scrollIntoView({ block: 'nearest' });
    }
  }, [triggerHighlightIndex, triggerPopup]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const pricing = useMemo(() => calculatePricing(discountConfig, location.isIndia), [discountConfig, location.isIndia]);

  // Global typing detection to auto-focus form
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      // Don't interfere if user is already typing in an input, textarea, or contenteditable
      const target = event.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.contentEditable === 'true' ||
        target.closest('[contenteditable="true"]')
      ) {
        return;
      }

      // Don't interfere with keyboard shortcuts (Ctrl/Cmd + key)
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      // Don't interfere with function keys, arrow keys, etc.
      if (
        event.key.length > 1 && // Multi-character keys like 'Enter', 'Escape', etc.
        !['Backspace', 'Delete', 'Space'].includes(event.key)
      ) {
        return;
      }

      // Don't focus if form is already focused
      if (inputRef.current && document.activeElement === inputRef.current) {
        return;
      }

      // Don't focus if recording is active
      if (isRecording) {
        return;
      }

      // Focus the input and add the typed character
      if (inputRef.current && event.key.length === 1) {
        inputRef.current.focus();
        // If it's a printable character, add it to the input
        if (event.key !== ' ' || input.length > 0) {
          // Allow space only if there's already content
          const newValue = input + event.key;
          setInput(newValue);
          event.preventDefault();

          // Check for @ or / trigger from global key handler
          if ((event.key === '@' || event.key === '/') && (input.length === 0 || /\s$/.test(input))) {
            setTriggerPopup(event.key as '@' | '/');
            setTriggerFilter('');
          }
        }
      }
    };

    document.addEventListener('keydown', handleGlobalKeyDown);

    return () => {
      document.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isRecording, input, setInput, inputRef]);

  // Autocomplete: in-memory cache for instant repeat lookups
  const suggestCacheRef = useRef<Map<string, string[]>>(new Map());

  const fetchSuggestions = useCallback(
    async (query: string) => {
      const q = query.trim().toLowerCase();
      if (hasInteracted || q.length < 1 || triggerPopup !== null) {
        setSuggestions([]);
        setShowSuggestions(false);
        return;
      }

      // Instant hit from memory cache
      const cached = suggestCacheRef.current.get(q);
      if (cached) {
        setSuggestions(cached);
        setSuggestionIndex(-1);
        setShowSuggestions(cached.length > 0);
        return;
      }

      // Abort any in-flight request
      suggestAbortRef.current?.abort();
      const controller = new AbortController();
      suggestAbortRef.current = controller;

      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('suggest failed');
        const data = await res.json();
        const items: string[] = Array.isArray(data?.suggestions) ? data.suggestions : [];
        if (!controller.signal.aborted) {
          // Cache the result (cap at 200 entries to avoid memory leak)
          if (suggestCacheRef.current.size > 200) {
            const firstKey = suggestCacheRef.current.keys().next().value;
            if (firstKey) suggestCacheRef.current.delete(firstKey);
          }
          suggestCacheRef.current.set(q, items);
          setSuggestions(items);
          setSuggestionIndex(-1);
          setShowSuggestions(items.length > 0);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setShowSuggestions(false);
        }
      }
    },
    [hasInteracted, triggerPopup],
  );

  const suggestDebouncer = useDebouncer(fetchSuggestions, { wait: 50, key: 'autocomplete' });

  // Cleanup abort controller on unmount
  useEffect(() => {
    return () => {
      suggestAbortRef.current?.abort();
    };
  }, []);

  // Hide suggestions when messages appear (conversation started)
  useEffect(() => {
    if (hasInteracted) {
      setSuggestions([]);
      setShowSuggestions(false);
      suggestAbortRef.current?.abort();
    }
  }, [hasInteracted]);

  const handleInput = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      event.preventDefault();
      const newValue = event.target.value;
      const cursorPos = event.target.selectionStart ?? newValue.length;

      if (newValue.length > MAX_INPUT_CHARS) {
        setInput(newValue);
        sileo.error({ title: `Your input exceeds the maximum of ${MAX_INPUT_CHARS} characters.` });
      } else {
        setInput(newValue);
      }

      // Detect @ or / trigger for inline popup
      // Walk backwards from cursor to find an active trigger character
      let foundTrigger: '@' | '/' | null = null;
      let triggerPos = -1;
      for (let i = cursorPos - 1; i >= 0; i--) {
        if (newValue[i] === '@' || newValue[i] === '/') {
          // Trigger must be at start of input or preceded by whitespace
          if (i === 0 || /\s/.test(newValue[i - 1])) {
            foundTrigger = newValue[i] as '@' | '/';
            triggerPos = i;
          }
          break;
        }
        // Stop at whitespace — no trigger in this word
        if (/\s/.test(newValue[i])) break;
      }

      if (foundTrigger && triggerPos !== -1) {
        const filter = newValue.slice(triggerPos + 1, cursorPos);
        setTriggerFilter(filter);
        setTriggerPopup(foundTrigger);
        // Hide autocomplete when trigger popup is active
        setShowSuggestions(false);
      } else {
        setTriggerPopup(null);
        setTriggerFilter('');
        // Trigger autocomplete fetch (debounced)
        suggestDebouncer.maybeExecute(newValue);
      }
    },
    [setInput, suggestDebouncer],
  );

  const handleGroupSelect = useCallback(
    (group: SearchGroup) => {
      if (!isEnhancing && !isTypewriting) {
        setSelectedGroup(group.id);
        setIsMultiAgentModeEnabled?.(group.id === 'council');

        if (group.id === 'council') {
          return;
        }

        // Auto-switch to extreme-enabled model when extreme mode is selected
        if (group.id === 'extreme' && !supportsExtremeMode(selectedModel)) {
          const extremeModels = models.filter((model) => {
            if (!supportsExtremeMode(model.value)) return false;
            if (requiresAuthentication(model.value) && !user) return false;
            if (requiresProSubscription(model.value) && !isProUser) return false;
            return true;
          });

          if (extremeModels.length > 0) {
            const defaultModel = extremeModels.find((m) => m.value === 'scira-default');
            const firstFreeModel = extremeModels.find((m) => !m.pro);
            const targetModel = defaultModel || firstFreeModel || extremeModels[0];
            setSelectedModel(targetModel.value);
            sileo.info({
              title: `Switched to ${targetModel.label} for extreme mode`,
              description: 'Model automatically changed for extreme search',
              icon: <Zap className="h-4 w-4" />,
            });
          }
        }

        // Auto-switch to canvas-supported model when canvas mode is selected
        if (group.id === 'canvas' && !supportsCanvasMode(selectedModel)) {
          const canvasModels = models.filter((m) => supportsCanvasMode(m.value));
          const preferred = canvasModels.find((m) => m.value === 'scira-code') || canvasModels[0];
          if (preferred) {
            setSelectedModel(preferred.value);
            sileo.info({
              title: `Switched to ${preferred.label} for canvas mode`,
              description: 'Model automatically changed for canvas mode',
              icon: <Zap className="h-4 w-4" />,
            });
          }
        }

        inputRef.current?.focus();
      }
    },
    [
      setSelectedGroup,
      inputRef,
      isEnhancing,
      isTypewriting,
      selectedModel,
      setSelectedModel,
      user,
      isProUser,
      setIsMultiAgentModeEnabled,
    ],
  );

  // Handle trigger popup group selection: switch mode + strip the trigger text from input
  const handleTriggerSelect = useCallback(
    (group: SearchGroup) => {
      // Check pro requirement
      if ('requirePro' in group && group.requirePro && !isProUser) {
        setTriggerPopup(null);
        setTriggerFilter('');
        setShowUpgradeDialog(true);
        return;
      }

      handleGroupSelect(group);

      // Strip the trigger text (@ or /) from input
      stripTriggerFromInput(inputRef.current, triggerPopup, setInput, inputRef);

      setTriggerPopup(null);
      setTriggerFilter('');
    },
    [handleGroupSelect, inputRef, setInput, isProUser, triggerPopup],
  );

  // Handle temp/private toggle from / trigger popup
  const handleTriggerTempSelect = useCallback(() => {
    if (!isTemporaryChatLocked) {
      setIsTemporaryChatEnabled((prev: boolean) => !prev);
    }

    // Strip the trigger text (/) from input
    stripTriggerFromInput(inputRef.current, triggerPopup, setInput, inputRef);

    setTriggerPopup(null);
    setTriggerFilter('');
  }, [isTemporaryChatLocked, setIsTemporaryChatEnabled, triggerPopup, inputRef, setInput]);

  const handleTriggerMultiAgentSelect = useCallback(() => {
    if (!setIsMultiAgentModeEnabled) return;

    const isTurningOff = selectedGroup === 'council' || isMultiAgentModeEnabled;
    setSelectedGroup(isTurningOff ? 'web' : 'council');
    setIsMultiAgentModeEnabled(!isTurningOff);

    stripTriggerFromInput(inputRef.current, triggerPopup, setInput, inputRef);

    setTriggerPopup(null);
    setTriggerFilter('');
  }, [
    setIsMultiAgentModeEnabled,
    isProUser,
    triggerPopup,
    inputRef,
    setInput,
    setShowUpgradeDialog,
    setSelectedGroup,
    isMultiAgentModeEnabled,
    selectedGroup,
  ]);

  const handleConnectorToggle = useCallback(
    (provider: ConnectorProvider) => {
      if (!setSelectedConnectors) return;

      setSelectedConnectors((prev) => {
        if (prev.includes(provider)) {
          return prev.filter((p) => p !== provider);
        } else {
          return [...prev, provider];
        }
      });
    },
    [setSelectedConnectors],
  );

  // Plus menu group select with pro/auth/connector guards
  const handlePlusMenuGroupSelect = useCallback(
    async (group: SearchGroup) => {
      // Check if this is a Pro-only group and user is not Pro
      if ('requirePro' in group && group.requirePro && !isProUser) {
        haptics.trigger('warning');
        setPlusMenuOpen(false);
        setShowUpgradeDialog(true);
        return;
      }

      // Check if connectors group is selected but no connectors are connected
      if (group.id === 'connectors' && user && onOpenSettings && isProUser) {
        try {
          const result = await listUserConnectorsAction();
          if (result.success && result.connections.length === 0) {
            onOpenSettings('connectors');
            setPlusMenuOpen(false);
            return;
          }
        } catch (error) {
          console.error('Error checking connectors:', error);
        }
      }

      haptics.trigger('selection');
      handleGroupSelect(group);
      setPlusMenuOpen(false);
    },
    [isProUser, user, onOpenSettings, handleGroupSelect, haptics],
  );

  // Deep research (extreme) toggle from plus menu
  const handlePlusMenuExtreme = useCallback(() => {
    if (isExtreme) {
      haptics.trigger('selection');
      // Switch back to web mode
      const chatGroup = dynamicSearchGroups.find((g) => g.id === 'chat');
      if (chatGroup) handleGroupSelect(chatGroup);
    } else {
      if (!user) {
        haptics.trigger('warning');
        window.location.href = '/sign-in';
        setPlusMenuOpen(false);
        return;
      }
      if (!isProUser && extremeSearchCountExceeded) {
        haptics.trigger('warning');
        setPlusMenuOpen(false);
        setShowUpgradeDialog(true);
        return;
      }
      haptics.trigger('selection');
      const extremeGroup = dynamicSearchGroups.find((g) => g.id === 'extreme');
      if (extremeGroup) handleGroupSelect(extremeGroup);
    }
    setPlusMenuOpen(false);
  }, [isExtreme, dynamicSearchGroups, handleGroupSelect, user, isProUser, extremeSearchCountExceeded, haptics]);

  useEffect(() => {
    if (status !== 'ready' && inputRef.current) {
      const focusTimeout = setTimeout(() => {
        if (isMounted.current && inputRef.current) {
          inputRef.current.focus({
            preventScroll: true,
          });
        }
      }, 300);

      return () => clearTimeout(focusTimeout);
    }
  }, [status, inputRef]);

  const updateChatUrl = useCallback(
    (chatIdToAdd: string) => {
      if (!user) {
        return;
      }
      const currentPath = window.location.pathname;
      if (currentPath === '/' || currentPath === '/new') {
        window.history.pushState({}, '', `/search/${chatIdToAdd}`);
      }
    },
    [user],
  );

  const executeSubmit = useCallback(() => {
    if (status !== 'ready') {
      haptics.trigger('warning');
      sileo.error({
        title: 'Please wait for the current response to complete',
        description: 'Wait for the current message to finish',
        icon: <AlertCircle className="h-4 w-4" />,
      });
      return;
    }

    if (isRecording) {
      haptics.trigger('warning');
      sileo.error({
        title: 'Please stop recording before submitting',
        description: 'Stop the voice recording first',
        icon: <AlertCircle className="h-4 w-4" />,
      });
      return;
    }

    const shouldBypassLimitsForThisModel = shouldBypassRateLimits(selectedModel, user);

    if ((isMultiAgentModeEnabled || selectedGroup === 'council') && councilModels.length < 2) {
      haptics.trigger('warning');
      sileo.error({
        title: 'Select council models first',
        description: 'Pick at least 2 models in the selector on the right to run a Model Council',
        icon: <AlertCircle className="h-4 w-4" />,
      });
      return;
    }

    if (isLimitBlocked && !shouldBypassLimitsForThisModel) {
      haptics.trigger('warning');
      sileo.error({
        title: 'Daily search limit reached',
        description: 'Upgrade to Pro for unlimited searches',
        icon: <Lock className="h-4 w-4" />,
      });
      return;
    }

    if (input.length > MAX_INPUT_CHARS) {
      haptics.trigger('error');
      sileo.error({
        title: `Input exceeds ${MAX_INPUT_CHARS} characters`,
        description: 'Please shorten your message',
        icon: <AlertCircle className="h-4 w-4" />,
      });
      return;
    }

    if (selectedGroup === 'mcp') {
      const mcpCache = formQueryClient.getQueryData<{
        servers: Array<{ isEnabled: boolean; authType: string; isOAuthConnected: boolean }>;
      }>(['mcpServers', user?.id]);
      const hasEnabledApp = mcpCache?.servers?.some((s) => {
        const ready = s.authType !== 'oauth' || s.isOAuthConnected;
        return s.isEnabled && ready;
      });
      if (!hasEnabledApp) {
        haptics.trigger('warning');
        sileo.error({
          title: 'No apps enabled',
          description: 'Enable at least one app to use this mode',
          icon: <AlertCircle className="h-4 w-4" />,
        });
        return;
      }
    }

    if (input.trim() || attachments.length > 0) {
      haptics.trigger('medium');

      onBeforeSubmit?.();
      setHasSubmitted(true);
      lastSubmittedQueryRef.current = input.trim();

      // Keep URL in sync as soon as submit starts for authenticated users.
      if (!isTemporaryChatEnabled) {
        updateChatUrl(chatId);
      }

      // Send the message
      sendMessage({
        role: 'user',
        parts: [
          ...attachments.map((attachment) => ({
            type: 'file' as const,
            url: attachment.url,
            name: attachment.name,
            mediaType: attachment.contentType || attachment.mediaType || '',
            ...(attachment.fileId ? { fileId: attachment.fileId } : {}),
          })),
          {
            type: 'text',
            text: input,
          },
        ],
      });

      setInput('');
      // Immediately reset textarea height to avoid jank from debounced resize
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
        inputRef.current.style.overflowY = 'hidden';
      }
      setAttachments([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      resetSuggestedQuestions();

      // Clear autocomplete suggestions on submit
      setSuggestions([]);
      setShowSuggestions(false);
      setSuggestionIndex(-1);
      suggestAbortRef.current?.abort();

      // Handle iOS keyboard behavior differently
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIOS) {
        inputRef.current?.blur();
      } else {
        inputRef.current?.focus();
      }
    } else {
      haptics.trigger('error');
      sileo.error({ title: 'Please enter a search query or attach an image.' });
    }
  }, [
    haptics,
    status,
    isRecording,
    selectedModel,
    user,
    isLimitBlocked,
    input,
    attachments,
    sendMessage,
    updateChatUrl,
    chatId,
    isTemporaryChatEnabled,
    setInput,
    setAttachments,
    fileInputRef,
    resetSuggestedQuestions,
    inputRef,
    setHasSubmitted,
    lastSubmittedQueryRef,
    isMultiAgentModeEnabled,
    selectedGroup,
    councilModels,
    formQueryClient,
    onBeforeSubmit,
  ]);

  const submitForm = useCallback(() => executeSubmit(), [executeSubmit]);

  const triggerFileInput = useCallback(() => {
    if (attachments.length >= MAX_FILES) {
      sileo.error({ title: `You can only attach up to ${MAX_FILES} images.` });
      return;
    }

    if (status === 'ready') {
      postSubmitFileInputRef.current?.click();
    } else {
      fileInputRef.current?.click();
    }
  }, [attachments.length, status, fileInputRef]);

  // ⌘U shortcut to upload files
  useEffect(() => {
    const handleFileShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'u') {
        event.preventDefault();
        triggerFileInput();
      }
    };
    document.addEventListener('keydown', handleFileShortcut);
    return () => document.removeEventListener('keydown', handleFileShortcut);
  }, [triggerFileInput]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // When autocomplete suggestions are showing, intercept navigation keys
      if (showSuggestions && suggestions.length > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSuggestionIndex((prev) => (prev + 1) % suggestions.length);
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSuggestionIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
          return;
        }
        if (event.key === 'Enter' && !isCompositionActive.current && suggestionIndex >= 0) {
          event.preventDefault();
          setInput(suggestions[suggestionIndex]);
          setSuggestions([]);
          setShowSuggestions(false);
          setSuggestionIndex(-1);
          return;
        }
        if (event.key === 'Tab' && suggestionIndex >= 0) {
          event.preventDefault();
          setInput(suggestions[suggestionIndex]);
          setSuggestions([]);
          setShowSuggestions(false);
          setSuggestionIndex(-1);
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setShowSuggestions(false);
          setSuggestionIndex(-1);
          return;
        }
      }

      // When trigger popup is open, intercept navigation keys
      if (triggerPopup && triggerTotalItems > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setTriggerHighlightIndex((prev) => (prev + 1) % triggerTotalItems);
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setTriggerHighlightIndex((prev) => (prev - 1 + triggerTotalItems) % triggerTotalItems);
          return;
        }
        if (event.key === 'Enter' && !isCompositionActive.current) {
          event.preventDefault();
          if (triggerHighlightIndex < filteredTriggerGroups.length) {
            handleTriggerSelect(filteredTriggerGroups[triggerHighlightIndex]);
          } else if (showMultiAgentInTrigger && triggerHighlightIndex === filteredTriggerGroups.length) {
            handleTriggerMultiAgentSelect();
          } else if (
            showTempInTrigger &&
            triggerHighlightIndex === filteredTriggerGroups.length + (showMultiAgentInTrigger ? 1 : 0)
          ) {
            handleTriggerTempSelect();
          }
          return;
        }
        if (event.key === 'Tab') {
          event.preventDefault();
          if (triggerHighlightIndex < filteredTriggerGroups.length) {
            handleTriggerSelect(filteredTriggerGroups[triggerHighlightIndex]);
          } else if (showMultiAgentInTrigger && triggerHighlightIndex === filteredTriggerGroups.length) {
            handleTriggerMultiAgentSelect();
          } else if (
            showTempInTrigger &&
            triggerHighlightIndex === filteredTriggerGroups.length + (showMultiAgentInTrigger ? 1 : 0)
          ) {
            handleTriggerTempSelect();
          }
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setTriggerPopup(null);
          setTriggerFilter('');
          return;
        }
      }

      if (event.key === 'Enter' && !isCompositionActive.current) {
        if (isMobile) {
          // On mobile, allow Enter to create new lines only
          // Don't submit the form - users should use the send button
          // Just let the default behavior happen (newline insertion)
          return;
        } else {
          // Desktop behavior: Enter submits, Shift+Enter creates newline
          if (event.shiftKey) {
            event.stopPropagation();
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          // Route Enter through submitForm so keyboard + button follow
          // the same debounced submit path.
          submitForm();
        }
      }
    },
    [
      submitForm,
      isMobile,
      triggerPopup,
      filteredTriggerGroups,
      triggerHighlightIndex,
      triggerTotalItems,
      showTempInTrigger,
      showMultiAgentInTrigger,
      handleTriggerSelect,
      handleTriggerTempSelect,
      handleTriggerMultiAgentSelect,
      showSuggestions,
      suggestions,
      suggestionIndex,
      setInput,
    ],
  );

  const resizeTextarea = useCallback(() => {
    if (!inputRef.current) return;

    const target = inputRef.current;
    const maxHeight = 300;

    // Save scroll positions so the "height = auto" collapse doesn't cause a
    // visible page jump while the browser recalculates layout.
    const prevWindowScroll = window.scrollY;
    const prevTextareaScroll = target.scrollTop;

    target.style.height = 'auto';

    const scrollHeight = target.scrollHeight;

    if (scrollHeight > maxHeight) {
      target.style.height = `${maxHeight}px`;
      target.style.overflowY = 'auto';
    } else {
      target.style.height = `${scrollHeight}px`;
      target.style.overflowY = 'hidden';
    }

    // Restore positions that may have shifted during the collapse.
    window.scrollTo({ top: prevWindowScroll });
    target.scrollTop = prevTextareaScroll;

    // Keep the cursor visible when typing at the end of a long prompt.
    if (target.selectionStart === target.value.length) {
      target.scrollTop = target.scrollHeight;
    }
  }, [inputRef]);

  // Resize textarea when input value changes using rAF for immediate visual response
  const resizeRafRef = useRef<number>(0);
  useEffect(() => {
    cancelAnimationFrame(resizeRafRef.current);
    resizeRafRef.current = requestAnimationFrame(resizeTextarea);
    return () => cancelAnimationFrame(resizeRafRef.current);
  }, [input, resizeTextarea]);

  // Handle cursor positioning: move to end if cursor is at start when textarea has value
  // This handles both initial mount (from localStorage) and external value changes (example selection)
  const handleTextareaFocus = useCallback(
    (e: React.FocusEvent<HTMLTextAreaElement>) => {
      const textarea = e.target;
      if (textarea.value.length > 0 && textarea.selectionStart === 0 && textarea.selectionEnd === 0) {
        // Cursor is at start, move it to end
        const length = textarea.value.length;
        textarea.setSelectionRange(length, length);
      }
      // Re-show suggestions on focus if we have them
      if (suggestions.length > 0 && !hasInteracted) {
        setShowSuggestions(true);
      }
    },
    [suggestions.length, hasInteracted],
  );

  const handleTextareaBlur = useCallback(() => {
    // Delay hiding to allow click-through on suggestion items (onMouseDown fires before blur)
    setTimeout(() => {
      setShowSuggestions(false);
    }, 150);
  }, []);

  // Fetch discount config when upgrade dialog opens (pricing display)
  useEffect(() => {
    if (showUpgradeDialog) {
      fetchDiscountConfigForm();
    }
  }, [showUpgradeDialog, fetchDiscountConfigForm]);

  return (
    <div className={cn('flex flex-col w-full max-w-2xl mx-auto')}>
      <TooltipProvider>
        <div
          data-no-haptics
          className={cn(
            'relative w-full flex flex-col gap-1 rounded-xl transition-all duration-300 font-sans!',
            hasInteracted ? 'z-50' : 'z-10',
            isDragging && 'ring-1 ring-border',
            attachments.length > 0 || uploadQueue.length > 0
              ? 'bg-muted border border-ring/20 p-1 shadow-none!'
              : 'bg-transparent',
          )}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <FileDropOverlay isDragging={isDragging} />

          <input
            type="file"
            className="hidden"
            ref={fileInputRef}
            multiple
            onChange={handleFileChange}
            accept={getAcceptedFileTypes()}
            tabIndex={-1}
          />
          <input
            type="file"
            className="hidden"
            ref={postSubmitFileInputRef}
            multiple
            onChange={handleFileChange}
            accept={getAcceptedFileTypes()}
            tabIndex={-1}
          />

          {(attachments.length > 0 || uploadQueue.length > 0) && (
            <div className="flex flex-row gap-2 overflow-x-auto py-2 max-h-28 z-10 px-1 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
              {attachments.map((attachment, index) => (
                <AttachmentPreview
                  key={attachment.url}
                  attachment={attachment}
                  onRemove={() => removeAttachment(index)}
                  isUploading={false}
                />
              ))}
              {uploadQueue.map((filename) => (
                <AttachmentPreview
                  key={filename}
                  attachment={
                    {
                      url: '',
                      name: filename,
                      contentType: '',
                      size: 0,
                    } as Attachment
                  }
                  onRemove={() => {}}
                  isUploading={true}
                />
              ))}
            </div>
          )}

          {/* Form container */}
          <div className="relative" data-form-container>
            {triggerPopup && (
              <TriggerPopup
                triggerPopup={triggerPopup}
                triggerTotalItems={triggerTotalItems}
                filteredTriggerGroups={filteredTriggerGroups}
                triggerHighlightIndex={triggerHighlightIndex}
                setTriggerHighlightIndex={setTriggerHighlightIndex}
                triggerPopupScrollRef={triggerPopupScrollRef}
                selectedGroup={selectedGroup}
                isMultiAgentModeEnabled={isMultiAgentModeEnabled}
                isProUser={isProUser}
                showTempInTrigger={showTempInTrigger}
                showMultiAgentInTrigger={showMultiAgentInTrigger}
                isTemporaryChat={isTemporaryChat}
                isTemporaryChatLocked={isTemporaryChatLocked}
                handleTriggerSelect={handleTriggerSelect}
                handleTriggerTempSelect={handleTriggerTempSelect}
                handleTriggerMultiAgentSelect={handleTriggerMultiAgentSelect}
              />
            )}

            {/* Shadow-like background blur effect */}
            <div className="absolute -inset-1 rounded-2xl bg-primary/3 dark:bg-primary/3 blur-sm! pointer-events-none z-9999 shadow" />
            <div
              className={cn(
                'relative rounded-xl bg-muted! border border-ring/10 focus-within:border-ring/5 transition-colors duration-200',
                (isEnhancing || isTypewriting) && 'bg-muted!',
                showSuggestions &&
                  suggestions.length > 0 &&
                  !hasInteracted &&
                  !triggerPopup &&
                  attachments.length === 0 &&
                  uploadQueue.length === 0 &&
                  'rounded-b-none border-b-transparent',
              )}
            >
              {isRecording ? (
                <Textarea
                  ref={inputRef}
                  placeholder=""
                  value="◉ Recording..."
                  disabled={true}
                  className={cn(
                    'w-full rounded-xl rounded-b-none md:text-base!',
                    'text-base leading-relaxed',
                    'bg-muted!',
                    'border-0!',
                    'text-muted-foreground!',
                    'focus:ring-0! focus-visible:ring-0!',
                    'min-h-0!',
                    'px-4! py-3.5!',
                    'touch-manipulation',
                    'whatsize!',
                    'text-center',
                    'cursor-not-allowed',
                    'shadow-none!',
                  )}
                  style={{
                    WebkitUserSelect: 'text',
                    WebkitTouchCallout: 'none',
                    minHeight: undefined,
                    resize: 'none',
                  }}
                  rows={1}
                />
              ) : (
                <Textarea
                  ref={inputRef}
                  placeholder={
                    isEnhancing
                      ? '✨ Enhancing your prompt...'
                      : isTypewriting
                        ? '✨ Writing enhanced prompt...'
                        : hasInteracted
                          ? 'Ask a follow-up...'
                          : '' // rotating overlay handles the empty home state
                  }
                  value={input}
                  onChange={handleInput}
                  onFocus={handleTextareaFocus}
                  onBlur={handleTextareaBlur}
                  disabled={isEnhancing || isTypewriting}
                  onInput={resizeTextarea}
                  className={cn(
                    'w-full rounded-xl rounded-b-none text-[16px]!',
                    'leading-normal',
                    'border-0!',
                    'text-foreground!',
                    'focus:ring-0! focus-visible:ring-0!',
                    'min-h-0!',
                    'px-4! py-3.5!',
                    'touch-manipulation',
                    'whatsize!',
                    'shadow-none!',
                    'transition-colors duration-200',
                    // transparent when overlay is active so TextRotate shows through
                    !input && !hasInteracted && !isEnhancing && !isTypewriting && !isRecording
                      ? 'bg-transparent!'
                      : 'bg-muted!',
                    (isEnhancing || isTypewriting) && 'text-muted-foreground cursor-wait',
                  )}
                  style={{
                    WebkitUserSelect: 'text',
                    WebkitTouchCallout: 'none',
                    minHeight: undefined,
                    resize: 'none',
                  }}
                  rows={1}
                  autoFocus={!isEnhancing && !isTypewriting}
                  onCompositionStart={() => (isCompositionActive.current = true)}
                  onCompositionEnd={() => (isCompositionActive.current = false)}
                  onKeyDown={isEnhancing || isTypewriting ? undefined : handleKeyDown}
                  onPaste={isEnhancing || isTypewriting ? undefined : handlePaste}
                />
              )}

              {/* Rotating placeholder overlay — after textarea in DOM so it stacks on top */}
              {!isRecording && !input && !isEnhancing && !isTypewriting && !hasInteracted && (
                <div className="absolute top-0 left-0 right-0 pointer-events-none z-10 px-4 py-[14px]">
                  <TextRotate
                    texts={['Ask anything...', 'Type @ for sources or / for modes']}
                    rotationInterval={3000}
                    splitBy="words"
                    staggerDuration={0.04}
                    staggerFrom="first"
                    transition={{ type: 'spring', damping: 30, stiffness: 400 }}
                    mainClassName="text-[16px] leading-normal text-muted-foreground/90 font-sans"
                  />
                </div>
              )}

              <div
                className={cn(
                  'flex justify-between items-center rounded-t-none rounded-b-xl',
                  'bg-muted!',
                  'border-0!',
                  'px-2.5 py-2 gap-2 shadow-none',
                  'transition-all duration-200',
                  (isEnhancing || isTypewriting) && 'pointer-events-none',
                  isRecording && 'bg-muted! text-muted-foreground!',
                )}
              >
                {/* Left: Plus menu button + connector selector */}
                <div className="flex items-center gap-1.5">
                  <PlusMenu
                    isMobile={isMobile}
                    plusMenuOpen={plusMenuOpen}
                    onOpenChange={handlePlusMenuOpenChange}
                    haptics={haptics}
                    triggerFileInput={triggerFileInput}
                    user={user}
                    setIsMultiAgentModeEnabled={setIsMultiAgentModeEnabled}
                    selectedGroup={selectedGroup}
                    setSelectedGroup={setSelectedGroup}
                    isMultiAgentModeEnabled={isMultiAgentModeEnabled}
                    mcpEnabled={mcpEnabled}
                    dynamicSearchGroups={dynamicSearchGroups}
                    handlePlusMenuGroupSelect={handlePlusMenuGroupSelect}
                    isProUser={isProUser}
                    isExtreme={isExtreme}
                    handlePlusMenuExtreme={handlePlusMenuExtreme}
                    hasInteracted={hasInteracted}
                    isTemporaryChat={isTemporaryChat}
                    isTemporaryChatLocked={isTemporaryChatLocked}
                    setIsTemporaryChatEnabled={setIsTemporaryChatEnabled}
                    plusMenuGroups={plusMenuGroups}
                    sourcesSubmenuOpen={sourcesSubmenuOpen}
                    setSourcesSubmenuOpen={setSourcesSubmenuOpen}
                  />

                  <ActiveModeBadge
                    dynamicSearchGroups={dynamicSearchGroups}
                    selectedGroup={selectedGroup}
                    isMultiAgentModeEnabled={isMultiAgentModeEnabled}
                    setPlusMenuOpen={setPlusMenuOpen}
                    setSelectedGroup={setSelectedGroup}
                    setIsMultiAgentModeEnabled={setIsMultiAgentModeEnabled}
                    handleGroupSelect={handleGroupSelect}
                    haptics={haptics}
                  />

                  {/* Inline connector selector when connectors mode is active */}
                  {selectedGroup === 'connectors' && setSelectedConnectors && (
                    <ConnectorSelector
                      selectedConnectors={selectedConnectors}
                      onConnectorToggle={handleConnectorToggle}
                      user={user}
                      isProUser={isProUser}
                    />
                  )}

                  {/* Inline MCP server selector when MCP mode is active */}
                  {selectedGroup === 'mcp' && <McpServerSelector user={user} isProUser={isProUser} />}
                </div>

                {/* Right: Enhance, Model selector, voice/send */}
                <div className="flex items-center shrink-0 gap-1.5">
                  {/* Enhance prompt button */}
                  <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={cn(
                          'rounded-full size-8! text-muted-foreground hover:text-foreground transition-colors',
                          isEnhancementActive && 'text-primary hover:text-primary',
                        )}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          if (!isEnhancing && !isTypewriting) handleEnhance();
                        }}
                        disabled={
                          input.length === 0 ||
                          isEnhancing ||
                          isTypewriting ||
                          uploadQueue.length > 0 ||
                          status !== 'ready' ||
                          isLimitBlocked
                        }
                      >
                        {isEnhancementActive ? (
                          <GripIcon ref={gripIconRef} size={16} className="text-primary" />
                        ) : (
                          <MagicEditIcon size={16} className="text-current" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={6}>
                      <span className="font-medium text-[11px]">
                        {isEnhancing ? 'Enhancing…' : isTypewriting ? 'Writing…' : 'Enhance prompt'}
                      </span>
                    </TooltipContent>
                  </Tooltip>

                  {(isMultiAgentModeEnabled || selectedGroup === 'council') && setCouncilModels ? (
                    <ModelSwitcher
                      selectedModel={selectedModel}
                      setSelectedModel={setSelectedModel}
                      attachments={attachments}
                      messages={messages}
                      status={status}
                      onModelSelect={(model) => {
                        setSelectedModel(model.value);
                      }}
                      subscriptionData={subscriptionData}
                      user={user}
                      selectedGroup={selectedGroup}
                      autoRoutedModel={autoRoutedModel}
                      inputRef={inputRef}
                      multiSelectModels={councilModels}
                      setMultiSelectModels={setCouncilModels}
                      maxMultiSelectModels={MAX_COUNCIL_MODELS}
                    />
                  ) : (
                    <>
                      <ModelSwitcher
                        selectedModel={selectedModel}
                        setSelectedModel={setSelectedModel}
                        attachments={attachments}
                        messages={messages}
                        status={status}
                        onModelSelect={(model) => {
                          setSelectedModel(model.value);
                        }}
                        subscriptionData={subscriptionData}
                        user={user}
                        selectedGroup={selectedGroup}
                        autoRoutedModel={autoRoutedModel}
                        inputRef={inputRef}
                      />

                      <ReasoningEffortControl
                        selectedModel={selectedModel}
                        reasoningEffort={reasoningEffort}
                        setReasoningEffort={setReasoningEffort}
                        inputRef={inputRef}
                        autoRoutedModel={autoRoutedModel}
                      />
                    </>
                  )}

                  {/* Action button: Stop / Voice / Send */}
                  {isProcessing ? (
                    <Tooltip delayDuration={300}>
                      <TooltipTrigger asChild>
                        <Button
                          variant="destructive"
                          size="icon"
                          className="rounded-full size-8! transition-colors"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            if (!isEnhancing && !isTypewriting) stop();
                          }}
                          disabled={isEnhancing || isTypewriting}
                        >
                          <StopIcon size={14} />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        sideOffset={6}
                        className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
                      >
                        <span className="font-medium text-[11px]">Stop Generation</span>
                      </TooltipContent>
                    </Tooltip>
                  ) : input.length === 0 && attachments.length === 0 && !isEnhancing && !isTypewriting ? (
                    <Tooltip delayDuration={300}>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          variant={isRecording ? 'destructive' : 'default'}
                          className="rounded-full size-8! transition-colors"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            if (!isEnhancing && !isTypewriting) handleRecord();
                          }}
                          disabled={isEnhancing || isTypewriting}
                        >
                          <AudioLinesIcon ref={audioLinesRef} size={16} />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        sideOffset={6}
                        className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
                      >
                        <span className="font-medium text-[11px]">
                          {isRecording ? 'Stop Recording' : 'Voice Input'}
                        </span>
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <Tooltip delayDuration={300}>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          className="rounded-full size-8! transition-colors"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            if (!isEnhancing && !isTypewriting) submitForm();
                          }}
                          disabled={
                            (input.length === 0 && attachments.length === 0 && !isEnhancing && !isTypewriting) ||
                            uploadQueue.length > 0 ||
                            status !== 'ready' ||
                            isLimitBlocked ||
                            isEnhancing ||
                            isTypewriting
                          }
                        >
                          <ArrowUpIcon size={16} />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="bottom"
                        sideOffset={6}
                        className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
                      >
                        <span className="font-medium text-[11px]">Send Message</span>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>

              <AutocompleteSuggestions
                showSuggestions={showSuggestions}
                suggestions={suggestions}
                suggestionIndex={suggestionIndex}
                hasInteracted={hasInteracted}
                triggerPopup={triggerPopup}
                attachmentsLength={attachments.length}
                uploadQueueLength={uploadQueue.length}
                input={input}
                suggestionsRef={suggestionsRef}
                setInput={setInput}
                setSuggestions={setSuggestions}
                setShowSuggestions={setShowSuggestions}
                setSuggestionIndex={setSuggestionIndex}
              />
            </div>
          </div>
        </div>

        <TemporaryChatHint
          hasInteracted={hasInteracted}
          isProUser={isProUser}
          isTemporaryChatEnabled={isTemporaryChatEnabled}
        />

        <ProUpgradeDialog
          open={showUpgradeDialog}
          onOpenChange={setShowUpgradeDialog}
          discountConfig={discountConfig}
          pricing={pricing}
        />

        <SignInDialog open={showSignInDialog} onOpenChange={setShowSignInDialog} />
      </TooltipProvider>
    </div>
  );
};

export default FormComponent;
