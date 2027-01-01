/**
 * Section « Dates réelles de fin » de l'onglet « Changements » (BAO-15, étape 2) : pour chaque élément terminé, la date
 * réelle (règle pure `core/changes/actual-ends.ts`, sur `history.list` lu par élément), l'échéance prévue à la dernière
 * référence et l'échéance actuelle, avec les écarts en jours de travail (`workdayGap`, aucune seconde règle).
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { MoreHelp } from '../../components/MoreHelp';
import { actualEndRows, actualEnds, type ActualEndRow } from '../../../core/changes/actual-ends';
import { changeTypeKeys } from '../../../core/changes/impacts';
import { formatDateFr } from '../../../core/domain/dates';
import { stateCategory } from '../../../core/domain/method-model';
import { workdayGap } from '../../../core/domain/workday-spans';
import { useQuery } from '../../api/hooks';
import { ErrorBanner, Spinner } from '../../components/ui';
import { loadTeamCalendar } from '../projects/views/use-plan-days';
import type { ProjectContext } from '../types';
import { days, signed } from './format';
import { historyRefresh, loadItemEvents, loadLatestComparison } from './load-ends';

export const TEAM_LOADING_NOTE = 'Jours de travail de l’équipe en cours de lecture : les écarts s’afficheront ensuite.';
export const TEAM_DAYS_NOTE = 'Les écarts sont comptés en jours de travail de l’équipe.';
export const TEAM_UNREAD_NOTE = 'Les jours de travail de l’équipe n’ont pas pu être lus : aucun écart n’est calculé.';

function gapText(n: number | undefined): string {
  if (n === undefined) return '';
  return n === 0 ? '0 jour de travail' : signed(n, days);
}

/** Ce que compare chaque titre (D-1544) : un écart commence par le plus grand retard. */
const SORTS: SortColumns<ActualEndRow> = {
  ref: { value: (r) => r.ref },
  baseline: { value: (r) => (r.addedSinceBaseline ? null : r.baselineDue) },
  current: { value: (r) => r.currentDue },
  actual: { value: (r) => (r.actual?.kind === 'date' ? r.actual.date : null) },
  gapBaseline: { value: (r) => r.gapToBaseline, first: -1 },
  gapCurrent: { value: (r) => r.gapToCurrent, first: -1 },
};

function EndsTable({ ctx, rows }: { ctx: ProjectContext; rows: readonly ActualEndRow[] }) {
  const sort = useTableSort(`actual-ends ${ctx.project.id}`, rows, SORTS);
  return (
    <div className="table-wrap">
      <table className="table changes-ends">
        <caption className="sr-only">Éléments terminés : prévu et réel</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Élément</SortTh>
            <SortTh by={sort} id="baseline">Prévu (référence)</SortTh>
            <SortTh by={sort} id="current">Prévu (actuel)</SortTh>
            <SortTh by={sort} id="actual">Fin réelle</SortTh>
            <SortTh by={sort} id="gapBaseline">Écart à la référence</SortTh>
            <SortTh by={sort} id="gapCurrent">Écart au prévu actuel</SortTh>
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((r) => (
            <tr key={r.id} data-item-ref={r.ref}>
              <td>
                <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                  <span className="ref">{r.ref}</span> {r.title}
                </button>
              </td>
              <td data-col="reference">{r.addedSinceBaseline ? 'ajouté depuis' : r.baselineDue ? formatDateFr(r.baselineDue) : '—'}</td>
              <td data-col="actuel">{r.currentDue ? formatDateFr(r.currentDue) : '—'}</td>
              <td data-col="reel">{r.actual?.kind === 'date' ? formatDateFr(r.actual.date) : 'date réelle inconnue'}</td>
              <td data-col="ecart-reference" className={(r.gapToBaseline ?? 0) > 0 ? 'text-warning' : undefined}>
                {gapText(r.gapToBaseline)}
              </td>
              <td data-col="ecart-actuel" className={(r.gapToCurrent ?? 0) > 0 ? 'text-warning' : undefined}>
                {gapText(r.gapToCurrent)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActualEndsSection({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  // Seuls les éléments terminés hors demandes de changement ont une ligne : leur historique seul est lu.
  const changeTypes = new Set(changeTypeKeys(def));
  const doneIds = ctx.items.filter((i) => !changeTypes.has(i.typeKey) && stateCategory(def, i.typeKey, i.state) === 'done').map((i) => i.id);
  const key = doneIds.join(',');
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  const events = useQuery(() => loadItemEvents(ctx.project.id, doneIds), [ctx.project.id, key], historyRefresh(ctx.project.id));
  const comparison = useQuery(() => loadLatestComparison(ctx.project.id), [ctx.project.id], concerns);
  const team = useQuery(() => loadTeamCalendar(ctx.project.id), [ctx.project.id], (n) => n.some((x) => x.action.startsWith('workcal.')));
  if (events.data === undefined || comparison.data === undefined) return events.error || comparison.error ? <ErrorBanner error={events.error ?? comparison.error} /> : <Spinner />;
  const ends = actualEnds(def, ctx.items, events.data);
  const cal = team.data ?? null;
  const teamLoading = team.data === undefined && !team.failed;
  const teamNote = cal ? TEAM_DAYS_NOTE : teamLoading ? TEAM_LOADING_NOTE : TEAM_UNREAD_NOTE;
  const gap = cal ? (from: string, to: string) => workdayGap(cal.calendar, from, to) : null;
  const rows: ActualEndRow[] = actualEndRows(def, ctx.items, ends, comparison.data, gap);
  return (
    <section className="card" aria-labelledby="changes-ends-title" data-changes="fins">
      <h2 id="changes-ends-title">Dates réelles de fin</h2>
      <MoreHelp>
        <p>
          Date réelle : dernier passage de l’élément dans un état « terminé », lu dans l’historique (un élément marqué terminé en retard montre la date du marquage).
          {` ${teamNote}`}
        </p>
      </MoreHelp>
      {comparison.data === null && rows.length > 0 && <p className="small muted">Aucune référence : la colonne « Prévu (référence) » reste vide.</p>}
      {rows.length === 0 ? (
        <p className="muted">Aucun élément terminé.</p>
      ) : (
        <EndsTable ctx={ctx} rows={rows} />
      )}
    </section>
  );
}
