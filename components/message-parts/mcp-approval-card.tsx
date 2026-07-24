// /components/message-parts/mcp-approval-card.tsx
import React, { useState } from 'react';
import { UseChatHelpers } from '@ai-sdk/react';
import { Check, X, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/lib/types';
import type { McpApprovalData } from '@/components/message-parts/types';

export const McpApprovalCard = ({
  approval,
  toolLabel,
  sendMessage,
  onStatusChange,
}: {
  approval: McpApprovalData;
  toolLabel: string;
  sendMessage?: UseChatHelpers<ChatMessage>['sendMessage'];
  onStatusChange?: (status: 'confirmed' | 'cancelled') => void;
}) => {
  const [sent, setSent] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const previewEntries = approval.preview ? Object.entries(approval.preview) : [];

  const handleConfirm = () => {
    if (!sendMessage || sent || cancelled) return;
    setSent(true);
    onStatusChange?.('confirmed');
    sendMessage({ text: `Approved. Please proceed — approvalToken: ${approval.approvalToken}` });
  };

  const handleCancel = () => {
    if (!sendMessage || sent || cancelled) return;
    setCancelled(true);
    onStatusChange?.('cancelled');
    sendMessage({ text: 'Cancel — do not proceed with this action.' });
  };

  const isDone = sent || cancelled;

  return (
    <div className="px-3.5 py-3 space-y-3">
      {/* Preview fields */}
      {previewEntries.length > 0 && (
        <div className="rounded-lg border border-border/50 bg-muted/30 overflow-hidden">
          <div className="px-3 py-2 border-b border-border/40 flex items-center gap-2">
            <div className="size-1.5 rounded-full bg-amber-500" />
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Preview</span>
          </div>
          <div className="divide-y divide-border/30">
            {previewEntries.map(([key, val]) => (
              <div key={key} className="px-3 py-1.5 flex gap-3 items-start">
                <span className="text-[11px] text-muted-foreground/60 capitalize w-20 shrink-0 pt-px">{key}</span>
                <span className="text-[11px] text-foreground/80 break-all">{val}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Expiry */}
      {approval.expiresInMinutes && (
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/60">
          <Clock className="size-3" />
          Expires in {approval.expiresInMinutes} min
        </div>
      )}

      {/* Action buttons */}
      {isDone ? (
        <div
          className={cn(
            'rounded-lg px-3 py-2 text-[11px] font-medium',
            sent
              ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400'
              : 'bg-muted/50 border border-border/50 text-muted-foreground',
          )}
        >
          {sent ? '✓ Confirmed — action sent' : '✕ Cancelled'}
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-foreground text-background text-[12px] font-medium px-3 py-2 hover:opacity-90 transition-opacity"
          >
            <Check className="size-3.5" />
            Confirm & Send
          </button>
          <button
            type="button"
            onClick={handleCancel}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-border/60 bg-muted/30 text-muted-foreground text-[12px] font-medium px-3 py-2 hover:bg-muted/60 transition-colors"
          >
            <X className="size-3.5" />
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};

