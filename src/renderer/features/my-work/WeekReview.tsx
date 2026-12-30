/**
 * « Faire le point sur la semaine » (D-1101, UC-16) : ce qui est fait, ce qui est en retard, ce qui n'a pas de jour, puis les jours qui viennent.
 * Chaque ligne se place sur un jour ou se termine sur place ; rien ne change sans ce geste. Mêmes données que « Mon travail ».
 */
import type { ReactNode } from 'react';
import type { MyDay } from '../../../core/contracts/api/myday';
import { dayLoad } from '../../../core/domain/day-load';
import { addDays, toIsoDate } from '../../../core/domain/dates';
import { weekdayOf as weekdayNumber } from '../../../core/domain/automation-dates';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { minutesText } from '../../../core/domain/quick-add';
import type { DayKind } from '../../../core/contracts/api/myday';
import { toApiError } from '../../api/client';
import { nearDay, shortDay, weekdayOf } from '../../components/dates';
import { MenuButton } from '../../components/Menu';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Button, Modal } from '../../components/ui';
import { writeMyDay } from '../projects/time/my-day-store';
import { weekDays, workRows, type MyWork } from './data';
import { ItemCheck } from './ItemGestures';
import { weekMeetings } from './MyWorkWeek';

export interface ReviewLine {
  kind: DayKind;
  id: string;
  title: string;
  ref: string | null;
  projectId: string | null;
  projectName: string | null;
  dueOn: string | null;
  /** Nom de cette date quand elle n'est pas une échéance (D-1225). */
  dateLabel?: string | undefined;
  /** Jour du plan. */
  day: string | null;
}
export interface ReviewDay {
  date: string;
  off: boolean;
  lines: ReviewLine[];
  meetings: { id: string; title: string }[];
  /** Temps prévu et en réunion. */
  minutes: number;
}
export interface WeekReviewData {
  done: ReviewLine[];
  late: ReviewLine[];
  /** Tâches personnelles sans échéance ni jour. */
  loose: ReviewLine[];
  days: ReviewDay[];
}

/** `meetings` : le travail dont les réunions comptent (celles où la personne participe). */
export function weekReview(w: MyWork, meetings: MyWork, d: MyDay): WeekReviewData {
  const { today } = w;
  const monday = addDays(today, -weekdayNumber(today));
  const dayOf = new Map(d.entries.map((e) => [e.id, e.day]));
  const own: ReviewLine[] = d.tasks.map((t) => ({ kind: 'own', id: t.id, title: t.title, ref: null, projectId: null, projectName: null, dueOn: t.dueOn, day: dayOf.get(t.id) ?? null }));
  const doneAt = new Map(d.tasks.flatMap((t) => (t.doneAt === null ? [] : [[t.id, toIsoDate(new Date(t.doneAt))] as const])));
  const planned: (ReviewLine & { closed: boolean })[] = d.entries.flatMap((e) =>
    e.item ? [{ kind: 'item' as const, id: e.id, title: e.item.title, ref: qualifiedRef({ code: e.item.projectCode }, e.item.ref), projectId: e.item.projectId, projectName: e.item.projectName, dueOn: e.item.dueOn, day: e.day, closed: e.item.closed }] : [],
  );
  const open = own.filter((l) => !doneAt.has(l.id));
  const rows = (kind: 'overdue' | 'blocked' | 'week') =>
    workRows(w, kind).map(({ p, e }): ReviewLine => ({ kind: 'item', id: e.id, title: e.title, ref: qualifiedRef(p.project, e.ref), projectId: p.project.id, projectName: p.project.name, dueOn: e.date, dateLabel: e.dateLabel, day: dayOf.get(e.id) ?? null }));
  const once = (lines: ReviewLine[]) => [...new Map(lines.map((l) => [l.id, l])).values()];
  const minutesOf = new Map([...d.entries.map((e) => [e.id, e.minutes] as const), ...d.tasks.map((t) => [t.id, t.minutes] as const)]);
  const due = [...rows('week'), ...open];
  const met = weekMeetings(meetings);
  return {
    done: [...own.filter((l) => (doneAt.get(l.id) ?? '') >= monday), ...planned.filter((l) => l.closed && l.day! >= monday && l.day! <= today)],
    late: once([...rows('overdue'), ...rows('blocked').filter((l) => l.dueOn !== null && l.dueOn < today), ...open.filter((l) => l.dueOn !== null && l.dueOn < today), ...[...planned.filter((l) => !l.closed), ...open].filter((l) => l.day !== null && l.day < today)]),
    loose: open.filter((l) => l.dueOn === null && l.day === null),
    days: weekDays(today).slice(1).map((date) => {
      const lines = once([...planned.filter((l) => !l.closed && l.day === date), ...open.filter((l) => l.day === date), ...due.filter((l) => l.dueOn === date && l.day === null)]);
      const here = met.filter(({ m }) => m.date === date);
      const load = dayLoad(lines.map((l) => ({ id: l.id, minutes: minutesOf.get(l.id) ?? null })), here.map(({ m }) => ({ id: m.item.id, hours: m.hours })), 0);
      return { date, off: w.daysOff?.includes(date) === true, lines: lines.filter((l) => !here.some(({ m }) => m.item.id === l.id)), meetings: here.map(({ m }) => ({ id: m.item.id, title: m.item.title })), minutes: load.planned + load.meetings };
    }),
  };
}

export function WeekReview({ work, meetings, day, length, onOpen, onClose }: { work: MyWork; meetings: MyWork; day: MyDay; length: number; onOpen: (projectId: string, itemId: string) => void; onClose: () => void }) {
  const toast = useToast();
  const { today } = work;
  const r = weekReview(work, meetings, day);
  const act = (fn: () => Promise<unknown>) => void fn().catch((e: unknown) => toast.error('Rien n’a changé', [toApiError(e).message]));
  const row = (l: ReviewLine, done = false): ReactNode => {
    const home = work.projects.find((p) => p.project.id === l.projectId);
    const notes = [l.projectName, l.dueOn && !done ? `${l.dateLabel ? `${l.dateLabel} :` : 'échéance'} ${nearDay(l.dueOn, today)}` : null, l.day !== null && l.day >= today && !done ? `prévu ${l.day === today ? 'aujourd’hui' : `${weekdayOf(l.day)} ${shortDay(l.day)}`}` : null].filter(Boolean);
    return (
      <li key={l.id} className="week-review-line">
        {done ? (
          <span />
        ) : l.kind === 'own' ? (
          <input type="checkbox" className="task-check" aria-label={`Terminer « ${l.title} »`} checked={false} onChange={() => act(() => writeMyDay('myday.setTaskDone', { id: l.id, done: true }))} />
        ) : home?.def ? (
          <ItemCheck projectId={home.project.id} def={home.def} itemId={l.id} checkable={home.checkable?.has(l.id) ?? false} name={l.ref ?? l.title} checked={false} />
        ) : (
          <span />
        )}
        <span>
          {l.projectId ? (
            <button type="button" className="link-button" onClick={() => onOpen(l.projectId!, l.id)}>
              <span className="ref">{l.ref}</span> {l.title}
            </button>
          ) : (
            l.title
          )}
          {notes.length > 0 && <span className="small muted week-review-notes">{notes.join(' · ')}</span>}
        </span>
        {!done && (
          <MenuButton
            size="sm"
            floating
            label="Quel jour ?"
            ariaLabel={`Quel jour pour « ${l.title} » ?`}
            entries={weekDays(today).map((d, i) => ({
              key: d,
              label: i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : `${weekdayOf(d).replace(/^./, (c) => c.toUpperCase())} ${shortDay(d)}${work.daysOff?.includes(d) ? ' (non travaillé)' : ''}`,
              onSelect: () => act(() => writeMyDay('myday.plan', { day: d, targets: [{ kind: l.kind, id: l.id }] })),
            }))}
          />
        )}
      </li>
    );
  };
  const part = (key: string, title: string, lines: readonly ReviewLine[], none: string, done = false) => (
    <section aria-labelledby={`week-review-${key}`} data-review={key}>
      <h3 id={`week-review-${key}`}>
        {title} {lines.length > 0 && <span className="cockpit-count">{lines.length}</span>}
      </h3>
      {lines.length === 0 ? <p className="muted small">{none}</p> : <ul className="plain-list">{lines.map((l) => row(l, done))}</ul>}
    </section>
  );
  return (
    <Modal title="Le point sur la semaine" wide onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <div className="week-review" data-testid="week-review">
        {part('late', 'À replacer', r.late, 'Rien en retard.')}
        {part('loose', 'Sans jour', r.loose, 'Chaque tâche personnelle a un jour ou une échéance.')}
        <section aria-labelledby="week-review-days" data-review="days">
          <h3 id="week-review-days">Les jours qui viennent</h3>
          <ul className="plain-list">
            {r.days.map((d) => (
              <li key={d.date} className="week-review-day" data-day={d.date}>
                <strong>
                  {weekdayOf(d.date)} {shortDay(d.date)}
                </strong>
                <span className="small muted">
                  {[d.off ? 'non travaillé' : null, d.minutes > 0 ? `${minutesText(d.minutes)} ${d.off ? 'prévues' : `sur ${minutesText(length)}`}` : null, !d.off && d.minutes > length ? `${minutesText(d.minutes - length)} de trop` : null, d.meetings.length > 0 ? plural(d.meetings.length, 'réunion', 'réunions') : null, d.lines.length + d.meetings.length === 0 && !d.off ? 'rien de prévu' : null].filter(Boolean).join(' · ')}
                </span>
                {d.lines.length > 0 && <ul className="plain-list">{d.lines.map((l) => row(l))}</ul>}
              </li>
            ))}
          </ul>
        </section>
        {part('done', 'Fait depuis lundi', r.done, 'Rien de terminé dans votre plan depuis lundi.', true)}
      </div>
    </Modal>
  );
}
