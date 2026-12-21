import { useCallback, useRef, useState } from 'react';
import { trackEvent } from './analytics';

// Run wrapper for PURE-FRONTEND mini-apps — those that compute in the browser
// and never touch the kernel (so they don't use useKernelAction). Wrap the
// app's primary action so the run lifecycle is emitted deterministically,
// exactly like the kernel path:
//
//   const compute = useRun(async () => { ...client-side work... });
//   <RunButton onClick={compute} phase={compute.running ? 'running' : 'idle'} ... />
//
// Emits tool.run_started on invoke and tool.run_complete { ok } on
// resolve/throw. A thrown error yields ok:false with kind = error.name (never
// the message). Kernel-backed apps should use useKernelAction instead.

export interface UseRunResult {
  (): Promise<{ ok: boolean }>;
  /** True while the wrapped action is in flight. */
  running: boolean;
}

function newRunId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return 'run-' + Date.now().toString(36);
  }
}

export function useRun(
  action: () => void | Promise<void>,
): UseRunResult {
  const [running, setRunning] = useState(false);
  const actionRef = useRef(action);
  actionRef.current = action;

  const run = useCallback(async (): Promise<{ ok: boolean }> => {
    const runId = newRunId();
    const startedAt = Date.now();
    setRunning(true);
    trackEvent('tool.run_started', { run_id: runId });
    try {
      await actionRef.current();
      trackEvent('tool.run_complete', {
        ok: true,
        run_id: runId,
        duration_ms: Date.now() - startedAt,
      });
      return { ok: true };
    } catch (err) {
      trackEvent('tool.run_complete', {
        ok: false,
        run_id: runId,
        duration_ms: Date.now() - startedAt,
        kind: err instanceof Error ? err.name : 'Error',
      });
      throw err;
    } finally {
      setRunning(false);
    }
  }, []) as UseRunResult;

  run.running = running;
  return run;
}
