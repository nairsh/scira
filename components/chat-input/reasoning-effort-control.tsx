// /components/chat-input/reasoning-effort-control.tsx
import React, { useState, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import {
  hasReasoningSupport,
  getReasoningEffortOptions,
  resolveReasoningEffort,
} from '@/ai/models';
import { useIsMobile } from '@/hooks/use-mobile';
import { useWebHaptics } from 'web-haptics/react';
import type { ReasoningEffortControlProps } from '@/components/chat-input/types';

export const ReasoningEffortControl: React.FC<ReasoningEffortControlProps> = React.memo(
  ({ selectedModel, reasoningEffort, setReasoningEffort, inputRef, autoRoutedModel }) => {
    const [open, setOpen] = useState(false);
    const sliderRef = useRef<HTMLDivElement>(null);
    const isMobile = useIsMobile();
    const haptics = useWebHaptics();
    const targetModel = selectedModel === 'scira-auto' ? autoRoutedModel?.model ?? selectedModel : selectedModel;
    const reasoningSupported = selectedModel === 'scira-auto' || hasReasoningSupport(targetModel);
    const reasoningOptions = useMemo(() => getReasoningEffortOptions(targetModel), [targetModel]);
    const resolvedEffort = useMemo(
      () => resolveReasoningEffort(targetModel, reasoningEffort),
      [targetModel, reasoningEffort],
    );
    const selectedOption =
      reasoningOptions.find((option) => option.value === resolvedEffort) ??
      reasoningOptions[0] ??
      ({ value: resolvedEffort, label: 'Medium', helper: 'Balanced' } as const);
    const selectedIndex = Math.max(
      0,
      reasoningOptions.findIndex((option) => option.value === selectedOption.value),
    );

    const handleOpenChange = useCallback(
      (nextOpen: boolean) => {
        setOpen(nextOpen);
        if (nextOpen) {
          haptics.trigger('light');
          return;
        }
        requestAnimationFrame(() => {
          inputRef?.current?.focus();
        });
      },
      [haptics, inputRef],
    );

    const setOptionByIndex = useCallback(
      (index: number) => {
        if (!reasoningSupported) return;
        const boundedIndex = Math.max(0, Math.min(reasoningOptions.length - 1, index));
        const nextOption = reasoningOptions[boundedIndex];
        if (!nextOption) return;
        haptics.trigger('selection');
        setReasoningEffort(nextOption.value);
      },
      [haptics, reasoningOptions, reasoningSupported, setReasoningEffort],
    );

    const handleSliderPointerDown = useCallback(
      (event: React.PointerEvent<HTMLDivElement>) => {
        if (!reasoningSupported || !sliderRef.current) return;

        const updateFromClientX = (clientX: number) => {
          const rect = sliderRef.current?.getBoundingClientRect();
          if (!rect) return;
          const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
          const index = Math.round(ratio * (reasoningOptions.length - 1));
          setOptionByIndex(index);
        };

        updateFromClientX(event.clientX);

        const handleMove = (moveEvent: PointerEvent) => updateFromClientX(moveEvent.clientX);
        const handleUp = () => {
          window.removeEventListener('pointermove', handleMove);
          window.removeEventListener('pointerup', handleUp);
        };

        window.addEventListener('pointermove', handleMove);
        window.addEventListener('pointerup', handleUp, { once: true });
      },
      [reasoningOptions.length, reasoningSupported, setOptionByIndex],
    );

    const content = (
      <div className="w-[12.5rem] rounded-xl border border-border/60 bg-popover p-2.5 shadow-lg">
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex items-center gap-1 text-[13px] font-medium leading-none tracking-tight text-foreground">
            <span className="font-normal text-muted-foreground">Effort</span>
            <span className="relative inline-flex h-[13px] items-center overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={selectedOption.value}
                  initial={{ y: '100%', opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  exit={{ y: '-100%', opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-block whitespace-nowrap"
                >
                  {selectedOption.label}
                </motion.span>
              </AnimatePresence>
            </span>
          </div>
          <button
            type="button"
            className="flex size-4 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Reasoning effort help"
          >
            <CircleHelp className="size-2.5" />
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Faster</span>
          <span>Smarter</span>
        </div>

        <div
          className={cn(
            'relative mt-1 h-7 overflow-hidden rounded-lg bg-muted',
            !reasoningSupported && 'opacity-70',
          )}
        >
          <div
            ref={sliderRef}
            className="absolute inset-x-3 inset-y-0 touch-none"
            onPointerDown={handleSliderPointerDown}
            role="slider"
            aria-disabled={!reasoningSupported}
            aria-valuemin={0}
            aria-valuemax={reasoningOptions.length - 1}
            aria-valuenow={selectedIndex}
            aria-label="Reasoning effort"
          >
            <div
              className="absolute top-1/2 z-0 size-5 -translate-y-1/2 rounded-md bg-foreground/90 shadow-[0_1px_2px_rgba(0,0,0,0.15)] transition-[left] duration-150"
              style={{
                left: `calc(${(selectedIndex / Math.max(reasoningOptions.length - 1, 1)) * 100}% - 0.625rem)`,
              }}
            />
            {reasoningOptions.map((option, index) => (
              <button
                key={option.value}
                type="button"
                disabled={!reasoningSupported}
                onClick={() => setOptionByIndex(index)}
                className="absolute top-1/2 z-10 flex h-7 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                style={{ left: `${(index / Math.max(reasoningOptions.length - 1, 1)) * 100}%` }}
                aria-label={`Reasoning effort ${option.label}`}
              >
                <span
                  className={cn(
                    'block size-1.5 rounded-full bg-muted-foreground/40 transition-colors',
                    option.value === selectedOption.value && 'opacity-0',
                  )}
                />
              </button>
            ))}
          </div>
        </div>
        {!reasoningSupported && (
          <div className="mt-2 text-[11px] leading-snug text-muted-foreground">
            This model does not support adjustable reasoning.
          </div>
        )}
      </div>
    );

    if (isMobile) {
      return (
        <Drawer open={open} onOpenChange={handleOpenChange}>
          <DrawerTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 rounded-full px-2.5 text-[13px] font-medium hover:bg-foreground/5!"
            >
              <span>{selectedOption.label}</span>
            </Button>
          </DrawerTrigger>
          <DrawerContent className="border-border/70 bg-background/95">
            <DrawerHeader className="pb-2">
              <DrawerTitle>Reasoning Effort</DrawerTitle>
            </DrawerHeader>
            <div className="px-4 pb-6">{content}</div>
          </DrawerContent>
        </Drawer>
      );
    }

    return (
      <Popover open={open} onOpenChange={handleOpenChange}>
        <Tooltip delayDuration={300}>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 rounded-full px-2.5 text-[13px] font-medium hover:bg-foreground/5!"
              >
                <span>{selectedOption.label}</span>
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          {!open && (
            <TooltipContent side="bottom" sideOffset={6}>
              <span className="font-medium text-[11px]">Adjust reasoning effort</span>
            </TooltipContent>
          )}
        </Tooltip>
        <PopoverContent
          className="w-auto border-0 bg-transparent p-0 shadow-none"
          align="end"
          side="bottom"
          sideOffset={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            inputRef?.current?.focus();
          }}
        >
          {content}
        </PopoverContent>
      </Popover>
    );
  },
);

ReasoningEffortControl.displayName = 'ReasoningEffortControl';
