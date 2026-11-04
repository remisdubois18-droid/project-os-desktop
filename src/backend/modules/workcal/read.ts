/**
 * **Lecteur serveur unique** des jours de travail (CAL-b, D-142) : toute lecture des tables `workcal_*` passe ici, jamais par une requête
 * recopiée ailleurs. Le serveur résout lui-même le calendrier (`readCalendarOf`) ; il ne fait jamais confiance à un calendrier envoyé par
 * l'écran. Un module consommateur (règles d'échéance, charge, prêt…) ajoute son exception nominative dans `scripts/check-boundaries.mjs`
 * pour importer ce fichier, avec passage.
 */
import type { Db } from '../../db/sqlite';
import type { WorkcalPart, WorkcalPerson, WorkcalRhythm, WorkcalSpan, WorkcalState, WorkcalTeam, WorkcalWithdrawn } from '../../../core/contracts/api/workcal';
import { HOLIDAYS_ARE_HYPOTHESIS } from '../../../core/domain/public-holidays';
import { calendarFor, calendarsOf, type ResolvedCalendar, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';

export interface TeamRow {
  id: string;
  rhythm: string | null;
  alsace_moselle: number;
  updated_at: string;
  updated_by: string;
}
export interface TeamDayRow {
  id: string;
  kind: 'closed' | 'worked' | 'holiday_off';
  from_day: string;
  to_day: string;
  part: WorkcalPart;
  key: string;
  removed_at: string | null;
  removed_by: string | null;
}
interface PersonRow {
  id: string;
  name: string;
  rhythm: string | null;
  removed_at: string | null;
  removed_by: string | null;
}
interface PersonDayRow {
  person: string;
  kind: 'off' | 'worked';
  from_day: string;
  to_day: string;
  part: WorkcalPart;
  removed_at: string | null;
  removed_by: string | null;
}

export const TEAM_ID = 'team';

/** Rythme lu d'une ligne : un contenu illisible se lit « lundi à vendredi » (le noyau a jugé la forme à l'écriture). */
export function parseRhythm(text: string | null): WorkcalRhythm | null {
  if (text === null) return null;
  try {
    const v = JSON.parse(text) as WorkcalRhythm;
    if (!Array.isArray(v.weeks) || v.weeks.length < 1 || v.weeks.length > 2) return null;
    return { weeks: v.weeks.map((w) => w.map((d) => ({ day: d.day, part: d.part }))), anchor: typeof v.anchor === 'string' ? v.anchor : null };
  } catch {
    return null;
  }
}

const span = (r: { from_day: string; to_day: string; part: WorkcalPart }): WorkcalSpan => ({ from: r.from_day, to: r.to_day, part: r.part });
const order = (a: WorkcalSpan, b: WorkcalSpan): number => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : a.part < b.part ? -1 : a.part > b.part ? 1 : 0);

/** Lignes de l'équipe (actives et retirées). */
export function readTeamRows(db: Db): { team: TeamRow | undefined; days: TeamDayRow[] } {
  return {
    team: db.get<TeamRow>('SELECT * FROM workcal_team WHERE id = ?', TEAM_ID),
    days: db.all<TeamDayRow>('SELECT id, kind, from_day, to_day, part, key, removed_at, removed_by FROM workcal_team_days ORDER BY from_day, to_day, part, kind, key'),
  };
}

function teamOf(team: TeamRow | undefined, days: TeamDayRow[]): WorkcalTeam {
  const live = days.filter((d) => d.removed_at === null);
  return {
    source: team ? 'team' : 'default',
    rhythm: parseRhythm(team?.rhythm ?? null),
    closed: live.filter((d) => d.kind === 'closed').map(span).sort(order),
    worked: live.filter((d) => d.kind === 'worked').map(span).sort(order),
    alsaceMoselle: team?.alsace_moselle === 1,
    holidaysOff: live
      .filter((d) => d.kind === 'holiday_off')
      .map((d) => ({ year: Number(d.from_day.slice(0, 4)), key: d.key }))
      .sort((a, b) => a.year - b.year || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
    updatedAt: team?.updated_at ?? null,
    updatedBy: team?.updated_by ?? null,
  };
}

/** État complet (`workcal.get`) : équipe, personnes (vide jusqu'à CAL-c), projet porté (`null` jusqu'à CAL-i), dates retirées. */
export function readWorkcal(db: Db): WorkcalState {
  const { team, days } = readTeamRows(db);
  const peopleRows = db.all<PersonRow>('SELECT id, name, rhythm, removed_at, removed_by FROM workcal_people ORDER BY name');
  const personDays = db.all<PersonDayRow>('SELECT person, kind, from_day, to_day, part, removed_at, removed_by FROM workcal_person_days ORDER BY person, from_day, to_day, part');
  const people: WorkcalPerson[] = peopleRows
    .filter((p) => p.removed_at === null)
    .map((p) => {
      const mine = personDays.filter((d) => d.person === p.name && d.removed_at === null);
      return { name: p.name, rhythm: parseRhythm(p.rhythm), off: mine.filter((d) => d.kind === 'off').map(span).sort(order), worked: mine.filter((d) => d.kind === 'worked').map(span).sort(order) };
    });
  const withdrawn: WorkcalWithdrawn[] = [
    ...days
      .filter((d) => d.removed_at !== null)
      .map((d) => ({ scope: 'team' as const, person: null, kind: d.kind === 'holiday_off' ? ('holiday' as const) : d.kind, from: d.from_day, to: d.to_day, part: d.part, key: d.key, removedAt: d.removed_at!, removedBy: d.removed_by ?? '' })),
    ...personDays
      .filter((d) => d.removed_at !== null)
      .map((d) => ({ scope: 'person' as const, person: d.person, kind: d.kind, from: d.from_day, to: d.to_day, part: d.part, key: '', removedAt: d.removed_at!, removedBy: d.removed_by ?? '' })),
  ];
  return { team: teamOf(team, days), people, project: null, withdrawn, holidaysConfirmed: !HOLIDAYS_ARE_HYPOTHESIS };
}

/** Les calendriers que `calendarFor` lit, d'après la base (jamais d'après l'écran). */
export function readCalendars(db: Db): WorkcalCalendars {
  return calendarsOf(readWorkcal(db));
}

/** Calendrier résolu par le serveur pour `name` (personne → projet porté → équipe → départ). */
export function readCalendarOf(db: Db, name: string | null | undefined): ResolvedCalendar {
  return calendarFor(name, readCalendars(db));
}
