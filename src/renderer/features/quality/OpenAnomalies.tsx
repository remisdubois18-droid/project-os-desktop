/**
 * Anomalies ouvertes de la page Recette (BAO-14, UC-16) : le nombre par gravité, chacun à cliquer pour lire les anomalies comptées et ouvrir
 * leur fiche. La liste est dans la page : plusieurs méthodes n'ont aucune vue qui montre les anomalies.
 */
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useMemo, useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findWorkflow } from '../../../core/domain/method-model';
import type { AnomalyCounts, OpenAnomaly } from '../../../core/quality/campaigns';
import { MoreRow, useSliced } from '../../components/slice-row';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';

export function OpenAnomalies({ ctx, def, counts, rows }: { ctx: Pick<ProjectContext, 'openItem'>; def: MethodDefinition; counts: AnomalyCounts; rows: readonly OpenAnomaly[] }) {
  /** Gravité lue ; `undefined` : aucune. */
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  const shown = counts.bySeverity.find((s) => s.key === open && s.count > 0);
  // Ce que compare chaque titre (D-1544).
  const sorts = useMemo<SortColumns<OpenAnomaly>>(() => ({ ref: { value: (r) => r.item.ref }, state: { value: (r) => stateOrder(def, r.item.typeKey, r.item.state) } }), [def]);
  const sort = useTableSort(`open-anomalies ${rows[0]?.item.projectId ?? ''}`, shown ? rows.filter((r) => r.severity === shown.key) : [], sorts);
  const cut = useSliced()(sort.rows);
  return (
    <section className="quality-block" aria-labelledby="quality-anomalies-title" data-quality="anomalies">
      <h2 id="quality-anomalies-title">Anomalies ouvertes</h2>
      {counts.open === 0 ? (
        <p className="muted">Aucune anomalie ouverte.</p>
      ) : (
        <ul className="quality-inline">
          {counts.bySeverity.map((s) => (
            <li key={s.key ?? '-'} data-severity={s.key ?? ''}>
              {s.label} :{' '}
              {s.count === 0 ? (
                <strong>0</strong>
              ) : (
                <button type="button" className="link-button quality-count" aria-expanded={shown === s} aria-label={`${s.label} : ${s.count}, voir la liste`} onClick={() => setOpen(shown === s ? undefined : s.key)}>
                  {s.count}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {shown && (
        <div className="table-wrap">
          <table className="table quality-table" data-quality="liste-anomalies">
            <caption className="sr-only">Anomalies ouvertes, {shown.label.toLowerCase()}</caption>
            <thead>
              <tr>
                <SortTh by={sort} id="ref">Anomalie</SortTh>
                <SortTh by={sort} id="state">Statut</SortTh>
              </tr>
            </thead>
            <tbody>
              {cut.shown.map(({ item }) => (
                <tr key={item.id}>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => ctx.openItem(item.id)} aria-label={`${item.ref} ${item.title} — ouvrir la fiche`}>
                      <span className="ref">{item.ref}</span> {item.title}
                    </button>
                  </th>
                  <td>
                    <StateBadge workflow={findWorkflow(def, item.typeKey)} state={item.state} />
                  </td>
                </tr>
              ))}
              <MoreRow slice={cut} what="anomalies" span={2} />
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
