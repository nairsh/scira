// /components/message-parts/dynamic-imports.tsx
import React from 'react';
import dynamic from 'next/dynamic';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import { Chart03Icon } from '@hugeicons/core-free-icons';
import { Spinner } from '@/components/ui/spinner';

// Components that require browser APIs (Leaflet, charts) - load dynamically with ssr: false
export const InteractiveChart = dynamic(() => import('@/components/interactive-charts'), { ssr: false });
export const MapComponent = dynamic(
  () => import('@/components/map-components').then((m) => ({ default: m.MapComponent })),
  {
    ssr: false,
  },
);
export const NearbySearchMapView = dynamic(() => import('@/components/nearby-search-map-view'), { ssr: false });
export const InteractiveStockChart = dynamic(() => import('@/components/interactive-stock-chart'), { ssr: false });
export const CryptoChart = dynamic(
  () => import('@/components/crypto-charts').then((m) => ({ default: m.CryptoChart })),
  {
    ssr: false,
  },
);
export const CryptoTickers = dynamic(
  () => import('@/components/crypto-charts').then((m) => ({ default: m.CryptoTickers })),
  {
    ssr: false,
  },
);

// Loading state for stock chart — mirrors the real accordion header + chart + flat rows layout
export const StockChartLoader = ({ title, input }: { title?: string; input?: any }) => {
  const companies = input?.companies || [];
  return (
    <div className="w-full mt-4 rounded-xl border border-border/60 overflow-hidden bg-card/30">
      {/* Header — matches AccordionTrigger layout */}
      <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-md bg-primary/10">
            <HugeiconsIcon icon={Chart03Icon} className="size-3.5 text-primary animate-pulse" strokeWidth={2} />
          </div>
          <div className="flex flex-col items-start gap-0.5 min-w-0">
            <span className="font-pixel text-[10px] text-muted-foreground/50 uppercase tracking-wider">
              Stock Analysis
            </span>
            <span className="text-xs font-medium text-foreground/80 truncate max-w-[280px]">
              {title || 'Preparing financial analysis...'}
            </span>
          </div>
        </div>
        <Spinner className="size-4 text-primary/60" />
      </div>

      {/* Content — matches p-4 space-y-4 body */}
      <div className="p-4 space-y-4">
        {/* Interval skeleton */}
        <div className="flex items-center gap-2">
          <div className="h-3 w-14 rounded bg-muted/30 animate-pulse" />
          <span className="text-[9px] text-muted-foreground/30">/</span>
          <div className="h-3 w-16 rounded bg-muted/25 animate-pulse" />
        </div>

        {/* Chart skeleton — matches h-56 md:h-72 */}
        <div className="w-full h-56 md:h-72 rounded-lg border border-border/40 bg-muted/10 flex items-end p-4 gap-1">
          {Array.from({ length: 28 }).map((_, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-sm bg-primary/6 animate-pulse"
              style={{
                height: `${20 + Math.sin(i * 0.5) * 30 + Math.random() * 25}%`,
                animationDelay: `${i * 40}ms`,
              }}
            />
          ))}
        </div>

        {/* Stock rows skeleton — matches flat divided rows */}
        {companies.length > 0 && (
          <div className="rounded-lg border border-border/40 divide-y divide-border/30 overflow-hidden">
            {companies.slice(0, 6).map((company: string, i: number) => (
              <div key={i} className="flex items-center justify-between px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-2 h-2 rounded-full bg-muted-foreground/15 animate-pulse"
                    style={{ animationDelay: `${i * 100}ms` }}
                  />
                  <span className="text-xs font-medium text-muted-foreground/50">{company}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    className="h-4 w-16 rounded bg-muted/35 animate-pulse"
                    style={{ animationDelay: `${i * 100 + 50}ms` }}
                  />
                  <div
                    className="h-3 w-12 rounded bg-muted/25 animate-pulse"
                    style={{ animationDelay: `${i * 100 + 80}ms` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Intentionally hidden: tool errors are suppressed in the message stream UI.
export const ToolErrorDisplay = (_: { errorText: string; toolName: string }) => null;
