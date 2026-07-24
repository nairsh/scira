// /components/message-parts/tool-weather.tsx
import React from 'react';
import { Cloud } from 'lucide-react';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import WeatherChart from '@/components/weather-chart';

export function renderWeatherTool(
  part: any,
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
    return (
      <Card
        key={`${messageIndex}-${partIndex}-tool`}
        className="my-2 py-0 shadow-none bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 gap-0"
      >
        <CardHeader className="py-2 px-3 sm:px-4">
          <div className="flex justify-between items-start">
            <div className="flex-1 min-w-0">
              <div className="h-5 w-32 bg-neutral-200 dark:bg-neutral-800 rounded-md animate-pulse" />
              <div className="flex items-center mt-1 gap-2">
                <div className="h-4 w-20 bg-neutral-200 dark:bg-neutral-800 rounded-full animate-pulse" />
                <div className="h-4 w-24 bg-neutral-200 dark:bg-neutral-800 rounded-full animate-pulse" />
              </div>
            </div>
            <div className="flex items-center ml-4">
              <div className="text-right">
                <div className="h-8 w-16 bg-neutral-200 dark:bg-neutral-800 rounded-md animate-pulse" />
                <div className="h-4 w-24 bg-neutral-200 dark:bg-neutral-800 rounded-md mt-1 animate-pulse" />
              </div>
              <div className="h-12 w-12 flex items-center justify-center ml-2">
                <Cloud className="h-8 w-8 text-neutral-300 dark:text-neutral-700 animate-pulse" />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-3">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-7 w-28 bg-neutral-200 dark:bg-neutral-800 rounded-full animate-pulse"
              />
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="px-3 sm:px-4">
            <div className="h-8 w-full bg-neutral-200 dark:bg-neutral-800 rounded-lg animate-pulse mb-4" />
            <div className="h-[180px] w-full bg-neutral-200 dark:bg-neutral-800 rounded-lg animate-pulse" />
            <div className="flex justify-between mt-4 pb-4 overflow-x-auto no-scrollbar">
              {[...Array(5)].map((_, i) => (
                <div
                  key={i}
                  className="flex flex-col items-center min-w-[60px] sm:min-w-[70px] p-1.5 sm:p-2 mx-0.5"
                >
                  <div className="h-4 w-12 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse mb-2" />
                  <div className="h-8 w-8 rounded-full bg-neutral-200 dark:bg-neutral-800 animate-pulse mb-2" />
                  <div className="h-3 w-8 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </CardContent>
        <CardFooter className="border-t border-neutral-200 dark:border-neutral-800 py-0! px-4 m-0!">
          <div className="w-full flex justify-end items-center py-1">
            <div className="h-3 w-32 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse" />
          </div>
        </CardFooter>
      </Card>
    );
  case 'output-available':
    return <WeatherChart result={part.output} key={`${messageIndex}-${partIndex}-tool`} />;
}
  return null;
}
