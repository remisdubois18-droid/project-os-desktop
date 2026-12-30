/**
 * Les sept jours de « Mon travail » (D-516) : une case par jour, avec ce qui tombe ce jour-là ; un clic déplie le jour sous les cases.
 * Données déjà chargées par `data.ts` ; un encart masqué ne compte pas. Rien de prévu dans la semaine : la bande ne s'affiche pas.
 */
import { useId, useState } from 'react';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { compareSummaries } from '../../../core/meetings/order';
import { dayInWords, weekdayOf } from '../../components/dates';
import { MeetingTime } from '../../components/MeetingTime';
import { plural } from '../../components/text';
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import { weekDays, workRows, type MyWork, type MyWorkRow, type ProjectWork } from './data';

export interface WeekDay {
  date: string;
  due: MyWorkRow[];
  meetings: { p: ProjectWork; m: MeetingSummary }[];
  off: boolean;
}

/** Réunions de la semaine de tous les projets, dans l'ordre commun : date, heure de début, référence. */
export const weekMeetings = (w: MyWork): WeekDay['meetings'] => w.projects.flatMap((p) => p.meetings.map((m) => ({ p, m }))).sort((a, b) => compareSummaries(a.m, b.m));

export function weekOf(w: MyWork, show: { due: boolean; meetings: boolean }): WeekDay[] {
  const due = show.due ? workRows(w, 'week') : [];
  const meetings = show.meetings ? weekMeetings(w) : [];
  return weekDays(w.today).map((date) => ({
    date,
    due: due.filter(({ e }) => e.date === date),
    meetings: meetings.filter(({ m }) => m.date === date),
    off: w.daysOff?.includes(date) === true,
  }));
}

export function WeekStrip({
  days,
  onOpen,
  onMeeting,
}: {
  days: readonly WeekDay[];
  onOpen: (projectId: string, itemId: string) => void;
  onMeeting: (projectId: string, meetingId: string) => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const panel = useId();
  if (days.every((d) => d.due.length + d.meetings.length === 0)) return null;
  const open = days.find((d) => d.date === chosen && d.due.length + d.meetings.length > 0);
  return (
    <section className="my-work-week" aria-label="Les sept prochains jours" data-testid="my-work-week">
      <ol className="my-work-days">
        {days.map((d, i) => {
          const due = d.due.filter(({ e }) => !e.dateLabel);
          const parts = [
            due.length > 0 ? plural(due.length, 'échéance', 'échéances') : null,
            d.due.length > due.length ? plural(d.due.length - due.length, 'prévu', 'prévus') : null,
            d.meetings.length > 0 ? plural(d.meetings.length, 'réunion', 'réunions') : null,
          ].filter(Boolean);
          const body = (
            <>
              <span className="my-work-day-name">{i === 0 ? 'Aujourd’hui' : weekdayOf(d.date)}</span>
              <strong className="my-work-day-number">{Number(d.date.slice(8))}</strong>
              <span className="my-work-day-parts">
                {parts.map((t) => (
                  <span key={t}>{t}</span>
                ))}
                {d.off && <span className="my-work-day-off">Non travaillé</span>}
              </span>
            </>
          );
          const cls = `my-work-day${i === 0 ? ' is-today' : ''}${d.off ? ' is-off' : ''}`;
          return (
            <li key={d.date} data-day={d.date}>
              {parts.length > 0 ? (
                <button type="button" className={cls} aria-expanded={open === d} aria-controls={panel} onClick={() => setChosen(open === d ? null : d.date)}>
                  {body}
                </button>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      <div id={panel} className="my-work-day-panel" hidden={!open}>
        {open && (
          <>
            <h2>{dayInWords(open.date)}</h2>
            <ul className="cockpit-list">
              {open.meetings.map(({ p, m }) => (
                <li key={m.item.id} className="cockpit-entry">
                  <button type="button" className="link-button" onClick={() => onMeeting(p.project.id, m.item.id)}>
                    <MeetingTime hours={m.hours} />
                    <span className="ref">{qualifiedRef(p.project, m.item.ref)}</span> {m.item.title}
                  </button>
                  <span className="small muted">Réunion · {p.project.name}</span>
                </li>
              ))}
              {open.due.map(({ p, e }) => (
                <li key={e.id} className="cockpit-entry">
                  <button type="button" className="link-button" onClick={() => onOpen(p.project.id, e.id)}>
                    <span className="ref">{qualifiedRef(p.project, e.ref)}</span> {e.title}
                  </button>
                  <span className="small muted">{[e.dateLabel ?? 'À rendre', p.project.name, e.assignee].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
