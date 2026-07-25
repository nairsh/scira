'use client';

import type { UseChatHelpers } from '@ai-sdk/react';
import { useEffect, useRef } from 'react';
import { useAppendedMessage } from '@/components/data-stream-provider';
import type { ChatMessage } from '@/lib/types';

export type UseAutoResumeParams = {
  autoResume: boolean;
  initialMessages: ChatMessage[];
  resumeStream: UseChatHelpers<ChatMessage>['resumeStream'];
  setMessages: UseChatHelpers<ChatMessage>['setMessages'];
};

export function useAutoResume({ autoResume, initialMessages, resumeStream, setMessages }: UseAutoResumeParams) {
  const appendedMessage = useAppendedMessage();
  const hasAttemptedAutoResumeRef = useRef(false);

  useEffect(() => {
    if (!autoResume) return;
    if (hasAttemptedAutoResumeRef.current) return;
    hasAttemptedAutoResumeRef.current = true;

    const mostRecentMessage = initialMessages.at(-1);

    if (mostRecentMessage?.role === 'user') {
      void resumeStream();
    }
  }, [autoResume, initialMessages, resumeStream]);

  useEffect(() => {
    if (!appendedMessage) return;
    const message = JSON.parse(appendedMessage);
    setMessages([...initialMessages, message]);
  }, [appendedMessage, initialMessages, setMessages]);
}
