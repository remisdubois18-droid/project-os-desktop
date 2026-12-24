/**
 * Alertes non bloquantes (doublon possible, contradiction possible) : texte explicite, jamais la seule couleur.
 * Elles reposent sur la ressemblance des intitulés : elles ne prouvent rien et ne remplacent pas l'examen humain.
 */
import type { ProposalAlert } from '../../../core/contracts/api/meetings';
import type { ProjectContext } from '../types';

/** `openItem` absent (conversation avec l'assistant IA) : l'élément est nommé, sans bouton pour l'ouvrir. */
export function AlertList({ alerts, ctx }: { alerts: ProposalAlert[]; ctx: Pick<ProjectContext, 'items'> & Partial<Pick<ProjectContext, 'openItem'>> }) {
  if (alerts.length === 0) return null;
  const known = new Set(ctx.items.map((i) => i.id));
  return (
    <div className="meetings-alerts" role="status">
      <strong>À vérifier avant de valider</strong>
      <span className="small"> — alertes non bloquantes, fondées sur la ressemblance des intitulés (aucun conflit n’est établi) :</span>
      <ul>
        {alerts.map((a) => (
          <li key={`${a.kind}-${a.targetId}`} data-alert={a.kind}>
            {a.message}
            {a.targetRef && ctx.openItem && known.has(a.targetId) && (
              <>
                {' '}
                <button type="button" className="link-button" onClick={() => ctx.openItem?.(a.targetId)}>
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
