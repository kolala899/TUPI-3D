import React from 'react';
import { THEME } from './theme';

export interface CardProps {
  title: string;
  /** Icon from lucide-react, e.g. <Activity size={16} /> */
  icon?: React.ReactNode;
  /** Right-aligned content, e.g. an Export button */
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** Attach a coachmark tour step to this card */
  'data-coachmark-step'?: string;
}

/**
 * Titled inner section panel. Use to divide an app into labelled sections.
 * AppShell is the full-page outer wrapper; Card organises content within it.
 *
 * @example
 * <Card icon={<Activity size={16} />} title="Results" actions={<Button size="sm">Export</Button>}>
 *   <DataTable columns={cols} rows={rows} />
 * </Card>
 *
 * @example
 * <Card title="Reference thresholds" data-coachmark-step="thresholds">
 *   <NumberInput label="Male cutoff" value={params.maleT} onChange={v => setParams({ maleT: v })} />
 * </Card>
 */
export function Card({
  title,
  icon,
  actions,
  children,
  'data-coachmark-step': coachmarkStep,
}: CardProps): React.ReactElement {
  return (
    <div
      data-coachmark-step={coachmarkStep}
      style={{
        background: THEME.card,
        border: `1px solid ${THEME.border}`,
        borderRadius: 12,
        padding: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 15,
            fontWeight: 700,
            color: THEME.text,
            minWidth: 0,
          }}
        >
          {icon && (
            <span style={{ color: THEME.muted, flexShrink: 0, display: 'inline-flex' }}>
              {icon}
            </span>
          )}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </span>
        </div>
        {actions && (
          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            {actions}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
