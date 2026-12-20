/**
 * Rubrique « Dates réelles de fin » de l'espace « Planning » (BAO-15, étape 2 ; rangée là par l'audit du 18/12/2026, REG-07 et REG-14) : pour chaque élément terminé que le
 * compte lit, la date réelle (règle pure `core/changes/actual-ends.ts`, sur `history.list` lu par élément avec le droit
 * lu sans trace), l'échéance prévue à la dernière référence et l'échéance actuelle, avec les écarts en jours de travail
 * (`workdayGap`, aucune seconde règle). Sans le droit `history.list` : pas de colonne « Fin réelle », aucun refus inscrit.
 */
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

export const NO_HISTORY_NOTE = 'Vous n’avez pas le droit de lire l’historique : la date réelle de fin n’est pas affichée.';
export const PARTIAL_HISTORY_NOTE =
  'Votre droit de lire l’historique dépend des éléments : il n’est pas lu ici, par prudence, et la date réelle de fin n’est pas affichée.';
export const TEAM_LOADING_NOTE = 'Jours de travail de l’équipe en cours de lecture : les écarts s’afficheront ensuite.';
export const TEAM_DAYS_NOTE = 'Les écarts sont comptés en jours de travail de l’équipe.';
export const TEAM_UNREAD_NOTE = 'Les jours de travail de l’équipe n’ont pas pu être lus (droit absent ou lecture en échec) : aucun écart n’est calculé.';

function gapText(n: number | undefined): string {
  if (n === undefined) return '';
  return n === 0 ? '0 jour de travail' : signed(n, days);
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
  const team = useQuery(() => loadTeamCalendar(ctx.project.id), [ctx.project.id], (n) => n.some((x) => x.action.startsWith('workcal.') || x.entityKind.startsWith('access')));
  if (events.data === undefined || comparison.data === undefined) return events.error || comparison.error ? <ErrorBanner error={events.error ?? comparison.error} /> : <Spinner />;
  const history = Array.isArray(events.data) ? events.data : null;
  const unread = Array.isArray(events.data) ? null : events.data;
  const ends = history ? actualEnds(def, ctx.items, history) : null;
  const cal = team.data ?? null;
  const teamLoading = team.data === undefined && !team.error;
  const teamNote = cal ? TEAM_DAYS_NOTE : teamLoading ? TEAM_LOADING_NOTE : TEAM_UNREAD_NOTE;
  const gap = cal ? (from: string, to: string) => workdayGap(cal.calendar, from, to) : null;
  const rows: ActualEndRow[] = actualEndRows(def, ctx.items, ends, comparison.data, gap);
  const showReal = ends !== null;
  return (
    <section className="card" aria-labelledby="changes-ends-title" data-changes="fins">
      <h2 id="changes-ends-title">Dates réelles de fin</h2>
      <MoreHelp>
        <p>
          Date réelle : dernier passage de l’élément dans un état « terminé », lu dans l’historique (un élément marqué terminé en retard montre la date du marquage).
          {` ${teamNote}`}
        </p>
      </MoreHelp>
      {!showReal && (
        <p className="small muted" role="note" data-changes="sans-historique">
          {unread === 'partial' ? PARTIAL_HISTORY_NOTE : NO_HISTORY_NOTE}
        </p>
      )}
      {comparison.data === null && <p className="small muted">Aucune référence enregistrée pour ce projet (une référence est une photo des dates prévues, prise pour comparer plus tard) : la colonne « Prévu (référence) » reste vide.</p>}
      {rows.length === 0 ? (
        <p className="muted">Aucun élément terminé.</p>
      ) : (
        <div className="table-wrap">
          <table className="table changes-ends">
            <caption className="sr-only">Éléments terminés : prévu et réel</caption>
            <thead>
              <tr>
                <th scope="col">Élément</th>
                <th scope="col">Prévu (référence)</th>
                <th scope="col">Prévu (actuel)</th>
                {showReal && <th scope="col">Fin réelle</th>}
                {showReal && <th scope="col">Écart à la référence</th>}
                {showReal && <th scope="col">Écart au prévu actuel</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} data-item-ref={r.ref}>
                  <td>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                      <span className="ref">{r.ref}</span> {r.title}
                    </button>
                  </td>
                  <td data-col="reference">{r.addedSinceBaseline ? 'ajouté depuis' : r.baselineDue ? formatDateFr(r.baselineDue) : '—'}</td>
                  <td data-col="actuel">{r.currentDue ? formatDateFr(r.currentDue) : '—'}</td>
                  {showReal && <td data-col="reel">{r.actual?.kind === 'date' ? formatDateFr(r.actual.date) : 'date réelle inconnue'}</td>}
                  {showReal && (
                    <td data-col="ecart-reference" className={(r.gapToBaseline ?? 0) > 0 ? 'text-warning' : undefined}>
                      {gapText(r.gapToBaseline)}
                    </td>
                  )}
                  {showReal && (
                    <td data-col="ecart-actuel" className={(r.gapToCurrent ?? 0) > 0 ? 'text-warning' : undefined}>
                      {gapText(r.gapToCurrent)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
