// /components/message-parts/canvas-spec-renderer.tsx
import React from 'react';
import { useJsonRenderMessage } from '@json-render/react';
import { CanvasRendererView } from '@/components/canvas-renderer';
import type { ChatMessage } from '@/lib/types';

export function CanvasSpecRenderer({ parts, isStreaming }: { parts: ChatMessage['parts'][number][]; isStreaming: boolean }) {
  const { spec, hasSpec } = useJsonRenderMessage(parts);
  if (!hasSpec) return null;
  return (
    <div className="mt-4">
      <CanvasRendererView spec={spec} loading={isStreaming} />
    </div>
  );
}

