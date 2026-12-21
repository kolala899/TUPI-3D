import { useCallback, useEffect, useRef, useState } from "react";
// Standalone replacement for the Co-scientist server-backed state hook.
// Parameters persist in the browser's localStorage, so a student's case,
// prescription and progress survive reloads on the same device.
export type Phase = "pending" | "running" | "complete" | "error";
export interface FileRef { path: string; name: string; url?: string; size?: number }
export type FileSlotMap = Record<string, FileRef>;

const KEY = "crl.state.v1";
const listeners = new Set<() => void>();
export const outputStore: { files: FileSlotMap } = { files: {} };
export const notifyOutputs = () => listeners.forEach((l) => l());

export function useAppState<P extends Record<string, unknown>>({ defaults }: { defaults: P }) {
  const [params, setP] = useState<P>(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) return { ...defaults, ...JSON.parse(raw) }; } catch { /* ignore */ }
    return defaults;
  });
  const [outputFiles, setOut] = useState<FileSlotMap>(outputStore.files);
  const timer = useRef<number | null>(null);
  const latest = useRef(params); latest.current = params;

  const flush = useCallback(() => {
    try { localStorage.setItem(KEY, JSON.stringify(latest.current)); } catch { /* quota or private mode */ }
  }, []);
  const setParams = useCallback((patch: Partial<P>) => {
    setP((prev) => ({ ...prev, ...patch }));
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 300);
  }, [flush]);

  useEffect(() => {
    const l = () => setOut({ ...outputStore.files });
    listeners.add(l);
    window.addEventListener("beforeunload", flush);
    return () => { listeners.delete(l); window.removeEventListener("beforeunload", flush); flush(); };
  }, [flush]);

  return { loading: false, params, setParams, flush, inputs: {} as FileSlotMap, outputFiles, phase: "complete" as Phase, elapsedSeconds: 0 };
}
