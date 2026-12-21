import React from "react";
import { LoaderIcon, PlayIcon } from "lucide-react";
import type { Phase } from "./useAppState";
import { normalizeElapsedSeconds } from "./elapsedTime";

// Standard "Run" button for a kernel-backed mini-app. Takes the run phase
// + elapsed time as explicit props so it composes with whatever state
// owner the app uses (typically useAppState).
//
// IMPORTANT: this button renders its own leading icon (a play triangle when
// idle, a spinner while running). `children` is the label TEXT only — do NOT
// add a play/run icon of your own, or the button shows two icons.
//
//   <RunButton
//     onClick={action.run}
//     phase={state.phase}
//     elapsedSeconds={state.elapsedSeconds}
//     disabled={!state.inputs.input_csv}
//   >Run analysis</RunButton>
//
// Extra DOM attributes are forwarded onto the underlying <button>, so a
// coachmark step can target it directly:
//
//   <RunButton data-coachmark-step="run-button" ...>Run</RunButton>
//
// (Previously such attributes were silently dropped — the button took only a
// fixed prop set — so a coachmark pointed at it highlighted nothing.)

interface RunButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  onClick: () => void;
  phase: Phase;
  elapsedSeconds: number;
  /** Additional disabled condition beyond "currently running". */
  disabled?: boolean;
  /** Button label when idle. Defaults to "Run". */
  children?: React.ReactNode;
  /**
   * The notebook action this button triggers — the same actionId passed to
   * useKernelAction, omitted for the primary action cell. Stamped on the DOM
   * as data-run-action so the build-time verification driver can locate and
   * click the primary Run button. A wrong value makes verification click the
   * wrong button and fail loudly — it never affects user-facing behavior.
   */
  actionId?: string;
}

export function RunButton({
  onClick,
  phase,
  elapsedSeconds,
  disabled = false,
  children = "Run",
  actionId,
  ...rest
}: RunButtonProps): React.ReactElement {
  const isRunning = phase === "running";
  const isDisabled = isRunning || disabled;
  const displayedElapsedSeconds = normalizeElapsedSeconds(elapsedSeconds);
  return (
    <button
      // Forwarded caller attributes (e.g. data-coachmark-step, id, style) go
      // FIRST so the managed attributes below always win — the verification
      // driver's data-run-action / data-run-busy contract must not be
      // overridable by a stray caller prop.
      {...rest}
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      data-run-action={actionId ?? "primary"}
      // Machine-readable busy contract for the build-time verification driver:
      // reflects ONLY "a run is in flight" (never the disabled prop — a button
      // disabled because there's nothing new to run is a normal post-run
      // state). After a run completes, the driver asserts this flips back to
      // "false"; stuck at "true" means the frontend never observed the
      // kernel's completion events. aria-busy mirrors it for assistive tech.
      data-run-busy={isRunning}
      aria-busy={isRunning}
      className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-medium transition-colors ${
        isDisabled
          ? "bg-gray-200 text-gray-400 cursor-not-allowed"
          : "bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800"
      }`}
    >
      {isRunning ? (
        <>
          <LoaderIcon className="w-4 h-4 animate-spin" />
          Running... ({displayedElapsedSeconds}s)
        </>
      ) : (
        <>
          <PlayIcon className="w-4 h-4" />
          {children}
        </>
      )}
    </button>
  );
}
