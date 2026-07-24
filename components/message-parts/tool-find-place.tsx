// /components/message-parts/tool-find-place.tsx
import React from 'react';
import { MapPin } from 'lucide-react';
import { SearchLoadingState } from '@/components/tool-invocation-list-view';
import { MapComponent, ToolErrorDisplay } from '@/components/message-parts/dynamic-imports';

export function renderFindPlaceTool(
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
        icon={MapPin}
        text="Finding locations..."
        color="blue"
      />
    );
  case 'output-available':
    // Handle error responses
    if (!part.output.success) {
      return (
        <div
          key={`${messageIndex}-${partIndex}-tool`}
          className="w-full my-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950"
        >
          <div className="p-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-8 h-8 rounded-lg bg-red-100 dark:bg-red-900 flex items-center justify-center">
                <MapPin className="h-4 w-4 text-red-600 dark:text-red-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-medium text-red-900 dark:text-red-100">
                  Location search failed
                </h3>
                <p className="text-xs text-red-700 dark:text-red-300 mt-1">{part.output.error}</p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    const { places } = part.output;
    if (!places || places.length === 0) {
      return (
        <div
          key={`${messageIndex}-${partIndex}-tool`}
          className="w-full my-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950"
        >
          <div className="p-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900 flex items-center justify-center">
                <MapPin className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-medium text-amber-900 dark:text-amber-100">
                  No locations found
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                  Try searching with different keywords or check the spelling.
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key={`${messageIndex}-${partIndex}-tool`}
        className="w-full my-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--card-foreground))] shadow-sm overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-[hsl(var(--primary))]/10 flex items-center justify-center">
              <MapPin className="h-4 w-4 text-[hsl(var(--primary))]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold truncate">
                  {places.length} Location{places.length !== 1 ? 's' : ''} Found
                </h3>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[hsl(var(--secondary))] text-[hsl(var(--secondary-foreground))]">
                  {part.output.search_type === 'forward' ? 'Address Search' : 'Coordinate Search'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Map */}
        <div className="relative h-[360px] sm:h-[400px] bg-[hsl(var(--muted))]">
          <MapComponent
            center={{ lat: places[0].location.lat, lng: places[0].location.lng }}
            places={places.map((place: any) => ({
              name: place.name,
              location: place.location,
              address: place.formatted_address,
              place_id: place.place_id,
              types: place.types,
            }))}
            zoom={places.length === 1 ? 15 : 12}
          />
        </div>

        {/* Results list */}
        <div className="p-3 divide-y divide-[hsl(var(--border))]">
          {places.map((place: any, index: number) => (
            <div key={place.place_id || index} className="py-3">
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-9 h-9 rounded-lg bg-[hsl(var(--primary))]/10 flex items-center justify-center">
                  <MapPin className="h-4 w-4 text-[hsl(var(--primary))]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-medium text-ellipsis overflow-hidden whitespace-nowrap">
                      {place.name}
                    </h4>
                    <span className="text-[11px] text-[hsl(var(--muted-foreground))]">
                      {place.location.lat.toFixed(4)}, {place.location.lng.toFixed(4)}
                    </span>
                  </div>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2">
                    {place.formatted_address}
                  </p>
                  {place.types && place.types.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {place.types.slice(0, 3).map((type: string, typeIndex: number) => (
                        <span
                          key={typeIndex}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] capitalize"
                        >
                          {type.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  case 'output-error':
    return (
      <ToolErrorDisplay
        key={`${messageIndex}-${partIndex}-tool`}
        errorText={part.errorText}
        toolName="Location Search"
      />
    );
}
  return null;
}
