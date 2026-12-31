/**
 * **Lecteur serveur unique** des jours de travail (CAL-b, D-142) : toute lecture des tables `workcal_*` passe ici, jamais par une requête
 * recopiée ailleurs. Le serveur résout lui-même le calendrier (`readCalendarOf`) ; il ne fait jamais confiance à un calendrier envoyé par
 * l'écran. Un module consommateur (règles d'échéance, charge, prêt…) ajoute son exception nominative dans `scripts/check-boundaries.mjs`
 * pour importer ce fichier, avec passage.
 */
import { PosError } from '../../../core/contracts/errors';
import type { Db } from '../../db/sqlite';
import type { WorkcalCarried, WorkcalPart, WorkcalPerson, WorkcalProjectCalendar, WorkcalProjectDays, WorkcalProjectEntry, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSelf, WorkcalSpan, WorkcalState, WorkcalTeam, WorkcalWithdrawn } from '../../../core/contracts/api/workcal';
import { parseLentCopy, type LentCopyRow } from '../../../core/domain/workcal-lent';
import { followsTeam, PROJECT_DAYS_UNREADABLE, readProjectDays, withProjectDays } from '../../../core/domain/workcal-project';
import { HOLIDAYS_ARE_HYPOTHESIS } from '../../../core/domain/public-holidays';
import { workdayFrom } from '../../../core/domain/workdays';
import { calendarFor, calendarsOf, followPeople, type CalendarOptions, type ResolvedCalendar, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { personResolver } from '../../../core/people';
import { readJson } from '../../util/json';
import { readPeopleDirectory } from '../people/read';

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
  updated_at: string;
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
/** Une absence au moins est gardée (fiche « Durées de conservation »). */
export const hasAbsence = (db: Db): boolean => db.get("SELECT 1 AS x FROM workcal_person_days WHERE removed_at IS NULL AND kind = 'off' LIMIT 1") !== undefined;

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

/**
 * Lignes des personnes (actives et retirées), avec le nom affiché : celui du compte rattaché, sinon le nom saisi, qui suit la personne renommée ou
 * fusionnée (`followPeople`). `others` : ses autres écritures, pour la seule ligne comptée. `outdated` : jours de la personne remplacés par une
 * saisie plus récente, faite sous un autre de ses noms ; ils ne se montrent ni ne comptent.
 */
export function readPersonRows(db: Db): { people: PersonRow[]; days: PersonDayRow[]; rhythms: PersonRhythmRow[]; names: Map<string, string>; others: Map<string, string[]>; outdated: ReadonlySet<string> } {
  const people = db.all<PersonRow>('SELECT id, name, account, rhythm, removed_at, removed_by, updated_at FROM workcal_people ORDER BY name, id');
  const accounts = new Map<string, string>(); // V1 individuelle (D-313) : aucun compte
  const live = people.filter((p) => p.removed_at === null);
  const followed = followPeople(live, personResolver(readPeopleDirectory(db)));
  const shown = new Set(followed.map((p) => p.id));
  const names = new Map([...people, ...followed].map((p) => [p.id, p.account !== null ? (accounts.get(p.account) ?? p.account) : p.name]));
  return {
    people,
    names,
    others: new Map(followed.flatMap((p) => (p.otherNames ? [[p.id, p.otherNames] as const] : []))),
    outdated: new Set(live.filter((p) => !shown.has(p.id)).map((p) => p.id)),
    days: db.all<PersonDayRow>('SELECT id, person, kind, from_day, to_day, part, removed_at, removed_by FROM workcal_person_days ORDER BY person, from_day, to_day, part'),
    rhythms: db.all<PersonRhythmRow>('SELECT id, person, from_day, rhythm, removed_at, removed_by FROM workcal_person_rhythms ORDER BY person, from_day'),
  };
}

/** Jours des personnes que `view` lit : toutes, ou celle du compte (`account`). Dates retirées comprises, restaurables. */
function peopleOf(db: Db, view: PeopleView | null): { people: WorkcalPerson[]; withdrawn: WorkcalWithdrawn[] } {
  const rows = readPersonRows(db);
  const readable = view === null || view.seeAll;
  const mine = rows.people.filter((p) => p.removed_at === null && readable && !rows.outdated.has(p.id));
  const people: WorkcalPerson[] = mine
    .map((p) => {
      const days = rows.days.filter((d) => d.person === p.id && d.removed_at === null);
      const periods: WorkcalRhythmPeriod[] = rows.rhythms.filter((r) => r.person === p.id && r.removed_at === null).map((r) => ({ from: r.from_day, rhythm: parseRhythm(r.rhythm) }));
      // Dernier rythme saisi, même futur (compatibilité d'affichage) : il ne sert plus à compter dès qu'une période existe (CAL-r, Demande R1).
      const latest = periods.length === 0 ? null : periods[periods.length - 1]!.rhythm;
      const otherNames = rows.others.get(p.id);
      return { name: rows.names.get(p.id)!, ...(otherNames ? { otherNames } : {}), account: p.account, rhythm: latest, rhythms: periods, off: days.filter((d) => d.kind === 'off').map(span).sort(order), worked: days.filter((d) => d.kind === 'worked').map(span).sort(order) };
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
  const self: WorkcalSelf = view?.self ?? { name: '' };
  const carried = readCarried(db);
  const projects = readProjectEntries(db);
  return { team: teamOf(team, days, rhythms), people, self, project: null, ...(carried.length > 0 ? { carried } : {}), ...(projects.length > 0 ? { projects } : {}), withdrawn, holidaysConfirmed: !HOLIDAYS_ARE_HYPOTHESIS };
}

/* ------------------------------------------------------------------ Projets tenus par un prêt (CAL-i) ---------- */

const hasTable = (db: Db, name: string): boolean => !!db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", name);

/**
 * Ce poste tient-il ce projet par un prêt ? La ligne la plus récente de `project_relays` (table propre au poste, lue en lecture seule ; absente = aucun
 * prêt) porte `role = 'holds'` et `kind = 'lend'`, qu'elle soit ouverte ou fermée par « Rendre » (copie rendue, F3D). Une **reprise sans accord**
 * (`kind = 'takeover'`) n'est pas un prêt : la copie reçue est ignorée (point (k)).
 */
export function heldByLend(db: Db, projectId: string): boolean {
  if (!hasTable(db, 'project_relays')) return false;
  const latest = db.get<{ role: string; kind: string }>('SELECT role, kind FROM project_relays WHERE project_id = ? ORDER BY opened_at DESC, rowid DESC LIMIT 1', projectId);
  return latest?.role === 'holds' && latest.kind === 'lend';
}

type CarriedRead = { state: 'none' } | { state: 'ok'; calendar: WorkcalProjectCalendar } | { state: 'unreadable' };

function readCarried1(db: Db, projectId: string): CarriedRead {
  if (!heldByLend(db, projectId) || !hasTable(db, 'workcal_project_copies')) return { state: 'none' };
  const rows = db.all<LentCopyRow>('SELECT kind, name, data FROM workcal_project_copies WHERE project_id = ? ORDER BY kind, name', projectId);
  if (rows.length === 0) return { state: 'none' }; // prêt fait avant la mise à jour : aucun jour porté, les calendriers communs servent
  try {
    const calendar = parseLentCopy(rows);
    return { state: 'ok', calendar: { ...calendar, people: followPeople(calendar.people, personResolver(readPeopleDirectory(db))) } };
  } catch {
    return { state: 'unreadable' };
  }
}

/** `'carried'` (copie lisible), `'unreadable'` (copie illisible) ou `null` (ce poste ne tient pas ce projet par un prêt, ou sans copie). Sert au bandeau. */
export function carriedStateOf(db: Db, projectId: string): 'carried' | 'unreadable' | null {
  const c = readCarried1(db, projectId);
  return c.state === 'ok' ? 'carried' : c.state === 'unreadable' ? 'unreadable' : null;
}

/** Les projets tenus par un prêt sur ce poste avec leur calendrier porté (`null` : illisible). */
function readCarried(db: Db): WorkcalCarried[] {
  if (!hasTable(db, 'project_relays') || !hasTable(db, 'workcal_project_copies')) return [];
  const out: WorkcalCarried[] = [];
  for (const { project_id } of db.all<{ project_id: string }>('SELECT DISTINCT project_id FROM project_relays ORDER BY project_id')) {
    const c = readCarried1(db, project_id);
    if (c.state === 'ok') out.push({ projectId: project_id, calendar: c.calendar });
    else if (c.state === 'unreadable') out.push({ projectId: project_id, calendar: null });
  }
  return out;
}

/* ------------------------------------------------------------------ Jours propres à un projet (D-1367) ---------- */

interface ProjectDaysRow {
  project_id: string;
  rhythm: string | null;
  closed: string;
  worked: string;
  open_on_closures: number;
  open_on_holidays: number;
  everyone: number;
}
const daysOfRow = (r: ProjectDaysRow): WorkcalProjectDays | null =>
  readProjectDays({ rhythm: r.rhythm === null ? null : readJson(r.rhythm), closed: readJson(r.closed), worked: readJson(r.worked), openOnClosures: r.open_on_closures === 1, openOnHolidays: r.open_on_holidays === 1, everyone: r.everyone === 1 });

/** Jours propres à un projet ; `undefined` : aucun, il suit l'équipe ; `null` : illisibles. */
export function projectDaysOf(db: Db, projectId: string): WorkcalProjectDays | null | undefined {
  if (!hasTable(db, 'workcal_project_days')) return undefined;
  const row = db.get<ProjectDaysRow>('SELECT * FROM workcal_project_days WHERE project_id = ?', projectId);
  if (!row) return undefined;
  const days = daysOfRow(row);
  return days && followsTeam(days) ? undefined : days;
}

function readProjectEntries(db: Db): WorkcalProjectEntry[] {
  if (!hasTable(db, 'workcal_project_days')) return [];
  return db
    .all<ProjectDaysRow>('SELECT * FROM workcal_project_days ORDER BY project_id')
    .map((r) => ({ projectId: r.project_id, days: daysOfRow(r) }))
    .filter((e) => e.days === null || !followsTeam(e.days));
}

/** Ce projet se compte-t-il avec d'autres jours que les jours communs (prêt, jours propres) ? */
export const hasOwnDays = (db: Db, projectId: string): boolean => carriedStateOf(db, projectId) !== null || projectDaysOf(db, projectId) !== undefined;

export const CARRIED_UNREADABLE = 'Les jours de travail portés par ce prêt ne se lisent pas : ce poste ne compte avec aucun autre jour à leur place.';

export interface ReadOptions {
  /**
   * Le projet pour lequel on compte (CAL-i). Tenu par un prêt : `{ team, people: [], project: copie }` — **seuls les jours portés comptent** pour ce projet,
   * les personnes notées sur ce poste (celle de l'emprunteur comprise) n'y servent pas (« Marie compte alors comme Paul »). Copie illisible :
   * `PosError` `VALIDATION` (`carried_unreadable`), jamais un repli sur les jours de l'emprunteur. Sans projet, ou projet non tenu par un prêt : inchangé.
   * Jours propres au projet (D-1367) : posés par-dessus, avec le même refus s'ils sont illisibles.
   */
  readonly projectId?: string | undefined;
}

/** Les calendriers que `calendarFor` lit, d'après la base (jamais d'après l'écran). */
export function readCalendars(db: Db, options: ReadOptions = {}): WorkcalCalendars {
  const state = readWorkcal(db);
  const common = calendarsOf(state);
  if (options.projectId === undefined) return common;
  const carried = readCarried1(db, options.projectId);
  if (carried.state === 'unreadable') throw new PosError('VALIDATION', CARRIED_UNREADABLE, { reason: 'carried_unreadable' });
  const base = carried.state === 'none' ? common : { team: common.team, people: [], project: carried.calendar };
  const own = projectDaysOf(db, options.projectId);
  if (own === undefined) return base;
  if (own === null) throw new PosError('VALIDATION', PROJECT_DAYS_UNREADABLE, { reason: 'project_days_unreadable' });
  return withProjectDays(base, own);
}

/**
 * Calendrier résolu par le serveur pour `name` (personne → projet porté → équipe → départ). `asOf` : le jour auquel on compte
 * (gardé pour les appelants ; depuis CAL-r, chaque jour compté prend le rythme en vigueur ce jour-là). `projectId` : voir `ReadOptions`.
 */
export function readCalendarOf(db: Db, name: string | null | undefined, options: CalendarOptions & ReadOptions = {}): ResolvedCalendar {
  const { projectId, ...calendarOptions } = options;
  return calendarFor(name, readCalendars(db, { projectId }), calendarOptions);
}

/** Échéance posée « dans n jours » par un automatisme (D-868) ou un passage de statut (D-1424) : ce jour, ou le premier jour de travail qui suit. */
export function dueOnWorkday(db: Db, projectId: string, person: unknown, day: string): string {
  try {
    return workdayFrom(readCalendarOf(db, typeof person === 'string' ? person : null, { projectId }).calendar, day);
  } catch {
    return day; // jours de travail illisibles, ou plus aucun jour de travail
  }
}
