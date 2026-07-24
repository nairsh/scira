// /components/chat-input/trigger-popup.tsx
// @ and / trigger popup UI extracted from form-component.tsx

import React from 'react';
import { CheckIcon, Ghost } from 'lucide-react';
import { cn, type SearchGroup } from '@/lib/utils';
import { FlexibleIcon } from '@/components/chat-input/provider-icon';
import { AgentNetworkIcon } from '@/components/icons/agent-network-icon';
import type { SearchGroupId } from '@/lib/utils';

export interface TriggerPopupProps {
  triggerPopup: '@' | '/';
  triggerTotalItems: number;
  filteredTriggerGroups: readonly SearchGroup[];
  triggerHighlightIndex: number;
  setTriggerHighlightIndex: (index: number) => void;
  triggerPopupScrollRef: React.RefObject<HTMLDivElement | null>;
  selectedGroup: SearchGroupId;
  isMultiAgentModeEnabled: boolean;
  isProUser: boolean;
  showTempInTrigger: boolean;
  showMultiAgentInTrigger: boolean;
  isTemporaryChat: boolean;
  isTemporaryChatLocked: boolean;
  handleTriggerSelect: (group: SearchGroup) => void;
  handleTriggerTempSelect: () => void;
  handleTriggerMultiAgentSelect: () => void;
}

export function TriggerPopup({
  triggerPopup,
  triggerTotalItems,
  filteredTriggerGroups,
  triggerHighlightIndex,
  setTriggerHighlightIndex,
  triggerPopupScrollRef,
  selectedGroup,
  isMultiAgentModeEnabled,
  isProUser,
  showTempInTrigger,
  showMultiAgentInTrigger,
  isTemporaryChat,
  isTemporaryChatLocked,
  handleTriggerSelect,
  handleTriggerTempSelect,
  handleTriggerMultiAgentSelect,
}: TriggerPopupProps) {
  if (!triggerPopup || triggerTotalItems <= 0) {
    return null;
  }

  return (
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
  );
}
