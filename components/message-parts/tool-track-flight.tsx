// /components/message-parts/tool-track-flight.tsx
import React from 'react';
import { Plane } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { FlightTracker } from '@/components/flight-tracker';

export function renderTrackFlightTool(
  part: any,
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
    return (
      <div key={`${messageIndex}-${partIndex}-tool`} className="w-full max-w-2xl mx-auto">
        <div className="border rounded-md bg-card overflow-hidden shadow-2xs">
          {/* Compact Header Skeleton */}
          <div className="px-4 py-2 border-b bg-muted/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            </div>
          </div>

          {/* Compact Body Skeleton */}
          <div className="px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              {/* Left */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-2.5 w-20" />
              </div>

              {/* Middle */}
              <div className="flex flex-col items-center justify-center w-28 shrink-0">
                <div className="flex items-center gap-2 w-full">
                  <div className="flex-1 h-px bg-border"></div>
                  <div className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10">
                    <Plane className="h-3.5 w-3.5 text-primary animate-pulse" />
                  </div>
                  <div className="flex-1 h-px bg-border"></div>
                </div>
                <Skeleton className="h-3 w-12 mt-1" />
              </div>

              {/* Right */}
              <div className="text-right min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-7 w-20 ml-auto" />
                <Skeleton className="h-6 w-16 ml-auto" />
                <Skeleton className="h-3 w-32 ml-auto" />
                <Skeleton className="h-2.5 w-20 ml-auto" />
              </div>
            </div>

            {/* Inline meta skeleton */}
            <div className="mt-3 pt-2 border-t flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  case 'output-available':
    return <FlightTracker data={part.output} key={`${messageIndex}-${partIndex}-tool`} />;
}
  return null;
}
