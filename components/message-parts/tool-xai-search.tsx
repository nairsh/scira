// /components/message-parts/tool-xai-search.tsx
import React from 'react';
import { Globe } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/lib/types';
import type { XaiMultiAgentToolPart } from '@/components/message-parts/types';
import { isXaiMultiAgentToolPart, getXaiMultiAgentToolLabel } from '@/components/message-parts/utils';

export function renderXaiSearchTool(
  part: any,
  parts: ChatMessage['parts'][number][],
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
const mergedXaiToolParts = parts.filter(isXaiMultiAgentToolPart) as XaiMultiAgentToolPart[];
const mergedFirstXaiToolIndex = parts.findIndex(isXaiMultiAgentToolPart);

if (partIndex !== mergedFirstXaiToolIndex) {
  return null;
}

const labels = mergedXaiToolParts.map((toolPart: XaiMultiAgentToolPart) =>
  getXaiMultiAgentToolLabel(toolPart.type),
);
const hasError = mergedXaiToolParts.some(
  (toolPart: XaiMultiAgentToolPart) => toolPart.state === 'output-error',
);
const errorText = mergedXaiToolParts.find(
  (toolPart: XaiMultiAgentToolPart) => toolPart.state === 'output-error',
)?.errorText;
const counts = labels.reduce<Record<string, number>>((acc: Record<string, number>, label: string) => {
  acc[label] = (acc[label] ?? 0) + 1;
  return acc;
}, {});
const summary = Object.entries(counts)
  .map(([label, count]) => {
    const pluralLabel = label === 'Web Search' ? 'Web Searches' : label;
    return count > 1 ? `${count} ${pluralLabel}` : label;
  })
  .join(' · ');
const activityLabel = hasError ? summary : `Running ${summary}`;

return (
  <div key={`${messageIndex}-${partIndex}-tool`} className="my-1.5">
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] bg-background/70',
        hasError
          ? 'border-red-500/20 text-red-600 dark:text-red-300'
          : 'border-border/60 text-muted-foreground',
      )}
    >
      <Globe className="h-3 w-3 shrink-0" />
      <span className="font-medium">{activityLabel}</span>
      {hasError && errorText ? (
        <span className="max-w-[200px] truncate text-[11px]" title={errorText}>
          {errorText}
        </span>
      ) : null}
    </div>
  </div>
);
}
