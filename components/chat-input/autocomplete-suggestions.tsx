// /components/chat-input/autocomplete-suggestions.tsx
// Autocomplete suggestions list extracted from form-component.tsx

import React from 'react';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

export interface AutocompleteSuggestionsProps {
  showSuggestions: boolean;
  suggestions: string[];
  suggestionIndex: number;
  hasInteracted: boolean;
  triggerPopup: '@' | '/' | null;
  attachmentsLength: number;
  uploadQueueLength: number;
  input: string;
  suggestionsRef: React.RefObject<HTMLDivElement | null>;
  setInput: (input: string) => void;
  setSuggestions: (suggestions: string[]) => void;
  setShowSuggestions: (show: boolean) => void;
  setSuggestionIndex: (index: number) => void;
}

export function AutocompleteSuggestions({
  showSuggestions,
  suggestions,
  suggestionIndex,
  hasInteracted,
  triggerPopup,
  attachmentsLength,
  uploadQueueLength,
  input,
  suggestionsRef,
  setInput,
  setSuggestions,
  setShowSuggestions,
  setSuggestionIndex,
}: AutocompleteSuggestionsProps) {
  // Autocomplete suggestions — absolute, overlays downward, no layout shift
  if (
    !showSuggestions ||
    suggestions.length === 0 ||
    hasInteracted ||
    triggerPopup ||
    attachmentsLength > 0 ||
    uploadQueueLength > 0
  ) {
    return null;
  }

  return (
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
  );
}
