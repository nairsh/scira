// /components/message-parts/tool-extreme-search.tsx
import React from 'react';
import type { DataUIPart } from 'ai';
import { ExtremeSearch } from '@/components/extreme-search';
import type { CustomUIDataTypes, DataExtremeSearchPart } from '@/lib/types';

export function renderExtremeSearchTool(
  part: any,
  messageIndex: number,
  partIndex: number,
  annotations?: DataUIPart<CustomUIDataTypes>[],
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
    return (
      <div key={`${messageIndex}-${partIndex}-tool`} className="text-sm text-neutral-500">
        Preparing extreme search...
      </div>
    );
  case 'input-available':
  case 'output-available':
    return (
      <ExtremeSearch
        key={`${messageIndex}-${partIndex}-tool`}
        // @ts-ignore - Complex type intersection resolved to never
        toolInvocation={{ toolName: 'extreme_search', input: part.input, result: part.output }}
        annotations={
          (annotations?.filter(
            (annotation) => annotation.type === 'data-extreme_search',
          ) as DataExtremeSearchPart[]) || []
        }
      />
    );
}
  return null;
}
