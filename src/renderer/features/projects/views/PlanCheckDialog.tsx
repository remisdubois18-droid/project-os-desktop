/** Fenêtre « Vérifier le planning » (D-944) : ce qui le fragilise, par point, chaque tâche ouvrable d'un clic. Elle ne change rien. */
import type { Item } from '../../../../core/contracts/entities';
import { PLAN_CHECKS, type PlanFinding } from '../../../../core/domain/plan-check';
import { plural } from '../../../components/text';
import { Button, Modal } from '../../../components/ui';
import './plan-check.css';

export const PLAN_CHECK = 'Vérifier le planning';
export const PLAN_CHECK_OPEN = 'Vérifier le planning…';
export const PLAN_CHECK_NONE = 'Rien à signaler : les dates, les dépendances et l’avancement se tiennent.';
export const PLAN_CHECK_UNREAD = 'Les jours de travail ne sont pas lus : les marges, les durées et les dépendances ne sont pas vérifiées.';
const SCOPE = 'Tout le planning est vérifié, même ce que le filtre cache. Les tâches terminées ou annulées ne comptent pas.';

export function planCheckHeadline(findings: readonly PlanFinding[]): string {
  if (findings.length === 0) return PLAN_CHECK_NONE;
  const grave = findings.filter((f) => PLAN_CHECKS[f.key].grave).length;
  const rest = findings.length - grave;
  return `${[...(grave ? [plural(grave, 'point à corriger', 'points à corriger')] : []), ...(rest ? [plural(rest, 'point à regarder', 'points à regarder')] : [])].join(' et ')}.`;
}

export function PlanCheckDialog({ findings, unread, itemOf, onOpen, onClose }: { findings: readonly PlanFinding[]; unread: boolean; itemOf: (id: string) => Item | undefined; onOpen: (id: string) => void; onClose: () => void }) {
  return (
    <Modal
      title={PLAN_CHECK}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Fermer
        </Button>
      }
    >
      <p data-testid="plan-check-headline">
        <strong>{unread && findings.length === 0 ? PLAN_CHECK_UNREAD : planCheckHeadline(findings)}</strong>
      </p>
      {unread && findings.length > 0 && <p className="muted small">{PLAN_CHECK_UNREAD}</p>}
      <p className="muted small">{SCOPE}</p>
      {findings.map(({ key, lines }) => (
        <details key={key} className="plan-check" open={PLAN_CHECKS[key].grave} data-check={key}>
          <summary>
            {PLAN_CHECKS[key].title} <span className={`badge ${PLAN_CHECKS[key].grave ? 'badge-warning' : 'badge-neutral'}`}>{lines.length}</span>
          </summary>
          <p className="muted small">{PLAN_CHECKS[key].why}</p>
          <ul>
            {lines.map((l) => (
              <li key={`${l.id} ${l.detail}`}>
                <button type="button" className="link-button" onClick={() => onOpen(l.id)}>
                  <span className="ref">{itemOf(l.id)?.ref}</span> {itemOf(l.id)?.title}
                </button>
                {l.detail && <span className="muted small"> {l.detail}</span>}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </Modal>
  );
}
