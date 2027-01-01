/**
 * Section « Exécutions en échec » de l'onglet Recette (mandat D-288, tranche X-Q ; CH-TR, S23) : chaque exécution dont l'état
 * vaut « en échec » pour la méthode, son cas de test, sa campagne, les réserves déjà reliées (lien `relates`), et le geste
 * « Ouvrir une réserve » (geste commun `components/linked-create.tsx`) : la réserve naît à l'état initial de ses statuts, reliée à
 * l'exécution et, si la méthode le déclare, à sa campagne. La rendre « Bloquante » ou la lever reste un geste de la personne dans
 * la fiche (aucune transition lancée ici).
 *
 * Anomalies ouvertes sur le test et « Créer une anomalie… » (D-951) : le même formulaire déjà rempli que pendant le déroulé.
 *
 * Liens non lus : la phrase, sans liste ni geste. Copie partielle : seules les réserves lues sont listées, et la page le dit.
 */
import { useMemo } from 'react';
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { FailedExecution } from '../../../core/quality/chains';
import { reserveDraft } from '../../../core/quality/chains';
import type { QualityConfig } from '../../../core/quality/config';
import { hasItemRight, itemRightNote } from '../../../core/domain/project-writable';
import { openAnomalies } from '../../../core/quality/campaign-run';
import { Button } from '../../components/ui';
import { LinkedCreate, type LinkedCall } from '../../components/linked-create';
import { MoreRow, useSliced } from '../../components/slice-row';
import { plural } from '../../components/text';
import type { ProjectContext } from '../types';
import type { RunRequest } from './CampaignRun';

export const FAILED_TITLE = 'Exécutions en échec';
export const FAILED_NO_LINKS = 'Les liens de ce projet n’ont pas pu être lus : les réserves reliées à chaque exécution ne sont pas affichées.';
export const FAILED_HINT =
  'Exécutions dont l’état vaut « en échec » pour la méthode. « Ouvrir une réserve » crée une réserve à l’état initial de ses statuts, reliée à l’exécution ; la rendre bloquante ou la lever se fait dans sa fiche.';
export const NO_CAMPAIGN_FIELD =
  'La méthode ne relie pas une réserve à sa campagne (champ non déclaré) : la réserve ouverte ici est reliée à l’exécution seulement. Elle compte pour le procès-verbal de la campagne si elle est bloquante, mais n’apparaît pas dans ses listes.';
export const PARTIAL_RESERVES = 'Seules les réserves de cette copie sont listées.';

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

/** Ce que compare chaque titre (D-1544). */
const failedSorts = (byId: ReadonlyMap<string, Item>): SortColumns<FailedExecution> => ({
  ref: { value: (f) => f.ref },
  test: { value: (f) => (f.testId ? byId.get(f.testId)?.ref : null) },
  campaign: { value: (f) => (f.campaignId ? byId.get(f.campaignId)?.ref : null) },
  reserves: { value: (f) => f.reserves.length, first: -1 },
});

export function FailedExecutions(p: {
  ctx: Pick<ProjectContext, 'openItem' | 'project' | 'items'>;
  def: MethodDefinition;
  config: QualityConfig;
  failed: FailedExecution[];
  /** `null` : liens en cours de lecture ; `false` : lecture en échec. */
  linksRead: boolean | null;
  canCreate: boolean;
  call: LinkedCall;
  /** Copie partielle : phrase de l'onglet (`PARTIAL_TEXT`), dite ici aussi ; `null` sinon. */
  partial: string | null;
  /** Ouvre le test dans « Dérouler les tests » ; absent : non offert. */
  onRun?: ((r: RunRequest) => void) | undefined;
}) {
  const { ctx, def, config, failed } = p;
  const byId = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const sorts = useMemo(() => failedSorts(byId), [byId]);
  const sort = useTableSort(`failed ${ctx.project.id}`, failed, sorts);
  const rows = useSliced()(sort.rows);
  if (failed.length === 0 || !config.executions) return null;
  const offer = p.canCreate && p.linksRead === true && !!config.reserves && !!config.executions && [config.reserves.typeKey, config.executions.typeKey].every((key) => hasItemRight(ctx.project, def, key));
  const { onRun } = p;
  const offerAnomaly = !!onRun && !!config.anomalies && hasItemRight(ctx.project, def, config.anomalies.typeKey);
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
              <SortTh by={sort} id="ref">Exécution</SortTh>
              <SortTh by={sort} id="test">Cas de test</SortTh>
              <SortTh by={sort} id="campaign">Campagne</SortTh>
              {config.anomalies && <th scope="col">Anomalies ouvertes</th>}
              {p.linksRead === true && <SortTh by={sort} id="reserves">Réserves reliées</SortTh>}
              {offer && <th scope="col">Réserve</th>}
            </tr>
          </thead>
          <tbody>
            {rows.shown.map((f) => {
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
                  {config.anomalies && (
                    <td data-quality="anomalies-echec">
                      <ul className="quality-refs">
                        {(execution ? openAnomalies(def, config, ctx.items, execution) : []).map((a) => (
                          <li key={a.id}>
                            <Named ctx={ctx} item={a} id={a.id} />
                          </li>
                        ))}
                        {offerAnomaly && f.campaignId && (
                          <li>
                            <Button size="sm" aria-label={`Créer une anomalie pour ${f.ref}`} onClick={() => onRun!({ campaignId: f.campaignId!, executionId: f.id, anomaly: true })}>
                              Créer une anomalie…
                            </Button>
                          </li>
                        )}
                      </ul>
                      {!offerAnomaly && execution && openAnomalies(def, config, ctx.items, execution).length === 0 && <span className="muted">aucune</span>}
                    </td>
                  )}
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
                          undoNote={itemRightNote(ctx.project, def, config.reserves!.typeKey, 'delete')}
                          ariaLabel={`Ouvrir une réserve pour ${f.ref}`}
                          sourceRef={f.ref}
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
            <MoreRow slice={rows} what="exécutions" span={3 + (p.linksRead === true ? 1 : 0) + (offer ? 1 : 0)} />
          </tbody>
        </table>
      </div>
    </section>
  );
}
