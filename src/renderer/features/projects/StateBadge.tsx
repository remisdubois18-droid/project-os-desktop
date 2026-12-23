import type { WorkflowDef } from '../../../core/contracts/method';
import { findState } from '../../../core/domain/method-model';
import { Sign } from '../../components/icons';

const TONE = { todo: 'neutral', active: 'info', done: 'success', cancelled: 'muted' } as const;

export function StateBadge({ workflow, state }: { workflow: WorkflowDef | undefined; state: string | null }) {
  const s = findState(workflow, state);
  if (!s) return <span className="badge">{state ?? '—'}</span>;
  return (
    // Un état qui bloque se lit partout pareil : rouge, avec une main (Frise). Pour les autres,
    // la couleur de la méthode marque la bordure et une pastille, jamais le texte : le texte garde la couleur du thème, lisible
    // en clair comme en sombre quelle que soit la couleur choisie dans le Studio (D-380, constat ACC-N02).
    <span className={`badge badge-${s.blocked ? 'danger' : TONE[s.category]}`} style={s.color && !s.blocked ? { borderColor: s.color } : undefined} data-state={s.key}>
      {s.blocked ? <Sign kind="blocked" /> : s.color && <span className="badge-dot" style={{ background: s.color }} aria-hidden="true" />}
      {s.label}
    </span>
  );
}
