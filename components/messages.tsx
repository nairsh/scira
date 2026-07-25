import React, { useMemo, useRef, useCallback } from 'react';
import { Message } from '@/components/message';
import { DataUIPart, isToolUIPart } from 'ai';
import { EnhancedErrorDisplay } from '@/components/message';
import { MessagePartRenderer } from '@/components/message-parts';
import { NineDotLoader, AgentStatusText } from '@/components/ui/loading';
import { deleteTrailingMessages } from '@/app/actions';
import { Attachment, ChatMessage, CustomUIDataTypes } from '@/lib/types';
import { UseChatHelpers } from '@ai-sdk/react';
import { ComprehensiveUserData } from '@/lib/user-data-server';

const EMPTY_SUGGESTED_QUESTIONS: string[] = [];

interface MessagesProps {
  messages: ChatMessage[];
  input: string;
  setInput: (value: string) => void;
  setMessages: UseChatHelpers<ChatMessage>['setMessages'];
  regenerate: UseChatHelpers<ChatMessage>['regenerate'];
  stop: UseChatHelpers<ChatMessage>['stop'];
  sendMessage: UseChatHelpers<ChatMessage>['sendMessage'];
  suggestedQuestions: string[];
  setSuggestedQuestions: (questions: string[]) => void;
  status: UseChatHelpers<ChatMessage>['status'];
  error: Error | null; // Add error from useChat
  user?: ComprehensiveUserData | null; // Add user prop
  selectedVisibilityType?: 'public' | 'private'; // Add visibility type
  chatId?: string; // Add chatId prop
  onVisibilityChange?: (visibility: 'public' | 'private') => void; // Add visibility change handler
  initialMessages?: any[]; // Add initial messages prop to detect existing chat
  isOwner?: boolean; // Add ownership prop
  onHighlight?: (text: string) => void; // Add highlight handler
  attachmentsRenderer?: (attachments: Attachment[]) => React.ReactNode;
  hasSubmitted?: boolean;
  isTransitioning?: boolean;
  onBeforeSubmit?: () => void;
  hasMoreMessages?: boolean;
  isLoadingOlderMessages?: boolean;
  onLoadOlderMessages?: () => void;
}

const Messages: React.FC<MessagesProps> = ({
  messages,
  setMessages,
  suggestedQuestions,
  setSuggestedQuestions,
  status,
  error,
  user,
  selectedVisibilityType = 'private',
  chatId,
  onVisibilityChange,
  initialMessages,
  isOwner,
  onHighlight,
  attachmentsRenderer,
  sendMessage,
  regenerate,
  stop,
  hasSubmitted,
  isTransitioning,
  onBeforeSubmit,
  hasMoreMessages = false,
  isLoadingOlderMessages = false,
  onLoadOlderMessages,
}) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Filter messages to only show the ones we want to display
  const memoizedMessages = useMemo(() => {
    const filtered = messages.filter((message) => {
      // Keep all user messages
      if (message.role === 'user') {
        return true;
      }

      // For assistant messages, keep all of them for now (debugging)
      if (message.role === 'assistant') {
        return true;
      }

      return false;
    });

    return filtered;
  }, [messages]);

  // Check if there are any active tool invocations in the current messages
  const hasActiveToolInvocations = useMemo(() => {
    const lastMessage = memoizedMessages[memoizedMessages.length - 1];

    // Only consider tools as "active" if we're currently streaming AND the last message is assistant with tools
    if (status === 'streaming' && lastMessage?.role === 'assistant') {
      const hasTools = lastMessage.parts?.some((part: ChatMessage['parts'][number]) => isToolUIPart(part));
      return hasTools;
    }
    return false;
  }, [memoizedMessages, status]);

  // Compute the index of the message that is missing an assistant response.
  // This is scoped to the last message in the conversation only, so older chats
  // do not incorrectly show the "No response generated" block.
  const missingAssistantResponseIndex = useMemo(() => {
    const lastIndex = memoizedMessages.length - 1;
    const lastMessage = memoizedMessages[lastIndex];

    // Case 1: Last message is user and no assistant response yet
    if (lastMessage?.role === 'user' && status === 'ready' && !error) {
      return lastIndex;
    }

    // Case 2: Last message is assistant but lacks visible content
    if (lastMessage?.role === 'assistant' && status === 'ready' && !error) {
      const parts = lastMessage.parts || [];

      const hasVisibleText = parts.some(
        (part: ChatMessage['parts'][number]) => part.type === 'text' && part.text && part.text.trim() !== '',
      );
      const hasToolInvocations = parts.some((part: ChatMessage['parts'][number]) => isToolUIPart(part));
      const hasCouncilContent = parts.some((part: ChatMessage['parts'][number]) => part.type === 'data-council');
      const hasVisibleContent = hasVisibleText || hasToolInvocations || hasCouncilContent;

      // If there is no visible content at all, consider the response missing
      if (!hasVisibleContent) {
        return lastIndex;
      }
    }

    return -1;
  }, [memoizedMessages, status, error]);

  // Memoize the retry handler
  const handleRetry = useCallback(async () => {
    try {
      const lastUserMessage = messages.findLast((m) => m.role === 'user');
      if (!lastUserMessage) return;

      // Step 1: Stop any in-flight stream first to prevent the old response's
      // onFinish from saving stale messages to DB after we delete them
      await stop();

      // Step 2: Small delay to allow the abort to propagate and any in-flight
      // server-side onFinish to complete before we delete
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Step 3: Delete trailing messages if user is authenticated
      if (user && lastUserMessage.id) {
        await deleteTrailingMessages({
          id: lastUserMessage.id,
        });
      }

      // Step 4: Update local state to remove assistant messages
      const newMessages = [];
      for (let i = 0; i < messages.length; i++) {
        newMessages.push(messages[i]);
        if (messages[i].id === lastUserMessage.id) {
          break;
        }
      }

      // Step 5: Update UI state
      setMessages(newMessages);
      setSuggestedQuestions([]);

      // Step 6: Regenerate
      await regenerate();
    } catch (error) {
      console.error('Error in retry:', error);
    }
  }, [messages, user, setMessages, setSuggestedQuestions, regenerate, stop]);

  // Handle rendering of message parts - using the new MessagePartRenderer component
  const renderPart = useCallback(
    (
      part: ChatMessage['parts'][number],
      messageIndex: number,
      partIndex: number,
      parts: ChatMessage['parts'][number][],
      message: ChatMessage,
    ): React.ReactNode => {
      // Extract annotations from all data parts in the message
      const annotations = message.parts
        .filter((p) => p.type.startsWith('data-'))
        .map((p) => p as DataUIPart<CustomUIDataTypes>);

      return (
        <MessagePartRenderer
          part={part}
          messageIndex={messageIndex}
          partIndex={partIndex}
          parts={parts}
          message={message}
          status={status}
          hasActiveToolInvocations={hasActiveToolInvocations}
          messages={messagesRef.current}
          user={user ?? undefined}
          isOwner={isOwner}
          selectedVisibilityType={selectedVisibilityType}
          chatId={chatId}
          onVisibilityChange={onVisibilityChange}
          setMessages={setMessages}
          setSuggestedQuestions={setSuggestedQuestions}
          regenerate={regenerate}
          stop={stop}
          sendMessage={sendMessage}
          onHighlight={onHighlight}
          annotations={annotations}
        />
      );
    },
    [
      status,
      hasActiveToolInvocations,
      user,
      isOwner,
      selectedVisibilityType,
      chatId,
      onVisibilityChange,
      setMessages,
      setSuggestedQuestions,
      regenerate,
      stop,
      sendMessage,
      onHighlight,
    ],
  );

  // Check if we should show loading animation
  const shouldShowLoading = useMemo(() => {
    // Fire immediately via the onBeforeSubmit callback — before SDK status updates
    if (isTransitioning) return true;
    const lastMessage = memoizedMessages[memoizedMessages.length - 1];
    if (lastMessage?.role === 'user') return true;
    if (status === 'submitted') return true;
    if (status === 'streaming') {
      if (lastMessage?.role === 'assistant') {
        const partsCount = lastMessage.parts?.length || 0;
        // Once the assistant has emitted a part, its renderer owns the loading
        // state (for example, AgentTimeline). Keeping this fallback visible for
        // the first part briefly showed two independent status rows.
        return partsCount === 0;
      }
    }
    return false;
  }, [isTransitioning, status, memoizedMessages]);

  // Compute index of the most recent assistant message; only that one should keep min-height
  const lastAssistantIndex = useMemo(() => {
    for (let i = memoizedMessages.length - 1; i >= 0; i -= 1) {
      if (memoizedMessages[i]?.role === 'assistant') return i;
    }
    return -1;
  }, [memoizedMessages]);

  // Index of actively streaming assistant (only when last message is assistant during streaming)
  const activeAssistantIndex = useMemo(() => {
    const lastMessage = memoizedMessages[memoizedMessages.length - 1];
    if (status === 'streaming' && lastMessage?.role === 'assistant') {
      return memoizedMessages.length - 1;
    }
    return -1;
  }, [memoizedMessages, status]);

  // Is the active assistant in the initial skeleton phase (0 or 1 parts)?
  const isActiveAssistantSkeleton = useMemo(() => {
    const lastMessage = memoizedMessages[memoizedMessages.length - 1];
    if (status === 'streaming' && lastMessage?.role === 'assistant') {
      const partsCount = lastMessage.parts?.length || 0;
      return partsCount <= 1;
    }
    return false;
  }, [memoizedMessages, status]);

  // Loader reserves min-height when submitted, or streaming after user, or
  // streaming with assistant in skeleton phase (0/1 parts)
  const shouldReserveLoaderMinHeight = useMemo(() => {
    if (isTransitioning) return true;
    const lastMessage = memoizedMessages[memoizedMessages.length - 1];
    if (lastMessage?.role === 'user') return true;
    if (status === 'submitted') return true;
    if (status === 'streaming' && isActiveAssistantSkeleton) return true;
    return false;
  }, [isTransitioning, memoizedMessages, status, isActiveAssistantSkeleton]);

  // No useEffect here - let the parent handle scrolling when it receives streaming data

  if (memoizedMessages.length === 0) {
    return null;
  }

  return (
    <div className="space-y-0 mb-38! sm:mb-42! flex flex-col" style={{ overflowAnchor: 'none' }}>
      {hasMoreMessages && onLoadOlderMessages ? (
        <div className="flex justify-center pb-5">
          <button
            type="button"
            onClick={onLoadOlderMessages}
            disabled={isLoadingOlderMessages || status !== 'ready'}
            className="rounded-full border border-border/60 bg-background/70 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoadingOlderMessages ? 'Loading older messages…' : 'Load older messages'}
          </button>
        </div>
      ) : null}
      <div className="grow">
        {memoizedMessages.map((message, index) => {
          const isNextMessageAssistant =
            index < memoizedMessages.length - 1 && memoizedMessages[index + 1].role === 'assistant';
          const isCurrentMessageUser = message.role === 'user';
          const isCurrentMessageAssistant = message.role === 'assistant';
          const isLastMessage = index === memoizedMessages.length - 1;

          // Determine proper spacing between messages
          let messageClasses = '';

          if (isCurrentMessageUser && isNextMessageAssistant) {
            // Reduce space between user message and its response
            messageClasses = 'mb-0';
          } else if (isCurrentMessageAssistant && index < memoizedMessages.length - 1) {
            // Add border and spacing only if this is not the last assistant message
            messageClasses = 'mb-8 pb-6 border-b border-border dark:border-border';
          } else if (isCurrentMessageAssistant && index === memoizedMessages.length - 1) {
            // Last assistant message should have no bottom margin (min-height is now handled in Message component)
            messageClasses = 'mb-0';
          } else {
            messageClasses = 'mb-0';
          }

          return (
            <div key={message.id || index} className={messageClasses}>
              <Message
                message={message}
                index={index}
                renderPart={renderPart}
                status={status}
                setMessages={setMessages}
                sendMessage={sendMessage}
                regenerate={regenerate}
                setSuggestedQuestions={setSuggestedQuestions}
                suggestedQuestions={
                  index === memoizedMessages.length - 1 ? suggestedQuestions : EMPTY_SUGGESTED_QUESTIONS
                }
                user={user ?? undefined}
                selectedVisibilityType={selectedVisibilityType}
                isLastMessage={isLastMessage}
                error={error}
                isMissingAssistantResponse={index === missingAssistantResponseIndex}
                handleRetry={handleRetry}
                isOwner={isOwner}
                onHighlight={onHighlight}
                attachmentsRenderer={attachmentsRenderer}
                onBeforeSubmit={onBeforeSubmit}
                shouldReduceHeight={
                  message.role === 'assistant'
                    ? isTransitioning ||
                      status === 'submitted' ||
                      memoizedMessages[memoizedMessages.length - 1]?.role === 'user'
                      ? true
                      : status === 'streaming'
                        ? activeAssistantIndex !== -1
                          ? index === activeAssistantIndex
                            ? isActiveAssistantSkeleton
                            : true
                          : true
                        : index !== lastAssistantIndex
                    : false
                }
              />
            </div>
          );
        })}
      </div>

      {/* Loading animation when status is submitted or streaming with minimal assistant content */}
      {shouldShowLoading && (
        <div
          className={`flex items-start ${shouldReserveLoaderMinHeight ? 'min-h-[calc(100vh-18rem)]' : ''} m-0! p-0!`}
        >
          <div className="w-full m-0! p-0!">
            <div className="flex items-center gap-2.5 mt-5 ml-2">
              <NineDotLoader />
              <AgentStatusText />
            </div>
          </div>
        </div>
      )}

      {/* Show global error when there is no assistant message to display it */}
      {error && memoizedMessages[memoizedMessages.length - 1]?.role !== 'assistant' && (
        <EnhancedErrorDisplay
          error={error}
          user={user ?? undefined}
          selectedVisibilityType={selectedVisibilityType}
          handleRetry={handleRetry}
        />
      )}

      <div ref={messagesEndRef} />
    </div>
  );
};

// Add a display name for better debugging
Messages.displayName = 'Messages';

export default Messages;
