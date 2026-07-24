// /components/message-parts/tool-movie-tv-search.tsx
import React from 'react';
import { Film } from 'lucide-react';
import { SearchLoadingState } from '@/components/tool-invocation-list-view';
import TMDBResult from '@/components/movie-info';

export function renderMovieTvSearchTool(
  part: any,
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
    return (
      <SearchLoadingState
        key={`${messageIndex}-${partIndex}-tool`}
        icon={Film}
        text="Discovering entertainment content..."
        color="violet"
      />
    );
  case 'output-available':
    return <TMDBResult result={part.output} key={`${messageIndex}-${partIndex}-tool`} />;
}
  return null;
}
