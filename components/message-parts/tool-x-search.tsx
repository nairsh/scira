// /components/message-parts/tool-x-search.tsx
import React from 'react';
import type { DataUIPart } from 'ai';
import XSearch from '@/components/x-search';
import type { CustomUIDataTypes, DataQueryCompletionPart } from '@/lib/types';

export function renderXSearchTool(
  part: any,
  messageIndex: number,
  partIndex: number,
  annotations?: DataUIPart<CustomUIDataTypes>[],
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
  case 'output-available':
    const rawXSearchInput = part.input ?? {};
    const xSearchInput = {
      ...rawXSearchInput,
      includeXHandles: rawXSearchInput.includeXHandles?.filter((h: any): h is string => h !== undefined),
      excludeXHandles: rawXSearchInput.excludeXHandles?.filter((h: any): h is string => h !== undefined),
    };
    const xSearchOutput = part.output;

    const normalizeCitation = (citation: any) => {
      if (!citation) return null;
      if (typeof citation === 'string') {
        return { url: citation, title: citation, description: '' };
      }
      const url = typeof citation.url === 'string' ? citation.url : '';
      const title =
        typeof citation.title === 'string' && citation.title.length > 0
          ? citation.title
          : url || 'Citation';
      return { ...citation, url, title };
    };

    return (
      <XSearch
        key={`${messageIndex}-${partIndex}-tool`}
        result={
          xSearchOutput
            ? {
                ...xSearchOutput,
                searches:
                  xSearchOutput.searches?.map((search: any) => ({
                    ...search,
                    query: search.query || '',
                    sources:
                      search.sources?.filter((s: any): s is NonNullable<typeof s> => s !== null) || [],
                    citations: (search.citations ?? []).map(normalizeCitation).filter(Boolean),
                  })) || [],
                dateRange: xSearchOutput.dateRange || '',
                handles: xSearchOutput.handles || [],
              }
            : null
        }
        args={xSearchInput}
        annotations={annotations as DataQueryCompletionPart[]}
      />
    );
}
  return null;
}
