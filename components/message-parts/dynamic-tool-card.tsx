// /components/message-parts/dynamic-tool-card.tsx
import React, { useState } from 'react';
import { UseChatHelpers } from '@ai-sdk/react';
import { AppsIcon } from '@/components/icons/apps-icon';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui/spinner';
import type { ChatMessage } from '@/lib/types';
import { formatDynamicToolName, McpInputPill, McpOutputBlock } from '@/components/message-parts/mcp-structured-content';
import { extractApprovalData, extractMcpAppRenderData } from '@/components/message-parts/utils';
import { ToolErrorDisplay } from '@/components/message-parts/dynamic-imports';
import { McpAppOutputBlock } from '@/components/message-parts/mcp-app-output';
import { McpApprovalCard } from '@/components/message-parts/mcp-approval-card';

export const DynamicToolInvocationCard = ({
  part,
  compact = false,
  sendMessage,
}: {
  part: any;
  compact?: boolean;
  sendMessage?: UseChatHelpers<ChatMessage>['sendMessage'];
}) => {
  const toolLabel = formatDynamicToolName(part.type, part.toolName);
  const hasRawOutput = 'output' in part && part.output !== undefined;
  const isStreaming = part.state === 'input-streaming' || part.state === 'input-available';
  const isError = part.state === 'output-error';
  const approval = hasRawOutput ? extractApprovalData(part.output) : null;
  const appOutput = hasRawOutput ? extractMcpAppRenderData(part.output) : null;
  const [isExpanded, setIsExpanded] = useState(!!approval || !!appOutput);
  const [approvalStatus, setApprovalStatus] = useState<'pending' | 'confirmed' | 'cancelled'>('pending');

  if (isStreaming) {
    return (
      <div
        className={cn(
          'rounded-xl border border-border/60 overflow-hidden bg-card/30',
          compact ? 'mt-1' : 'w-full my-3',
        )}
      >
        <div className="px-4 py-2.5 flex items-center gap-2">
          <AppsIcon className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0 animate-pulse" />
          <span className="font-pixel text-[10px] text-muted-foreground/70 uppercase tracking-wider truncate">
            {toolLabel}
          </span>
          <Spinner className="h-3 w-3 text-muted-foreground/40 shrink-0 ml-auto" />
        </div>
        {part.input && Object.keys(part.input).length > 0 && (
          <div className="px-4 pb-4">
            <McpInputPill input={part.input} />
          </div>
        )}
      </div>
    );
  }

  if (isError) {
    return <ToolErrorDisplay errorText={part.errorText || 'Dynamic tool execution failed'} toolName={toolLabel} />;
  }

  return (
    <div
      className={cn('rounded-xl border border-border/60 overflow-hidden bg-card/30', compact ? 'mt-1' : 'w-full my-3')}
    >
      {/* Header row */}
      <button
        type="button"
        onClick={() => setIsExpanded((p) => !p)}
        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-muted/20 transition-colors text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <AppsIcon className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
          <span className="font-pixel text-[10px] text-muted-foreground/80 uppercase tracking-wider truncate">
            {toolLabel}
          </span>
          {approval && (
            <span
              className={cn(
                'text-[10px] font-medium rounded px-1.5 py-0.5 shrink-0 border transition-colors duration-300',
                approvalStatus === 'confirmed'
                  ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                  : approvalStatus === 'cancelled'
                    ? 'text-muted-foreground bg-muted/50 border-border/50'
                    : 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
              )}
            >
              {approvalStatus === 'confirmed'
                ? '✓ Confirmed'
                : approvalStatus === 'cancelled'
                  ? '✕ Cancelled'
                  : 'Awaiting approval'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <svg
            className={cn(
              'h-3 w-3 text-muted-foreground/60 transition-transform duration-200',
              isExpanded && 'rotate-180',
            )}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-border/40 overflow-hidden">
          {appOutput ? (
            <McpAppOutputBlock
              app={appOutput}
              toolInput={part.input}
              toolOutput={part.output}
              sendMessage={sendMessage}
            />
          ) : (
            <>
              {/* Input pills */}
              {part.input && Object.keys(part.input).length > 0 && (
                <div className="px-3.5 py-2 border-b border-border/30">
                  <McpInputPill input={part.input} />
                </div>
              )}
              {/* Approval card or raw output */}
              {hasRawOutput &&
                (approval ? (
                  <McpApprovalCard
                    approval={approval}
                    toolLabel={toolLabel}
                    sendMessage={sendMessage}
                    onStatusChange={setApprovalStatus}
                  />
                ) : (
                  <McpOutputBlock output={part.output} />
                ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};

