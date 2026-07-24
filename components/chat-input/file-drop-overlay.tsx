// /components/chat-input/file-drop-overlay.tsx
// Drag-and-drop overlay extracted from form-component.tsx

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload } from 'lucide-react';
import { MAX_FILES } from '@/components/chat-input/attachment-preview';

export interface FileDropOverlayProps {
  isDragging: boolean;
}

export function FileDropOverlay({ isDragging }: FileDropOverlayProps) {
  return (
    <AnimatePresence>
      {isDragging && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 backdrop-blur-md bg-background/90 rounded-lg border border-dashed border-border/60 flex items-center justify-center z-50 m-2 shadow-xl shadow-black/10 dark:shadow-black/25"
        >
          <div className="flex items-center gap-4 px-6 py-8">
            <div className="p-3 rounded-full bg-muted shadow-none!">
              <Upload className="h-6 w-6 text-muted-foreground" />
            </div>
            <div className="space-y-1 text-center">
              <p className="text-sm font-medium text-foreground">Drop images or PDFs here</p>
              <p className="text-xs text-muted-foreground">Max {MAX_FILES} files (5MB per file)</p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
