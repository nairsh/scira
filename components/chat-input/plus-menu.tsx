// /components/chat-input/plus-menu.tsx
// Mobile Drawer + desktop Popover plus menu extracted from form-component.tsx

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Plus, Ghost, ChevronRight } from 'lucide-react';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import {
  GlobalSearchIcon,
  AtomicPowerIcon,
  DocumentAttachmentIcon,
} from '@hugeicons/core-free-icons';
import { AgentNetworkIcon } from '@/components/icons/agent-network-icon';
import { AppsIcon } from '@/components/icons/apps-icon';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Kbd } from '@/components/ui/kbd';
import { cn, type SearchGroup, type SearchGroupId } from '@/lib/utils';
import { FlexibleIcon } from '@/components/chat-input/provider-icon';
import type { ComprehensiveUserData } from '@/hooks/use-user-data';

export interface PlusMenuProps {
  isMobile: boolean;
  plusMenuOpen: boolean;
  onOpenChange: (open: boolean) => void;
  haptics: { trigger: (type: string) => void };
  triggerFileInput: () => void;
  user: ComprehensiveUserData | null;
  setIsMultiAgentModeEnabled?: (value: boolean | ((prev: boolean) => boolean)) => void;
  selectedGroup: SearchGroupId;
  setSelectedGroup: React.Dispatch<React.SetStateAction<SearchGroupId>>;
  isMultiAgentModeEnabled: boolean;
  mcpEnabled: boolean;
  dynamicSearchGroups: readonly SearchGroup[];
  handlePlusMenuGroupSelect: (group: SearchGroup) => void | Promise<void>;
  isProUser: boolean;
  isExtreme: boolean;
  handlePlusMenuExtreme: () => void;
  hasInteracted: boolean;
  isTemporaryChat: boolean;
  isTemporaryChatLocked: boolean;
  setIsTemporaryChatEnabled: (value: boolean | ((prev: boolean) => boolean)) => void;
  plusMenuGroups: readonly SearchGroup[];
  sourcesSubmenuOpen: boolean;
  setSourcesSubmenuOpen: (open: boolean) => void;
}

export function PlusMenu({
  isMobile,
  plusMenuOpen,
  onOpenChange,
  haptics,
  triggerFileInput,
  user,
  setIsMultiAgentModeEnabled,
  selectedGroup,
  setSelectedGroup,
  isMultiAgentModeEnabled,
  mcpEnabled,
  dynamicSearchGroups,
  handlePlusMenuGroupSelect,
  isProUser,
  isExtreme,
  handlePlusMenuExtreme,
  hasInteracted,
  isTemporaryChat,
  isTemporaryChatLocked,
  setIsTemporaryChatEnabled,
  plusMenuGroups,
  sourcesSubmenuOpen,
  setSourcesSubmenuOpen,
}: PlusMenuProps) {
  if (isMobile) {
    return (
      <Drawer open={plusMenuOpen} onOpenChange={onOpenChange}>
        <DrawerTrigger asChild>
          <button
            className={cn(
              'flex items-center justify-center size-8 rounded-full',
              'border border-foreground/25 text-foreground/70 bg-foreground/12',
              'hover:bg-foreground/18 hover:text-foreground hover:border-foreground/35 transition-colors',
              plusMenuOpen && 'bg-foreground/18 text-foreground border-foreground/35',
            )}
            aria-label="More options"
          >
            <Plus className="size-[18px]" strokeWidth={2} />
          </button>
        </DrawerTrigger>
        <DrawerContent className="max-h-[70vh]">
          <DrawerHeader className="text-left pb-1">
            <DrawerTitle className="text-sm">Options</DrawerTitle>
          </DrawerHeader>
          <div className="px-1 pb-4 max-h-[calc(70vh-80px)] overflow-y-auto">
            <button
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors"
              onClick={() => {
                haptics.trigger('selection');
                onOpenChange(false);
                triggerFileInput();
              }}
            >
              <HugeiconsIcon
                icon={DocumentAttachmentIcon}
                size={16}
                color="currentColor"
                strokeWidth={1.5}
              />
              <span className="flex-1 text-[13px]">Upload files or images</span>
            </button>

            {user && setIsMultiAgentModeEnabled && (
              <button
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors"
                onClick={() => {
                  haptics.trigger('selection');
                  const isTurningOff = selectedGroup === 'council' || isMultiAgentModeEnabled;
                  setSelectedGroup(isTurningOff ? 'web' : 'council');
                  setIsMultiAgentModeEnabled(!isTurningOff);
                }}
              >
                <AgentNetworkIcon width={16} height={16} />
                <span className="flex-1 text-[13px]">Model council</span>
                {isMultiAgentModeEnabled ? (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Active
                  </span>
                ) : null}
              </button>
            )}
            {user && mcpEnabled && (
              <button
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors',
                  selectedGroup === 'mcp' && 'bg-accent',
                )}
                onClick={async () => {
                  const g = dynamicSearchGroups.find((g) => g.id === 'mcp');
                  if (g) await handlePlusMenuGroupSelect(g);
                }}
              >
                <AppsIcon width={16} height={16} />
                <span className="flex-1 text-[13px]">Apps</span>
                {selectedGroup === 'mcp' && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Active
                  </span>
                )}
                {!isProUser && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Pro
                  </span>
                )}
              </button>
            )}
            <button
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors',
                isExtreme && 'bg-accent',
              )}
              onClick={handlePlusMenuExtreme}
            >
              <HugeiconsIcon icon={AtomicPowerIcon} size={16} color="currentColor" strokeWidth={1.5} />
              <span className="flex-1 text-[13px]">Research agent</span>
              {isExtreme && (
                <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                  Active
                </span>
              )}
            </button>
            {/* {(input.length > 0 || isEnhancing || isTypewriting) && (
              <button className={cn('w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors', isEnhancementActive && 'bg-accent')} onClick={() => { if (!isEnhancing && !isTypewriting) handleEnhance(); setPlusMenuOpen(false); }} disabled={isEnhancing || isTypewriting || uploadQueue.length > 0 || status !== 'ready' || isLimitBlocked}>
                {isEnhancementActive ? <GripIcon ref={gripIconRef} size={16} className="text-primary" /> : <Wand2 className="size-4 text-muted-foreground" />}
                <span className="flex-1 text-[13px]">{isEnhancing ? 'Enhancing…' : isTypewriting ? 'Writing…' : 'Enhance prompt'}</span>
              </button>
            )} */}
            {user && !hasInteracted && (
              <button
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors',
                  isTemporaryChat && 'bg-accent',
                )}
                onClick={() => {
                  if (!isTemporaryChatLocked) {
                    setIsTemporaryChatEnabled((prev: boolean) => !prev);
                  }
                  onOpenChange(false);
                }}
                disabled={isTemporaryChatLocked}
              >
                <Ghost
                  size={16}
                  className={cn('shrink-0', isTemporaryChat ? 'text-primary' : 'text-muted-foreground')}
                  strokeWidth={1.5}
                />
                <span className="flex-1 text-[13px]">{isTemporaryChat ? 'Temporary' : 'Private'}</span>
                {isTemporaryChat && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Active
                  </span>
                )}
                <span className="text-[9px] text-muted-foreground ml-auto hidden sm:block">⌘⇧J</span>
              </button>
            )}
            <div className="my-1 mx-2 border-t border-border/40" />
            <div className="px-3 pt-1.5 pb-0.5">
              <span className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-widest">
                Sources
              </span>
            </div>
            {plusMenuGroups.map((group) => {
              const sel = selectedGroup === group.id && !isExtreme;
              return (
                <button
                  key={group.id}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-accent transition-colors"
                  onClick={() => handlePlusMenuGroupSelect(group)}
                >
                  <FlexibleIcon icon={group.icon} size={16} color="currentColor" strokeWidth={1.5} />
                  <span className="flex-1 text-[13px]">{group.name}</span>
                  {'requirePro' in group && group.requirePro && !isProUser && (
                    <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium shrink-0">
                      Pro
                    </span>
                  )}
                  <div
                    className={cn(
                      'size-4 rounded-sm border-2 flex items-center justify-center transition-colors shrink-0',
                      sel ? 'bg-primary border-primary' : 'border-border bg-transparent',
                    )}
                  >
                    {sel && <Check className="size-2.5 text-primary-foreground" strokeWidth={3} />}
                  </div>
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={plusMenuOpen} onOpenChange={onOpenChange}>
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              className={cn(
                'flex items-center justify-center size-8 rounded-full',
                'border border-foreground/25 text-foreground/70 bg-foreground/12',
                'hover:bg-foreground/18 hover:text-foreground hover:border-foreground/35 transition-colors',
                plusMenuOpen && 'bg-foreground/18 text-foreground border-foreground/35',
              )}
              aria-label="More options"
            >
              <Plus className="size-[18px]" strokeWidth={2} />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        {!plusMenuOpen && (
          <TooltipContent
            side="bottom"
            sideOffset={6}
            className="border-0 backdrop-blur-xs py-2 px-3 shadow-none!"
          >
            <span className="font-medium text-[11px]">Modes, uploads & more</span>
          </TooltipContent>
        )}
      </Tooltip>
      <PopoverContent
        className="w-64 p-1 font-sans rounded-lg bg-popover border shadow-lg"
        align="start"
        side="bottom"
        sideOffset={4}
      >
        <Tooltip delayDuration={200}>
          <TooltipTrigger asChild>
            <button
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors"
              onClick={() => {
                haptics.trigger('selection');
                onOpenChange(false);
                triggerFileInput();
              }}
            >
              <HugeiconsIcon
                icon={DocumentAttachmentIcon}
                size={16}
                color="currentColor"
                strokeWidth={1.5}
              />
              <span className="flex-1 text-[13px]">Upload files or images</span>
              <Kbd className="text-[9px] h-4 min-w-4 px-1">⌘U</Kbd>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
            <span className="text-[10px] leading-snug">
              Images, PDFs, CSV, Excel, Word
            </span>
          </TooltipContent>
        </Tooltip>

        {user && setIsMultiAgentModeEnabled && (
          <Tooltip delayDuration={200}>
            <TooltipTrigger asChild>
              <button
                className={cn(
                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                  isMultiAgentModeEnabled && 'bg-accent',
                )}
                onClick={() => {
                  haptics.trigger('selection');
                  const isTurningOff = selectedGroup === 'council' || isMultiAgentModeEnabled;
                  setSelectedGroup(isTurningOff ? 'web' : 'council');
                  setIsMultiAgentModeEnabled(!isTurningOff);
                  onOpenChange(false);
                }}
              >
                <AgentNetworkIcon width={16} height={16} />
                <span className="flex-1 text-[13px]">Model council</span>
                {isMultiAgentModeEnabled ? (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Active
                  </span>
                ) : null}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
              <span className="text-[10px] leading-snug">
                Compare responses from multiple AI models
              </span>
            </TooltipContent>
          </Tooltip>
        )}
        {user && mcpEnabled && (
          <Tooltip delayDuration={200}>
            <TooltipTrigger asChild>
              <button
                className={cn(
                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                  selectedGroup === 'mcp' && 'bg-accent',
                )}
                onClick={async () => {
                  const g = dynamicSearchGroups.find((g) => g.id === 'mcp');
                  if (g) await handlePlusMenuGroupSelect(g);
                }}
              >
                <AppsIcon width={16} height={16} />
                <span className="flex-1 text-[13px]">Apps</span>
                {selectedGroup === 'mcp' && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Active
                  </span>
                )}
                {!isProUser && selectedGroup !== 'mcp' && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Pro
                  </span>
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
              <span className="text-[10px] leading-snug">Use tools from your connected apps</span>
            </TooltipContent>
          </Tooltip>
        )}
        <Tooltip delayDuration={200}>
          <TooltipTrigger asChild>
            <button
              className={cn(
                'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                isExtreme && 'bg-accent',
              )}
              onClick={handlePlusMenuExtreme}
            >
              <HugeiconsIcon icon={AtomicPowerIcon} size={16} color="currentColor" strokeWidth={1.5} />
              <span className="flex-1 text-[13px]">Research agent</span>
              {isExtreme && (
                <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                  Active
                </span>
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
            <span className="text-[10px] leading-snug">
              Searches multiple sources for in-depth analysis
            </span>
          </TooltipContent>
        </Tooltip>
        {/* {(input.length > 0 || isEnhancing || isTypewriting) && (
          <button className={cn('w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors', isEnhancementActive && 'bg-accent')} onClick={() => { if (!isEnhancing && !isTypewriting) handleEnhance(); setPlusMenuOpen(false); }} disabled={isEnhancing || isTypewriting || uploadQueue.length > 0 || status !== 'ready' || isLimitBlocked}>
            {isEnhancementActive ? <GripIcon ref={gripIconRef} size={16} className="text-primary" /> : <Wand2 className="size-4 text-muted-foreground" />}
            <span className="flex-1 text-[13px]">{isEnhancing ? 'Enhancing…' : isTypewriting ? 'Writing…' : 'Enhance prompt'}</span>
          </button>
        )} */}
        {user && !hasInteracted && (
          <Tooltip delayDuration={200}>
            <TooltipTrigger asChild>
              <button
                className={cn(
                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
                  isTemporaryChat && 'bg-accent',
                )}
                onClick={() => {
                  if (!isTemporaryChatLocked) {
                    setIsTemporaryChatEnabled((prev: boolean) => !prev);
                  }
                  onOpenChange(false);
                }}
                disabled={isTemporaryChatLocked}
              >
                <Ghost
                  size={16}
                  className={cn('shrink-0', isTemporaryChat ? 'text-primary' : 'text-muted-foreground')}
                  strokeWidth={1.5}
                />
                <span className="flex-1 text-[13px]">{isTemporaryChat ? 'Temporary' : 'Private'}</span>
                {isTemporaryChat && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium">
                    Active
                  </span>
                )}
                <Kbd className="text-[9px] h-4 min-w-4 px-1">⌘⇧J</Kbd>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} className="max-w-48 py-1.5 px-2.5">
              <span className="text-[10px] leading-snug">
                {isTemporaryChat
                  ? "This session won't be saved to history"
                  : 'Toggle to prevent this session from being saved'}
              </span>
            </TooltipContent>
          </Tooltip>
        )}
        <div className="my-0.5 mx-2 border-t border-border/40" />
        <div
          className="relative"
          onMouseEnter={() => setSourcesSubmenuOpen(true)}
          onMouseLeave={() => setSourcesSubmenuOpen(false)}
        >
          <button
            className={cn(
              'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors',
              sourcesSubmenuOpen && 'bg-accent',
            )}
          >
            <HugeiconsIcon icon={GlobalSearchIcon} size={16} color="currentColor" strokeWidth={1.5} />
            <span className="flex-1 text-[13px]">Sources</span>
            {!isExtreme &&
              selectedGroup !== 'chat' &&
              selectedGroup !== 'web' &&
              plusMenuGroups.some((g) => g.id === selectedGroup) && (
                <span className="flex items-center justify-center size-4 rounded-full bg-primary text-primary-foreground text-[9px] font-bold leading-none">
                  1
                </span>
              )}
            <ChevronRight className="size-3.5 text-muted-foreground/50" />
          </button>
          <AnimatePresence>
            {sourcesSubmenuOpen && (
              <motion.div
                initial={{ opacity: 0, x: -4, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -4, scale: 0.97 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                // Anchor to the bottom so the submenu grows upward, matching the
                // plus menu (which opens upward from the bottom-of-screen input) and
                // avoiding clipping past the viewport bottom.
                className="absolute left-full bottom-0 ml-1 w-52 rounded-lg bg-popover border border-border/60 shadow-lg z-50 p-1 overflow-y-auto max-h-80"
              >
                {plusMenuGroups.map((group) => {
                  const sel = selectedGroup === group.id && !isExtreme;
                  return (
                    <button
                      key={group.id}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left hover:bg-accent transition-colors"
                      onClick={() => handlePlusMenuGroupSelect(group)}
                    >
                      <FlexibleIcon
                        icon={group.icon}
                        size={16}
                        color="currentColor"
                        strokeWidth={1.5}
                      />
                      <span className="flex-1 text-[13px]">{group.name}</span>
                      {'requirePro' in group && group.requirePro && !isProUser && (
                        <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium shrink-0">
                          Pro
                        </span>
                      )}
                      <div
                        className={cn(
                          'size-4 rounded-sm border-2 flex items-center justify-center transition-colors shrink-0',
                          sel ? 'bg-primary border-primary' : 'border-border bg-transparent',
                        )}
                      >
                        {sel && <Check className="size-2.5 text-primary-foreground" strokeWidth={3} />}
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </PopoverContent>
    </Popover>
  );
}
