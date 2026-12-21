export function normalizeElapsedSeconds(seconds: number): number {
  return Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
}

export function elapsedSecondsSince(startedAt: number, now = Date.now()): number {
  return normalizeElapsedSeconds((now - startedAt) / 1000);
}
