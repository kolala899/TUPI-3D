import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { useCoachmarkSeen } from "./useCoachmarkSeen";

export type CoachmarkStep = {
  header: string;
  body: React.ReactNode;
  /** The value of the data-coachmark-step attribute on the target element. */
  dataCoachmarkStep: string;
};

// Padding (px) added around the highlighted element on all sides.
const HIGHLIGHT_PAD = 6;

const SCROLL_BEHAVIOR: ScrollIntoViewOptions = {
  behavior: "smooth",
  block: "center",
  inline: "center",
};

// Overlay scrim color — matches co-scientist modal scrim.
const SCRIM = "rgba(26, 26, 26, 0.55)";

type Rect = { top: number; left: number; width: number; height: number };

export type CoachmarkProps = {
  header: string;
  body: React.ReactNode;
  attachedToElement: HTMLElement | null;
  stepText: string;
  isLastStep: boolean;
  animated: boolean;
  /** Unique id for this coachmark, e.g. "upload-step-1". Stamped onto the
   *  card and buttons as data-coachmark-id so clicks can be attributed. */
  coachmarkId: string;
  onNext: () => void;
  onSkip: () => void;
};

export function Coachmark({
  header,
  body,
  attachedToElement,
  stepText,
  isLastStep,
  animated,
  coachmarkId,
  onNext,
  onSkip,
}: CoachmarkProps): React.ReactElement {
  const textBoxRef = useRef<HTMLDivElement | null>(null);

  // Derived layout state — only used to trigger re-renders on position change.
  const [elRect, setElRect] = useState<Rect | null>(null);
  const [cardTop, setCardTop] = useState(-200);
  const [cardLeft, setCardLeft] = useState(0);

  const reattach = useCallback(() => {
    const textBox = textBoxRef.current;
    if (!textBox) return;

    if (!attachedToElement?.isConnected) {
      setElRect(null);
      const tbRect = textBox.getBoundingClientRect();
      setCardLeft(Math.max(window.innerWidth / 2 - tbRect.width / 2, 8));
      setCardTop(Math.max(window.innerHeight / 2 - tbRect.height / 2, 8));
      return;
    }

    const r = attachedToElement.getBoundingClientRect();
    setElRect((prev) =>
      prev &&
      prev.top === r.top &&
      prev.left === r.left &&
      prev.width === r.width &&
      prev.height === r.height
        ? prev
        : { top: r.top, left: r.left, width: r.width, height: r.height },
    );

    const tbRect = textBox.getBoundingClientRect();
    const sw = window.innerWidth;
    const sh = window.innerHeight;

    // Horizontal center over element, clamped
    let left = r.left + r.width / 2 - tbRect.width / 2;
    left = Math.max(8, Math.min(left, sw - tbRect.width - 8));
    setCardLeft(left);

    const belowTop = r.bottom + HIGHLIGHT_PAD + 8;
    const aboveTop = r.top - HIGHLIGHT_PAD - tbRect.height - 8;
    const belowFits = belowTop + tbRect.height <= sh - 8;
    const aboveFits = aboveTop >= 8;

    if (belowFits) {
      setCardTop(belowTop);
    } else if (aboveFits) {
      setCardTop(aboveTop);
    } else {
      // Neither fits cleanly (e.g. full-page container) — clamp to viewport,
      // allowing the card to overlap the highlighted element.
      setCardTop(Math.max(8, Math.min(sh - tbRect.height - 8, belowTop)));
    }
  }, [attachedToElement]);

  useEffect(() => {
    attachedToElement?.scrollIntoView(SCROLL_BEHAVIOR);

    const mutObs = new MutationObserver(() => reattach());
    if (attachedToElement) {
      mutObs.observe(attachedToElement, {
        subtree: true,
        attributes: true,
        childList: true,
      });
    }
    const onLayout = () => reattach();
    window.addEventListener("resize", onLayout);
    window.addEventListener("scroll", onLayout, true);
    reattach();

    return () => {
      window.removeEventListener("resize", onLayout);
      window.removeEventListener("scroll", onLayout, true);
      mutObs.disconnect();
    };
  }, [reattach, attachedToElement]);

  const sw = window.innerWidth;
  const sh = window.innerHeight;
  const hp = HIGHLIGHT_PAD;

  // Highlighted region (element + padding), clamped to viewport.
  const hTop = elRect ? Math.max(0, elRect.top - hp) : 0;
  const hLeft = elRect ? Math.max(0, elRect.left - hp) : 0;
  const hRight = elRect ? Math.min(sw, elRect.left + elRect.width + hp) : sw;
  const hBottom = elRect ? Math.min(sh, elRect.top + elRect.height + hp) : sh;
  const hWidth = hRight - hLeft;
  const hHeight = hBottom - hTop;

  return (
    <>
      {/* ── Overlay: 4 strips around the highlighted element ── */}
      {/* All strips use pointer-events-auto so clicks can't reach the app behind them. */}
      <div
        className="fixed left-0 right-0 top-0 pointer-events-auto"
        style={{
          height: elRect ? hTop : sh,
          background: SCRIM,
          zIndex: 1000,
          transition: animated ? "height 300ms ease" : undefined,
        }}
      />
      {elRect && (
        <>
          <div
            className="fixed left-0 pointer-events-auto"
            style={{
              top: hTop,
              width: hLeft,
              height: hHeight,
              background: SCRIM,
              zIndex: 1000,
              transition: animated
                ? "top 300ms ease, width 300ms ease, height 300ms ease"
                : undefined,
            }}
          />
          <div
            className="fixed right-0 pointer-events-auto"
            style={{
              top: hTop,
              left: hRight,
              height: hHeight,
              background: SCRIM,
              zIndex: 1000,
              transition: animated
                ? "top 300ms ease, left 300ms ease, height 300ms ease"
                : undefined,
            }}
          />
          <div
            className="fixed left-0 right-0 pointer-events-auto"
            style={{
              top: hBottom,
              bottom: 0,
              background: SCRIM,
              zIndex: 1000,
              transition: animated ? "top 300ms ease" : undefined,
            }}
          />
        </>
      )}
      {!elRect && (
        <div
          className="fixed inset-0 pointer-events-auto"
          style={{ background: SCRIM, zIndex: 1000 }}
        />
      )}

      {/* ── Highlight ring around the target element ── */}
      {elRect && (
        <div
          className="fixed pointer-events-none rounded-lg"
          style={{
            top: hTop,
            left: hLeft,
            width: hWidth,
            height: hHeight,
            zIndex: 1001,
            outline: "2px solid #0645b1",
            outlineOffset: "0px",
            boxShadow: "0 0 0 4px rgba(6, 69, 177, 0.15)",
            transition: animated
              ? "top 300ms ease, left 300ms ease, width 300ms ease, height 300ms ease"
              : undefined,
          }}
        />
      )}

      {/* ── Card ── */}
      <div
        ref={textBoxRef}
        data-coachmark-id={coachmarkId}
        className="fixed bg-white rounded-xl pointer-events-auto"
        style={{
          zIndex: 1002,
          top: cardTop,
          left: cardLeft,
          width: 264,
          boxShadow: "0 4px 24px rgba(20, 20, 19, 0.14)",
          border: "1.5px solid #e2ddd8",
          transition: animated ? "top 300ms ease, left 300ms ease" : undefined,
        }}
      >
        <div className="px-4 pt-4 pb-3">
          {/* Blue top accent bar */}
          <div className="w-6 h-0.5 bg-blue-700 rounded-full mb-2.5" />
          <p
            className="text-sm font-semibold leading-snug mb-1.5"
            style={{ color: "#141413", fontFamily: "'DM Sans', sans-serif" }}
          >
            {header}
          </p>
          <div
            className="text-xs leading-relaxed"
            style={{ color: "#57534e", fontFamily: "'DM Sans', sans-serif" }}
          >
            {body}
          </div>
        </div>

        <div
          className="flex items-center justify-between px-4 pb-3.5 pt-0"
          style={{
            borderTop: "1px solid #f2f0ec",
            marginTop: 4,
            paddingTop: 10,
          }}
        >
          <span className="text-xs" style={{ color: "#a8a29e" }}>
            {stepText}
          </span>
          <div className="flex items-center gap-1">
            {/* Skip sits next to Next inside the card. Hidden on the last step,
                where it would duplicate Done — both call finish(). */}
            {!isLastStep && (
              <button
                type="button"
                onClick={onSkip}
                data-coachmark-id={coachmarkId}
                data-coachmark-action="skip"
                className="px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                style={{ color: "#78716c", background: "transparent" }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background =
                    "#f2f0ec";
                  (e.currentTarget as HTMLButtonElement).style.color =
                    "#57534e";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background =
                    "transparent";
                  (e.currentTarget as HTMLButtonElement).style.color =
                    "#78716c";
                }}
              >
                Skip tour
              </button>
            )}
            <button
              type="button"
              onClick={onNext}
              data-coachmark-id={coachmarkId}
              data-coachmark-action={isLastStep ? "done" : "next"}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-medium
                         transition-colors"
              style={{ background: "#141413" }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background =
                  "#333";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background =
                  "#141413";
              }}
            >
              {isLastStep ? (
                <>
                  Done <CheckIcon className="w-3 h-3" />
                </>
              ) : (
                <>
                  Next <ArrowRightIcon className="w-3 h-3" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

type CoachmarkTourProps = {
  /** Steps describing the tour. Aim for 3–5. */
  steps: CoachmarkStep[];
  /** Optional: called after the last step or skip. */
  onDone?: () => void;
};

/**
 * A multi-step coachmark tour that introduces a mini-app's UI.
 *
 * Shows once, ever — dismissed state is stored server-side on the mini-app
 * record and survives all reloads and rebuilds.
 *
 * Mount unconditionally in your App's JSX (NOT inside a conditional):
 *
 *   <CoachmarkTour steps={TOUR_STEPS} />
 *
 * Don't gate it on state or wrap it in `&&` — that causes React's
 * Rules-of-Hooks violation because this component manages its own hooks.
 */
export function CoachmarkTour({
  steps,
  onDone,
}: CoachmarkTourProps): React.ReactElement | null {
  // All hooks unconditionally at the top — no early returns above these.
  const [dismissed, markDismissed] = useCoachmarkSeen();
  const [stepIndex, setStepIndex] = useState(0);
  const [attachedEl, setAttachedEl] = useState<HTMLElement | null>(null);
  const [animated, setAnimated] = useState(false);
  // Dev/test override: force the tour to render even after it's been dismissed
  // server-side. Set via window.__coSciCoachmark.show() (see effect below).
  const [forceShow, setForceShow] = useState(false);

  // Whether the tour should be hidden. The server's persisted `dismissed` flag
  // wins unless a manual show() has been requested for testing.
  // __COACHMARK_SUPPRESS is set by automation shells (screenshot/verification
  // Chromium) so the tour never renders — and its overlay never intercepts
  // programmatic clicks — WITHOUT marking it seen: the user's one-time tour
  // is preserved for their real first open.
  const suppressed = window.__COACHMARK_SUPPRESS === true;
  const effectiveDismissed = suppressed || (dismissed && !forceShow);

  // Expose a dev/test trigger to re-open the tour from step 1 without having to
  // recreate the mini-app (the dismissed flag is otherwise sticky server-side).
  // In the mini-app iframe's devtools console: window.__coSciCoachmark.show()
  useEffect(() => {
    const w = window as Window & { __coSciCoachmark?: { show: () => void } };
    w.__coSciCoachmark = {
      show: () => {
        setStepIndex(0);
        setAnimated(false);
        setForceShow(true);
      },
    };
    return () => {
      delete w.__coSciCoachmark;
    };
  }, []);

  useEffect(() => {
    if (effectiveDismissed || stepIndex >= steps.length) return;
    const validStep = steps.filter(
      (s) => s.header?.toString().trim() && s.body?.toString().trim(),
    )[stepIndex];
    if (!validStep) return;
    const els = document.querySelectorAll("[data-coachmark-step]");
    const match = Array.from(els).find(
      (el) =>
        el.getAttribute("data-coachmark-step") === validStep.dataCoachmarkStep,
    );
    setAttachedEl(match instanceof HTMLElement ? match : null);
  }, [stepIndex, steps, effectiveDismissed]);

  // Announce tour presence to the parent's rating gate as EARLY as possible — on
  // mount, before the async dismissed check — so it reliably beats the parent's
  // no-signal fallback (which otherwise treats this as an old bundle and shows
  // the rating immediately). If the app has steps a tour may show, so send
  // `pending`; the already-dismissed case then follows up with `complete` from
  // useCoachmarkSeen, and a finished tour sends `complete` via markDismissed.
  // With no steps there's no tour, so send `complete` now.
  const emittedRef = useRef(false);
  useEffect(() => {
    if (emittedRef.current) return;
    const hasValidStep = steps.some(
      (s) => s.header?.toString().trim() && s.body?.toString().trim(),
    );
    emittedRef.current = true;
    window.parent.postMessage(
      {
        type: hasValidStep
          ? "mini-app-coachmark-pending"
          : "mini-app-coachmark-complete",
      },
      "*",
    );
  }, [steps]);

  // Derived values (no hooks) — safe to compute before the early return, and
  // needed by the keyboard-nav effect below (which must run before it too).
  // Filter out steps where the agent left header/body empty or as a placeholder.
  const validSteps = steps.filter(
    (s) => s.header?.toString().trim() && s.body?.toString().trim(),
  );
  const isLast = stepIndex >= validSteps.length - 1;

  const finish = useCallback(() => {
    setForceShow(false);
    markDismissed();
    onDone?.();
  }, [markDismissed, onDone]);

  const next = useCallback(() => {
    if (stepIndex >= validSteps.length - 1) {
      finish();
    } else {
      setAnimated(true);
      setStepIndex((i) => i + 1);
    }
  }, [stepIndex, validSteps.length, finish]);

  // Keyboard navigation: once the coachmark is on screen, Enter or a
  // forward arrow (→ / ↓) advances to the next step, and completes the tour on
  // the last step — matching the forward-only "Next"/"Done" button.
  useEffect(() => {
    if (effectiveDismissed || validSteps.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Don't hijack keys while the user is typing in a field — the coachmark
      // can highlight (and leave interactive) an input, and other mini-app
      // inputs may hold focus while the tour is up. Swallowing Enter/→ there
      // would break form submission and text entry.
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (
        e.key === "Enter" ||
        e.key === "ArrowRight" ||
        e.key === "ArrowDown"
      ) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [effectiveDismissed, validSteps.length, next]);

  // Early return AFTER all hooks — intentional and correct.
  if (effectiveDismissed || validSteps.length === 0) return null;

  const step = validSteps[Math.min(stepIndex, validSteps.length - 1)];
  const stepText =
    validSteps.length > 1 ? `${stepIndex + 1} / ${validSteps.length}` : "";
  // Per-step id, e.g. "step-1" — used to attribute clicks.
  const coachmarkId = `step-${stepIndex + 1}`;

  return (
    <Coachmark
      header={step.header}
      body={step.body}
      attachedToElement={attachedEl}
      stepText={stepText}
      isLastStep={isLast}
      animated={animated}
      coachmarkId={coachmarkId}
      onNext={next}
      onSkip={finish}
    />
  );
}
