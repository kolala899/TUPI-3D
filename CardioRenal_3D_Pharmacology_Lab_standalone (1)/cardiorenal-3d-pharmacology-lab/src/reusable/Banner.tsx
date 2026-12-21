import React from 'react';
import { Info, AlertTriangle, CheckCircle, X } from 'lucide-react';
import { THEME } from './theme';

export type BannerVariant = 'info' | 'warning' | 'success';

export interface BannerProps {
  children: React.ReactNode;
  variant?: BannerVariant;
  /** Called when the user dismisses the banner. If omitted the ✕ is hidden. */
  onDismiss?: () => void;
}

const VARIANT_STYLES: Record<
  BannerVariant,
  { bg: string; border: string; icon: React.ReactElement; iconColor: string }
> = {
  info: {
    bg: '#eff6ff',
    border: '#bfdbfe',
    iconColor: '#2563eb',
    icon: <Info size={15} />,
  },
  warning: {
    bg: '#fffbeb',
    border: '#fde68a',
    iconColor: THEME.warning,
    icon: <AlertTriangle size={15} />,
  },
  success: {
    bg: '#f0fdf4',
    border: '#bbf7d0',
    iconColor: THEME.success,
    icon: <CheckCircle size={15} />,
  },
};

/**
 * Inline informational/advisory notice. Use for disclaimers, guidance, and
 * status messages that are NOT errors and do NOT need a "Send to chat" action.
 *
 * For actual run errors use ErrorBanner instead — it has a "Send to chat" button.
 * Never use ErrorBanner for static disclaimers or clinical/legal notices.
 *
 * @example
 * <Banner variant="warning">
 *   Clinical decision-support only. Outputs are estimates; verify every
 *   recommendation before acting.
 * </Banner>
 *
 * @example
 * <Banner variant="info" onDismiss={() => setShowTip(false)}>
 *   Tip: upload a CSV with columns: patient_id, dose_gy, region
 * </Banner>
 */
export function Banner({
  children,
  variant = 'info',
  onDismiss,
}: BannerProps): React.ReactElement {
  const s = VARIANT_STYLES[variant];
  return (
    <div
      role="note"
      style={{
        display: 'flex',
        gap: 10,
        padding: '10px 14px',
        background: s.bg,
        border: `1px solid ${s.border}`,
        borderRadius: 8,
        alignItems: 'flex-start',
      }}
    >
      <span
        style={{
          color: s.iconColor,
          flexShrink: 0,
          marginTop: 1,
          display: 'inline-flex',
        }}
      >
        {s.icon}
      </span>
      <div
        style={{
          flex: 1,
          fontSize: 13,
          color: THEME.text,
          lineHeight: 1.5,
        }}
      >
        {children}
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          title="Dismiss"
          style={{
            flexShrink: 0,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 2,
            color: THEME.muted,
            display: 'flex',
          }}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
