// Standalone build: no telemetry. Kept as a no-op so the UI components compile unchanged.
export function trackEvent(_event: string, _payload: Record<string, unknown> = {}): void { /* no-op */ }
