import type { WorkflowDef } from '../../../core/contracts/method';
import { findState } from '../../../core/domain/method-model';

const TONE = { todo: 'neutral', active: 'info', done: 'success', cancelled: 'muted' } as const;

/**
 * Teinte de la pastille : celle de la catégorie, sauf un état marqué « bloqué » (`blocked`), qui prend la teinte d'alerte (orange),
 * comme l'encart « Blocages » du tableau de bord — une action bloquée ne doit pas ressembler à une action qui avance (VIS-05, audit
 * du 18/12/2026).
 */
export function stateTone(s: { category: keyof typeof TONE; blocked?: boolean }): string {
  return s.blocked ? 'warning' : TONE[s.category];
}

export function StateBadge({ workflow, state }: { workflow: WorkflowDef | undefined; state: string | null }) {
  const s = findState(workflow, state);
  if (!s) return <span className="badge">{state ?? '—'}</span>;
  return (
    // La couleur de la méthode marque la bordure et une pastille, jamais le texte : le texte garde la couleur du thème, lisible
    // en clair comme en sombre quelle que soit la couleur choisie dans le Studio (D-380, constat ACC-N02).
    <span className={`badge badge-${stateTone(s)}`} style={s.color ? { borderColor: s.color } : undefined} data-state={s.key}>
      {s.color && <span className="badge-dot" style={{ background: s.color }} aria-hidden="true" />}
      {s.label}
    </span>
  );
}
