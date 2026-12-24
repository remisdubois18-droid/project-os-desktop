/**
 * Jours à montrer autrement dans un calendrier (D-557 ; UC-16) : jour non travaillé de l'équipe, nom du jour férié, personnes absentes. Noyau pur.
 *
 * Une absence est une période « ne travaille pas » d'une personne sur un jour où l'équipe travaille ; un rythme à temps partiel n'en est pas une.
 */
import type { WorkcalSpan } from '../contracts/api/workcal';
import { frenchHolidays } from './public-holidays';
import { calendarFor, normalizeName, type ResolvedCalendar, type WorkcalCalendars } from './workcal-resolve';
import { workParts } from './workdays';

export interface DayMark {
  off: 'full' | 'half' | null;
  /** « Noël » ; `null` : pas un jour férié, ou un férié travaillé. */
  holiday: string | null;
  /** Personnes absentes toute la journée, puis en partie. */
  absent: { name: string; part: boolean }[];
}

const covering = (spans: readonly WorkcalSpan[], iso: string): WorkcalSpan | undefined => spans.find((s) => s.from <= iso && iso <= s.to);

/** `people` : noms à surveiller (les responsables du projet) ; `team` : jours de l'équipe, déjà résolus. */
export function dayMark(iso: string, team: ResolvedCalendar, calendars: WorkcalCalendars, people: ReadonlySet<string>): DayMark {
  const { am, pm } = workParts(team.calendar, iso);
  const off = am && pm ? null : am || pm ? 'half' : 'full';
  const holiday = off === 'full' && isTeamHoliday(iso, team) ? (frenchHolidays(Number(iso.slice(0, 4)), { alsaceMoselle: true }).find((h) => h.date === iso)?.label ?? null) : null;
  const known = [...calendars.people, ...(calendars.project?.people ?? []).filter((p) => !calendars.people.some((x) => normalizeName(x.name) === normalizeName(p.name)))];
  const absent =
    off === 'full'
      ? []
      : known.flatMap((p) => {
          const name = [p.name, ...(p.otherNames ?? [])].map(normalizeName).find((n) => people.has(n));
          if (name === undefined || !covering(p.off, iso)) return [];
          // Un jour rendu travaillé par exception l'emporte sur la période d'absence : le calendrier de la personne décide.
          const day = workParts(calendarFor(name, calendars).calendar, iso);
          return day.am && day.pm ? [] : [{ name, part: day.am || day.pm }];
        });
  return { off, holiday, absent: absent.sort((a, b) => Number(a.part) - Number(b.part) || a.name.localeCompare(b.name, 'fr')) };
}

/** Le jour est dans les fériés retenus par l'équipe (un férié retiré, ou d'Alsace-Moselle non choisi, n'est pas nommé). */
function isTeamHoliday(iso: string, team: ResolvedCalendar): boolean {
  const days = team.calendar.holidays?.(Number(iso.slice(0, 4)));
  return !!days && days.has(Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000));
}
