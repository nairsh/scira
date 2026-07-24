'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { SciraLogo } from './logos/scira-logo';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import {
  Crown02Icon,
  UserAccountIcon,
  Analytics01Icon,
  Settings02Icon,
  ConnectIcon,
  Attachment01Icon,
} from '@hugeicons/core-free-icons';

// Re-export extracted sections for backwards compatibility
export { UsageSection } from '@/components/settings/usage-section';
export { UploadsSection } from '@/components/settings/uploads-section';
export { McpSection } from '@/components/settings/mcp-section';
export { ConnectorsSection } from '@/components/settings/connectors-section';
export { ProfileSection } from '@/components/settings/profile-section';
export { PreferencesSection } from '@/components/settings/preferences-section';
export { SubscriptionSection } from '@/components/settings/subscription-section';
export { MemoriesSection } from '@/components/settings/memories-section';

// Import them for use within SettingsDialog
import { UsageSection } from '@/components/settings/usage-section';
import { UploadsSection } from '@/components/settings/uploads-section';
import { McpSection } from '@/components/settings/mcp-section';
import { ConnectorsSection } from '@/components/settings/connectors-section';
import { ProfileSection } from '@/components/settings/profile-section';
import { PreferencesSection } from '@/components/settings/preferences-section';
import { SubscriptionSection } from '@/components/settings/subscription-section';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: any;
  subscriptionData?: any;
  isProUser?: boolean;
  isProStatusLoading?: boolean;
  isCustomInstructionsEnabled?: boolean;
  setIsCustomInstructionsEnabledAction?: (value: boolean | ((val: boolean) => boolean)) => void;
  initialTab?: string;
}

export function SettingsDialog({
  open,
  onOpenChange,
  user,
  subscriptionData,
  isProUser,
  isProStatusLoading,
  isCustomInstructionsEnabled,
  setIsCustomInstructionsEnabledAction,
  initialTab = 'profile',
}: SettingsDialogProps) {
  const [currentTab, setCurrentTab] = useState(initialTab);
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Reset tab when initialTab changes or when dialog opens
  useEffect(() => {
    if (open) {
      setCurrentTab(initialTab);
    }
  }, [open, initialTab]);
  // Dynamically stabilize drawer height on mobile when the virtual keyboard opens (PWA/iOS)
  const [mobileDrawerPxHeight, setMobileDrawerPxHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!isMobile || !open) {
      setMobileDrawerPxHeight(null);
      return;
    }

    const updateHeight = () => {
      try {
        // Prefer VisualViewport for accurate height when keyboard is open
        const visualHeight = (window as any).visualViewport?.height ?? window.innerHeight;
        const computed = Math.min(600, Math.round(visualHeight * 0.85));
        setMobileDrawerPxHeight(computed);
      } catch {
        setMobileDrawerPxHeight(null);
      }
    };

    updateHeight();
    const vv: VisualViewport | undefined = (window as any).visualViewport;
    vv?.addEventListener('resize', updateHeight);
    window.addEventListener('orientationchange', updateHeight);

    return () => {
      vv?.removeEventListener('resize', updateHeight);
      window.removeEventListener('orientationchange', updateHeight);
    };
  }, [isMobile, open]);

  const mcpEnabled = process.env.NEXT_PUBLIC_MCP_ENABLED === 'true';

  const tabItems = [
    {
      value: 'profile',
      label: 'Account',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={UserAccountIcon} className={className} />,
    },
    {
      value: 'usage',
      label: 'Usage',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Analytics01Icon} className={className} />,
    },
    {
      value: 'subscription',
      label: 'Plan',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Crown02Icon} className={className} />,
    },
    {
      value: 'preferences',
      label: 'Preferences',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Settings02Icon} className={className} />,
    },
    {
      value: 'connectors',
      label: 'Connectors',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={ConnectIcon} className={className} />,
    },
    ...(mcpEnabled
      ? [
          {
            value: 'mcp',
            label: 'MCP',
            icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={ConnectIcon} className={className} />,
          },
        ]
      : []),
    {
      value: 'uploads',
      label: 'Uploads',
      icon: ({ className }: { className?: string }) => <HugeiconsIcon icon={Attachment01Icon} className={className} />,
    },
  ].map((item, index) => ({ ...item, number: String(index + 1).padStart(2, '0') }));

  const contentSections = (
    <>
      {currentTab === 'profile' && (
        <ProfileSection
          user={user}
          subscriptionData={subscriptionData}
          isProUser={isProUser}
          isProStatusLoading={isProStatusLoading}
        />
      )}

      {currentTab === 'usage' && <UsageSection user={user} />}

      {currentTab === 'subscription' && (
        <SubscriptionSection subscriptionData={subscriptionData} isProUser={isProUser} user={user} />
      )}

      {currentTab === 'preferences' && (
        <PreferencesSection
          user={user}
          isCustomInstructionsEnabled={isCustomInstructionsEnabled}
          setIsCustomInstructionsEnabledAction={setIsCustomInstructionsEnabledAction}
        />
      )}

      {currentTab === 'connectors' && <ConnectorsSection user={user} />}

      {currentTab === 'mcp' && <McpSection user={user} isProUser={isProUser} />}

      {currentTab === 'uploads' && <UploadsSection />}
    </>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          className="h-[85vh] max-h-[600px] p-0 data-vaul-drawer:transition-none overflow-hidden"
          style={{
            height: mobileDrawerPxHeight ?? undefined,
            maxHeight: mobileDrawerPxHeight ?? undefined,
          }}
        >
          <div className="flex flex-col h-full max-h-full">
            {/* Header */}
            <DrawerHeader className="pb-2 px-4 pt-3 shrink-0 border-b border-border/40">
              <DrawerTitle className="text-base font-medium flex items-center gap-2.5">
                <SciraLogo className="size-5" />
                <span>Settings</span>
                <span className="font-pixel text-[11px] text-muted-foreground/50 uppercase tracking-[0.15em]">
                  {tabItems.find((t) => t.value === currentTab)?.number}
                </span>
              </DrawerTitle>
            </DrawerHeader>

            {/* Content area with tabs */}
            <div className="flex-1 flex flex-col overflow-hidden gap-0">
              {/* Tab content */}
              <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pb-4! overscroll-contain scrollbar-w-1! scrollbar-track-transparent! scrollbar-thumb-muted-foreground/20! hover:scrollbar-thumb-muted-foreground/30!">
                {contentSections}
              </div>

              {/* Bottom tab navigation */}
              <div
                className={cn(
                  'border-t border-border/40 bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60 shrink-0',
                  currentTab === 'preferences' || currentTab === 'connectors' || currentTab === 'mcp'
                    ? 'pb-[calc(env(safe-area-inset-bottom)+2.5rem)]'
                    : 'pb-[calc(env(safe-area-inset-bottom)+1rem)]',
                )}
              >
                <div className="w-full py-1.5 mb-2 px-3 sm:px-4 flex gap-1.5 overflow-x-auto scrollbar-none">
                  {tabItems.map((item) => (
                    <button
                      key={item.value}
                      onClick={() => setCurrentTab(item.value)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-0.5 h-16 rounded-lg relative px-3 min-w-16 shrink-0 transition-colors',
                        currentTab === item.value ? 'bg-accent/80' : 'hover:bg-accent/40',
                      )}
                    >
                      <item.icon
                        className={cn(
                          'h-4.5 w-4.5 transition-colors',
                          currentTab === item.value ? 'text-foreground' : 'text-muted-foreground',
                        )}
                      />
                      <span
                        className={cn(
                          'text-[10px] mt-0.5 transition-colors',
                          currentTab === item.value ? 'text-foreground font-medium' : 'text-muted-foreground',
                        )}
                      >
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl! w-full! max-h-[85vh] p-0! gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 m-0! border-b border-border/40">
          <DialogTitle className="text-lg font-semibold tracking-tight flex items-center gap-2.5">
            <SciraLogo className="size-5" color="currentColor" />
            <span>Settings</span>
            <span className="font-pixel text-[11px] text-muted-foreground/50 uppercase tracking-[0.15em]">
              {tabItems.find((t) => t.value === currentTab)?.number}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-1 overflow-hidden">
          <div className="w-52 m-0! border-r border-border/40 overflow-y-auto">
            <div className="p-3 gap-0.5! flex flex-col">
              {tabItems.map((item) => (
                <button
                  key={item.value}
                  onClick={() => setCurrentTab(item.value)}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                    'hover:bg-accent/50',
                    currentTab === item.value
                      ? 'bg-accent text-foreground font-medium'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="font-pixel-grid text-[11px] text-muted-foreground/50 w-3.5">{item.number}</span>
                  <item.icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
            <ScrollArea className="h-[calc(85vh-120px)] scrollbar-w-1! scrollbar-track-transparent! scrollbar-thumb-muted-foreground/20! hover:scrollbar-thumb-muted-foreground/30!">
              <div className="p-6 pb-8">
                <div>{contentSections}</div>
              </div>
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
