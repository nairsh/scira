'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { useIsProUser } from '@/contexts/user-context';

// Component for Profile Information
export function ProfileSection({ user, subscriptionData, isProUser, isProStatusLoading }: any) {
  const { isProUser: fastProStatus, isLoading: fastProLoading } = useIsProUser();
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Use comprehensive Pro status from user data (includes both Polar + DodoPayments)
  const isProUserActive: boolean = user?.isProUser || fastProStatus || false;
  const showProLoading: boolean = Boolean(fastProLoading || isProStatusLoading);

  return (
    <div className="space-y-5">
      {/* Profile Header */}
      <div className={cn('flex items-center gap-4', isMobile ? 'pb-2' : 'pb-3')}>
        <Avatar
          className={cn(
            'ring-2 ring-border/50 ring-offset-2 ring-offset-background',
            isMobile ? 'h-16 w-16' : 'h-20 w-20',
          )}
        >
          <AvatarImage src={user?.image || ''} />
          <AvatarFallback className={isMobile ? 'text-base' : 'text-lg'}>
            {user?.name
              ? user.name
                  .split(' ')
                  .map((n: string) => n[0])
                  .join('')
                  .toUpperCase()
              : 'U'}
          </AvatarFallback>
        </Avatar>
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className={cn('font-semibold truncate', isMobile ? 'text-base' : 'text-lg')}>{user?.name}</h3>
            {showProLoading ? (
              <Skeleton className="h-5 w-12" />
            ) : (
              isProUserActive && (
                <span
                  className={cn(
                    'font-baumans! px-2 pt-0.5 pb-1.5 inline-flex leading-4 items-center rounded-lg shadow-sm border-transparent ring-1 ring-ring/35 ring-offset-1 ring-offset-background text-xs shrink-0',
                    'bg-linear-to-br from-secondary/25 via-primary/20 to-accent/25 text-foreground',
                    'dark:bg-linear-to-br dark:from-primary dark:via-secondary dark:to-primary dark:text-foreground',
                  )}
                >
                  {user?.isMaxUser ? 'max' : 'pro'}
                </span>
              )
            )}
          </div>
          <p className={cn('text-muted-foreground break-all', isMobile ? 'text-xs' : 'text-sm')}>{user?.email}</p>
        </div>
      </div>

      {/* Account Details */}
      <div className={isMobile ? 'space-y-2.5' : 'space-y-3'}>
        <div className="flex items-center gap-2 mb-2">
          <span className="font-pixel-grid text-xs text-muted-foreground/50">01</span>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Account Details</h4>
        </div>
        <div
          className={cn(
            'rounded-lg border border-border/60',
            isMobile ? 'divide-y divide-border/40' : 'divide-y divide-border/40',
          )}
        >
          <div className={cn(isMobile ? 'p-3' : 'p-4')}>
            <Label className="font-pixel text-xs text-muted-foreground/50 uppercase tracking-[0.12em]">Full Name</Label>
            <p className="text-sm font-medium mt-1">{user?.name || 'Not provided'}</p>
          </div>
          <div className={cn(isMobile ? 'p-3' : 'p-4')}>
            <Label className="font-pixel text-xs text-muted-foreground/50 uppercase tracking-[0.12em]">
              Email Address
            </Label>
            <p className="text-sm font-medium mt-1 break-all">{user?.email || 'Not provided'}</p>
          </div>
        </div>

        <div className={cn('rounded-lg bg-muted/30 border border-border/40', isMobile ? 'p-2.5' : 'p-3')}>
          <p className={cn('text-muted-foreground', isMobile ? 'text-[11px]' : 'text-xs')}>
            Profile information is managed through your authentication provider. Contact support to update your details.
          </p>
        </div>
      </div>
    </div>
  );
}
