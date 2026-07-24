// /components/message-parts/tool-youtube.tsx
import React from 'react';
import { YoutubeIcon } from 'lucide-react';
import { SearchLoadingState } from '@/components/tool-invocation-list-view';
import { YouTubeSearchResults } from '@/components/youtube-search-results';

export function renderYoutubeSearchTool(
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
        icon={YoutubeIcon}
        text="Searching YouTube..."
        color="red"
      />
    );
  case 'output-available': {
    const parseLegacyCount = (value: unknown): number | undefined => {
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
      }
      if (typeof value === 'string') {
        const digits = value.replace(/[^0-9]/g, '');
        if (!digits) return undefined;
        const parsed = Number(digits);
        return Number.isFinite(parsed) ? parsed : undefined;
      }
      return undefined;
    };

    const normalizedResults = Array.isArray(part.output?.results)
      ? part.output.results.map((video: any) => {
          if (!video) return video;
          if (video.stats) return video;
          const views = parseLegacyCount(video.views);
          const likes = parseLegacyCount(video.likes);

          if (views == null && likes == null) {
            return video;
          }

          return {
            ...video,
            stats: {
              ...(views != null ? { views } : {}),
              ...(likes != null ? { likes } : {}),
            },
          };
        })
      : [];

    return (
      <YouTubeSearchResults
        results={{
          ...(part.output ?? { results: [] }),
          results: normalizedResults,
        }}
        key={`${messageIndex}-${partIndex}-tool`}
      />
    );
  }
}
  return null;
}
