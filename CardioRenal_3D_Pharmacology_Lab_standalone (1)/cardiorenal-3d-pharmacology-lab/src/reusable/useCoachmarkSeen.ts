import { useCallback, useState } from "react";
// Standalone build: the "tour already seen" flag lives in localStorage.
const KEY = "crl.coachmark.dismissed";
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export function useCoachmarkSeen(): [boolean, () => void] {
  const [dismissed, setDismissed] = useState<boolean>(read);
  const markDismissed = useCallback(() => {
    setDismissed(true);
    try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ }
  }, []);
  return [dismissed, markDismissed];
}
