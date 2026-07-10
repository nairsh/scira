'use client';

import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

/**
 * Compact 3×3 dot grid whose highlight sweeps diagonally corner-to-corner.
 * The animation lives in the `dot-shine` keyframe (app/globals.css); the
 * per-dot delay is derived from (row + col) so the shine travels across the
 * diagonal rather than row-by-row.
 */
export function NineDotLoader({ className }: { className?: string }) {
  return (
    <div className={cn('grid grid-cols-3 gap-[2px] w-fit', className)} aria-hidden>
      {Array.from({ length: 9 }).map((_, i) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        return (
          <div
            key={i}
            className="size-[2.5px] rounded-full bg-muted-foreground"
            style={{ animation: 'dot-shine 1.5s ease-in-out infinite', animationDelay: `${(row + col) * 0.12}s` }}
          />
        );
      })}
    </div>
  );
}

const DEFAULT_STATUS_PHRASES = ['Pulling threads together…', 'Scira is working', 'Stitching the next step…'];

/**
 * Rotating status label shown next to the loader while the agent works.
 * Cycles through short phrases on an interval with a soft fade.
 */
export function AgentStatusText({
  phrases = DEFAULT_STATUS_PHRASES,
  intervalMs = 2400,
  className,
}: {
  phrases?: string[];
  intervalMs?: number;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (phrases.length <= 1) return;
    const id = setInterval(() => setIndex((prev) => (prev + 1) % phrases.length), intervalMs);
    return () => clearInterval(id);
  }, [phrases.length, intervalMs]);

  return (
    <span
      key={index}
      className={cn('text-sm text-muted-foreground animate-[fadeIn_0.4s_ease-in-out]', className)}
    >
      {phrases[index]}
    </span>
  );
}

export function ClassicLoader({ className, size = 'md' }: { className?: string; size?: 'xs' | 'sm' | 'md' | 'lg' }) {
  const sizeClasses = {
    xs: 'size-2.5',
    sm: 'size-4',
    md: 'size-5',
    lg: 'size-6',
  };

  const barSizes = {
    xs: { height: '3px', width: '1px' },
    sm: { height: '6px', width: '1.5px' },
    md: { height: '8px', width: '2px' },
    lg: { height: '10px', width: '2.5px' },
  };

  return (
    <div className={cn('relative', sizeClasses[size], className)}>
      <div className="absolute h-full w-full">
        {[...Array(12)].map((_, i) => (
          <div
            key={i}
            className="bg-primary absolute animate-[spinner-fade_1.2s_linear_infinite] rounded-full"
            style={{
              top: '0',
              left: '50%',
              marginLeft: size === 'xs' ? '-0.5px' : size === 'sm' ? '-0.75px' : size === 'lg' ? '-1.25px' : '-1px',
              transformOrigin: `${size === 'xs' ? '0.5px' : size === 'sm' ? '0.75px' : size === 'lg' ? '1.25px' : '1px'} ${size === 'xs' ? '6px' : size === 'sm' ? '10px' : size === 'lg' ? '14px' : '12px'}`,
              transform: `rotate(${i * 30}deg)`,
              opacity: 0,
              animationDelay: `${i * 0.1}s`,
              height: barSizes[size].height,
              width: barSizes[size].width,
            }}
          />
        ))}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
