/* eslint-disable @next/next/no-img-element */
// /components/ui/form-component.tsx
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { sileo } from 'sileo';
import { all } from 'better-all';
import { getBetterAllOptions } from '@/lib/better-all';
import { useDebouncer } from '@tanstack/react-pacer';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import {
  models,
  type Model,
  type ReasoningEffortPreference,
  requiresAuthentication,
  requiresProSubscription,
  requiresMaxSubscription,
  hasVisionSupport,
  hasPdfSupport,
  hasReasoningSupport,
  getReasoningEffortOptions,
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
  Upload,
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
  CircleHelp,
} from 'lucide-react';
import { MagicWandIcon } from '@/components/ui/magic-wand-icon';
import { MagicEditIcon } from '@/components/ui/magic-edit-icon';
import { ProcessorIcon } from '@/components/ui/processor-icon';
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription } from '@/components/ui/dialog';
import { cn, SearchGroup, SearchGroupId, getSearchGroups, SearchProvider } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ComprehensiveUserData } from '@/hooks/use-user-data';
import { enhancePrompt, getDiscountConfigAction, getUserCountryCode } from '@/app/actions';
import { DiscountConfig } from '@/lib/discount';
import { PRICING, SEARCH_LIMITS } from '@/lib/constants';
import { LockIcon, Eye, Brain, FilePdf, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import {
  GlobalSearchIcon,
  AtomicPowerIcon,
  Crown02Icon,
  DocumentAttachmentIcon,
  ConnectIcon,
  StarIcon,
} from '@hugeicons/core-free-icons';
import { AgentNetworkIcon } from '@/components/icons/agent-network-icon';
import { AudioLinesIcon } from '@/components/ui/audio-lines';
import { GripIcon } from '@/components/ui/grip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Kbd } from '@/components/ui/kbd';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import TextRotate from '@/components/ui/text-rotate';
import { AppsIcon } from '@/components/icons/apps-icon';
import { SarvamLogo } from '@/components/logos/sarvam-logo';
import type { SVGProps } from 'react';
import { UseChatHelpers } from '@ai-sdk/react';
import { ChatMessage, type CouncilModelChoice } from '@/lib/types';
import { useLocation } from '@/hooks/use-location';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { useSyncedPreferences } from '@/hooks/use-synced-preferences';
import { useAvailableModels, useModelAvailability, useProviderModelCatalogs } from '@/hooks/use-provider-keys';
import { useIsMobile } from '@/hooks/use-mobile';
import { CONNECTOR_CONFIGS, CONNECTOR_ICONS, type ConnectorProvider } from '@/lib/connectors';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listUserConnectorsAction } from '@/app/actions';
import { CaretDownIcon } from '@phosphor-icons/react/dist/ssr';
import { useWebHaptics } from 'web-haptics/react';

// Import extracted sub-components
import {
  ModelSwitcher,
  ReasoningEffortControl,
  AttachmentPreview,
  ArrowUpIcon,
  StopIcon,
  ConnectorSelector,
  McpServerSelector,
  FlexibleIcon,
  ProBadge,
  MAX_FILES,
  MAX_INPUT_CHARS,
  MAX_COUNCIL_MODELS,
  getMaxSizeForFile,
  isImageFile,
} from '@/components/chat-input';
import type { Attachment, UploadingAttachment, FormComponentProps, TypewriterResumeCache } from '@/components/chat-input/types';

// Preserve in-progress prompt enhancement across transient remounts.
let pendingTypewriterResumeCache: TypewriterResumeCache | null = null;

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
  const [uploadQueue, setUploadQueue] = useState<Array<string>>([]);
  const canvasEnabled = process.env.NEXT_PUBLIC_CANVAS_ENABLED === 'true';
  const mcpEnabled = process.env.NEXT_PUBLIC_MCP_ENABLED === 'true';
  const formQueryClient = useQueryClient();
  const isMounted = useRef(true);
  const isCompositionActive = useRef(false);
  const typewriterTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTypewriterTargetRef = useRef<string | null>(null);
  const setInputRef = useRef(setInput);
  const latestInputRef = useRef(input);
  const typewriterSpeedRef = useRef(5);
  const postSubmitFileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isTypewriting, setIsTypewriting] = useState(false);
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

  useEffect(() => {
    setInputRef.current = setInput;
  }, [setInput]);

  useEffect(() => {
    latestInputRef.current = input;
  }, [input]);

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

  // Combined state for animations to avoid restart issues
  const isEnhancementActive = isEnhancing || isTypewriting;
  const audioLinesRef = useRef<any>(null);
  const gripIconRef = useRef<any>(null);

  const isProUser = useMemo(() => Boolean(user?.isProUser), [user?.isProUser]);

  const isProcessing = useMemo(() => status === 'submitted' || status === 'streaming', [status]);

  const hasInteracted = useMemo(() => messages.length > 0, [messages.length]);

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

  const cleanupMediaRecorder = useCallback(() => {
    if (mediaRecorderRef.current?.stream) {
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }, []);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      if (typewriterTimeoutRef.current) {
        clearTimeout(typewriterTimeoutRef.current);
        typewriterTimeoutRef.current = null;
      }
      // Persist progress so a transient remount can resume smoothly.
      if (pendingTypewriterTargetRef.current) {
        const target = pendingTypewriterTargetRef.current;
        const typedLength = Math.min(target.length, Math.max(latestInputRef.current.length, 1));
        pendingTypewriterResumeCache = {
          target,
          index: typedLength,
          speed: typewriterSpeedRef.current,
        };
        pendingTypewriterTargetRef.current = null;
      }
      cleanupMediaRecorder();
    };
  }, [cleanupMediaRecorder]);

  // Fetch discount config when needed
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

  // Calculate pricing with student discounts
  const calculatePricing = useCallback(() => {
    const defaultUSDPrice = PRICING.PRO_MONTHLY;
    const defaultINRPrice = PRICING.PRO_MONTHLY_INR;

    // Check if student discount is active
    if (!discountConfig || !discountConfig.enabled || !discountConfig.isStudentDiscount) {
      return {
        usd: { originalPrice: defaultUSDPrice, finalPrice: defaultUSDPrice, hasDiscount: false },
        inr: location.isIndia
          ? { originalPrice: defaultINRPrice, finalPrice: defaultINRPrice, hasDiscount: false }
          : null,
      };
    }

    // USD pricing with student discount
    const usdPricing = discountConfig.finalPrice
      ? {
          originalPrice: defaultUSDPrice,
          finalPrice: discountConfig.finalPrice,
          hasDiscount: true,
        }
      : {
          originalPrice: defaultUSDPrice,
          finalPrice: defaultUSDPrice,
          hasDiscount: false,
        };

    // INR pricing with student discount - show if available in discount config
    let inrPricing: { originalPrice: number; finalPrice: number; hasDiscount: boolean } | null = null;
    if (discountConfig.inrPrice || location.isIndia) {
      inrPricing = discountConfig.inrPrice
        ? {
            originalPrice: defaultINRPrice,
            finalPrice: discountConfig.inrPrice,
            hasDiscount: true,
          }
        : {
            originalPrice: defaultINRPrice,
            finalPrice: defaultINRPrice,
            hasDiscount: false,
          };
    }

    return {
      usd: usdPricing,
      inr: inrPricing,
    };
  }, [discountConfig, location.isIndia]);

  const pricing = calculatePricing();

  // Control audio lines animation
  useEffect(() => {
    if (audioLinesRef.current) {
      if (isRecording) {
        audioLinesRef.current.startAnimation();
      } else {
        audioLinesRef.current.stopAnimation();
      }
    }
  }, [isRecording]);

  // Control grip icon animation using combined state to avoid restarts
  useEffect(() => {
    if (gripIconRef.current) {
      if (isEnhancementActive) {
        gripIconRef.current.startAnimation();
      } else {
        gripIconRef.current.stopAnimation();
      }
    }
  }, [isEnhancementActive]);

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

  // Typewriter effect for enhanced text
  const typewriterText = useCallback(
    (text: string, speed: number = 5, startIndex?: number) => {
      if (typewriterTimeoutRef.current) {
        clearTimeout(typewriterTimeoutRef.current);
        typewriterTimeoutRef.current = null;
      }
      typewriterSpeedRef.current = speed;
      pendingTypewriterTargetRef.current = text;
      if (!text || text.length === 0) {
        setIsTypewriting(false);
        pendingTypewriterTargetRef.current = null;
        pendingTypewriterResumeCache = null;
        return;
      }

      const initialIndex = Math.min(text.length, Math.max(startIndex ?? 1, 1));
      let currentIndex = initialIndex;

      setIsTypewriting(currentIndex < text.length);
      // Never start from an empty frame; this avoids "input reset to null" perception.
      setInputRef.current(text.slice(0, currentIndex));
      pendingTypewriterResumeCache = { target: text, index: currentIndex, speed };

      if (currentIndex >= text.length) {
        pendingTypewriterTargetRef.current = null;
        pendingTypewriterResumeCache = null;
        setIsTypewriting(false);
        inputRef.current?.focus();
        return;
      }

      const typeNextChar = () => {
        if (!isMounted.current) return;
        if (currentIndex < text.length) {
          currentIndex++;
          setInputRef.current(text.substring(0, currentIndex));
          pendingTypewriterResumeCache = { target: text, index: currentIndex, speed };
          typewriterTimeoutRef.current = setTimeout(typeNextChar, speed);
          return;
        }
        typewriterTimeoutRef.current = null;
        pendingTypewriterTargetRef.current = null;
        pendingTypewriterResumeCache = null;
        setIsTypewriting(false);
        inputRef.current?.focus();
      };

      typewriterTimeoutRef.current = setTimeout(typeNextChar, speed);
    },
    [inputRef],
  );

  // Resume in-progress typewriter after a transient remount.
  useEffect(() => {
    const pendingResume = pendingTypewriterResumeCache;
    if (!pendingResume) return;

    const currentInput = latestInputRef.current;
    if (!pendingResume.target.startsWith(currentInput)) {
      pendingTypewriterResumeCache = null;
      return;
    }

    pendingTypewriterResumeCache = null;
    const resumeIndex = Math.min(pendingResume.target.length, Math.max(pendingResume.index, currentInput.length, 1));

    typewriterText(pendingResume.target, pendingResume.speed, resumeIndex);
  }, [typewriterText]);

  const handleEnhance = useCallback(async () => {
    if (!isProUser) {
      haptics.trigger('warning');
      fetchDiscountConfigForm();
      setShowUpgradeDialog(true);
      return;
    }
    if (!input || input.trim().length === 0) {
      haptics.trigger('error');
      sileo.error({ title: 'Please enter a prompt to enhance' });
      return;
    }
    if (isProcessing || isEnhancing) return;

    const originalInput = input;
    setIsEnhancing(true);

    const enhanceAsync = async () => {
      const result = await enhancePrompt(input);
      if (result?.success && result.enhanced) {
        typewriterText(result.enhanced);
        setIsEnhancing(false);
        haptics.trigger('success');
        return result;
      }
      throw new Error(result?.error || 'Failed to enhance prompt');
    };

    sileo.promise(
      enhanceAsync().catch((e) => {
        setInput(originalInput);
        setIsEnhancing(false);
        haptics.trigger('error');
        throw e;
      }),
      {
        loading: { title: 'Enhancing your prompt...' },
        success: () => ({ title: 'Prompt enhanced successfully!' }),
        error: (err) => ({ title: (err as Error).message }),
      },
    );
  }, [
    input,
    haptics,
    isProcessing,
    isProUser,
    setInput,
    inputRef,
    typewriterText,
    isEnhancing,
    setShowUpgradeDialog,
    fetchDiscountConfigForm,
  ]);

  const handleRecord = useCallback(async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      cleanupMediaRecorder();
      haptics.trigger('selection');
    } else {
      try {
        // Check if user is signed in
        if (!user) {
          haptics.trigger('warning');
          setShowSignInDialog(true);
          return;
        }

        // Environment and feature checks
        if (typeof window === 'undefined') {
          haptics.trigger('error');
          sileo.error({ title: 'Voice recording is only available in the browser.' });
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          haptics.trigger('error');
          sileo.error({ title: 'Voice recording is not supported in this browser.' });
          return;
        }

        // Best-effort permissions hint (not supported in all browsers)
        try {
          const permApi: any = (navigator as any).permissions;
          if (permApi?.query) {
            const status = await permApi.query({ name: 'microphone' as any });
            if (status?.state === 'denied') {
              haptics.trigger('error');
              sileo.error({ title: 'Microphone access is denied. Enable it in your browser settings.' });
              return;
            }
          }
        } catch {
          // Ignore permissions API errors; proceed to request directly
        }

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        // Pick a supported MIME type to maximize cross-browser compatibility (e.g., Safari)
        const candidateMimeTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4;codecs=mp4a.40.2',
          'audio/mp4',
          'audio/ogg;codecs=opus',
          'audio/mpeg',
        ];
        const isTypeSupported = (type: string) =>
          typeof MediaRecorder !== 'undefined' && (MediaRecorder as any).isTypeSupported?.(type);
        const selectedMimeType = candidateMimeTypes.find((t) => isTypeSupported(t));

        let recorder: MediaRecorder;
        try {
          recorder = selectedMimeType
            ? new MediaRecorder(stream, { mimeType: selectedMimeType })
            : new MediaRecorder(stream);
        } catch (e) {
          // Fallback: try without options
          recorder = new MediaRecorder(stream);
        }
        mediaRecorderRef.current = recorder;

        recorder.addEventListener('dataavailable', async (event) => {
          if (event.data.size > 0) {
            const audioBlob = event.data;

            try {
              const formData = new FormData();
              const extension = (() => {
                const type = (audioBlob?.type || '').toLowerCase();
                if (type.includes('mp4')) return 'mp4';
                if (type.includes('ogg')) return 'ogg';
                if (type.includes('mpeg')) return 'mp3';
                return 'webm';
              })();
              formData.append('audio', audioBlob, `recording.${extension}`);
              const response = await fetch('/api/transcribe', {
                method: 'POST',
                body: formData,
              });

              if (!response.ok) {
                throw new Error(`Transcription failed: ${response.statusText}`);
              }

              const data = await response.json();

              if (data.text) {
                setInput(data.text);
              } else {
                console.error('Transcription response did not contain text:', data);
              }
            } catch (error) {
              console.error('Error during transcription request:', error);
              haptics.trigger('error');
              sileo.error({ title: 'Failed to transcribe audio. Please try again.' });
            } finally {
              cleanupMediaRecorder();
            }
          }
        });

        recorder.addEventListener('error', (e) => {
          console.error('MediaRecorder error:', e);
          haptics.trigger('error');
          sileo.error({ title: 'Recording failed. Please try again or switch browser.' });
          cleanupMediaRecorder();
        });

        recorder.addEventListener('stop', () => {
          stream.getTracks().forEach((track) => track.stop());
        });

        recorder.start();
        setIsRecording(true);
        haptics.trigger('medium');
      } catch (error) {
        console.error('Error accessing microphone:', error);
        haptics.trigger('error');
        sileo.error({ title: 'Could not access microphone. Please allow mic permission.' });
        setIsRecording(false);
      }
    }
  }, [isRecording, cleanupMediaRecorder, setInput, user, setShowSignInDialog, haptics]);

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
    [setSelectedGroup, inputRef, isEnhancing, isTypewriting, selectedModel, setSelectedModel, user, isProUser],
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
      const trigger = triggerPopup;
      const textarea = inputRef.current;
      if (textarea && trigger) {
        const val = textarea.value;
        const cursorPos = textarea.selectionStart ?? val.length;
        // Walk backwards from cursor to find the trigger character
        let tPos = -1;
        for (let i = cursorPos - 1; i >= 0; i--) {
          if (val[i] === trigger) {
            tPos = i;
            break;
          }
          if (val[i] === ' ' || val[i] === '\n') break;
        }
        if (tPos !== -1) {
          const before = val.slice(0, tPos);
          const after = val.slice(cursorPos);
          const newVal = (before + after).trimStart();
          setInput(newVal);
          requestAnimationFrame(() => {
            if (inputRef.current) {
              const newPos = Math.min(tPos, newVal.length);
              inputRef.current.setSelectionRange(newPos, newPos);
              inputRef.current.focus();
            }
          });
        }
      }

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
    const trigger = triggerPopup;
    const textarea = inputRef.current;
    if (textarea && trigger) {
      const val = textarea.value;
      const cursorPos = textarea.selectionStart ?? val.length;
      let tPos = -1;
      for (let i = cursorPos - 1; i >= 0; i--) {
        if (val[i] === trigger) {
          tPos = i;
          break;
        }
        if (val[i] === ' ' || val[i] === '\n') break;
      }
      if (tPos !== -1) {
        const before = val.slice(0, tPos);
        const after = val.slice(cursorPos);
        const newVal = (before + after).trimStart();
        setInput(newVal);
        requestAnimationFrame(() => {
          if (inputRef.current) {
            const newPos = Math.min(tPos, newVal.length);
            inputRef.current.setSelectionRange(newPos, newPos);
            inputRef.current.focus();
          }
        });
      }
    }

    setTriggerPopup(null);
    setTriggerFilter('');
  }, [isTemporaryChatLocked, setIsTemporaryChatEnabled, triggerPopup, inputRef, setInput]);

  const handleTriggerMultiAgentSelect = useCallback(() => {
    if (!setIsMultiAgentModeEnabled) return;

    const isTurningOff = selectedGroup === 'council' || isMultiAgentModeEnabled;
    setSelectedGroup(isTurningOff ? 'web' : 'council');
    setIsMultiAgentModeEnabled(!isTurningOff);

    const trigger = triggerPopup;
    const textarea = inputRef.current;
    if (textarea && trigger) {
      const val = textarea.value;
      const cursorPos = textarea.selectionStart ?? val.length;
      let tPos = -1;
      for (let i = cursorPos - 1; i >= 0; i--) {
        if (val[i] === trigger) {
          tPos = i;
          break;
        }
        if (val[i] === ' ' || val[i] === '\n') break;
      }
      if (tPos !== -1) {
        const before = val.slice(0, tPos);
        const after = val.slice(cursorPos);
        const newVal = (before + after).trimStart();
        setInput(newVal);
        requestAnimationFrame(() => {
          if (inputRef.current) {
            const newPos = Math.min(tPos, newVal.length);
            inputRef.current.setSelectionRange(newPos, newPos);
            inputRef.current.focus();
          }
        });
      }
    }

    setTriggerPopup(null);
    setTriggerFilter('');
  }, [setIsMultiAgentModeEnabled, isProUser, triggerPopup, inputRef, setInput, setShowUpgradeDialog, setSelectedGroup]);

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

  const uploadFile = useCallback(async (file: File): Promise<Attachment> => {
    try {
      // Step 1: Get presigned URL from our API
      const presignResponse = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });

      if (!presignResponse.ok) {
        const errorText = await presignResponse.text();
        console.error('Failed to get presigned URL:', presignResponse.status, errorText);
        throw new Error(`Failed to get upload URL: ${presignResponse.status} ${errorText}`);
      }

      const { presignedUrl, url } = await presignResponse.json();

      // Step 2: Upload directly to R2 using presigned URL
      const uploadResponse = await fetch(presignedUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type,
        },
      });

      if (!uploadResponse.ok) {
        console.error('Direct upload failed:', uploadResponse.status);
        throw new Error(`Failed to upload file: ${uploadResponse.status}`);
      }

      return {
        name: file.name,
        contentType: file.type,
        url,
        size: file.size,
      };
    } catch (error) {
      console.error('Error uploading file:', error);
      sileo.error({
        title: `Failed to upload ${file.name}`,
        description: error instanceof Error ? error.message : 'Unknown error',
        icon: <X className="h-4 w-4" />,
      });
      throw error;
    }
  }, []);

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files || []);
      if (files.length === 0) {
        return;
      }

      const imageFiles: File[] = [];
      const pdfFiles: File[] = [];
      const documentFiles: File[] = []; // CSV, DOCX, XLSX for file_query_search
      const unsupportedFiles: File[] = [];
      const oversizedFiles: File[] = [];
      const blockedPdfFiles: File[] = [];

      // Supported document types for file_query_search tool
      const documentMimeTypes = [
        'text/csv',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
        'application/vnd.ms-excel', // .xls
      ];

      files.forEach((file) => {
        if (file.size > getMaxSizeForFile(file)) {
          oversizedFiles.push(file);
          return;
        }

        if (file.type.startsWith('image/')) {
          imageFiles.push(file);
        } else if (file.type === 'application/pdf') {
          if (!isProUser) {
            blockedPdfFiles.push(file);
          } else {
            pdfFiles.push(file);
          }
        } else if (documentMimeTypes.includes(file.type)) {
          documentFiles.push(file);
        } else {
          unsupportedFiles.push(file);
        }
      });

      if (unsupportedFiles.length > 0) {
        sileo.error({
          title: `Some files are not supported`,
          description: unsupportedFiles.map((f) => f.name).join(', '),
          icon: <FileText className="h-4 w-4" />,
        });
      }

      if (blockedPdfFiles.length > 0) {
        sileo.error({
          title: 'PDF uploads require Pro subscription',
          description: 'Upgrade to access PDF analysis',
          icon: <Lock className="h-4 w-4" />,
        });
      }

      if (imageFiles.length === 0 && pdfFiles.length === 0 && documentFiles.length === 0) {
        event.target.value = '';
        return;
      }

      // PDFs are always processed via file_query_search tool (works with any model)
      // No need to switch models - PDF content is extracted and searched via the tool
      let validFiles: File[] = [...imageFiles, ...documentFiles, ...pdfFiles];

      const totalAttachments = attachments.length + validFiles.length;
      if (totalAttachments > MAX_FILES) {
        sileo.error({ title: `You can only attach up to ${MAX_FILES} files.` });
        event.target.value = '';
        return;
      }

      if (validFiles.length === 0) {
        console.error('No valid files to upload');
        event.target.value = '';
        return;
      }

      setUploadQueue(validFiles.map((file) => file.name));

      try {
        const uploadedAttachments: Attachment[] = [];
        for (const file of validFiles) {
          try {
            const attachment = await uploadFile(file);
            uploadedAttachments.push(attachment);
          } catch (err) {
            console.error(`Failed to upload ${file.name}:`, err);
          }
        }

        if (uploadedAttachments.length > 0) {
          setAttachments((currentAttachments) => [...currentAttachments, ...uploadedAttachments]);

          sileo.success({
            title: `${uploadedAttachments.length} file${uploadedAttachments.length > 1 ? 's' : ''} uploaded successfully`,
            description: 'Your files are ready to use',
            icon: <Upload className="h-4 w-4" />,
          });
        } else {
          sileo.error({
            title: 'No files were successfully uploaded',
            description: 'Please check your files and try again',
            icon: <X className="h-4 w-4" />,
          });
        }
      } catch (error) {
        console.error('Error uploading files!', error);
        sileo.error({
          title: 'Failed to upload one or more files',
          description: 'Please try again',
          icon: <X className="h-4 w-4" />,
        });
      } finally {
        setUploadQueue([]);
        event.target.value = '';
      }
    },
    [attachments.length, setAttachments, selectedModel, setSelectedModel, isProUser, uploadFile],
  );

  const removeAttachment = useCallback(
    async (index: number) => {
      // Get the attachment to delete
      const attachmentToDelete = attachments[index];

      // Delete from R2 storage if it's an uploaded file (has mplx/ in the path)
      if (attachmentToDelete?.url && attachmentToDelete.url.includes('/scira/')) {
        try {
          await fetch('/api/upload', {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url: attachmentToDelete.url }),
          });
        } catch (error) {
          console.error('Failed to delete file from storage:', error);
          // Continue with local removal even if API call fails
        }
      }

      // Remove from state
      setAttachments((prev) => prev.filter((_, i) => i !== index));
    },
    [attachments, setAttachments],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (attachments.length >= MAX_FILES) return;

      if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
        const hasFile = Array.from(e.dataTransfer.items).some((item) => item.kind === 'file');
        if (hasFile) {
          setIsDragging(true);
        }
      }
    },
    [attachments.length],
  );

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const getFirstVisionModel = useCallback(() => {
    return models.find((model) => model.vision)?.value || selectedModel;
  }, [selectedModel]);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const allFiles = Array.from(e.dataTransfer.files);

      if (allFiles.length === 0) {
        sileo.error({ title: 'No files detected in drop' });
        return;
      }

      sileo.info({ title: `Detected ${allFiles.length} dropped files` });

      const imageFiles: File[] = [];
      const pdfFiles: File[] = [];
      const documentFiles: File[] = []; // CSV, DOCX, XLSX for file_query_search
      const unsupportedFiles: File[] = [];
      const oversizedFiles: File[] = [];
      const blockedPdfFiles: File[] = [];

      // Supported document types for file_query_search tool
      const documentMimeTypes = [
        'text/csv',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
        'application/vnd.ms-excel', // .xls
      ];

      allFiles.forEach((file) => {
        if (file.size > getMaxSizeForFile(file)) {
          oversizedFiles.push(file);
          return;
        }

        if (file.type.startsWith('image/')) {
          imageFiles.push(file);
        } else if (file.type === 'application/pdf') {
          if (!isProUser) {
            blockedPdfFiles.push(file);
          } else {
            pdfFiles.push(file);
          }
        } else if (documentMimeTypes.includes(file.type)) {
          documentFiles.push(file);
        } else {
          unsupportedFiles.push(file);
        }
      });

      if (unsupportedFiles.length > 0) {
        sileo.error({ title: `Some files not supported: ${unsupportedFiles.map((f) => f.name).join(', ')}` });
      }

      if (oversizedFiles.length > 0) {
        sileo.error({ title: `Some files exceed the 5MB limit: ${oversizedFiles.map((f) => f.name).join(', ')}` });
      }

      if (blockedPdfFiles.length > 0) {
        sileo.error({
          title: 'PDF uploads require Pro subscription',
          description: 'Upgrade to access PDF analysis',
          icon: <Lock className="h-4 w-4" />,
        });
      }

      if (imageFiles.length === 0 && pdfFiles.length === 0 && documentFiles.length === 0) {
        sileo.error({
          title: 'Unsupported file type',
          description: 'Only image, PDF, and document files (CSV, DOCX, XLSX) are supported',
          icon: <FileText className="h-4 w-4" />,
        });
        return;
      }

      // PDFs are always processed via file_query_search tool (works with any model)
      // No need to switch models - PDF content is extracted and searched via the tool
      let validFiles: File[] = [...imageFiles, ...documentFiles, ...pdfFiles];

      const totalAttachments = attachments.length + validFiles.length;
      if (totalAttachments > MAX_FILES) {
        sileo.error({ title: `You can only attach up to ${MAX_FILES} files.` });
        return;
      }

      if (validFiles.length === 0) {
        console.error('No valid files to upload after filtering');
        sileo.error({ title: 'No valid files to upload' });
        return;
      }

      // Only switch to vision model if there are images (not for document-only uploads)
      const currentModelData = models.find((m) => m.value === selectedModel);
      if (!currentModelData?.vision && imageFiles.length > 0) {
        const visionModel = getFirstVisionModel();
        setSelectedModel(visionModel);
      }

      setUploadQueue(validFiles.map((file) => file.name));
      sileo.info({ title: `Starting upload of ${validFiles.length} files...` });

      setTimeout(async () => {
        try {
          const uploadedAttachments: Attachment[] = [];
          for (const file of validFiles) {
            try {
              const attachment = await uploadFile(file);
              uploadedAttachments.push(attachment);
            } catch (err) {
              console.error(`Failed to upload ${file.name}:`, err);
            }
          }

          if (uploadedAttachments.length > 0) {
            setAttachments((currentAttachments) => [...currentAttachments, ...uploadedAttachments]);

            sileo.success({
              title: `${uploadedAttachments.length} file${uploadedAttachments.length > 1 ? 's' : ''} uploaded successfully`,
            });
          } else {
            sileo.error({ title: 'No files were successfully uploaded' });
          }
        } catch (error) {
          console.error('Error during file upload:', error);
          sileo.error({ title: 'Upload failed. Please check console for details.' });
        } finally {
          setUploadQueue([]);
        }
      }, 100);
    },
    [attachments.length, setAttachments, uploadFile, selectedModel, setSelectedModel, getFirstVisionModel, isProUser],
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      const items = Array.from(e.clipboardData.items);
      const imageItems = items.filter((item) => item.type.startsWith('image/'));

      if (imageItems.length === 0) return;

      e.preventDefault();

      const totalAttachments = attachments.length + imageItems.length;
      if (totalAttachments > MAX_FILES) {
        sileo.error({ title: `You can only attach up to ${MAX_FILES} files.` });
        return;
      }

      const files = imageItems.map((item) => item.getAsFile()).filter(Boolean) as File[];
      const oversizedFiles = files.filter((file) => file.size > getMaxSizeForFile(file));

      if (oversizedFiles.length > 0) {
        sileo.error({
          title: 'Some files exceed the size limit',
          description: oversizedFiles.map((f) => f.name || 'unnamed').join(', '),
          icon: <AlertCircle className="h-4 w-4" />,
        });

        const validFiles = files.filter((file) => file.size <= getMaxSizeForFile(file));
        if (validFiles.length === 0) return;
      }

      const currentModel = models.find((m) => m.value === selectedModel);
      if (!currentModel?.vision) {
        const visionModel = getFirstVisionModel();
        setSelectedModel(visionModel);
      }

      const filesToUpload =
        oversizedFiles.length > 0 ? files.filter((file) => file.size <= getMaxSizeForFile(file)) : files;

      setUploadQueue(filesToUpload.map((file, i) => file.name || `Pasted Image ${i + 1}`));

      try {
        const uploadMap = await all(
          Object.fromEntries(filesToUpload.map((file, index) => [`file:${index}`, async () => uploadFile(file)])),
          getBetterAllOptions(),
        );
        const uploadedAttachments = filesToUpload.map((_, index) => uploadMap[`file:${index}`]);

        setAttachments((currentAttachments) => [...currentAttachments, ...uploadedAttachments]);

        sileo.success({ title: 'Image pasted successfully' });
      } catch (error) {
        console.error('Error uploading pasted files!', error);
        sileo.error({ title: 'Failed to upload pasted image. Please try again.' });
      } finally {
        setUploadQueue([]);
      }
    },
    [attachments.length, setAttachments, uploadFile, selectedModel, setSelectedModel, getFirstVisionModel],
  );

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
          <AnimatePresence>
            {isDragging && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 backdrop-blur-md bg-background/90 rounded-lg border border-dashed border-border/60 flex items-center justify-center z-50 m-2 shadow-xl shadow-black/10 dark:shadow-black/25"
              >
                <div className="flex items-center gap-4 px-6 py-8">
                  <div className="p-3 rounded-full bg-muted shadow-none!">
                    <Upload className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <div className="space-y-1 text-center">
                    <p className="text-sm font-medium text-foreground">Drop images or PDFs here</p>
                    <p className="text-xs text-muted-foreground">Max {MAX_FILES} files (5MB per file)</p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <input
            type="file"
            className="hidden"
            ref={fileInputRef}
            multiple
            onChange={handleFileChange}
            accept={getAcceptedFileTypes(
              selectedModel,
              user?.isProUser ||
                (subscriptionData?.hasSubscription && subscriptionData?.subscription?.status === 'active'),
            )}
            tabIndex={-1}
          />
          <input
            type="file"
            className="hidden"
            ref={postSubmitFileInputRef}
            multiple
            onChange={handleFileChange}
            accept={getAcceptedFileTypes(
              selectedModel,
              user?.isProUser ||
                (subscriptionData?.hasSubscription && subscriptionData?.subscription?.status === 'active'),
            )}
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
            {triggerPopup && triggerTotalItems > 0 && (
              <div
                className="absolute left-0 w-[280px] rounded-xl border border-border/60 bg-popover/95 backdrop-blur-xl shadow-none overflow-hidden z-100"
                style={{
                  ...(typeof window !== 'undefined' &&
                    (() => {
                      const el = document.querySelector('[data-form-container]');
                      if (!el) return { bottom: '100%', marginBottom: 8 };
                      const rect = el.getBoundingClientRect();
                      return rect.top > window.innerHeight / 2
                        ? { bottom: '100%', marginBottom: 8 }
                        : { top: '100%', marginTop: 8 };
                    })()),
                }}
              >
                <div className="px-3 pt-2.5 pb-1">
                  <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-widest">
                    {triggerPopup === '/' ? 'Modes' : 'Sources'}
                  </p>
                </div>
                <div ref={triggerPopupScrollRef} className="px-1 pb-1 max-h-[260px] overflow-y-auto scrollbar-thin">
                  {filteredTriggerGroups.map((group, index) => {
                    const isHighlighted = index === triggerHighlightIndex;
                    const isCurrentGroup =
                      group.id === 'council'
                        ? isMultiAgentModeEnabled || selectedGroup === 'council'
                        : selectedGroup === group.id;
                    const isProOnly = 'requirePro' in group && group.requirePro && !isProUser;

                    return (
                      <button
                        key={group.id}
                        data-at-index={index}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleTriggerSelect(group);
                        }}
                        onMouseEnter={() => setTriggerHighlightIndex(index)}
                        className={cn(
                          'flex items-center gap-2.5 w-full px-2 py-1.5 rounded-lg text-left transition-colors duration-100',
                          isHighlighted ? 'bg-accent/80' : 'bg-transparent',
                        )}
                      >
                        <div
                          className={cn(
                            'flex items-center justify-center size-7 rounded-md shrink-0',
                            isCurrentGroup ? 'bg-primary/10 text-primary' : 'bg-muted/80 text-muted-foreground',
                          )}
                        >
                          <FlexibleIcon icon={group.icon} size={16} color="currentColor" strokeWidth={1.8} />
                        </div>
                        <span className="flex-1 text-[13px] font-medium text-foreground truncate">{group.name}</span>
                        {isCurrentGroup && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-medium text-primary/70">Active</span>
                            <CheckIcon className="size-3 text-primary" />
                          </div>
                        )}
                        {isProOnly && !isCurrentGroup && (
                          <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-primary/70 bg-primary/8 px-1.5 py-0.5 rounded">
                            Pro
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {(showTempInTrigger || showMultiAgentInTrigger) && (
                    <>
                      {showMultiAgentInTrigger && (
                        <button
                          data-at-index={filteredTriggerGroups.length}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleTriggerMultiAgentSelect();
                          }}
                          onMouseEnter={() => setTriggerHighlightIndex(filteredTriggerGroups.length)}
                          className={cn(
                            'flex items-center gap-2.5 w-full px-2 py-1.5 rounded-lg text-left transition-colors duration-100',
                            triggerHighlightIndex === filteredTriggerGroups.length ? 'bg-accent/80' : 'bg-transparent',
                          )}
                        >
                          <div
                            className={cn(
                              'flex items-center justify-center size-7 rounded-md shrink-0',
                              isMultiAgentModeEnabled
                                ? 'bg-primary/10 text-primary'
                                : 'bg-muted/80 text-muted-foreground',
                            )}
                          >
                            <AgentNetworkIcon width={16} height={16} />
                          </div>
                          <span className="flex-1 min-w-0 truncate">
                            <span className="text-[13px] font-medium text-foreground">Model council</span>
                            <span className="ml-1.5 text-[11px] text-muted-foreground">
                              Compare responses from multiple AI models
                            </span>
                          </span>
                          {isMultiAgentModeEnabled ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] font-medium text-primary/70">Active</span>
                              <CheckIcon className="size-3 text-primary" />
                            </div>
                          ) : null}
                        </button>
                      )}
                      {showTempInTrigger && (
                        <>
                          {(showMultiAgentInTrigger || filteredTriggerGroups.length > 0) && (
                            <div className="my-1 mx-2 border-t border-border/30" />
                          )}
                          <button
                            data-at-index={filteredTriggerGroups.length + (showMultiAgentInTrigger ? 1 : 0)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleTriggerTempSelect();
                            }}
                            onMouseEnter={() =>
                              setTriggerHighlightIndex(filteredTriggerGroups.length + (showMultiAgentInTrigger ? 1 : 0))
                            }
                            className={cn(
                              'flex items-center gap-2.5 w-full px-2 py-1.5 rounded-lg text-left transition-colors duration-100',
                              triggerHighlightIndex === filteredTriggerGroups.length + (showMultiAgentInTrigger ? 1 : 0)
                                ? 'bg-accent/80'
                                : 'bg-transparent',
                            )}
                            disabled={isTemporaryChatLocked}
                          >
                            <div
                              className={cn(
                                'flex items-center justify-center size-7 rounded-md shrink-0',
                                isTemporaryChat ? 'bg-primary/10 text-primary' : 'bg-muted/80 text-muted-foreground',
                              )}
                            >
                              <Ghost size={16} strokeWidth={1.8} />
                            </div>
                            <span className="flex-1 text-[13px] font-medium text-foreground truncate">
                              {isTemporaryChat ? 'Temporary' : 'Private'}
                            </span>
                            {isTemporaryChat && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] font-medium text-primary/70">Active</span>
                                <CheckIcon className="size-3 text-primary" />
                              </div>
                            )}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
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
                  {isMobile ? (
                    <Drawer open={plusMenuOpen} onOpenChange={handlePlusMenuOpenChange}>
                      <DrawerTrigger asChild>
                        <button
                          className={cn(
                            'flex items-center justify-center size-8 rounded-full',
                            'border border-foreground/25 text-foreground/70 bg-foreground/12',
                            'hover:bg-foreground/18 hover:text-foreground hover:border-foreground/35 transition-colors',
                            plusMenuOpen && 'bg-foreground/18 text-foreground border-foreground/35',
                          )}
                          aria-label="More options"
                        >
                          <Plus className="size-[18px]" strokeWidth={2} />
                        </button>
                      </DrawerTrigger>
                      <DrawerContent className="max-h-[70vh]">
                        <DrawerHeader className="text-left pb-1">
                          <DrawerTitle className="text-sm">Options</DrawerTitle>
                        </DrawerHeader>
                        <div className="px-1 pb-4 max-h-[calc(70vh-80px)] overflow-y-auto">
                          <button
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors"
                            onClick={() => {
                              haptics.trigger('selection');
                              setPlusMenuOpen(false);
                              triggerFileInput();
                            }}
                          >
                            <HugeiconsIcon
                              icon={DocumentAttachmentIcon}
                              size={16}
                              color="currentColor"
                              strokeWidth={1.5}
                            />
                            <span className="flex-1 text-[13px]">Upload files or images</span>
                          </button>

                          {user && setIsMultiAgentModeEnabled && (
                            <button
                              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors"
                              onClick={() => {
                                haptics.trigger('selection');
                                const isTurningOff = selectedGroup === 'council' || isMultiAgentModeEnabled;
                                setSelectedGroup(isTurningOff ? 'web' : 'council');
                                setIsMultiAgentModeEnabled(!isTurningOff);
                              }}
                            >
                              <AgentNetworkIcon width={16} height={16} />
                              <span className="flex-1 text-[13px]">Model council</span>
                              {isMultiAgentModeEnabled ? (
                                <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                  Active
                                </span>
                              ) : null}
                            </button>
                          )}
                          {user && mcpEnabled && (
                            <button
                              className={cn(
                                'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors',
                                selectedGroup === 'mcp' && 'bg-accent',
                              )}
                              onClick={async () => {
                                const g = dynamicSearchGroups.find((g) => g.id === 'mcp');
                                if (g) await handlePlusMenuGroupSelect(g);
                              }}
                            >
                              <AppsIcon width={16} height={16} />
                              <span className="flex-1 text-[13px]">Apps</span>
                              {selectedGroup === 'mcp' && (
                                <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                  Active
                                </span>
                              )}
                              {!isProUser && (
                                <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                  Pro
                                </span>
                              )}
                            </button>
                          )}
                          <button
                            className={cn(
                              'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors',
                              isExtreme && 'bg-accent',
                            )}
                            onClick={handlePlusMenuExtreme}
                          >
                            <HugeiconsIcon icon={AtomicPowerIcon} size={16} color="currentColor" strokeWidth={1.5} />
                            <span className="flex-1 text-[13px]">Research agent</span>
                            {isExtreme && (
                              <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                Active
                              </span>
                            )}
                          </button>
                          {/* {(input.length > 0 || isEnhancing || isTypewriting) && (
                            <button className={cn('w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors', isEnhancementActive && 'bg-accent')} onClick={() => { if (!isEnhancing && !isTypewriting) handleEnhance(); setPlusMenuOpen(false); }} disabled={isEnhancing || isTypewriting || uploadQueue.length > 0 || status !== 'ready' || isLimitBlocked}>
                              {isEnhancementActive ? <GripIcon ref={gripIconRef} size={16} className="text-primary" /> : <Wand2 className="size-4 text-muted-foreground" />}
                              <span className="flex-1 text-[13px]">{isEnhancing ? 'Enhancing…' : isTypewriting ? 'Writing…' : 'Enhance prompt'}</span>
                            </button>
                          )} */}
                          {user && !hasInteracted && (
                            <button
                              className={cn(
                                'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors',
                                isTemporaryChat && 'bg-accent',
                              )}
                              onClick={() => {
                                if (!isTemporaryChatLocked) {
                                  setIsTemporaryChatEnabled((prev: boolean) => !prev);
                                }
                                setPlusMenuOpen(false);
                              }}
                              disabled={isTemporaryChatLocked}
                            >
                              <Ghost
                                size={16}
                                className={cn('shrink-0', isTemporaryChat ? 'text-primary' : 'text-muted-foreground')}
                                strokeWidth={1.5}
                              />
                              <span className="flex-1 text-[13px]">{isTemporaryChat ? 'Temporary' : 'Private'}</span>
                              {isTemporaryChat && (
                                <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                  Active
                                </span>
                              )}
                              <span className="text-[9px] text-muted-foreground ml-auto hidden sm:block">⌘⇧J</span>
                            </button>
                          )}
                          <div className="my-1 mx-2 border-t border-border/40" />
                          <div className="px-3 pt-1.5 pb-0.5">
                            <span className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-widest">
                              Sources
                            </span>
                          </div>
                          {plusMenuGroups.map((group) => {
                            const sel = selectedGroup === group.id && !isExtreme;
                            return (
                              <button
                                key={group.id}
                                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors"
                                onClick={() => handlePlusMenuGroupSelect(group)}
                              >
                                <FlexibleIcon icon={group.icon} size={16} color="currentColor" strokeWidth={1.5} />
                                <span className="flex-1 text-[13px]">{group.name}</span>
                                {'requirePro' in group && group.requirePro && !isProUser && (
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium shrink-0">
                                    Pro
                                  </span>
                                )}
                                <div
                                  className={cn(
                                    'size-4 rounded-sm border-2 flex items-center justify-center transition-colors shrink-0',
                                    sel ? 'bg-primary border-primary' : 'border-border bg-transparent',
                                  )}
                                >
                                  {sel && <Check className="size-2.5 text-primary-foreground" strokeWidth={3} />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </DrawerContent>
                    </Drawer>
                  ) : (
                    <Popover open={plusMenuOpen} onOpenChange={handlePlusMenuOpenChange}>
                      <Tooltip delayDuration={300}>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              className={cn(
                                'flex items-center justify-center size-8 rounded-full',
                                'border border-foreground/25 text-foreground/70 bg-foreground/12',
                                'hover:bg-foreground/18 hover:text-foreground hover:border-foreground/35 transition-colors',
                                plusMenuOpen && 'bg-foreground/18 text-foreground border-foreground/35',
                              )}
                              aria-label="More options"
                            >
                              <Plus className="size-[18px]" strokeWidth={2} />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        {!plusMenuOpen && (
                          <TooltipContent
                            side="bottom"
                            sideOffset={6}
                            className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
                          >
                            <span className="font-medium text-[11px]">Modes, uploads & more</span>
                          </TooltipContent>
                        )}
                      </Tooltip>
                      <PopoverContent
                        className="w-64 p-1 font-sans rounded-lg bg-popover border shadow-lg"
                        align="start"
                        side="bottom"
                        sideOffset={4}
                      >
                        <Tooltip delayDuration={200}>
                          <TooltipTrigger asChild>
                            <button
                              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors"
                              onClick={() => {
                                haptics.trigger('selection');
                                setPlusMenuOpen(false);
                                triggerFileInput();
                              }}
                            >
                              <HugeiconsIcon
                                icon={DocumentAttachmentIcon}
                                size={16}
                                color="currentColor"
                                strokeWidth={1.5}
                              />
                              <span className="flex-1 text-[13px]">Upload files or images</span>
                              <Kbd className="text-[9px] h-4 min-w-4 px-1">⌘U</Kbd>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
                            <span className="text-[10px] leading-snug">
                              {hasVisionSupport(selectedModel)
                                ? hasPdfSupport(selectedModel)
                                  ? 'Images, PDFs, CSV, Excel, Word'
                                  : 'Images, CSV, Excel, Word'
                                : 'CSV, Excel, Word documents'}
                            </span>
                          </TooltipContent>
                        </Tooltip>

                        {user && setIsMultiAgentModeEnabled && (
                          <Tooltip delayDuration={200}>
                            <TooltipTrigger asChild>
                              <button
                                className={cn(
                                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                                  isMultiAgentModeEnabled && 'bg-accent',
                                )}
                                onClick={() => {
                                  haptics.trigger('selection');
                                  const isTurningOff = selectedGroup === 'council' || isMultiAgentModeEnabled;
                                  setSelectedGroup(isTurningOff ? 'web' : 'council');
                                  setIsMultiAgentModeEnabled(!isTurningOff);
                                  setPlusMenuOpen(false);
                                }}
                              >
                                <AgentNetworkIcon width={16} height={16} />
                                <span className="flex-1 text-[13px]">Model council</span>
                                {isMultiAgentModeEnabled ? (
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                    Active
                                  </span>
                                ) : null}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
                              <span className="text-[10px] leading-snug">
                                Compare responses from multiple AI models
                              </span>
                            </TooltipContent>
                          </Tooltip>
                        )}
                        {user && mcpEnabled && (
                          <Tooltip delayDuration={200}>
                            <TooltipTrigger asChild>
                              <button
                                className={cn(
                                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                                  selectedGroup === 'mcp' && 'bg-accent',
                                )}
                                onClick={async () => {
                                  const g = dynamicSearchGroups.find((g) => g.id === 'mcp');
                                  if (g) await handlePlusMenuGroupSelect(g);
                                }}
                              >
                                <AppsIcon width={16} height={16} />
                                <span className="flex-1 text-[13px]">Apps</span>
                                {selectedGroup === 'mcp' && (
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                    Active
                                  </span>
                                )}
                                {!isProUser && selectedGroup !== 'mcp' && (
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                    Pro
                                  </span>
                                )}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
                              <span className="text-[10px] leading-snug">Use tools from your connected apps</span>
                            </TooltipContent>
                          </Tooltip>
                        )}
                        <Tooltip delayDuration={200}>
                          <TooltipTrigger asChild>
                            <button
                              className={cn(
                                'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                                isExtreme && 'bg-accent',
                              )}
                              onClick={handlePlusMenuExtreme}
                            >
                              <HugeiconsIcon icon={AtomicPowerIcon} size={16} color="currentColor" strokeWidth={1.5} />
                              <span className="flex-1 text-[13px]">Research agent</span>
                              {isExtreme && (
                                <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                  Active
                                </span>
                              )}
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
                            <span className="text-[10px] leading-snug">
                              Searches multiple sources for in-depth analysis
                            </span>
                          </TooltipContent>
                        </Tooltip>
                        {/* {(input.length > 0 || isEnhancing || isTypewriting) && (
                          <button className={cn('w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors', isEnhancementActive && 'bg-accent')} onClick={() => { if (!isEnhancing && !isTypewriting) handleEnhance(); setPlusMenuOpen(false); }} disabled={isEnhancing || isTypewriting || uploadQueue.length > 0 || status !== 'ready' || isLimitBlocked}>
                            {isEnhancementActive ? <GripIcon ref={gripIconRef} size={16} className="text-primary" /> : <Wand2 className="size-4 text-muted-foreground" />}
                            <span className="flex-1 text-[13px]">{isEnhancing ? 'Enhancing…' : isTypewriting ? 'Writing…' : 'Enhance prompt'}</span>
                          </button>
                        )} */}
                        {user && !hasInteracted && (
                          <Tooltip delayDuration={200}>
                            <TooltipTrigger asChild>
                              <button
                                className={cn(
                                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                                  isTemporaryChat && 'bg-accent',
                                )}
                                onClick={() => {
                                  if (!isTemporaryChatLocked) {
                                    setIsTemporaryChatEnabled((prev: boolean) => !prev);
                                  }
                                  setPlusMenuOpen(false);
                                }}
                                disabled={isTemporaryChatLocked}
                              >
                                <Ghost
                                  size={16}
                                  className={cn('shrink-0', isTemporaryChat ? 'text-primary' : 'text-muted-foreground')}
                                  strokeWidth={1.5}
                                />
                                <span className="flex-1 text-[13px]">{isTemporaryChat ? 'Temporary' : 'Private'}</span>
                                {isTemporaryChat && (
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                                    Active
                                  </span>
                                )}
                                <Kbd className="text-[9px] h-4 min-w-4 px-1">⌘⇧J</Kbd>
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
                              <span className="text-[10px] leading-snug">
                                {isTemporaryChat
                                  ? "This session won't be saved to history"
                                  : 'Toggle to prevent this session from being saved'}
                              </span>
                            </TooltipContent>
                          </Tooltip>
                        )}
                        <div className="my-0.5 mx-2 border-t border-border/40" />
                        <div
                          className="relative"
                          onMouseEnter={() => setSourcesSubmenuOpen(true)}
                          onMouseLeave={() => setSourcesSubmenuOpen(false)}
                        >
                          <button
                            className={cn(
                              'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                              sourcesSubmenuOpen && 'bg-accent',
                            )}
                          >
                            <HugeiconsIcon icon={GlobalSearchIcon} size={16} color="currentColor" strokeWidth={1.5} />
                            <span className="flex-1 text-[13px]">Sources</span>
                            {!isExtreme &&
                              selectedGroup !== 'chat' &&
                              selectedGroup !== 'web' &&
                              plusMenuGroups.some((g) => g.id === selectedGroup) && (
                              <span className="flex items-center justify-center size-4 rounded-full bg-primary text-primary-foreground text-[9px] font-bold leading-none">
                                1
                              </span>
                            )}
                            <ChevronRight className="size-3.5 text-muted-foreground/50" />
                          </button>
                          <AnimatePresence>
                            {sourcesSubmenuOpen && (
                              <motion.div
                                initial={{ opacity: 0, x: -4, scale: 0.97 }}
                                animate={{ opacity: 1, x: 0, scale: 1 }}
                                exit={{ opacity: 0, x: -4, scale: 0.97 }}
                                transition={{ duration: 0.12, ease: 'easeOut' }}
                                // Anchor to the bottom so the submenu grows upward, matching the
                                // plus menu (which opens upward from the bottom-of-screen input) and
                                // avoiding clipping past the viewport bottom.
                                className="absolute left-full bottom-0 ml-1 w-52 rounded-lg bg-popover border border-border/60 shadow-lg z-50 p-1 overflow-y-auto max-h-80"
                              >
                                {plusMenuGroups.map((group) => {
                                  const sel = selectedGroup === group.id && !isExtreme;
                                  return (
                                    <button
                                      key={group.id}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors"
                                      onClick={() => handlePlusMenuGroupSelect(group)}
                                    >
                                      <FlexibleIcon
                                        icon={group.icon}
                                        size={16}
                                        color="currentColor"
                                        strokeWidth={1.5}
                                      />
                                      <span className="flex-1 text-[13px]">{group.name}</span>
                                      {'requirePro' in group && group.requirePro && !isProUser && (
                                        <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium shrink-0">
                                          Pro
                                        </span>
                                      )}
                                      <div
                                        className={cn(
                                          'size-4 rounded-sm border-2 flex items-center justify-center transition-colors shrink-0',
                                          sel ? 'bg-primary border-primary' : 'border-border bg-transparent',
                                        )}
                                      >
                                        {sel && <Check className="size-2.5 text-primary-foreground" strokeWidth={3} />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}

                  {/* Active mode badge */}
                  {(() => {
                    const activeGroup = dynamicSearchGroups.find((g) => g.id === selectedGroup);
                    if (
                      !activeGroup ||
                      selectedGroup === 'chat' ||
                      selectedGroup === 'web' ||
                      selectedGroup === 'connectors' ||
                      selectedGroup === 'mcp' ||
                      selectedGroup === 'council'
                    ) {
                      if (!isMultiAgentModeEnabled) return null;
                      return (
                        <Tooltip delayDuration={300}>
                          <TooltipTrigger asChild>
                            <div
                              className="group relative flex items-center gap-1.5 px-2.5 h-8 rounded-full bg-primary/8! text-primary/80 border border-primary/15 text-[12px] font-medium hover:bg-primary/12 hover:text-primary transition-colors cursor-pointer"
                              onClick={() => {
                                haptics.trigger('light');
                                setPlusMenuOpen(true);
                              }}
                            >
                              <div className="relative size-3.5">
                                <AgentNetworkIcon
                                  width={14}
                                  height={14}
                                  className="absolute inset-0 group-hover:opacity-0 transition-opacity"
                                />
                                <button
                                  className="absolute -inset-0.5 flex items-center justify-center rounded-full opacity-0 group-hover:opacity-100 group-hover:bg-foreground/10 transition-all"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    haptics.trigger('selection');
                                    setSelectedGroup('chat');
                                    setIsMultiAgentModeEnabled?.(false);
                                  }}
                                  aria-label="Clear model council mode"
                                >
                                  <X className="size-3.5" strokeWidth={2} />
                                </button>
                              </div>
                              <span>Model Council</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent
                            side="bottom"
                            sideOffset={6}
                            className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
                          >
                            <div className="flex flex-col gap-0.5">
                              <span className="font-medium text-[11px]">Click to switch mode</span>
                              <span className="text-[10px] text-background/50">Hover ✕ to clear</span>
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      );
                    }
                    return (
                      <Tooltip delayDuration={300}>
                        <TooltipTrigger asChild>
                          <div
                            className="group relative flex items-center gap-1.5 px-2.5 h-8 rounded-full bg-primary/8! text-primary/80 border border-primary/15 text-[12px] font-medium hover:bg-primary/12 hover:text-primary transition-colors cursor-pointer"
                            onClick={() => {
                              haptics.trigger('light');
                              setPlusMenuOpen(true);
                            }}
                          >
                            <div className="relative size-3.5">
                              <FlexibleIcon
                                icon={activeGroup.icon}
                                size={14}
                                color="currentColor"
                                strokeWidth={1.5}
                                className="absolute inset-0 group-hover:opacity-0 transition-opacity"
                              />
                              <button
                                className="absolute -inset-0.5 flex items-center justify-center rounded-full opacity-0 group-hover:opacity-100 group-hover:bg-foreground/10 transition-all"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  haptics.trigger('selection');
                                  const chatGroup = dynamicSearchGroups.find((g) => g.id === 'chat');
                                  if (chatGroup) handleGroupSelect(chatGroup);
                                }}
                                aria-label="Clear mode"
                              >
                                <X className="size-3.5" strokeWidth={2} />
                              </button>
                            </div>
                            <span>{activeGroup.name}</span>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent
                          side="bottom"
                          sideOffset={6}
                          className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="font-medium text-[11px]">Click to switch mode</span>
                            <span className="text-[10px] text-background/50">Hover ✕ to clear</span>
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    );
                  })()}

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

              {/* Autocomplete suggestions — absolute, overlays downward, no layout shift */}
              {showSuggestions &&
                suggestions.length > 0 &&
                !hasInteracted &&
                !triggerPopup &&
                attachments.length === 0 &&
                uploadQueue.length === 0 && (
                  <div
                    ref={suggestionsRef}
                    className="absolute -left-px -right-px top-full z-50 bg-muted border border-ring/5 border-t-0 rounded-b-xl overflow-hidden"
                  >
                    {/* <div className="border-t border-border/40" /> */}
                    {suggestions.map((suggestion, index) => {
                      const isHighlighted = index === suggestionIndex;
                      const query = input.trim().toLowerCase();
                      const lower = suggestion.toLowerCase();
                      const matchEnd = lower.startsWith(query) ? query.length : 0;

                      return (
                        <button
                          key={suggestion}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setInput(suggestion);
                            setSuggestions([]);
                            setShowSuggestions(false);
                            setSuggestionIndex(-1);
                          }}
                          onMouseEnter={() => setSuggestionIndex(index)}
                          className={cn(
                            'flex items-center gap-2.5 w-full px-4 py-1.5 text-left transition-colors duration-75',
                            isHighlighted ? 'bg-accent/60' : 'bg-transparent hover:bg-accent/30',
                          )}
                        >
                          <MagnifyingGlassIcon className="size-3.5 shrink-0 text-muted-foreground/60" weight="bold" />
                          <span className="text-[13px] text-foreground/80 truncate">
                            {matchEnd > 0 ? (
                              <>
                                {suggestion.slice(0, matchEnd)}
                                <span className="font-semibold text-foreground">{suggestion.slice(matchEnd)}</span>
                              </>
                            ) : (
                              suggestion
                            )}
                          </span>
                        </button>
                      );
                    })}
                    <div className="h-0" />
                  </div>
                )}
            </div>
          </div>
        </div>

        {/* Temporary Chat Hint - only on initial state, pro users get fixed-height wrapper to prevent jank */}
        {!hasInteracted && isProUser ? (
          <div className="relative h-8">
            <AnimatePresence>
              {isTemporaryChatEnabled && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  className="absolute inset-x-0 top-0 mt-2 text-center"
                >
                  <p className="text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="opacity-70"
                    >
                      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <span>This session won&apos;t appear in your history.</span>
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : !hasInteracted && isTemporaryChatEnabled ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } }}
            className="mt-2 text-center"
          >
            <p className="text-xs text-muted-foreground flex items-center justify-center gap-1.5">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="opacity-70"
              >
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span>This session won&apos;t appear in your history.</span>
            </p>
          </motion.div>
        ) : null}

        {/* Pro Upgrade Dialog */}
        <Dialog open={showUpgradeDialog} onOpenChange={setShowUpgradeDialog}>
          <DialogContent className="p-0 overflow-hidden gap-0 bg-background sm:max-w-[450px]" showCloseButton={false}>
            <DialogHeader className="p-2">
              <div className="relative w-full p-6 rounded-md text-white overflow-hidden">
                <div className="absolute inset-0 bg-[url('/placeholder.png')] bg-cover bg-center rounded-sm">
                  <div className="absolute inset-0 bg-linear-to-t from-black/60 via-black/30 to-black/10"></div>
                </div>
                <div className="relative z-10 flex flex-col gap-4">
                  <DialogTitle className="flex items-center gap-3 text-white">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-xl sm:text-2xl font-bold">Unlock</span>
                      <ProBadge className="text-white! bg-white/20! ring-white/30! font-extralight! mb-0.5!" />
                    </div>
                  </DialogTitle>
                  <DialogDescription className="text-white/90">
                    {discountConfig?.enabled && discountConfig?.isStudentDiscount && (
                      <div className="flex items-center gap-2 mb-2">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/20 backdrop-blur-sm border border-white/20 text-white text-sm font-medium">
                          🎓 Student Discount
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-2 mb-2">
                      {pricing.inr ? (
                        // Show INR pricing when available
                        pricing.inr.hasDiscount ? (
                          <>
                            <span className="text-lg text-white/60 line-through">₹{pricing.inr.originalPrice}</span>
                            <span className="text-2xl font-bold">₹{pricing.inr.finalPrice}</span>
                          </>
                        ) : (
                          <span className="text-2xl font-bold">₹{pricing.inr.finalPrice}</span>
                        )
                      ) : // Show USD pricing for non-Indian users
                      pricing.usd.hasDiscount ? (
                        <>
                          <span className="text-lg text-white/60 line-through">${pricing.usd.originalPrice}</span>
                          <span className="text-2xl font-bold">${pricing.usd.finalPrice.toFixed(2)}</span>
                        </>
                      ) : (
                        <span className="text-2xl font-bold">${pricing.usd.finalPrice}</span>
                      )}
                      <span className="text-sm text-white/80">/month</span>
                    </div>
                    <p className="text-sm text-white/80 text-left">
                      Get enhanced capabilities including prompt enhancement and unlimited features
                    </p>
                  </DialogDescription>
                  <Button
                    onClick={() => {
                      window.location.href = '/pricing';
                    }}
                    className="backdrop-blur-md bg-white/90 border border-white/20 text-black hover:bg-white w-full font-medium mt-3"
                  >
                    Upgrade to Pro
                  </Button>
                </div>
              </div>
            </DialogHeader>

            <div className="px-6 py-6 flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <CheckIcon className="size-4 text-primary shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">Prompt Enhancement</p>
                  <p className="text-xs text-muted-foreground">AI-powered prompt optimization</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <CheckIcon className="size-4 text-primary shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">Unlimited Searches</p>
                  <p className="text-xs text-muted-foreground">No daily limits on your research</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <CheckIcon className="size-4 text-primary shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">Advanced AI Models</p>
                  <p className="text-xs text-muted-foreground">
                    Access to all AI models including Grok 4, Claude and GPT-5
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <CheckIcon className="size-4 text-primary shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">Scira Lookout</p>
                  <p className="text-xs text-muted-foreground">Automated search monitoring on your schedule</p>
                </div>
              </div>

              <div className="flex gap-2 w-full items-center mt-4">
                <div className="flex-1 border-b border-foreground/10" />
                <p className="text-xs text-foreground/50">Cancel anytime • Secure payment</p>
                <div className="flex-1 border-b border-foreground/10" />
              </div>

              <Button
                variant="ghost"
                onClick={() => setShowUpgradeDialog(false)}
                className="w-full text-muted-foreground hover:text-foreground mt-2"
                size="sm"
              >
                Not now
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Sign In Dialog (Voice) */}
        <Dialog open={showSignInDialog} onOpenChange={setShowSignInDialog}>
          <DialogContent className="sm:max-w-[400px] p-0 gap-0 overflow-hidden" showCloseButton={false}>
            <div className="relative px-6 pt-8 pb-6 text-center">
              <div className="absolute inset-0 bg-[url('/placeholder.png')] bg-cover bg-center">
                <div className="absolute inset-0 bg-linear-to-t from-background via-background/80 to-background/40" />
              </div>
              <div className="relative z-10 space-y-1.5">
                <div className="w-10 h-10 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-3">
                  <LockIcon className="w-5 h-5 text-muted-foreground" />
                </div>
                <p className="text-lg font-semibold tracking-tight">Sign in required</p>
                <p className="font-pixel text-[10px] text-muted-foreground/50 uppercase tracking-wider">
                  for Voice Input
                </p>
              </div>
            </div>

            <div className="px-6 pb-6 space-y-4">
              <div className="rounded-xl border border-border/60 overflow-hidden grid grid-cols-2">
                {[
                  { title: 'Voice input', desc: 'Record & transcribe' },
                  { title: 'Better models', desc: 'GPT-5, Claude 4.6' },
                  { title: 'Search history', desc: 'Keep conversations' },
                  { title: 'Free to start', desc: 'No payment required' },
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
      </TooltipProvider>
    </div>
  );
};

export default FormComponent;
