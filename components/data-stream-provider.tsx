'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { DataUIPart } from 'ai';
import type { CustomUIDataTypes } from '@/lib/types';

type PendingElicitation = CustomUIDataTypes['mcp_elicitation'];

interface DataStreamActions {
  handleDataPart: (part: DataUIPart<CustomUIDataTypes>) => void;
  resetDataStream: () => void;
}

const DataStreamActionsContext = createContext<DataStreamActions | null>(null);
const PendingElicitationsContext = createContext<PendingElicitation[]>([]);
const AppendedMessageContext = createContext<string | null>(null);

export function DataStreamProvider({ children }: { children: React.ReactNode }) {
  const [pendingElicitations, setPendingElicitations] = useState<PendingElicitation[]>([]);
  const [appendedMessage, setAppendedMessage] = useState<string | null>(null);

  const handleDataPart = useCallback((part: DataUIPart<CustomUIDataTypes>) => {
    if (part.type === 'data-appendMessage') {
      setAppendedMessage(part.data);
      return;
    }

    if (part.type === 'data-mcp_elicitation') {
      const elicitation = part.data;
      if (!elicitation?.elicitationId) return;
      setPendingElicitations((current) =>
        current.some((item) => item.elicitationId === elicitation.elicitationId) ? current : [...current, elicitation],
      );
      return;
    }

    if (part.type === 'data-mcp_elicitation_done') {
      const doneId = part.data?.elicitationId;
      if (!doneId) return;
      setPendingElicitations((current) => current.filter((item) => item.elicitationId !== doneId));
    }
  }, []);

  const resetDataStream = useCallback(() => {
    setPendingElicitations((current) => (current.length > 0 ? [] : current));
    setAppendedMessage(null);
  }, []);

  const actions = useMemo(() => ({ handleDataPart, resetDataStream }), [handleDataPart, resetDataStream]);

  return (
    <DataStreamActionsContext.Provider value={actions}>
      <PendingElicitationsContext.Provider value={pendingElicitations}>
        <AppendedMessageContext.Provider value={appendedMessage}>{children}</AppendedMessageContext.Provider>
      </PendingElicitationsContext.Provider>
    </DataStreamActionsContext.Provider>
  );
}

export function useDataStreamActions() {
  const context = useContext(DataStreamActionsContext);
  if (!context) {
    throw new Error('useDataStreamActions must be used within a DataStreamProvider');
  }
  return context;
}

export function usePendingElicitations() {
  return useContext(PendingElicitationsContext);
}

export function useAppendedMessage() {
  return useContext(AppendedMessageContext);
}
