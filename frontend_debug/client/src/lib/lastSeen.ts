export const GATEWAY_ONLINE_TIMEOUT_SECONDS = 3600;

export function parseLastSeen(lastSeen?: string | null): Date | null {
  if (!lastSeen) return null;
  const d = new Date(lastSeen);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getSecondsSinceLastSeen(
  lastSeenDate: Date | null,
  now: Date = new Date()
): number {
  if (!lastSeenDate) return Infinity;
  return (now.getTime() - lastSeenDate.getTime()) / 1000;
}

export function isGatewayOnlineFromLastSeen(
  lastSeen?: string | null,
  now: Date = new Date()
): boolean {
  const d = parseLastSeen(lastSeen);
  const seconds = getSecondsSinceLastSeen(d, now);
  return seconds <= GATEWAY_ONLINE_TIMEOUT_SECONDS;
}

export function formatLastSeenText(
  lastSeen?: string | null,
  now: Date = new Date()
): string {
  const d = parseLastSeen(lastSeen);
  if (!d) return "Never";

  const seconds = getSecondsSinceLastSeen(d, now);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  return d.toLocaleString();
}
