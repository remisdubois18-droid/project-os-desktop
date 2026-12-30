/**
 * Tâches du tableau de bord dessinées dans le temps (apparence « Frise ») : une ligne par élément, sa barre du début à
 * l'échéance, puis le retard jusqu'à aujourd'hui. Le dessin double le texte de la ligne (retard en jours, échéance écrite) :
 * il est caché aux lecteurs d'écran et disparaît dans un encart étroit (dashboard-frise.css). Aucun calcul de retard ici : les listes viennent de
 * `computeCockpit`.
 */
import { useMemo, type CSSProperties } from 'react';
import type { CockpitEntry } from '../../../core/domain/cockpit';
import { dayNumber, formatDateFr } from '../../../core/domain/dates';
import { lateText, type LateCounter } from '../../../core/domain/late-days';
import { dueOr } from '../../../core/domain/work-due';
import { shortDay } from '../../components/dates';
import { useLateCount } from '../../components/late-days';
import { useMoreRows } from '../../components/more-rows';
import type { ProjectContext } from '../types';
import { axisMarks, friseWindow, frisePlace, type FriseSpan, type FriseWindow } from './frise-window';
import { dateOf } from './views/common';
import './dashboard-frise.css';

/** Lignes montrées par liste ; le reste est compté. */
export const FRISE_ROWS = 6;

export interface FriseRow {
  entry: CockpitEntry;
  span: FriseSpan | null;
  blocked: boolean;
}

export function friseRows(ctx: ProjectContext, entries: readonly CockpitEntry[], blockedIds: ReadonlySet<string>): FriseRow[] {
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  return entries.map((entry) => {
    const item = byId.get(entry.id);
    const due = item ? dueOr(ctx.method.definition, item, dateOf(ctx.method.definition, item, 'due')) : null;
    const start = item ? dateOf(ctx.method.definition, item, 'start') : null;
    return { entry, blocked: blockedIds.has(entry.id), span: due ? { start: start && start < due ? start : due, due } : null };
  });
}

/** Fenêtre commune à plusieurs listes : leurs barres se lisent à la même échelle. */
export function useFriseWindow(rows: readonly FriseRow[], today: string): FriseWindow {
  return useMemo(() => friseWindow(rows.flatMap((r) => (r.span ? [r.span] : [])), today), [rows, today]);
}

const place = (w: FriseWindow, from: string, to: string, untilMorning = false): CSSProperties => {
  const left = frisePlace(w, from);
  return { left: `${left}%`, width: `${Math.max(frisePlace(w, to, !untilMorning) - left, 1)}%` };
};

function dueText(row: FriseRow, today: string, count: LateCounter): { text: string; late: boolean } {
  if (!row.span) return { text: 'Sans échéance', late: false };
  const days = dayNumber(row.span.due) - dayNumber(today);
  if (days < 0) return { text: lateText(count(row.span.due, today, row.entry.assignee)), late: true };
  return { text: days === 0 ? 'Aujourd’hui' : days === 1 ? 'Demain' : `Dans ${days} jours`, late: false };
}

export function FriseAxis({ w, today }: { w: FriseWindow; today: string }) {
  const tight = axisMarks(w, today, 'tight');
  return (
    <div className="frise-axis" aria-hidden="true">
      <div className="frise-track">
        {axisMarks(w, today).map((m) => (
          <span key={m} className={tight.includes(m) ? undefined : 'is-close'} style={{ left: `${frisePlace(w, m)}%` }}>
            {shortDay(m)}
          </span>
        ))}
        <strong style={{ left: `${frisePlace(w, today)}%` }}>Aujourd’hui</strong>
      </div>
    </div>
  );
}

export function FriseList({ rows, what, w, today, ctx, empty }: { rows: readonly FriseRow[]; /** Ce que la liste contient, dit par le bouton de la suite. */ what: string; w: FriseWindow; today: string; ctx: ProjectContext; empty: string }) {
  const count = useLateCount();
  const { shown, more } = useMoreRows(rows, FRISE_ROWS, what);
  if (rows.length === 0) return <p className="muted small">{empty}</p>;
  return (
    <ul className="cockpit-list frise-list">
      {shown.map((row) => {
        const { entry: e, span, blocked } = row;
        const due = dueText(row, today, count);
        return (
          <li key={e.id} className={`cockpit-entry frise-row${blocked ? ' is-blocked' : due.late ? ' is-late' : ''}`} data-item-ref={e.ref}>
            <div className="frise-name">
              <button type="button" className="link-button" onClick={() => ctx.openItem(e.id)}>
                <span className="ref">{e.ref}</span> {e.title}
              </button>
              <span className="small muted">{[e.stateLabel, e.assignee ?? 'sans responsable'].filter(Boolean).join(' · ')}</span>
            </div>
            <div className="frise-track" aria-hidden="true">
              <i className="frise-today" style={{ left: `${frisePlace(w, today)}%` }} />
              {span && <i className="frise-bar" style={place(w, span.start, span.due)} />}
              {span && due.late && <i className="frise-bar frise-bar-late" style={{ ...place(w, span.due, today, true) }} />}
            </div>
            <div className="frise-due">
              <strong>{due.text}</strong>
              {e.date && <span className="small muted">échéance {formatDateFr(e.date)}</span>}
            </div>
          </li>
        );
      })}
      {more}
    </ul>
  );
}
