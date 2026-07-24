// /components/message-parts/tool-datetime.tsx
import React, { memo, useState, useRef, useEffect } from 'react';
import { ClockIcon as PhosphorClockIcon } from '@phosphor-icons/react';

export function renderDatetimeTool(
  part: any,
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
    return (
      <div key={`${messageIndex}-${partIndex}-tool`} className="flex items-center gap-3 py-4 px-2">
        <div className="h-5 w-5 relative">
          <div className="absolute inset-0 rounded-full border-2 border-neutral-300 dark:border-neutral-700 border-t-blue-500 dark:border-t-blue-400 animate-spin" />
        </div>
        <span className="text-neutral-700 dark:text-neutral-300 text-sm font-medium">
          Fetching current time...
        </span>
      </div>
    );
  case 'output-available':
    // Live Clock component that updates every second
    const LiveClock = memo(() => {
      const [time, setTime] = useState(() => new Date());
      const timerRef = useRef<NodeJS.Timeout | null>(null);

      useEffect(() => {
        // Sync with the nearest second
        const now = new Date();
        const delay = 1000 - now.getMilliseconds();

        // Initial sync
        const timeout = setTimeout(() => {
          setTime(new Date());

          // Then start the interval
          timerRef.current = setInterval(() => {
            setTime(new Date());
          }, 1000);
        }, delay);

        return () => {
          clearTimeout(timeout);
          if (timerRef.current) {
            clearInterval(timerRef.current);
          }
        };
      }, []);

      // Format the time according to the specified timezone
      const timezone = part.output.timezone || new Intl.DateTimeFormat().resolvedOptions().timeZone;
      const formatter = new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: true,
        timeZone: timezone,
      });

      const formattedParts = formatter.formatToParts(time);
      const timeParts = {
        hour: formattedParts.find((part) => part.type === 'hour')?.value || '12',
        minute: formattedParts.find((part) => part.type === 'minute')?.value || '00',
        second: formattedParts.find((part) => part.type === 'second')?.value || '00',
        dayPeriod: formattedParts.find((part) => part.type === 'dayPeriod')?.value || 'AM',
      };

      return (
        <div className="mt-3">
          <div className="flex items-baseline">
            <div className="text-4xl sm:text-5xl md:text-6xl font-light tracking-tighter tabular-nums text-neutral-900 dark:text-white">
              {timeParts.hour.padStart(2, '0')}
            </div>
            <div className="mx-1 sm:mx-2 text-4xl sm:text-5xl md:text-6xl font-light text-neutral-400 dark:text-neutral-500">
              :
            </div>
            <div className="text-4xl sm:text-5xl md:text-6xl font-light tracking-tighter tabular-nums text-neutral-900 dark:text-white">
              {timeParts.minute.padStart(2, '0')}
            </div>
            <div className="mx-1 sm:mx-2 text-4xl sm:text-5xl md:text-6xl font-light text-neutral-400 dark:text-neutral-500">
              :
            </div>
            <div className="text-4xl sm:text-5xl md:text-6xl font-light tracking-tighter tabular-nums text-neutral-900 dark:text-white">
              {timeParts.second.padStart(2, '0')}
            </div>
            <div className="ml-2 sm:ml-4 text-xl sm:text-2xl font-light self-center text-neutral-400 dark:text-neutral-500">
              {timeParts.dayPeriod}
            </div>
          </div>
        </div>
      );
    });

    LiveClock.displayName = 'LiveClock';

    return (
      <div key={`${messageIndex}-${partIndex}-tool`} className="w-full my-6">
        <div className="bg-white dark:bg-neutral-950 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800">
          <div className="p-4 sm:p-6">
            <div className="flex flex-col gap-4 sm:gap-6">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <h3 className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tracking-wider uppercase">
                    Current Time
                  </h3>
                  <div className="bg-neutral-100 dark:bg-neutral-800 rounded px-2 py-1 text-xs text-neutral-600 dark:text-neutral-300 font-medium flex items-center gap-1.5">
                    <PhosphorClockIcon weight="regular" className="h-3 w-3 text-blue-500" />
                    {part.output.timezone || new Intl.DateTimeFormat().resolvedOptions().timeZone}
                  </div>
                </div>
                <LiveClock />
                <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-2">
                  {part.output.formatted?.date}
                </p>
              </div>

              {/* Compact Technical Details */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                {part.output.formatted?.iso_local && (
                  <div className="bg-neutral-50 dark:bg-neutral-900 rounded p-3">
                    <div className="text-neutral-500 dark:text-neutral-400 mb-1">Local</div>
                    <div className="font-mono text-neutral-700 dark:text-neutral-300 text-[11px]">
                      {part.output.formatted.iso_local}
                    </div>
                  </div>
                )}

                {part.output.timestamp && (
                  <div className="bg-neutral-50 dark:bg-neutral-900 rounded p-3">
                    <div className="text-neutral-500 dark:text-neutral-400 mb-1">Timestamp</div>
                    <div className="font-mono text-neutral-700 dark:text-neutral-300 text-[11px]">
                      {part.output.timestamp}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
}
  return null;
}
