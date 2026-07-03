import { useQuery } from '@tanstack/react-query';
import { getCurrentUser } from '@/app/actions';
import { type ComprehensiveUserData } from '@/lib/user-data';
import { AUTH_DISABLED, shouldBypassRateLimits } from '@/ai/models';

export function useUserData() {
  const {
    data: userData,
    isLoading,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['comprehensive-user-data'],
    queryFn: getCurrentUser,
    // Keep reasonably fresh without frequent refetches on reload/focus
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 2,
  });

  // Helper function to check if user should have unlimited access for specific models
  const shouldBypassLimitsForModel = (selectedModel: string) => {
    return shouldBypassRateLimits(selectedModel, userData);
  };

  const hasLocalPaidAccess = AUTH_DISABLED && Boolean(userData);
  const isProUser = hasLocalPaidAccess || Boolean(userData?.isProUser);
  const isMaxUser = hasLocalPaidAccess || Boolean(userData?.isMaxUser);
  const subscriptionStatus = hasLocalPaidAccess ? 'active' : userData?.subscriptionStatus || 'none';

  return {
    // Core user data
    user: userData,
    isLoading,
    error,
    refetch,
    isRefetching,

    // Quick access to commonly used properties
    isProUser,
    proSource: userData?.proSource || 'none',
    subscriptionStatus,

    // Polar subscription details
    polarSubscription: userData?.polarSubscription,
    hasPolarSubscription: Boolean(userData?.polarSubscription),

    // Dodo Subscription details
    dodoSubscription: userData?.dodoSubscription,
    hasDodoSubscription: Boolean(userData?.dodoSubscription?.hasSubscriptions),
    dodoExpiresAt: userData?.dodoSubscription?.expiresAt,
    isDodoExpiring: Boolean(userData?.dodoSubscription?.isExpiringSoon),
    isDodoExpired: Boolean(userData?.dodoSubscription?.isExpired),

    // Subscription history
    subscriptionHistory: userData?.subscriptionHistory || [],

    // Rate limiting helpers
    shouldCheckLimits: !AUTH_DISABLED && !isLoading && userData && !userData.isProUser,
    shouldBypassLimitsForModel,

    // Subscription status checks
    hasActiveSubscription: subscriptionStatus === 'active',
    isSubscriptionCanceled: subscriptionStatus === 'canceled',
    isSubscriptionExpired: subscriptionStatus === 'expired',
    hasNoSubscription: subscriptionStatus === 'none',

    // Legacy compatibility helpers
    subscriptionData: userData?.polarSubscription
      ? {
        hasSubscription: true,
        subscription: userData.polarSubscription,
      }
      : { hasSubscription: false },

    // Map dodoSubscription to legacy dodoProStatus structure for settings dialog
    dodoProStatus: userData?.dodoSubscription
      ? {
        isProUser: AUTH_DISABLED ? true : userData.proSource === 'dodo' && isProUser,
        hasSubscriptions: userData.dodoSubscription.hasSubscriptions,
        expiresAt: userData.dodoSubscription.expiresAt,
        mostRecentSubscription: userData.dodoSubscription.mostRecentSubscription,
        daysUntilExpiration: userData.dodoSubscription.daysUntilExpiration,
        isExpired: userData.dodoSubscription.isExpired,
        isExpiringSoon: userData.dodoSubscription.isExpiringSoon,
        source: userData.proSource,
      }
      : null,

    expiresAt: userData?.dodoSubscription?.expiresAt,
  };
}

// Lightweight hook for components that only need to know if user is pro
export function useIsProUser() {
  const { isProUser, isLoading } = useUserData();
  return { isProUser, isLoading };
}

// Hook for components that need subscription status but not all user data
export function useSubscriptionStatus() {
  const {
    subscriptionStatus,
    proSource,
    hasActiveSubscription,
    isSubscriptionCanceled,
    isSubscriptionExpired,
    hasNoSubscription,
    isLoading,
  } = useUserData();

  return {
    subscriptionStatus,
    proSource,
    hasActiveSubscription,
    isSubscriptionCanceled,
    isSubscriptionExpired,
    hasNoSubscription,
    isLoading,
  };
}

// Export the comprehensive type for components that need it
export type { ComprehensiveUserData };
