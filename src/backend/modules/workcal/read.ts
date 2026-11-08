/**
 * **Lecteur serveur unique** des jours de travail (CAL-b, D-142) : toute lecture des tables `workcal_*` passe ici, jamais par une requête
 * recopiée ailleurs. Le serveur résout lui-même le calendrier (`readCalendarOf`) ; il ne fait jamais confiance à un calendrier envoyé par
 * l'écran. Un module consommateur (règles d'échéance, charge, prêt…) ajoute son exception nominative dans `scripts/check-boundaries.mjs`
 * pour importer ce fichier, avec passage.
 */
import type { Db } from '../../db/sqlite';
import type { WorkcalPart, WorkcalPerson, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSelf, WorkcalSpan, WorkcalState, WorkcalTeam, WorkcalWithdrawn } from '../../../core/contracts/api/workcal';
import { HOLIDAYS_ARE_HYPOTHESIS } from '../../../core/domain/public-holidays';
import { calendarFor, calendarsOf, type CalendarOptions, type ResolvedCalendar, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';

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
export interface TeamRhythmRow {
  id: string;
  from_day: string;
  rhythm: string | null;
  removed_at: string | null;
  removed_by: string | null;
}
export interface PersonRow {
  id: string;
  name: string;
  account: string | null;
  rhythm: string | null;
  removed_at: string | null;
  removed_by: string | null;
}
export interface PersonDayRow {
  id: string;
  person: string;
  kind: 'off' | 'worked';
  from_day: string;
  to_day: string;
  part: WorkcalPart;
  removed_at: string | null;
  removed_by: string | null;
}

export interface PersonRhythmRow {
  id: string;
  person: string;
  from_day: string;
  rhythm: string | null;
  removed_at: string | null;
  removed_by: string | null;
}

export const TEAM_ID = 'team';
/** Ce que le compte qui lit a le droit de voir des jours des personnes (D-136 Q2) : tout, ou seulement la sienne. */
export interface PeopleView {
  seeAll: boolean;
  self: WorkcalSelf;
}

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
export function readTeamRows(db: Db): { team: TeamRow | undefined; days: TeamDayRow[]; rhythms: TeamRhythmRow[] } {
  return {
    rhythms: db.all<TeamRhythmRow>('SELECT id, from_day, rhythm, removed_at, removed_by FROM workcal_team_rhythms ORDER BY from_day'),
    team: db.get<TeamRow>('SELECT * FROM workcal_team WHERE id = ?', TEAM_ID),
    days: db.all<TeamDayRow>('SELECT id, kind, from_day, to_day, part, key, removed_at, removed_by FROM workcal_team_days ORDER BY from_day, to_day, part, kind, key'),
  };
}

function teamOf(team: TeamRow | undefined, days: TeamDayRow[], rhythms: TeamRhythmRow[]): WorkcalTeam {
  const live = days.filter((d) => d.removed_at === null);
  return {
    source: team ? 'team' : 'default',
    rhythm: parseRhythm(team?.rhythm ?? null),
    rhythms: rhythms.filter((r) => r.removed_at === null).map((r) => ({ from: r.from_day, rhythm: parseRhythm(r.rhythm) })),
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

/** Lignes des personnes (actives et retirées), avec le nom affiché : celui du compte rattaché, sinon le nom saisi. */
export function readPersonRows(db: Db): { people: PersonRow[]; days: PersonDayRow[]; rhythms: PersonRhythmRow[]; names: Map<string, string> } {
  const people = db.all<PersonRow>('SELECT id, name, account, rhythm, removed_at, removed_by FROM workcal_people ORDER BY name, id');
  const accounts = new Map(db.all<{ id: string; name: string }>('SELECT id, name FROM access_accounts').map((a) => [a.id, a.name]));
  const names = new Map(people.map((p) => [p.id, p.account !== null ? (accounts.get(p.account) ?? p.account) : p.name]));
  return {
    people,
    names,
    days: db.all<PersonDayRow>('SELECT id, person, kind, from_day, to_day, part, removed_at, removed_by FROM workcal_person_days ORDER BY person, from_day, to_day, part'),
    rhythms: db.all<PersonRhythmRow>('SELECT id, person, from_day, rhythm, removed_at, removed_by FROM workcal_person_rhythms ORDER BY person, from_day'),
  };
}

/** Jours des personnes que `view` lit : toutes, ou celle du compte (`account`). Dates retirées comprises, restaurables. */
function peopleOf(db: Db, view: PeopleView | null): { people: WorkcalPerson[]; withdrawn: WorkcalWithdrawn[] } {
  const rows = readPersonRows(db);
  const readable = (p: PersonRow): boolean => view === null || view.seeAll || (p.account !== null && p.account === view.self.accountId);
  const mine = rows.people.filter((p) => p.removed_at === null && readable(p));
  const people: WorkcalPerson[] = mine
    .map((p) => {
      const days = rows.days.filter((d) => d.person === p.id && d.removed_at === null);
      const periods: WorkcalRhythmPeriod[] = rows.rhythms.filter((r) => r.person === p.id && r.removed_at === null).map((r) => ({ from: r.from_day, rhythm: parseRhythm(r.rhythm) }));
      // Dernier rythme saisi, même futur (compatibilité d'affichage) : il ne sert plus à compter dès qu'une période existe (CAL-r, Demande R1).
      const latest = periods.length === 0 ? null : periods[periods.length - 1]!.rhythm;
      return { name: rows.names.get(p.id)!, account: p.account, rhythm: latest, rhythms: periods, off: days.filter((d) => d.kind === 'off').map(span).sort(order), worked: days.filter((d) => d.kind === 'worked').map(span).sort(order) };
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const keep = new Set(mine.map((p) => p.id));
  const accountOf = new Map(rows.people.map((p) => [p.id, p.account]));
  const withdrawn: WorkcalWithdrawn[] = [
    ...rows.days
      .filter((d) => d.removed_at !== null && keep.has(d.person))
      .map((d) => ({ scope: 'person' as const, person: rows.names.get(d.person)!, account: accountOf.get(d.person) ?? null, kind: d.kind, from: d.from_day, to: d.to_day, part: d.part, key: '', removedAt: d.removed_at!, removedBy: d.removed_by ?? '' })),
    ...rows.rhythms
      .filter((r) => r.removed_at !== null && keep.has(r.person))
      .map((r) => ({ scope: 'person' as const, person: rows.names.get(r.person)!, account: accountOf.get(r.person) ?? null, kind: 'rhythm' as const, from: r.from_day, to: r.from_day, part: 'day' as const, key: '', removedAt: r.removed_at!, removedBy: r.removed_by ?? '' })),
  ];
  return { people, withdrawn };
}

/** Jours de toutes les personnes et dates retirées (`workcal.people`) : le droit est décidé par l'appelant. */
export function readPeople(db: Db): { people: WorkcalPerson[]; withdrawn: WorkcalWithdrawn[] } {
  return peopleOf(db, null);
}

/**
 * État complet (`workcal.get`) : équipe (tout le monde), personnes **que ce compte lit** (`view`), projet porté (`null` jusqu'à CAL-i), dates
 * retirées. Sans `view` : toutes les personnes (lecture du serveur lui-même, jamais rendue telle quelle à un compte).
 */
export function readWorkcal(db: Db, view: PeopleView | null = null): WorkcalState {
  const { team, days, rhythms } = readTeamRows(db);
  const { people, withdrawn: personWithdrawn } = peopleOf(db, view);
  const withdrawn: WorkcalWithdrawn[] = [
    ...days
      .filter((d) => d.removed_at !== null)
      .map((d) => ({ scope: 'team' as const, person: null, account: null, kind: d.kind === 'holiday_off' ? ('holiday' as const) : d.kind, from: d.from_day, to: d.to_day, part: d.part, key: d.key, removedAt: d.removed_at!, removedBy: d.removed_by ?? '' })),
    ...rhythms
      .filter((r) => r.removed_at !== null)
      .map((r) => ({ scope: 'team' as const, person: null, account: null, kind: 'rhythm' as const, from: r.from_day, to: r.from_day, part: 'day' as const, key: '', removedAt: r.removed_at!, removedBy: r.removed_by ?? '', rhythm: parseRhythm(r.rhythm) })),
    ...personWithdrawn,
  ];
  const self: WorkcalSelf = view?.self ?? { accountId: null, name: '', team: false, admin: false };
  return { team: teamOf(team, days, rhythms), people, self, project: null, withdrawn, holidaysConfirmed: !HOLIDAYS_ARE_HYPOTHESIS };
}

/** Les calendriers que `calendarFor` lit, d'après la base (jamais d'après l'écran). */
export function readCalendars(db: Db): WorkcalCalendars {
  return calendarsOf(readWorkcal(db));
}

/**
 * Calendrier résolu par le serveur pour `name` (personne → projet porté → équipe → départ). `asOf` : le jour auquel on compte
 * (gardé pour les appelants ; depuis CAL-r, chaque jour compté prend le rythme en vigueur ce jour-là).
 */
export function readCalendarOf(db: Db, name: string | null | undefined, options: CalendarOptions = {}): ResolvedCalendar {
  return calendarFor(name, readCalendars(db), options);
}
