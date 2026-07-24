// /components/chat-input/pro-upgrade-dialog.tsx
// Pro upgrade dialog extracted from form-component.tsx

import React from 'react';
import { CheckIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription } from '@/components/ui/dialog';
import { ProBadge } from '@/components/chat-input/provider-icon';
import type { DiscountConfig } from '@/lib/discount';
import type { PricingTier } from '@/components/chat-input/types';

export interface ProUpgradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  discountConfig: DiscountConfig | null;
  pricing: PricingTier;
}

export function ProUpgradeDialog({ open, onOpenChange, discountConfig, pricing }: ProUpgradeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 overflow-hidden gap-0 bg-background sm:max-w-[450px]" showCloseButton={false}>
        <DialogHeader className="p-2">
          <div className="relative w-full p-6 rounded-md text-white overflow-hidden">
            <div className="absolute inset-0 bg-[url('/placeholder.png')] bg-cover bg-center rounded-sm">
              <div className="absolute inset-0 bg-linear-to-t from-black/60 via-black/30 to-black/10"></div>
            </div>
            <div className="relative z-10 flex flex-col gap-4">
              <DialogTitle className="flex items-center gap-3 text-white">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-xl sm:text-2xl font-bold">Unlock</span>
                  <ProBadge className="text-white! bg-white/20! ring-white/30! font-extralight! mb-0.5!" />
                </div>
              </DialogTitle>
              <DialogDescription className="text-white/90">
                {discountConfig?.enabled && discountConfig?.isStudentDiscount && (
                  <div className="flex items-center gap-2 mb-2">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/20 backdrop-blur-sm border border-white/20 text-white text-sm font-medium">
                      🎓 Student Discount
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-2 mb-2">
                  {pricing.inr ? (
                    // Show INR pricing when available
                    pricing.inr.hasDiscount ? (
                      <>
                        <span className="text-lg text-white/60 line-through">₹{pricing.inr.originalPrice}</span>
                        <span className="text-2xl font-bold">₹{pricing.inr.finalPrice}</span>
                      </>
                    ) : (
                      <span className="text-2xl font-bold">₹{pricing.inr.finalPrice}</span>
                    )
                  ) : // Show USD pricing for non-Indian users
                  pricing.usd.hasDiscount ? (
                    <>
                      <span className="text-lg text-white/60 line-through">${pricing.usd.originalPrice}</span>
                      <span className="text-2xl font-bold">${pricing.usd.finalPrice.toFixed(2)}</span>
                    </>
                  ) : (
                    <span className="text-2xl font-bold">${pricing.usd.finalPrice}</span>
                  )}
                  <span className="text-sm text-white/80">/month</span>
                </div>
                <p className="text-sm text-white/80 text-left">
                  Get enhanced capabilities including unlimited searches and advanced AI models
                </p>
              </DialogDescription>
              <Button
                onClick={() => {
                  window.location.href = '/pricing';
                }}
                className="backdrop-blur-md bg-white/90 border border-white/20 text-black hover:bg-white w-full font-medium mt-3"
              >
                Upgrade to Pro
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="px-6 py-6 flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <CheckIcon className="size-4 text-primary shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Unlimited Searches</p>
              <p className="text-xs text-muted-foreground">No daily limits on your research</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <CheckIcon className="size-4 text-primary shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Advanced AI Models</p>
              <p className="text-xs text-muted-foreground">
                Access to all AI models including Grok 4, Claude and GPT-5
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <CheckIcon className="size-4 text-primary shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Scira Lookout</p>
              <p className="text-xs text-muted-foreground">Automated search monitoring on your schedule</p>
            </div>
          </div>

          <div className="flex gap-2 w-full items-center mt-4">
            <div className="flex-1 border-b border-foreground/10" />
            <p className="text-xs text-foreground/50">Cancel anytime • Secure payment</p>
            <div className="flex-1 border-b border-foreground/10" />
          </div>

          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="w-full text-muted-foreground hover:text-foreground mt-2"
            size="sm"
          >
            Not now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
