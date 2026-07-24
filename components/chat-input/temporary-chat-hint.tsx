// /components/chat-input/temporary-chat-hint.tsx
// Temporary chat hint banner extracted from form-component.tsx

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';

export interface TemporaryChatHintProps {
  hasInteracted: boolean;
  isProUser: boolean;
  isTemporaryChatEnabled: boolean;
}

export function TemporaryChatHint({
  hasInteracted,
  isProUser,
  isTemporaryChatEnabled,
}: TemporaryChatHintProps) {
  // Temporary Chat Hint - only on initial state, pro users get fixed-height wrapper to prevent jank
  if (!hasInteracted && isProUser) {
    return (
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
    );
  }

  if (!hasInteracted && isTemporaryChatEnabled) {
    return (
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
    );
  }

  return null;
}
