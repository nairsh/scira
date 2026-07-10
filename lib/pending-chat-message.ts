/**
 * Hand-off for messages composed outside the chat interface (e.g. the project
 * page's embedded composer). The full message parts (text + already-uploaded
 * attachments) are stashed here, then consumed and sent by ChatInterface on
 * the next page it mounts on.
 */

const PENDING_MESSAGE_KEY = 'scira-pending-chat-message';
const PENDING_MESSAGE_MAX_AGE_MS = 30_000;

export interface PendingChatMessage {
  parts: Array<Record<string, unknown> & { type: string }>;
  createdAt: number;
}

export function setPendingChatMessage(parts: PendingChatMessage['parts']): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(PENDING_MESSAGE_KEY, JSON.stringify({ parts, createdAt: Date.now() }));
  } catch {
    // sessionStorage unavailable — the target page will just show an empty composer
  }
}

/** Read-and-clear; returns null when absent, malformed, or stale. */
export function consumePendingChatMessage(): PendingChatMessage | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(PENDING_MESSAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_MESSAGE_KEY);
    const parsed = JSON.parse(raw) as PendingChatMessage;
    if (!Array.isArray(parsed?.parts) || parsed.parts.length === 0) return null;
    if (Date.now() - (parsed.createdAt ?? 0) > PENDING_MESSAGE_MAX_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}
