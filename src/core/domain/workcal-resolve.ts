/**
 * Résolution unique du calendrier de travail (CAL-b, D-136 Q1, D-142 ; PD-5) : **une seule fonction pure**, `calendarFor`, que tous
 * les lots consommateurs appellent (règles d'échéance, rappels, charge, planning, prêt). Ni horloge, ni réseau, ni lecture d'un
 * réglage : les calendriers lus sont passés en paramètre.
 *
 * Ordre : personne (de l'espace) → projet porté → équipe → départ lundi-vendredi (fériés de métropole proposés d'office).
 *   - la personne garde son rythme (sinon celui du calendrier de base) ;
 *   - **les fermetures et fériés du calendrier de base valent aussi pour elle, sauf jour noté travaillé** (Q1) ; ses absences s'y
 *     ajoutent ; un jour « travaillé quand même » de l'équipe vaut pour elle, sauf une absence qu'elle a notée ce jour-là ;
 *   - calendrier de base : celui du projet porté s'il y en a un (CAL-i), sinon celui de l'équipe, sinon le départ ;
 *   - un nom sans jours renseignés (prestataire) ou absent : les jours de base.
 *
 * Règle des noms (PD-5, ratifiée par ORCH) : espaces de bord retirés, rien d'autre (ni casse, ni accents) — celle de
 * `finance/workload.ts:2-3`. Le serveur résout lui-même le calendrier d'une carte ; un calendrier envoyé par l'écran n'est jamais lu.
 */
import type { WorkcalOrigin, WorkcalPerson, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSpan, WorkcalState, WorkcalTeam } from '../contracts/api/workcal';
import { dayNumber } from './dates';
import { HOLIDAY_KEYS, holidayDates } from './public-holidays';
import { createWorkCalendar, type ClosedRange, type RhythmDay, type WorkCalendar } from './workdays';

/** Jours de départ (Q3) : lundi à vendredi. */
export const DEFAULT_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5];

/** `openOnHolidays` : aucun férié ne ferme ces jours (projet qui travaille les jours fériés, D-1367). */
export type TeamCalendarData = Pick<WorkcalTeam, 'rhythm' | 'rhythms' | 'closed' | 'worked' | 'alsaceMoselle' | 'holidaysOff'> & { readonly openOnHolidays?: boolean };
export type PersonCalendarData = Pick<WorkcalPerson, 'name' | 'rhythm' | 'off' | 'worked'> & { readonly rhythms?: readonly WorkcalRhythmPeriod[]; readonly account?: string | null; readonly otherNames?: readonly string[] };

/** Ce que `calendarFor` lit : les jours de l'équipe (`null` : rien de réglé), des personnes, le calendrier porté par un projet. */
export interface WorkcalCalendars {
  readonly team: TeamCalendarData | null;
  readonly people: readonly PersonCalendarData[];
  readonly project: { readonly team: TeamCalendarData; readonly people: readonly PersonCalendarData[] } | null;
}

export interface ResolvedCalendar {
  readonly calendar: WorkCalendar;
  /** D'où viennent les jours comptés (l'écran le dit). */
  readonly origin: WorkcalOrigin;
  /** Nom de la personne dont les jours ont servi, sinon `null`. */
  readonly person: string | null;
  /** Qui décide de ce jour : sa personne, le projet porté, l'équipe (fermeture, férié, jour travaillé) ou le départ. */
  originOf(iso: string): WorkcalOrigin;
}

/** Règle unique de comparaison des noms (PD-5) : espaces de bord retirés. */
export function normalizeName(name: string | null | undefined): string {
  return typeof name === 'string' ? name.trim() : '';
}

export function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normalizeName(a);
  return x !== '' && x === normalizeName(b);
}

export const MIXED_SCRIPTS_PHRASE = 'Ce nom mêle plusieurs alphabets qui se ressemblent (latin, cyrillique, grec) : écrivez-le dans un seul.';
/**
 * Un nom qui mêle les alphabets latin, cyrillique et grec : leurs lettres se ressemblent à l'œil (« Ана » cyrillique et « Ana » latin), ce qui
 * sert à se faire passer pour quelqu'un d'autre. On refuse ce mélange ; un nom écrit dans un seul de ces alphabets, ou dans un autre système
 * d'écriture, passe normalement.
 */
export function mixesConfusableScripts(name: string): boolean {
  return [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u].filter((re) => re.test(name)).length > 1;
}

/** Les calendriers lus d'un état `workcal.get` (équipe jamais réglée : `null`, donc départ). */
export function calendarsOf(state: Pick<WorkcalState, 'team' | 'people' | 'project'>): WorkcalCalendars {
  return { team: state.team.source === 'default' ? null : state.team, people: state.people, project: state.project };
}

type RhythmInput = { weeks: RhythmDay[][]; anchor?: string } | { weekdays: readonly number[] };
const rhythmInput = (r: WorkcalRhythm): { weeks: RhythmDay[][]; anchor?: string } => {
  const weeks = r.weeks.map((w) => w.map((d) => ({ day: d.day, part: d.part })));
  return r.anchor === null ? { weeks } : { weeks, anchor: r.anchor };
};
const ranges = (spans: readonly WorkcalSpan[]): ClosedRange[] => spans.map((s) => ({ from: s.from, to: s.to, part: s.part }));

/** Les jours du `base` (journées entières) privés des journées entières d'absence de la personne : intervalle par intervalle. */
export function subtractOff(base: readonly WorkcalSpan[], off: readonly WorkcalSpan[]): ClosedRange[] {
  let current = base.map((s) => ({ from: dayNumber(s.from), to: dayNumber(s.to), part: s.part }));
  for (const o of off) {
    if (o.part !== 'day') continue;
    const [of, ot] = [dayNumber(o.from), dayNumber(o.to)];
    current = current.flatMap((c) => {
      if (ot < c.from || of > c.to) return [c];
      const out = [];
      if (of > c.from) out.push({ ...c, to: of - 1 });
      if (ot < c.to) out.push({ ...c, from: ot + 1 });
      return out;
    });
  }
  return current.map((c) => ({ from: isoOf(c.from), to: isoOf(c.to), part: c.part }));
}
const isoOf = (n: number): string => {
  const d = new Date(n * 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

function holidaysOf(team: TeamCalendarData | null): (year: number) => string[] {
  if (team?.openOnHolidays === true) return () => [];
  const alsaceMoselle = team?.alsaceMoselle === true;
  return (year) =>
    holidayDates(year, {
      alsaceMoselle,
      removed: (team?.holidaysOff ?? []).filter((h) => h.year === year && HOLIDAY_KEYS.includes(h.key)).map((h) => h.key),
    });
}

const covers = (spans: readonly { from: string; to: string }[], iso: string): boolean => spans.some((s) => s.from <= iso && iso <= s.to);

/**
 * Options de `calendarFor`. `asOf` est conservé pour les appelants (signatures inchangées) : pour une personne qui a au moins une période de
 * rythme (CAL-r), il n'a plus d'effet, car le calendrier rendu porte **toutes** ses périodes et chaque jour compté prend la sienne. Il ne sert
 * plus qu'à une personne sans période, qui n'a que l'ancien rythme unique `rhythm` (compatibilité CAL-b).
 */
export interface CalendarOptions {
  readonly asOf?: string;
}

/** Rythme de la période en vigueur le jour `iso` (la dernière commencée ce jour-là), `undefined` avant la première période. */
function periodAt(periods: readonly WorkcalRhythmPeriod[], iso: string): WorkcalRhythmPeriod | undefined {
  let found: WorkcalRhythmPeriod | undefined;
  for (const p of periods) if (p.from <= iso && (!found || p.from >= found.from)) found = p;
  return found;
}

/**
 * Rythme **propre** de la personne en vigueur le jour `asOf` (CAL-c : « le passé garde l'ancien ») : la dernière période commencée ce jour-là
 * (`rhythm` `null` : celui du calendrier de base), `undefined` si aucune période n'a commencé (le rythme de base). Sans `asOf` : la plus récente.
 * Sans périodes, le rythme unique `rhythm` de la personne (compatibilité CAL-b).
 */
export function personRhythmAt(person: PersonCalendarData | null, asOf?: string): WorkcalRhythm | null | undefined {
  if (!person) return undefined;
  const periods = [...(person.rhythms ?? [])].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  if (periods.length === 0) return person.rhythm ?? undefined;
  const inForce = asOf === undefined ? periods[periods.length - 1] : [...periods].reverse().find((p) => p.from <= asOf);
  return inForce ? inForce.rhythm : undefined;
}

/**
 * La ligne de jours qui vaut pour ce nom. Une autre écriture d'une personne (renommée, fusionnée) désigne la ligne de la personne
 * (`otherNames`, posé par `followPeople`). Entre homonymes, l'ancienne fiche rattachée à un compte l'emporte (D-156 (c)).
 */
export function personNamed<T extends Pick<PersonCalendarData, 'name' | 'account' | 'otherNames'>>(people: readonly T[], name: string | null | undefined): T | undefined {
  const named = people.filter((p) => sameName(p.name, name));
  return named.find((p) => p.account != null) ?? people.find((p) => (p.otherNames ?? []).some((n) => sameName(n, name))) ?? named[0];
}

/** Ce que la liste des personnes dit d'un nom (`personResolver`). */
interface PeopleNames {
  namesOf(name: string): readonly string[];
  groupsOf(name: string): readonly (readonly string[])[];
}

/**
 * Les jours notés suivent la personne renommée ou fusionnée : une seule ligne compte, elle porte son nom d'aujourd'hui et ses autres écritures.
 * C'est la dernière modifiée de celles qu'elle a eues sous son nom ou un ancien nom ; à défaut, celle d'une fiche fusionnée. Une ligne
 * dépassée de la personne même n'est pas rendue ; celle d'une fiche fusionnée garde son nom et n'est pas comptée. Lecture seule.
 */
export function followPeople<T extends Pick<PersonCalendarData, 'name' | 'account'> & { readonly updated_at?: string }>(lines: readonly T[], people: PeopleNames): (T & { otherNames?: string[] })[] {
  const byName = lines.filter((l) => l.account == null);
  const latest = (names: readonly string[]): T | undefined =>
    names.flatMap((n) => byName.find((l) => sameName(l.name, n)) ?? []).reduce<T | undefined>((best, l) => (best && (best.updated_at ?? '') >= (l.updated_at ?? '') ? best : l), undefined);
  return lines.flatMap((line) => {
    if (line.account != null) return [line];
    const names = people.namesOf(line.name);
    if (names.length < 2) return [line];
    const groups = people.groupsOf(line.name);
    const counted = groups.map(latest).find((l) => l !== undefined);
    if (counted === line) return [{ ...line, name: names[0]!, otherNames: names.slice(1) }];
    return groups[0]!.some((n) => sameName(n, line.name)) ? [] : [line];
  });
}

/**
 * Calendrier de `name` : personne → projet porté → équipe → départ. `name` absent, vide ou inconnu : les jours du calendrier de base.
 * Entrée invalide (rythme vide, date hors 2000 à 2999…) : `RangeError`, jamais un calendrier deviné.
 *
 * Rythme à périodes (CAL-r, Demande 21) : le calendrier rendu porte toutes les périodes de la personne ; chaque jour compté prend le rythme
 * de la dernière période commencée au plus tard ce jour-là, un compte qui franchit un changement de rythme change donc de rythme en route.
 * Avant la première période, et pour une période sans rythme (`rhythm: null`), c'est le rythme du calendrier de base (projet porté, sinon
 * équipe, sinon lundi à vendredi). CAL-k : le rythme de l'équipe est lui aussi daté ; la personne sans période en vigueur suit celui de l'équipe CE jour-là.
 */
export function calendarFor(name: string | null | undefined, calendars: WorkcalCalendars, options: CalendarOptions = {}): ResolvedCalendar {
  const project = calendars.project;
  const base = project ? project.team : calendars.team;
  const baseOrigin: WorkcalOrigin = project ? 'project' : calendars.team ? 'team' : 'default';
  const local = personNamed(calendars.people, name);
  const carried = !local && project ? personNamed(project.people, name) : undefined;
  const person = local ?? carried ?? null;
  const origin: WorkcalOrigin = local ? 'person' : carried ? 'project' : baseOrigin;
  // Rythme de base de l'équipe (ou du projet porté) : celui d'avant sa première date, lundi à vendredi si rien n'est réglé. CAL-k (D-172) : l'équipe
  // peut avoir des rythmes datés (`rhythms`) ; chaque jour prend celui de la dernière période commencée au plus tard ce jour-là (le passé garde
  // l'ancien, Q3) ; une période `rhythm: null` de l'équipe vaut lundi à vendredi.
  const baseInput = base?.rhythm ? rhythmInput(base.rhythm) : { weekdays: DEFAULT_WEEKDAYS };
  const teamPeriods = base?.rhythms ?? [];
  const teamInputAt = (iso: string): RhythmInput => {
    const t = periodAt(teamPeriods, iso);
    return t ? (t.rhythm ? rhythmInput(t.rhythm) : { weekdays: DEFAULT_WEEKDAYS }) : baseInput;
  };
  // CAL-r : dès qu'une personne a au moins une période, son champ `rhythm` n'est jamais lu pour compter ; chaque jour prend le rythme de la
  // dernière période commencée au plus tard ce jour-là. Sans période : l'ancien rythme unique (compatibilité), au jour `asOf`.
  const periods = person?.rhythms ?? [];
  const own = periods.length > 0 ? undefined : personRhythmAt(person, options.asOf);
  const input = own ? rhythmInput(own) : baseInput;
  // Périodes du calendrier rendu : les débuts de la personne et ceux de l'équipe ; à chaque début, le rythme propre de la personne en vigueur,
  // sinon (avant sa première période, ou période « comme l'équipe ») celui de l'équipe CE jour-là. Un rythme unique ancien (`own`) ne change pas.
  const starts = own ? [] : [...new Set([...periods.map((p) => p.from), ...teamPeriods.map((p) => p.from)])].sort();
  const merged = starts.map((from) => {
    const mine = periodAt(periods, from);
    return { from, ...(mine?.rhythm ? rhythmInput(mine.rhythm) : teamInputAt(from)) };
  });
  const teamWorked = base?.worked ?? [];
  const calendar = createWorkCalendar({
    ...input,
    periods: merged,
    closed: [...ranges(base?.closed ?? []), ...ranges(person?.off ?? [])],
    workedRanges: [...(person ? subtractOff(teamWorked, person.off) : ranges(teamWorked)), ...ranges(person?.worked ?? [])],
    holidays: holidaysOf(base),
  });
  const holidays = holidaysOf(base);
  const baseDecides = (iso: string): boolean => covers(base?.closed ?? [], iso) || covers(teamWorked, iso) || holidays(Number(iso.slice(0, 4))).includes(iso);
  return {
    calendar,
    origin,
    person: person ? normalizeName(person.name) : null,
    originOf(iso: string): WorkcalOrigin {
      if (person && (covers(person.worked, iso) || covers(person.off, iso))) return local ? 'person' : 'project';
      if (baseDecides(iso)) return baseOrigin === 'default' ? 'team' : baseOrigin; // fermeture ou férié : jour de l'équipe, même proposé d'office
      const ownAt = periods.length > 0 ? periodAt(periods, iso)?.rhythm != null : own != null;
      if (ownAt) return local ? 'person' : 'project';
      return baseOrigin;
    },
  };
}

/**
 * Forme canonique d'un rythme : jours rangés, parties fusionnées (matin + après-midi = journée), ancre `null` pour une semaine.
 * Rythme invalide (vide, ancre absente ou pas un lundi, plus de deux semaines, jour hors 1 à 7) : `RangeError`.
 */
export function normalizeRhythm(rhythm: WorkcalRhythm | null): WorkcalRhythm | null {
  if (rhythm === null) return null;
  createWorkCalendar(rhythmInput(rhythm));
  const weeks = rhythm.weeks.map((week) => {
    const bits = new Map<number, number>();
    for (const d of week) bits.set(d.day, (bits.get(d.day) ?? 0) | (d.part === 'am' ? 1 : d.part === 'pm' ? 2 : 3));
    return [...bits.entries()].sort((a, b) => a[0] - b[0]).map(([day, b]) => ({ day, part: b === 3 ? ('day' as const) : b === 1 ? ('am' as const) : ('pm' as const) }));
  });
  return { weeks, anchor: weeks.length === 2 ? rhythm.anchor : null };
}

/** Intervalles rangés (début, fin, partie), sans doublon exact. */
export function canonicalSpans(spans: readonly WorkcalSpan[]): WorkcalSpan[] {
  const seen = new Set<string>();
  const out: WorkcalSpan[] = [];
  for (const s of spans) {
    const key = `${s.from}|${s.to}|${s.part}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ from: s.from, to: s.to, part: s.part });
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : a.part < b.part ? -1 : a.part > b.part ? 1 : 0));
}
