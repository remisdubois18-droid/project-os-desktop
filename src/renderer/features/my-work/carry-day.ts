/** Ce que montre « Ma journée à emporter » (D-1130) : les mêmes lignes que « Mon plan du jour » et « Le point sur la semaine ». Sans React. */
import { DAY_ENTRIES_MAX, type DayPage, type DayPageMeeting, type DayPageTask, type MyDay } from '../../../core/contracts/api/myday';
import { spanText } from '../../../core/domain/day-hours';
import { dayView } from '../../../core/domain/day-plan';
import { foldText } from '../../../core/domain/text';
import { minutesText } from '../../../core/domain/quick-add';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { nearDay } from '../../components/dates';
import { meetingHoursText } from '../../components/MeetingTime';
import { workRows, type MyWork } from './data';
import { weekMeetings } from './MyWorkWeek';
import { weekReview, type ReviewLine } from './WeekReview';

/** Ce que la fiche d'une réunion ajoute : lieu et salles réservées, adresse, ordre du jour. */
export interface MeetingMore {
  place: string;
  link: string | null;
  agenda: string[];
}

/** Sans signe de contrôle ni demi-signe : la partie locale les refuse, et ils ne se voient pas. */
const clean = (text: string): string => text.replace(/[\p{Cc}\p{Cs}]+/gu, ' ').trim();
const words = (text: string, max: number): string => {
  const whole = clean(text);
  return whole.length > max ? `${clean(whole.slice(0, max - 1))}…` : whole;
};
const secure = (link: string | null): string | null => (link && link.length <= 2000 && URL.canParse(link) && new URL(link).protocol === 'https:' ? link : null);

/** Le lieu écrit dans la fiche, puis les salles réservées qu'il ne nomme pas déjà (D-1256). */
export function placeOf(written: string, rooms: readonly string[]): string {
  // Mots entiers : « Salle 12 » ne nomme pas « Salle 1 ».
  const spoken = (text: string) => ` ${foldText(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const more = [...new Set(rooms)].filter((r) => !spoken(written).includes(spoken(r)));
  return [written, ...more].filter(Boolean).join(', ');
}

export function dayPageOf(work: MyWork, d: MyDay, week: boolean, more: ReadonlyMap<string, MeetingMore>): DayPage {
  const { today } = work;
  const review = weekReview(work, work, d);
  const places = new Map<string, { start: string | null; minutes: number | null }>([...d.entries.map((e) => [e.id, e] as const), ...d.tasks.map((t) => [t.id, t] as const)]);
  let left = 0;
  const kept = <T,>(rows: T[], max = DAY_ENTRIES_MAX): T[] => {
    left += Math.max(0, rows.length - max);
    return rows.slice(0, max);
  };
  const task = (l: Pick<ReviewLine, 'id' | 'title' | 'ref' | 'projectName' | 'dueOn' | 'dateLabel'>): DayPageTask => {
    const { start = null, minutes: time = null } = places.get(l.id) ?? {};
    // L'heure choisie se lit en premier ; avec une durée, elle dit aussi la fin (D-1391).
    const length = start !== null ? spanText(start, time) : time === null ? null : minutesText(time);
    // Sans code, la référence porte déjà le nom du projet.
    const notes = [start === null ? null : length, l.projectName && l.ref?.startsWith(l.projectName) ? null : l.projectName, start === null ? length : null, l.dueOn ? (l.dateLabel ? `${l.dateLabel} : ${nearDay(l.dueOn, today)}` : l.dueOn === today ? 'à rendre aujourd’hui' : `échéance ${nearDay(l.dueOn, today)}`) : null];
    return { title: words(l.title, 500), ref: l.ref && words(l.ref, 100), notes: words(notes.filter(Boolean).join(' · '), 1000), late: !l.dateLabel && l.dueOn !== null && l.dueOn < today };
  };
  const plan = dayView(d, today).today.filter((l) => !l.done).map((l) => ({ id: l.id, title: l.title, ref: l.item ? qualifiedRef({ code: l.item.projectCode }, l.item.ref) : null, projectName: l.item?.projectName ?? null, dueOn: l.dueOn }));
  const planned = new Set(d.entries.map((e) => e.id));
  const due = workRows(work, 'week').filter(({ e }) => e.date === today && !planned.has(e.id)).map(({ p, e }) => ({ id: e.id, title: e.title, ref: qualifiedRef(p.project, e.ref), projectName: p.project.name, dueOn: e.date, dateLabel: e.dateLabel }));
  const met = weekMeetings(work);
  const attended = new Set(met.map(({ m }) => m.item.id));
  const now = [...plan, ...due].filter((l) => !attended.has(l.id));
  const shown = new Set(now.map((l) => l.id));
  const meetingsOf = (date: string): DayPageMeeting[] =>
    met.filter(({ m }) => m.date === date).map(({ p, m }) => {
      const x = more.get(m.item.id);
      return {
        title: words(m.item.title, 500),
        ref: words(m.item.ref, 100),
        hours: words((m.away?.whole ?? meetingHoursText(m.hours)) || 'Toute la journée', 100),
        place: words(x?.place ?? '', 500),
        project: words(p.project.name, 500),
        link: secure(x?.link ?? null),
        agenda: (x?.agenda ?? []).slice(0, 50).map((a) => words(a, 500)),
      };
    });
  const days = [{ date: today, off: work.daysOff?.includes(today) === true, meetings: kept(meetingsOf(today)), tasks: kept(now.map(task)) }];
  if (week) for (const day of review.days) days.push({ date: day.date, off: day.off, meetings: kept(meetingsOf(day.date)), tasks: kept(day.lines.map(task)) });
  return { today, days, late: kept(review.late.filter((l) => !shown.has(l.id)).map(task)), left };
}
