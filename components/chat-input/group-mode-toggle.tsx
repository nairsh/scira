// /components/chat-input/group-mode-toggle.tsx
import React, { useState, useCallback, useMemo } from 'react';
import { sileo } from 'sileo';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import { GlobalSearchIcon, AtomicPowerIcon, Crown02Icon } from '@hugeicons/core-free-icons';
import { Check, ArrowUpRight, Search } from 'lucide-react';
import { CaretDownIcon } from '@phosphor-icons/react/dist/ssr';
import { cn, getSearchGroups, type SearchProvider } from '@/lib/utils';
import { SEARCH_LIMITS } from '@/lib/constants';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { useSyncedPreferences } from '@/hooks/use-synced-preferences';
import { FlexibleIcon } from '@/components/chat-input/provider-icon';
import type { GroupSelectorProps } from '@/components/chat-input/types';

export const WEB_SEARCH_PROVIDERS: Array<{
  value: SearchProvider;
  label: string;
  description: string;
}> = [
  {
    value: 'exa',
    label: 'Exa',
    description: 'Enhanced and faster neural web search with images and filtering.',
  },
  {
    value: 'firecrawl',
    label: 'Firecrawl',
    description: 'Web, news, and image search with content scraping capabilities.',
  },
  {
    value: 'parallel',
    label: 'Parallel AI',
    description: "Base and premium web search with Parallel\u2019s Firecrawl image support.",
  },
];

export const GroupModeToggle: React.FC<GroupSelectorProps> = React.memo(
  ({ selectedGroup, onGroupSelect, onOpenSettings, isProUser, isAuthenticated, usageData, onShowUpgrade }) => {
    const [open, setOpen] = useState(false);
    const isMobile = useIsMobile();
    const isExtreme = selectedGroup === 'extreme';

    // Check usage limits
    const messageCountExceeded = Boolean(
      !isProUser && usageData && usageData.messageCount >= SEARCH_LIMITS.DAILY_SEARCH_LIMIT,
    );
    const extremeSearchCountExceeded = Boolean(
      !isProUser && usageData && usageData.extremeSearchCount >= SEARCH_LIMITS.EXTREME_SEARCH_LIMIT,
    );

    // Get search provider from localStorage with reactive updates
    const [searchProvider, setSearchProvider] = useLocalStorage<SearchProvider>('scira-search-provider', 'exa');
    const [providerMenuOpen, setProviderMenuOpen] = useState(false);
    const currentProviderOption = useMemo(
      () => WEB_SEARCH_PROVIDERS.find((option) => option.value === searchProvider) ?? WEB_SEARCH_PROVIDERS[0],
      [searchProvider],
    );

    // Get dynamic search groups based on the selected search provider
    const dynamicSearchGroups = useMemo(() => getSearchGroups(searchProvider), [searchProvider]);

    // Memoize visible groups calculation
    const visibleGroups = useMemo(
      () =>
        dynamicSearchGroups.filter((group) => {
          if (!group.show) return false;
          if ('requireAuth' in group && group.requireAuth && !isAuthenticated) return false;
          // Don't filter out Pro-only groups, show them with Pro indicator
          if (group.id === 'extreme' || group.id === 'canvas') return false; // Exclude extreme/canvas from dropdown (accessed via / trigger)
          return true;
        }),
      [dynamicSearchGroups, isAuthenticated],
    );

    // Visible modes: only show selected modes (empty = show all)
    const [visibleModes] = useSyncedPreferences<string[]>('scira-visible-modes', []);
    const [modeOrderInner] = useSyncedPreferences<string[]>('scira-group-order', []);

    const orderedVisibleGroups = useMemo(() => {
      let groups =
        visibleModes && visibleModes.length > 0
          ? visibleGroups.filter((g) => new Set(visibleModes).has(g.id))
          : visibleGroups;
      if (modeOrderInner && modeOrderInner.length > 0) {
        const orderMap = new Map(modeOrderInner.map((id, i) => [id, i]));
        groups = [...groups].sort((a, b) => {
          const ai = orderMap.get(a.id) ?? Infinity;
          const bi = orderMap.get(b.id) ?? Infinity;
          return ai - bi;
        });
      }
      return groups;
    }, [visibleGroups, visibleModes, modeOrderInner]);

    const selectedGroupData = useMemo(
      () => orderedVisibleGroups.find((group) => group.id === selectedGroup),
      [orderedVisibleGroups, selectedGroup],
    );

    const groupTooltipContent = useMemo(() => {
      if (isExtreme) {
        return (
          <div className="grid gap-2 text-left">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <HugeiconsIcon icon={GlobalSearchIcon} size={16} color="currentColor" />
              </div>
              <p className="text-xs font-semibold text-foreground">Switch back to search modes</p>
            </div>
            <p className="text-xs leading-snug text-muted-foreground">
              Choose a different search experience from the list.
            </p>
            {!isProUser && messageCountExceeded && (
              <div className="grid gap-1.5 border-t border-border pt-2">
                <p className="text-[11px] text-destructive/90">
                  Daily limit reached ({SEARCH_LIMITS.DAILY_SEARCH_LIMIT} searches)
                </p>
                <a
                  href="/pricing"
                  className="group inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
                >
                  Upgrade for unlimited
                  <ArrowUpRight className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>
            )}
          </div>
        );
      }

      if (!selectedGroupData) {
        return <p className="text-xs text-muted-foreground">Choose a search mode to get started.</p>;
      }

      return (
        <div className="grid gap-2 text-left">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
              <FlexibleIcon icon={selectedGroupData.icon} size={16} color="currentColor" strokeWidth={2} />
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-foreground">{selectedGroupData.name} Active</p>
              {'requirePro' in selectedGroupData && selectedGroupData.requirePro && !isProUser && (
                <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-primary/10 text-primary border border-primary/20">
                  PRO
                </span>
              )}
            </div>
          </div>
          <p className="text-xs leading-snug text-muted-foreground">{selectedGroupData.description}</p>
          {!isProUser && usageData && (
            <p className="text-[11px] text-muted-foreground/80">
              {usageData.messageCount} / {SEARCH_LIMITS.DAILY_SEARCH_LIMIT} searches used today
            </p>
          )}
          <p className="text-[11px] text-muted-foreground/80 italic">Click to switch search mode.</p>
          {!isProUser && (
            <div className="grid gap-1.5 border-t border-border pt-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <HugeiconsIcon icon={Crown02Icon} size={16} color="currentColor" strokeWidth={2} />
                </div>
                <span>
                  {'requirePro' in selectedGroupData && selectedGroupData.requirePro
                    ? 'Unlock with Pro'
                    : 'Unlimited with Pro'}
                </span>
              </div>
              <a
                href="/pricing"
                className="group inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
              >
                {'requirePro' in selectedGroupData && selectedGroupData.requirePro
                  ? 'Explore pricing'
                  : 'Upgrade to Pro'}
                <ArrowUpRight className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          )}
        </div>
      );
    }, [isExtreme, selectedGroupData, isProUser, messageCountExceeded, usageData]);

    const extremeTooltipContent = useMemo(() => {
      // Check if extreme search limit is exceeded
      if (!isProUser && extremeSearchCountExceeded && !isExtreme) {
        return (
          <div className="grid gap-2 text-left">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                <HugeiconsIcon icon={AtomicPowerIcon} size={16} color="currentColor" strokeWidth={2} />
              </div>
              <p className="text-xs font-semibold text-foreground">Monthly Limit Reached</p>
            </div>
            <p className="text-xs leading-snug text-muted-foreground">
              You've used {SEARCH_LIMITS.EXTREME_SEARCH_LIMIT} research agent runs this month.
            </p>
            <div className="grid gap-1.5 border-t border-border pt-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <HugeiconsIcon icon={Crown02Icon} size={16} color="currentColor" strokeWidth={2} />
                </div>
                <span>Unlimited with Pro</span>
              </div>
              <a
                href="/pricing"
                className="group inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
              >
                Upgrade to Pro
                <ArrowUpRight className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>
        );
      }

      const title = isExtreme ? 'Research Agent Active' : isAuthenticated ? 'Research Agent' : 'Sign in Required';

      return (
        <div className="grid gap-2 text-left">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
              <HugeiconsIcon icon={AtomicPowerIcon} size={16} color="currentColor" strokeWidth={2} />
            </div>
            <p className="text-xs font-semibold text-foreground">{title}</p>
          </div>
          <p className="text-xs leading-snug text-muted-foreground">
            Deep research with multiple sources and in-depth analysis with 3x sources.
          </p>
          {!isProUser && usageData && (
            <p className="text-[11px] text-muted-foreground/80">
              {usageData.extremeSearchCount} / {SEARCH_LIMITS.EXTREME_SEARCH_LIMIT} used this month
            </p>
          )}
          {!isProUser && (
            <div className="grid gap-1.5 border-t border-border pt-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <HugeiconsIcon icon={Crown02Icon} size={16} color="currentColor" strokeWidth={2} />
                </div>
                <span>Unlimited with Pro</span>
              </div>
              <a
                href="/pricing"
                className="group inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
              >
                Explore pricing
                <ArrowUpRight className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          )}
        </div>
      );
    }, [isExtreme, isProUser, isAuthenticated, extremeSearchCountExceeded, usageData]);

    const handleToggleExtreme = useCallback(() => {
      if (isExtreme) {
        // Switch back to chat mode
        const chatGroup = dynamicSearchGroups.find((group) => group.id === 'chat');
        if (chatGroup) {
          onGroupSelect(chatGroup);
        }
      } else {
        // Check if user is authenticated before allowing extreme mode
        if (!isAuthenticated) {
          // Redirect to sign in page
          window.location.href = '/sign-in';
          return;
        }

        // Check if extreme search limit is exceeded (for non-Pro users)
        if (!isProUser && extremeSearchCountExceeded) {
          onShowUpgrade?.();
          return;
        }

        // Switch to extreme mode
        const extremeGroup = dynamicSearchGroups.find((group) => group.id === 'extreme');
        if (extremeGroup) {
          onGroupSelect(extremeGroup);
        }
      }
    }, [isExtreme, onGroupSelect, dynamicSearchGroups, isAuthenticated, isProUser, extremeSearchCountExceeded]);

    const handleWebProviderChange = useCallback(
      (provider: SearchProvider) => {
        setSearchProvider(provider);
        const label = WEB_SEARCH_PROVIDERS.find((option) => option.value === provider)?.label ?? provider;
        sileo.success({
          title: `Web search provider switched to ${label}`,
          description: 'This will be used for all future searches',
          icon: <Search className="h-4 w-4" />,
        });
      },
      [setSearchProvider],
    );

    // Shared handler for group selection
    const handleGroupSelect = useCallback(
      async (currentValue: string) => {
        const selectedGroup = visibleGroups.find((g) => g.id === currentValue);

        if (selectedGroup) {
          // Check if this is a Pro-only group and user is not Pro
          if ('requirePro' in selectedGroup && selectedGroup.requirePro && !isProUser) {
            setOpen(false);
            onShowUpgrade?.();
            return;
          }

          // Check if connectors group is selected but no connectors are connected
          if (selectedGroup.id === 'connectors' && isAuthenticated && onOpenSettings && isProUser) {
            try {
              const { listUserConnectorsAction } = await import('@/app/actions');
              const result = await listUserConnectorsAction();
              if (result.success && result.connections.length === 0) {
                // No connectors connected, open settings dialog to connectors tab
                onOpenSettings('connectors');
                setOpen(false);
                return;
              }
            } catch (error) {
              console.error('Error checking connectors:', error);
              // If there's an error, still allow group selection
            }
          }

          onGroupSelect(selectedGroup);
          setOpen(false);
        }
      },
      [visibleGroups, isProUser, onOpenSettings, isAuthenticated, onGroupSelect],
    );

    // Handle opening the dropdown/drawer
    const handleOpenChange = useCallback(
      (newOpen: boolean) => {
        if (newOpen && isExtreme) {
          // If trying to open in extreme mode, switch back to chat mode instead
          const chatGroup = dynamicSearchGroups.find((group) => group.id === 'chat');
          if (chatGroup) {
            onGroupSelect(chatGroup);
          }
          return;
        }
        setOpen(newOpen);
      },
      [isExtreme, onGroupSelect, dynamicSearchGroups],
    );

    // Handle group selector button click (mobile only)
    const handleGroupSelectorClick = useCallback(() => {
      if (isExtreme) {
        // Switch back to chat mode when clicking groups in extreme mode
        const chatGroup = dynamicSearchGroups.find((group) => group.id === 'chat');
        if (chatGroup) {
          onGroupSelect(chatGroup);
        }
      } else {
        setOpen(true);
      }
    }, [isExtreme, onGroupSelect, dynamicSearchGroups]);

    // Shared content component
    const GroupSelectionContent = () => (
      <div className="p-2">
        {/* Group grid */}
        <div className="grid grid-cols-5 gap-1.5">
          {orderedVisibleGroups.map((group) => {
            const isGroupDisabled = !isProUser && messageCountExceeded && !('requirePro' in group && group.requirePro);
            const isSelected = selectedGroup === group.id;

            return (
              <Tooltip key={group.id}>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => {
                      if (!isGroupDisabled) {
                        handleGroupSelect(group.id);
                      }
                    }}
                    disabled={isGroupDisabled}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 p-2 rounded-lg',
                      'transition-all duration-150 aspect-square',
                      isGroupDisabled ? 'opacity-40 cursor-not-allowed' : 'hover:bg-accent/80 cursor-pointer',
                      isSelected && !isGroupDisabled && 'bg-accent ring-1 ring-primary/30',
                    )}
                  >
                    {/* Icon */}
                    <div
                      className={cn(
                        'flex items-center justify-center size-8 rounded-lg',
                        isSelected ? 'bg-primary/15 text-primary' : 'text-muted-foreground',
                      )}
                    >
                      <FlexibleIcon icon={group.icon} size={20} color="currentColor" strokeWidth={1.8} />
                    </div>

                    {/* Name */}
                    <span
                      className={cn(
                        'text-[9px] font-medium text-center leading-tight line-clamp-1',
                        isSelected ? 'text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {group.name}
                    </span>

                    {/* Badges */}
                    {'requirePro' in group && group.requirePro && !isProUser && (
                      <span className="inline-flex items-center px-1 rounded text-[7px] font-semibold bg-primary/10 text-primary">
                        PRO
                      </span>
                    )}
                    {isGroupDisabled && (
                      <span className="inline-flex items-center px-1 rounded text-[7px] font-semibold bg-destructive/10 text-destructive">
                        LIMIT
                      </span>
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs max-w-[160px]">
                  <p className="font-medium">{group.name}</p>
                  <p className="text-primary-foreground/80 text-[10px] leading-snug">{group.description}</p>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </div>
    );

    return (
      <div className="flex items-center">
        {/* Toggle Switch Container */}
        <div className="flex items-center bg-background border border-accent/50 rounded-lg gap-1! py-1! px-0.75! h-8!">
          {/* Group Selector Side - Conditional Rendering for Mobile/Desktop */}
          {isMobile ? (
            <Drawer open={open} onOpenChange={handleOpenChange}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DrawerTrigger asChild>
                    <Button
                      variant="ghost"
                      role="combobox"
                      aria-expanded={open}
                      size="sm"
                      onClick={handleGroupSelectorClick}
                      disabled={!isProUser && !isExtreme && messageCountExceeded}
                      className={cn(
                        'flex items-center gap-1.5 m-0! px-1.5! h-6! rounded-md! transition-all',
                        !isExtreme
                          ? !isProUser && messageCountExceeded
                            ? 'bg-accent/50 text-muted-foreground cursor-not-allowed opacity-50'
                            : 'bg-accent text-foreground hover:bg-accent/80 cursor-pointer'
                          : 'text-muted-foreground hover:bg-accent cursor-pointer',
                      )}
                    >
                      {selectedGroupData && !isExtreme && (
                        <>
                          <FlexibleIcon icon={selectedGroupData.icon} size={30} color="currentColor" />
                          <CaretDownIcon
                            size={18}
                            color="currentColor"
                            strokeWidth={1.5}
                            className={cn(open ? 'rotate-180' : 'rotate-0', 'transition-transform duration-200')}
                          />
                        </>
                      )}
                      {isExtreme && (
                        <>
                          <HugeiconsIcon icon={GlobalSearchIcon} size={30} color="currentColor" />
                        </>
                      )}
                    </Button>
                  </DrawerTrigger>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  className="max-w-[200px] rounded-lg border border-border bg-popover p-2 text-left [&_svg.bg-primary]:bg-popover! [&_svg.fill-primary]:fill-popover!"
                >
                  {groupTooltipContent}
                </TooltipContent>
              </Tooltip>
              <DrawerContent className="max-h-[80vh]">
                <DrawerHeader className="text-left pb-4">
                  <DrawerTitle>Choose Search Mode</DrawerTitle>
                </DrawerHeader>
                <div className="px-4 pb-6 max-h-[calc(80vh-100px)] overflow-y-auto">
                  <div className="space-y-2">
                    {orderedVisibleGroups.map((group) => {
                      const isGroupDisabled =
                        !isProUser && messageCountExceeded && !('requirePro' in group && group.requirePro);
                      return (
                        <div key={group.id} className="space-y-2">
                          <button
                            onClick={() => {
                              if (!isGroupDisabled) {
                                handleGroupSelect(group.id);
                              }
                            }}
                            disabled={isGroupDisabled}
                            className={cn(
                              'w-full flex items-center justify-between p-4 rounded-lg text-left transition-all',
                              'border border-border',
                              isGroupDisabled ? 'opacity-50 cursor-not-allowed bg-background' : 'hover:bg-accent',
                              selectedGroup === group.id ? 'bg-accent border-primary/20' : 'bg-background',
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <FlexibleIcon icon={group.icon} size={24} color="currentColor" />
                              <div className="flex flex-col min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-sm text-foreground">{group.name}</span>
                                  {'requirePro' in group && group.requirePro && !isProUser && (
                                    <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                                      PRO
                                    </span>
                                  )}
                                  {isGroupDisabled && (
                                    <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-destructive/10 text-destructive border border-destructive/20">
                                      LIMIT
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground mt-0.5">{group.description}</div>
                              </div>
                            </div>
                            <div className="ml-3 flex items-center gap-1.5">
                              <Check
                                className={cn(
                                  'h-5 w-5 shrink-0',
                                  selectedGroup === group.id ? 'opacity-100' : 'opacity-0',
                                )}
                              />
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </DrawerContent>
            </Drawer>
          ) : (
            <Popover open={open} onOpenChange={handleOpenChange}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      role="combobox"
                      aria-expanded={open}
                      size="sm"
                      disabled={!isProUser && !isExtreme && messageCountExceeded}
                      className={cn(
                        'flex items-center m-0! px-2! h-6! rounded-md! transition-all',
                        !isExtreme
                          ? !isProUser && messageCountExceeded
                            ? 'bg-accent/50 text-muted-foreground cursor-not-allowed opacity-50'
                            : 'bg-accent text-foreground hover:bg-accent/80 cursor-pointer'
                          : 'text-muted-foreground hover:bg-accent cursor-pointer',
                      )}
                    >
                      {selectedGroupData && !isExtreme && (
                        <>
                          <FlexibleIcon
                            icon={selectedGroupData.icon}
                            size={30}
                            color="currentColor"
                            strokeWidth={1.5}
                          />
                          <CaretDownIcon
                            size={18}
                            color="currentColor"
                            strokeWidth={1.5}
                            className={cn(open ? 'rotate-180' : 'rotate-0', 'transition-transform duration-200')}
                          />
                        </>
                      )}
                      {isExtreme && (
                        <HugeiconsIcon icon={GlobalSearchIcon} size={30} color="currentColor" strokeWidth={1.5} />
                      )}
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  className="max-w-[200px] rounded-lg border border-border bg-popover p-2 text-left [&_svg.bg-primary]:bg-popover! [&_svg.fill-primary]:fill-popover!"
                >
                  {groupTooltipContent}
                </TooltipContent>
              </Tooltip>
              <PopoverContent
                className="w-[90vw] sm:w-auto p-0 font-sans rounded-lg bg-popover z-50 border shadow-none"
                align="start"
                side="bottom"
                sideOffset={4}
                avoidCollisions={true}
                collisionPadding={8}
              >
                <GroupSelectionContent />
              </PopoverContent>
            </Popover>
          )}

          {/* Extreme Mode Side */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleToggleExtreme}
                disabled={!isProUser && extremeSearchCountExceeded && !isExtreme}
                className={cn(
                  'flex items-center gap-1.5 px-3 h-6 rounded-md transition-all',
                  isExtreme
                    ? 'bg-accent text-foreground hover:bg-accent/80'
                    : !isAuthenticated
                      ? 'text-muted-foreground/50 cursor-pointer'
                      : !isProUser && extremeSearchCountExceeded
                        ? 'text-muted-foreground/30 cursor-not-allowed'
                        : 'text-muted-foreground hover:bg-accent',
                )}
              >
                <HugeiconsIcon icon={AtomicPowerIcon} size={30} color="currentColor" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              className="max-w-[200px] rounded-lg border border-border bg-popover p-2 text-left [&_svg.bg-primary]:bg-popover! [&_svg.fill-primary]:fill-popover!"
            >
              {extremeTooltipContent}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    );
  },
);

GroupModeToggle.displayName = 'GroupModeToggle';
