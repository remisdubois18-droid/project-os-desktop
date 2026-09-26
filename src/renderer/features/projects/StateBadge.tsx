import type { WorkflowDef } from '../../../core/contracts/method';
import { findState } from '../../../core/domain/method-model';

const TONE = { todo: 'neutral', active: 'info', done: 'success', cancelled: 'muted' } as const;

export function StateBadge({ workflow, state }: { workflow: WorkflowDef | undefined; state: string | null }) {
  const s = findState(workflow, state);
  if (!s) return <span className="badge">{state ?? '—'}</span>;
  return (
    <span className={`badge badge-${TONE[s.category]}`} style={s.color ? { borderColor: s.color, color: s.color } : undefined} data-state={s.key}>
      {s.label}
    </span>
  );
}
