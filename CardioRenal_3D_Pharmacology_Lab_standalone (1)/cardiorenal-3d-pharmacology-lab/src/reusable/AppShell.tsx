import React from "react";
import { AppHeader } from "./AppHeader";
import { CoachmarkTour } from "./Coachmarks";
import type { CoachmarkStep } from "./Coachmarks";

export interface AppShellProps {
  /** Icon element, e.g. <FlaskConical size={20} /> from lucide-react */
  icon: React.ReactNode;
  title: string;
  description?: string;
  /** Extra content aligned to the far right of the header (e.g. an export button) */
  actions?: React.ReactNode;
  /** Coachmark tour steps — same array as TOUR_STEPS in the scaffold */
  tourSteps: CoachmarkStep[];
  children: React.ReactNode;
}

/**
 * Standard app wrapper: AppHeader + padded container + CoachmarkTour.
 * Replaces the boilerplate outer div + header + tour mount that every app
 * needs. Use inside AppContent (after the loading guard).
 *
 * @example
 * function AppContent({ state }) {
 *   return (
 *     <AppShell
 *       icon={<FlaskConical size={20} />}
 *       title="Dose-Response Explorer"
 *       description="Fit IC50 curves from your assay data."
 *       tourSteps={TOUR_STEPS}
 *     >
 *       <FileSlotPicker … />
 *       <RunButton … />
 *     </AppShell>
 *   );
 * }
 */
export function AppShell({
  icon,
  title,
  description,
  actions,
  tourSteps,
  children,
}: AppShellProps) {
  return (
    <div style={{ minHeight: "100vh", background: "#f9f8f6", padding: "32px 24px" }}>
      <AppHeader icon={icon} title={title} description={description} actions={actions} />
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {children}
      </div>
      <CoachmarkTour steps={tourSteps} />
    </div>
  );
}
