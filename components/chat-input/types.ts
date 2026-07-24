// /components/chat-input/types.ts
// Shared types for chat input components extracted from form-component.tsx

import type { UseChatHelpers } from '@ai-sdk/react';
import type { ChatMessage, CouncilModelChoice } from '@/lib/types';
import type { ComprehensiveUserData } from '@/hooks/use-user-data';
import type { ReasoningEffortPreference, Model, ModelProvider } from '@/ai/models';
import type { SearchGroupId, SearchGroup, SearchProvider } from '@/lib/utils';
import type { ConnectorProvider } from '@/lib/connectors';
import type { HugeiconsIcon } from '@/components/ui/hugeicons';
import type React from 'react';
import type { SVGProps } from 'react';

export type SvgIconComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;
export type HugeiconsIconProp = React.ComponentProps<typeof HugeiconsIcon>['icon'];

export interface Attachment {
  name: string;
  contentType?: string;
  mediaType?: string;
  url: string;
  size: number;
  fileId?: string;
}

export interface UploadingAttachment {
  file: File;
  progress: number;
}

export interface TypewriterResumeCache {
  target: string;
  index: number;
  speed: number;
}

export interface ModelSwitcherProps {
  selectedModel: string;
  setSelectedModel: (value: string) => void;
  className?: string;
  attachments: Array<Attachment>;
  messages: Array<ChatMessage>;
  status: UseChatHelpers<ChatMessage>['status'];
  onModelSelect?: (model: Model) => void;
  subscriptionData?: any;
  user?: ComprehensiveUserData | null;
  selectedGroup: SearchGroupId;
  autoRoutedModel?: { model: string; route: string } | null;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  multiSelectModels?: CouncilModelChoice[];
  setMultiSelectModels?: (
    models: CouncilModelChoice[] | ((prev: CouncilModelChoice[]) => CouncilModelChoice[]),
  ) => void;
  maxMultiSelectModels?: number;
}

export interface ReasoningEffortControlProps {
  selectedModel: string;
  reasoningEffort: ReasoningEffortPreference;
  setReasoningEffort: (value: ReasoningEffortPreference) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement>;
  autoRoutedModel?: { model: string; route: string } | null;
}

export interface FormComponentProps {
  input: string;
  setInput: (input: string) => void;
  attachments: Array<Attachment>;
  setAttachments: React.Dispatch<React.SetStateAction<Array<Attachment>>>;
  chatId: string;
  user: ComprehensiveUserData | null;
  subscriptionData?: any;
  fileInputRef: React.RefObject<HTMLInputElement>;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  stop: () => void;
  messages: Array<ChatMessage>;
  sendMessage: UseChatHelpers<ChatMessage>['sendMessage'];
  selectedModel: string;
  setSelectedModel: (value: string) => void;
  reasoningEffort: ReasoningEffortPreference;
  setReasoningEffort: (value: ReasoningEffortPreference) => void;
  resetSuggestedQuestions: () => void;
  lastSubmittedQueryRef: React.RefObject<string>;
  selectedGroup: SearchGroupId;
  setSelectedGroup: React.Dispatch<React.SetStateAction<SearchGroupId>>;
  showExperimentalModels: boolean;
  status: UseChatHelpers<ChatMessage>['status'];
  setHasSubmitted: React.Dispatch<React.SetStateAction<boolean>>;
  isLimitBlocked?: boolean;
  onOpenSettings?: (tab?: string) => void;
  selectedConnectors?: ConnectorProvider[];
  setSelectedConnectors?: React.Dispatch<React.SetStateAction<ConnectorProvider[]>>;
  usageData?: { messageCount: number; extremeSearchCount: number; error: string | null } | null;
  isTemporaryChatEnabled: boolean;
  isTemporaryChat: boolean;
  isTemporaryChatLocked: boolean;
  setIsTemporaryChatEnabled: (value: boolean | ((prev: boolean) => boolean)) => void;
  isMultiAgentModeEnabled?: boolean;
  setIsMultiAgentModeEnabled?: (value: boolean | ((prev: boolean) => boolean)) => void;
  councilModels?: CouncilModelChoice[];
  setCouncilModels?: (models: CouncilModelChoice[] | ((prev: CouncilModelChoice[]) => CouncilModelChoice[])) => void;
  autoRoutedModel?: { model: string; route: string } | null;
  onBeforeSubmit?: () => void;
}

export interface GroupSelectorProps {
  selectedGroup: SearchGroupId;
  onGroupSelect: (group: SearchGroup) => void;
  status: UseChatHelpers<ChatMessage>['status'];
  onOpenSettings?: (tab?: string) => void;
  isProUser?: boolean;
  isAuthenticated?: boolean;
  usageData?: { messageCount: number; extremeSearchCount: number; error: string | null } | null;
  onShowUpgrade?: () => void;
}

export interface ConnectorSelectorProps {
  selectedConnectors: ConnectorProvider[];
  onConnectorToggle: (provider: ConnectorProvider) => void;
  user: ComprehensiveUserData | null;
  isProUser?: boolean;
}

export interface McpServerSelectorProps {
  user: ComprehensiveUserData | null;
  isProUser?: boolean;
}

export type PricingTier = {
  usd: { originalPrice: number; finalPrice: number; hasDiscount: boolean };
  inr: { originalPrice: number; finalPrice: number; hasDiscount: boolean } | null;
};
