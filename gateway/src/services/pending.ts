interface PendingRequest {
  text: string;
  timestamp: number;
}

const TTL_MS = 15 * 60 * 1000;
const pending = new Map<string, PendingRequest>();

export function setPending(slackUserId: string, text: string): void {
  pending.set(slackUserId, { text, timestamp: Date.now() });
}

export function consumePending(slackUserId: string): string | null {
  const entry = pending.get(slackUserId);
  if (!entry) return null;

  pending.delete(slackUserId);

  if (Date.now() - entry.timestamp > TTL_MS) return null;

  return entry.text;
}
