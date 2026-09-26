/** Alertes non bloquantes (doublons, contradictions) : texte explicite, jamais la seule couleur. */
import type { ProposalAlert } from '../../../core/contracts/api/meetings';
import type { ProjectContext } from '../types';
import { ALERT_LABELS } from './common';

export function AlertList({ alerts, ctx }: { alerts: ProposalAlert[]; ctx: ProjectContext }) {
  if (alerts.length === 0) return null;
  const known = new Set(ctx.items.map((i) => i.id));
  return (
    <div className="meetings-alerts" role="status">
      <strong>À vérifier avant de valider (alertes non bloquantes) :</strong>
      <ul>
        {alerts.map((a) => (
          <li key={`${a.kind}-${a.targetId}`} data-alert={a.kind}>
            <span className="meetings-alert-kind">{ALERT_LABELS[a.kind]} :</span> {a.message}
            {a.targetRef && known.has(a.targetId) && (
              <>
                {' '}
                <button type="button" className="link-button" onClick={() => ctx.openItem(a.targetId)}>
                  Voir {a.targetRef}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
