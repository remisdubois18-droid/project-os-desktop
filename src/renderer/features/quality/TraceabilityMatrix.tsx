/**
 * Matrice de traçabilité dans l'onglet « Recette » (chantier BAO-14 étape 3) : exigences × cas de test × dernier résultat ×
 * anomalies ouvertes × actions et réserves reliées. Tableau HTML accessible (légende résumée pour un lecteur d'écran, en-têtes de
 * ligne et de colonne), thème clair et sombre par les jetons du produit, imprimable avec l'onglet. Calcul : `traceabilityMatrix`
 * (pur). Export Excel ou PDF : hors mission (BAO-16).
 */
import { useMemo } from 'react';
import type { Item, Link } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { SortColumns } from '../../../core/domain/table-sort';
import { OUTCOME_LABELS, type Outcome } from '../../../core/quality/campaigns';
import type { QualityConfig } from '../../../core/quality/config';
import { traceabilityMatrix, type TraceMatrix, type TraceRow, type TraceTest } from '../../../core/quality/traceability';
import { MoreItem, MoreCards, useSliced } from '../../components/slice-row';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import type { ProjectContext } from '../types';

const OUTCOME_TONE: Record<Outcome, string> = { passed: 'success', failed: 'danger', todo: 'neutral', cancelled: 'muted' };
const OUTCOME_ORDER: readonly Outcome[] = ['failed', 'todo', 'passed', 'cancelled'];
/** Ce que compare chaque titre (D-1543) : une exigence garde ses cas de test ensemble. Résultat : le moins bon de ses cas. */
const SORTS: SortColumns<TraceRow> = {
  ref: { value: (r) => r.ref },
  tests: { value: (r) => (r.untested ? 0 : r.tests.length) },
  result: { value: (r) => (r.untested ? null : Math.min(...r.tests.map((t) => OUTCOME_ORDER.indexOf(t.last.outcome)))) },
  anomalies: { value: (r) => new Set(r.tests.flatMap((t) => t.openAnomalyIds)).size, first: -1 },
  actions: { value: (r) => r.actionIds.length, first: -1 },
  reserves: { value: (r) => r.reserveIds.length, first: -1 },
};
export const UNTESTED_TEXT = 'Aucun cas de test';
export const ORPHANS_TITLE = 'Cas de test sans exigence';
export const HIDDEN_REQUIREMENT_TITLE = 'Cas de test dont l’exigence n’est pas visible';
export const HIDDEN_REQUIREMENT_HINT = 'Leur exigence est absente de cette copie partielle ou à la corbeille : ce ne sont pas des cas de test sans exigence.';

/** Phrase lue par un lecteur d'écran avant le tableau. */
export function matrixSummary(m: TraceMatrix): string {
  const untested = m.rows.filter((r) => r.untested).length;
  const n = m.hiddenRequirementTests.length;
  const hidden = n > 0 ? ` ; ${plural(n, 'cas de test dont l’exigence n’est pas visible', 'cas de test dont l’exigence n’est pas visible', '')}` : '';
  // « toutes ont un cas de test » n'a pas de sens sans exigence.
  const tested = m.rows.length === 0 ? '' : `${plural(untested, 'exigence sans cas de test', 'exigences sans cas de test', 'toutes ont un cas de test')} ; `;
  return `${plural(m.rows.length, 'exigence', 'exigences', 'Aucune exigence')} ; ${tested}${plural(m.orphanTests.length, 'cas de test sans exigence', 'cas de test sans exigence', 'aucun cas de test sans exigence')}${hidden}.`;
}

function Ref({ ctx, item, id }: { ctx: Pick<ProjectContext, 'openItem'>; item: Item | undefined; id: string }) {
  if (!item) return <span className="muted">non visible</span>;
  return (
    <button type="button" className="link-button" onClick={() => ctx.openItem(id)} title={item.title} aria-label={`${item.ref} ${item.title} — ouvrir la fiche`}>
      <span className="ref">{item.ref}</span>
    </button>
  );
}

function Result({ t, byId }: { t: TraceTest; byId: Map<string, Item> }) {
  const campaign = t.last.campaignId ? byId.get(t.last.campaignId) : undefined;
  return (
    <span data-outcome={t.last.outcome}>
      <span className={`badge badge-${OUTCOME_TONE[t.last.outcome]}`}>{OUTCOME_LABELS[t.last.outcome]}</span>
      <span className="muted small"> {t.last.source === 'execution' ? `(${campaign ? campaign.ref : 'campagne non visible'})` : '(état du cas de test)'}</span>
    </span>
  );
}

function Refs({ ctx, ids, byId }: { ctx: Pick<ProjectContext, 'openItem'>; ids: string[]; byId: Map<string, Item> }) {
  if (ids.length === 0) return <span className="muted">—</span>;
  return (
    <ul className="quality-refs">
      {ids.map((id) => (
        <li key={id}>
          <Ref ctx={ctx} item={byId.get(id)} id={id} />
        </li>
      ))}
    </ul>
  );
}

export function TraceabilityMatrix({ ctx, def, config, items, links }: { ctx: Pick<ProjectContext, 'openItem'>; def: MethodDefinition; config: QualityConfig; items: Item[]; links: readonly Link[] }) {
  const m = useMemo(() => traceabilityMatrix(def, config, items, links), [def, config, items, links]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const sort = useTableSort(`trace ${items[0]?.projectId ?? ''}`, m.rows, SORTS);
  const cut = useSliced();
  const [rows, orphans, hidden] = [cut(sort.rows, 'exigences'), cut(m.orphanTests, 'sans-exigence'), cut(m.hiddenRequirementTests, 'non-visible')];
  const summary = matrixSummary(m);
  return (
    <section className="quality-block" aria-labelledby="quality-matrix-title" data-quality="matrice">
      <h2 id="quality-matrix-title">Matrice de traçabilité</h2>
      <p className="small muted" aria-hidden="true">
        {summary}
      </p>
      {m.rows.length === 0 ? (
        <p className="muted">Aucune exigence visible.</p>
      ) : (
        <div className="table-wrap">
          <table className="table quality-table quality-matrix">
            <caption className="sr-only">Matrice de traçabilité : {summary}</caption>
            <thead>
              <tr>
                <SortTh by={sort} id="ref">Exigence</SortTh>
                <SortTh by={sort} id="tests">Cas de test</SortTh>
                <SortTh by={sort} id="result">Dernier résultat</SortTh>
                <SortTh by={sort} id="anomalies">Anomalies ouvertes</SortTh>
                <SortTh by={sort} id="actions">Actions</SortTh>
                <SortTh by={sort} id="reserves">Réserves</SortTh>
              </tr>
            </thead>
            {rows.shown.map((r) => {
              const span = Math.max(1, r.tests.length);
              const head = (
                <th scope="rowgroup" rowSpan={span}>
                  <Ref ctx={ctx} item={byId.get(r.id)} id={r.id} /> <span className="small">{r.title}</span>
                </th>
              );
              const tail = (
                <>
                  <td rowSpan={span}>
                    <Refs ctx={ctx} ids={r.actionIds} byId={byId} />
                  </td>
                  <td rowSpan={span}>
                    <Refs ctx={ctx} ids={r.reserveIds} byId={byId} />
                  </td>
                </>
              );
              // Un groupe de lignes (`<tbody>`) par exigence : l'en-tête `rowgroup` couvre exactement ce groupe.
              return (
                <tbody key={r.id}>
                  {r.untested ? (
                    <tr data-requirement={r.ref} data-untested="true">
                      {head}
                      <td colSpan={3}>
                        <span className="quality-flag">{UNTESTED_TEXT}</span>
                      </td>
                      {tail}
                    </tr>
                  ) : (
                    r.tests.map((t, i) => (
                      <tr key={t.id} data-requirement={r.ref} data-test={t.ref}>
                        {i === 0 && head}
                        <th scope="row">
                          <Ref ctx={ctx} item={byId.get(t.id)} id={t.id} /> <span className="small">{t.title}</span>
                        </th>
                        <td>
                          <Result t={t} byId={byId} />
                        </td>
                        <td>
                          <Refs ctx={ctx} ids={t.openAnomalyIds} byId={byId} />
                        </td>
                        {i === 0 && tail}
                      </tr>
                    ))
                  )}
                </tbody>
              );
            })}
            {rows.rest > 0 && (
              <tbody>
                <tr>
                  <td colSpan={6}>
                    <MoreCards slice={rows} what="exigences" rows="tr[data-requirement]" />
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>
      )}
      {m.orphanTests.length > 0 && (
        <div data-quality="sans-exigence">
          <h3 className="quality-flag">{ORPHANS_TITLE}</h3>
          <ul>
            {orphans.shown.map((t) => (
              <li key={t.id} data-test={t.ref}>
                <Ref ctx={ctx} item={byId.get(t.id)} id={t.id} /> {t.title} — <Result t={t} byId={byId} />
              </li>
            ))}
            <MoreItem slice={orphans} what="cas de test" />
          </ul>
        </div>
      )}
      {m.hiddenRequirementTests.length > 0 && (
        <div data-quality="exigence-non-visible">
          <h3>{HIDDEN_REQUIREMENT_TITLE}</h3>
          <p className="small muted">{HIDDEN_REQUIREMENT_HINT}</p>
          <ul>
            {hidden.shown.map((t) => (
              <li key={t.id} data-test={t.ref}>
                <Ref ctx={ctx} item={byId.get(t.id)} id={t.id} /> {t.title} — <Result t={t} byId={byId} />
              </li>
            ))}
            <MoreItem slice={hidden} what="cas de test" />
          </ul>
        </div>
      )}
    </section>
  );
}
