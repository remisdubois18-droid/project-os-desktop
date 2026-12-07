/**
 * Section « Exécutions en échec » de l'onglet Recette (mandat D-288, tranche X-Q ; CH-TR, S23) : chaque exécution dont l'état
 * vaut « en échec » pour la méthode, son cas de test, sa campagne, les réserves déjà reliées (lien `relates`), et le geste
 * « Ouvrir une réserve » (geste commun `components/linked-create.tsx`) : la réserve naît à l'état initial de ses statuts, reliée à
 * l'exécution et, si la méthode le déclare, à sa campagne. La rendre « Bloquante » ou la lever reste un geste de la personne dans
 * la fiche (aucune transition lancée ici).
 *
 * Droits : `links.create` et `links.delete` lus sans trace (`readChainRights`, `decisionFor`) seulement s'il existe une exécution
 * en échec visible et si le projet se modifie ; sans liens lus, la phrase, sans liste ni geste. Copie partielle : seules les
 * réserves lues sont listées, et la page le dit.
 */
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { FailedExecution } from '../../../core/quality/chains';
import { reserveDraft } from '../../../core/quality/chains';
import type { QualityConfig } from '../../../core/quality/config';
import { LinkedCreate, type LinkedCall } from '../../components/linked-create';
import { decisionFor, type Permission } from '../../components/permissions';
import { plural } from '../../components/text';
import type { ProjectContext } from '../types';

export const FAILED_TITLE = 'Exécutions en échec';
export const FAILED_NO_LINKS = 'Votre compte ne peut pas lire les liens de ce projet : les réserves reliées à chaque exécution ne sont pas affichées.';
export const FAILED_HINT =
  'Exécutions dont l’état vaut « en échec » pour la méthode. « Ouvrir une réserve » crée une réserve à l’état initial de ses statuts, reliée à l’exécution ; la rendre bloquante ou la lever se fait dans sa fiche.';
export const NO_CAMPAIGN_FIELD =
  'La méthode ne relie pas une réserve à sa campagne (champ non déclaré) : la réserve ouverte ici est reliée à l’exécution seulement. Elle compte pour le procès-verbal de la campagne si elle est bloquante, mais n’apparaît pas dans ses listes.';
export const PARTIAL_RESERVES = 'Seules les réserves visibles dans votre périmètre sont listées.';

/** Droits de lier et de délier, lus sans trace pour le projet (aucun appel « pour voir »). */
export async function readChainRights(projectId: string): Promise<{ link: Permission; unlink: Permission }> {
  const [link, unlink] = await Promise.all([decisionFor('links.create', projectId), decisionFor('links.delete', projectId)]);
  return { link: link.permission, unlink: unlink.permission };
}

const STATUS_TEXT = { open: 'ouverte', blocked: 'bloquante', lifted: 'levée', cancelled: 'annulée' } as const;

function Named({ ctx, item, id }: { ctx: Pick<ProjectContext, 'openItem'>; item: Pick<Item, 'ref' | 'title'> | undefined; id: string | null }) {
  if (!id) return <span className="muted">—</span>;
  if (!item) return <span className="muted">élément non visible</span>;
  return (
    <button type="button" className="link-button" onClick={() => ctx.openItem(id)}>
      {item.ref} {item.title}
    </button>
  );
}

export function FailedExecutions(p: {
  ctx: Pick<ProjectContext, 'openItem' | 'project' | 'items'>;
  def: MethodDefinition;
  config: QualityConfig;
  failed: FailedExecution[];
  /** `null` : liens en cours de lecture. */
  linksRead: boolean | null;
  canCreate: boolean;
  canUndo: boolean;
  call: LinkedCall;
  /** Copie partielle : phrase de l'onglet (`PARTIAL_TEXT`), dite ici aussi ; `null` sinon. */
  partial: string | null;
}) {
  const { ctx, def, config, failed } = p;
  if (failed.length === 0 || !config.executions) return null;
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  const offer = p.canCreate && p.linksRead === true && !!config.reserves;
  return (
    <section className="quality-block" aria-labelledby="quality-failed-title" data-quality="echecs">
      <h2 id="quality-failed-title">{FAILED_TITLE}</h2>
      {p.partial && (
        <p className="banner banner-info">
          {p.partial} {PARTIAL_RESERVES}
        </p>
      )}
      <p className="small muted">
        {plural(failed.length, 'exécution en échec', 'exécutions en échec')}. {FAILED_HINT}
      </p>
      {config.reserves && !config.reserves.campaignField && <p className="small muted">{NO_CAMPAIGN_FIELD}</p>}
      {p.linksRead === false && <p className="small muted">{FAILED_NO_LINKS}</p>}
      <div className="table-wrap">
        <table className="table quality-table">
          <caption className="sr-only">{FAILED_TITLE}</caption>
          <thead>
            <tr>
              <th scope="col">Exécution</th>
              <th scope="col">Cas de test</th>
              <th scope="col">Campagne</th>
              {p.linksRead === true && <th scope="col">Réserves reliées</th>}
              {offer && <th scope="col">Réserve</th>}
            </tr>
          </thead>
          <tbody>
            {failed.map((f) => {
              const execution = byId.get(f.id);
              return (
                <tr key={f.id} data-failed={f.ref}>
                  <th scope="row">
                    <Named ctx={ctx} item={execution} id={f.id} />
                  </th>
                  <td>
                    <Named ctx={ctx} item={f.testId ? byId.get(f.testId) : undefined} id={f.testId} />
                  </td>
                  <td>
                    <Named ctx={ctx} item={f.campaignId ? byId.get(f.campaignId) : undefined} id={f.campaignId} />
                  </td>
                  {p.linksRead === true && (
                    <td>
                      {f.reserves.length === 0 ? (
                        <span className="muted">aucune</span>
                      ) : (
                        <ul className="quality-refs">
                          {f.reserves.map((r) => (
                            <li key={r.id}>
                              <Named ctx={ctx} item={r} id={r.id} /> <span className="small muted">({STATUS_TEXT[r.status]})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  )}
                  {offer && (
                    <td>
                      {execution && (
                        <LinkedCreate
                          label="Ouvrir une réserve"
                          ariaLabel={`Ouvrir une réserve pour ${f.ref}`}
                          sourceRef={f.ref}
                          canUndo={p.canUndo}
                          call={p.call}
                          onOpen={ctx.openItem}
                          input={() => {
                            const draft = reserveDraft(def, config, execution, ctx.items);
                            return draft ? { projectId: ctx.project.id, sourceId: f.id, draft: { typeKey: draft.typeKey, title: draft.title, fields: draft.fields } } : null;
                          }}
                        />
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
