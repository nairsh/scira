// /components/chat-input/index.ts
// Barrel exports for chat-input components

export { ModelSwitcher } from './model-switcher';
export { ReasoningEffortControl } from './reasoning-effort-control';
export {
  AttachmentPreview,
  ArrowUpIcon,
  StopIcon,
  MAX_FILES,
  MAX_IMAGE_SIZE,
  MAX_DOCUMENT_SIZE,
  MAX_INPUT_CHARS,
  MAX_COUNCIL_MODELS,
  isImageFile,
  getMaxSizeForFile,
  truncateFilename,
} from './attachment-preview';
export { ConnectorSelector } from './connector-selector';
export { McpServerSelector } from './mcp-server-selector';
export { GroupModeToggle, WEB_SEARCH_PROVIDERS } from './group-mode-toggle';
export { ProviderIcon, ProBadge, FlexibleIcon, NVIDIA, PROVIDER_ORDER } from './provider-icon';

// Newly extracted components
export { ProUpgradeDialog } from './pro-upgrade-dialog';
export { SignInDialog } from './sign-in-dialog';
export { TemporaryChatHint } from './temporary-chat-hint';
export { TriggerPopup } from './trigger-popup';
export { AutocompleteSuggestions } from './autocomplete-suggestions';
export { FileDropOverlay } from './file-drop-overlay';
export { PlusMenu } from './plus-menu';
export { ActiveModeBadge } from './active-mode-badge';

// Hooks
export { useFileUpload } from './use-file-upload';
export { useAudioTranscription } from './use-audio-transcription';
export { usePromptEnhance } from './use-prompt-enhance';

// Utils
export { DOCUMENT_MIME_TYPES, stripTriggerFromInput, calculatePricing } from './utils';

export type {
  Attachment,
  UploadingAttachment,
  FormComponentProps,
  ModelSwitcherProps,
  ReasoningEffortControlProps,
  GroupSelectorProps,
  ConnectorSelectorProps,
  McpServerSelectorProps,
  TypewriterResumeCache,
  SvgIconComponent,
  HugeiconsIconProp,
  PricingTier,
} from './types';
