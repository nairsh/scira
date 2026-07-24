// /components/chat-input/use-prompt-enhance.ts
// Prompt enhancement + typewriter effect extracted from form-component.tsx

import { useState, useRef, useCallback, useEffect } from 'react';
import { sileo } from 'sileo';
import { enhancePrompt } from '@/app/actions';
import type { TypewriterResumeCache } from '@/components/chat-input/types';
import type React from 'react';

// Preserve in-progress prompt enhancement across transient remounts.
let pendingTypewriterResumeCache: TypewriterResumeCache | null = null;

export interface UsePromptEnhanceParams {
  input: string;
  setInput: (input: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  isProcessing: boolean;
  haptics: { trigger: (type: string) => void };
  isMounted: React.MutableRefObject<boolean>;
  isProUser?: boolean;
  onRequireUpgrade?: () => void;
}

export function usePromptEnhance({
  input,
  setInput,
  inputRef,
  isProcessing,
  haptics,
  isMounted,
  isProUser = true,
  onRequireUpgrade,
}: UsePromptEnhanceParams) {
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isTypewriting, setIsTypewriting] = useState(false);
  const typewriterTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTypewriterTargetRef = useRef<string | null>(null);
  const setInputRef = useRef(setInput);
  const latestInputRef = useRef(input);
  const typewriterSpeedRef = useRef(5);
  const gripIconRef = useRef<any>(null);

  // Combined state for animations to avoid restart issues
  const isEnhancementActive = isEnhancing || isTypewriting;

  useEffect(() => {
    setInputRef.current = setInput;
  }, [setInput]);

  useEffect(() => {
    latestInputRef.current = input;
  }, [input]);

  // Persist typewriter progress on unmount so a transient remount can resume smoothly
  useEffect(() => {
    return () => {
      if (typewriterTimeoutRef.current) {
        clearTimeout(typewriterTimeoutRef.current);
        typewriterTimeoutRef.current = null;
      }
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
    };
  }, []);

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
    [inputRef, isMounted],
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
      onRequireUpgrade?.();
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
    onRequireUpgrade,
  ]);

  return {
    isEnhancing,
    isTypewriting,
    isEnhancementActive,
    gripIconRef,
    typewriterText,
    handleEnhance,
  };
}
