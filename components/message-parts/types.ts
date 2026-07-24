// /components/message-parts/types.ts
import type { DataUIPart } from 'ai';
import type { UseChatHelpers } from '@ai-sdk/react';
import type { ChatMessage, CustomUIDataTypes } from '@/lib/types';
import type { ComprehensiveUserData } from '@/lib/user-data-server';

export type SourceUIPart = {
  type: 'source-url';
  sourceType?: string;
  id?: string;
  url?: string;
  title?: string;
};

export type SourceItem = {
  id: string;
  url: string;
  title: string;
  hostname: string;
  favicon: string;
  displayTitle: string;
};

export type SourceMetadata = {
  title?: string;
  description?: string;
  siteName?: string;
  image?: string;
  favicon?: string;
};

export type XaiMultiAgentToolPart = {
  type: 'tool-xai_web_search' | 'tool-xai_x_search';
  state: 'input-streaming' | 'input-available' | 'output-available' | 'output-error';
  input?: Record<string, unknown>;
  output?: unknown;
  errorText?: string;
};

export interface McpApprovalData {
  requiresApproval: true;
  approvalToken: string;
  expiresInMinutes?: number;
  preview?: Record<string, string>;
  instructions?: string;
}

export interface McpAppRenderData {
  kind: 'iframe-url' | 'iframe-html' | 'ui-resource';
  url?: string;
  html?: string;
  resourceUri?: string;
  serverId?: string;
  serverName?: string;
  toolName?: string;
}

export interface MessagePartRendererProps {
  part: ChatMessage['parts'][number];
  messageIndex: number;
  partIndex: number;
  parts: ChatMessage['parts'][number][];
  message: ChatMessage;
  status: string;
  hasActiveToolInvocations: boolean;
  messages: ChatMessage[];
  user?: ComprehensiveUserData;
  isOwner?: boolean;
  selectedVisibilityType?: 'public' | 'private';
  chatId?: string;
  onVisibilityChange?: (visibility: 'public' | 'private') => void;
  setMessages: UseChatHelpers<ChatMessage>['setMessages'];
  setSuggestedQuestions: (questions: string[]) => void;
  regenerate: UseChatHelpers<ChatMessage>['regenerate'];
  stop: UseChatHelpers<ChatMessage>['stop'];
  sendMessage: UseChatHelpers<ChatMessage>['sendMessage'];
  onHighlight?: (text: string) => void;
  annotations?: DataUIPart<CustomUIDataTypes>[];
}

export type {
  McpTimelineEntry,
  InlineElicitationData,
  InlineSchemaProperty,
  InlineRequestedSchema,
} from '@/components/message-parts/mcp-inline-elicitation';
