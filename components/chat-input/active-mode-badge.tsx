// /components/chat-input/active-mode-badge.tsx
// Active mode badge extracted from form-component.tsx

import React from 'react';
import { X } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { FlexibleIcon } from '@/components/chat-input/provider-icon';
import { AgentNetworkIcon } from '@/components/icons/agent-network-icon';
import type { SearchGroup, SearchGroupId } from '@/lib/utils';

export interface ActiveModeBadgeProps {
  dynamicSearchGroups: readonly SearchGroup[];
  selectedGroup: SearchGroupId;
  isMultiAgentModeEnabled: boolean;
  setPlusMenuOpen: (open: boolean) => void;
  setSelectedGroup: React.Dispatch<React.SetStateAction<SearchGroupId>>;
  setIsMultiAgentModeEnabled?: (value: boolean | ((prev: boolean) => boolean)) => void;
  handleGroupSelect: (group: SearchGroup) => void;
  haptics: { trigger: (type: string) => void };
}

export function ActiveModeBadge({
  dynamicSearchGroups,
  selectedGroup,
  isMultiAgentModeEnabled,
  setPlusMenuOpen,
  setSelectedGroup,
  setIsMultiAgentModeEnabled,
  handleGroupSelect,
  haptics,
}: ActiveModeBadgeProps) {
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
}
