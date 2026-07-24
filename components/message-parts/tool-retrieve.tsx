// /components/message-parts/tool-retrieve.tsx
import React from 'react';
import { Globe } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { RetrieveResults } from '@/components/retrieve-results';

export function renderRetrieveTool(
  part: any,
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
    return (
      <div
        key={`${messageIndex}-${partIndex}-tool`}
        className="rounded-xl border border-border/60 my-4 overflow-hidden bg-card/30"
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-border/40 flex items-center gap-2">
          <Globe className="h-3.5 w-3.5 text-muted-foreground/40 animate-pulse" />
          <span className="font-pixel text-xs text-muted-foreground/80 uppercase tracking-wider">
            Retrieving
          </span>
          <Spinner className="size-3 text-muted-foreground/40 ml-auto" />
        </div>
        <div className="p-4">
          <div className="flex gap-3">
            <div className="relative w-10 h-10 shrink-0 rounded-lg bg-muted/30 animate-pulse flex items-center justify-center">
              <Globe className="h-4 w-4 text-muted-foreground/20" />
            </div>
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="h-4 w-3/4 bg-muted/30 animate-pulse rounded" />
              <div className="flex gap-2">
                <div
                  className="h-3 w-20 bg-muted/20 animate-pulse rounded"
                  style={{ animationDelay: '50ms' }}
                />
                <div
                  className="h-3 w-28 bg-muted/20 animate-pulse rounded"
                  style={{ animationDelay: '100ms' }}
                />
              </div>
              <div className="space-y-1">
                <div
                  className="h-2.5 w-full bg-muted/20 animate-pulse rounded"
                  style={{ animationDelay: '150ms' }}
                />
                <div
                  className="h-2.5 w-4/5 bg-muted/15 animate-pulse rounded"
                  style={{ animationDelay: '200ms' }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  case 'output-available':
    // Handle error responses
    if (part.output && 'error' in part.output && part.output.error && !part.output.results?.length) {
      return (
        <div
          key={`${messageIndex}-${partIndex}-tool`}
          className="border border-red-200 dark:border-red-500 rounded-xl my-4 p-4 bg-red-50 dark:bg-red-950/50"
        >
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center shrink-0">
              <Globe className="h-4 w-4 text-red-600 dark:text-red-300" />
            </div>
            <div>
              <div className="text-red-700 dark:text-red-300 text-sm font-medium">
                Error retrieving content
              </div>
              <div className="text-red-600/80 dark:text-red-400/80 text-xs mt-1">
                {String(part.output.error)}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Use the new RetrieveResults component for both single and multi-URL
    return <RetrieveResults key={`${messageIndex}-${partIndex}-tool`} result={part.output} />;
}
  return null;
}
