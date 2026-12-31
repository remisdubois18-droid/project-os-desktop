/**
 * Jours de travail réglés à deux (D-1480) : la page enregistre des listes entières, alors qu'un collègue a pu les changer depuis qu'elle les a lues. On
 * n'applique donc que ce que la personne a ajouté, changé ou retiré. Même règle à l'écran, pour un brouillon en cours, et au serveur, à l'enregistrement.
 */
import type { WorkcalHolidayOff, WorkcalProjectDays, WorkcalRhythmPeriod, WorkcalSpan, WorkcalTeam } from '../contracts/api/workcal';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const spanKey = (s: WorkcalSpan): string => `${s.from}|${s.to}|${s.part}`;
const holidayKey = (h: WorkcalHolidayOff): string => `${h.year}|${h.key}`;
const fromKey = (p: { from: string }): string => p.from;

/** `seen` : ce que la personne avait lu ; `mine` : ce qu'elle en a fait ; `now` : ce qui est gardé à présent. Ce qu'elle a changé l'emporte. */
export const mergeValue = <T>(seen: T, mine: T, now: T): T => (same(seen, mine) ? now : mine);

/** De même, ligne par ligne : l'ordre de la personne, puis ce que les autres ont ajouté. */
export function mergeLists<T>(seen: readonly T[], mine: readonly T[], now: readonly T[], keyOf: (row: T) => string): T[] {
  const before = new Map(seen.map((row) => [keyOf(row), row]));
  const kept = new Map(now.map((row) => [keyOf(row), row]));
  const here = new Set(mine.map(keyOf));
  return [
    ...mine.flatMap((row) => {
      const key = keyOf(row);
      if (!before.has(key) || !same(before.get(key), row)) return [row];
      return kept.has(key) ? [kept.get(key)!] : [];
    }),
    ...now.filter((row) => !here.has(keyOf(row)) && !before.has(keyOf(row))),
  ];
}
const touches = (a: WorkcalSpan, b: WorkcalSpan): boolean => a.from <= b.to && b.from <= a.to;
/** Une période que les deux ont changée, chacun à sa façon, garde la saisie de la personne : sans cela elle compterait deux fois, avec des dates différentes. */
export function mergeSpans<T extends WorkcalSpan>(seen: readonly T[], mine: readonly T[], now: readonly T[]): T[] {
  const [before, here, kept] = [seen, mine, now].map((list) => new Set(list.map(spanKey))) as [Set<string>, Set<string>, Set<string>];
  const added = mine.filter((m) => !before.has(spanKey(m)));
  const changedByBoth = seen.filter((s) => !here.has(spanKey(s)) && !kept.has(spanKey(s)) && added.some((m) => touches(m, s)));
  const theirs = now.filter((n) => before.has(spanKey(n)) || here.has(spanKey(n)) || !changedByBoth.some((s) => touches(s, n)));
  return mergeLists(seen, mine, theirs, spanKey);
}
export const mergePeriods = <T extends { from: string }>(seen: readonly T[], mine: readonly T[], now: readonly T[]): T[] => mergeLists(seen, mine, now, fromKey);
export const mergeHolidays = (seen: readonly WorkcalHolidayOff[], mine: readonly WorkcalHolidayOff[], now: readonly WorkcalHolidayOff[]): WorkcalHolidayOff[] => mergeLists(seen, mine, now, holidayKey);

export interface PersonDays {
  rhythms: WorkcalRhythmPeriod[];
  off: WorkcalSpan[];
  worked: WorkcalSpan[];
}
export const mergePersonDays = (seen: PersonDays, mine: PersonDays, now: PersonDays): PersonDays => ({
  rhythms: mergePeriods(seen.rhythms, mine.rhythms, now.rhythms),
  off: mergeSpans(seen.off, mine.off, now.off),
  worked: mergeSpans(seen.worked, mine.worked, now.worked),
});

export type TeamDays = Pick<WorkcalTeam, 'rhythm' | 'rhythms' | 'closed' | 'worked' | 'alsaceMoselle' | 'holidaysOff'>;
/** `rhythms` absent de `mine` : la personne n'y a pas touché, la liste reste comme elle est. */
export const mergeTeamDays = (seen: TeamDays, mine: TeamDays, now: TeamDays): TeamDays => ({
  rhythm: mergeValue(seen.rhythm, mine.rhythm, now.rhythm),
  ...(mine.rhythms ? { rhythms: mergePeriods(seen.rhythms ?? [], mine.rhythms, now.rhythms ?? []) } : {}),
  closed: mergeSpans(seen.closed, mine.closed, now.closed),
  worked: mergeSpans(seen.worked, mine.worked, now.worked),
  alsaceMoselle: mergeValue(seen.alsaceMoselle, mine.alsaceMoselle, now.alsaceMoselle),
  holidaysOff: mergeHolidays(seen.holidaysOff, mine.holidaysOff, now.holidaysOff),
});

export const mergeProjectDays = (seen: WorkcalProjectDays, mine: WorkcalProjectDays, now: WorkcalProjectDays): WorkcalProjectDays => ({
  rhythm: mergeValue(seen.rhythm, mine.rhythm, now.rhythm),
  closed: mergeSpans(seen.closed, mine.closed, now.closed),
  worked: mergeSpans(seen.worked, mine.worked, now.worked),
  openOnClosures: mergeValue(seen.openOnClosures, mine.openOnClosures, now.openOnClosures),
  openOnHolidays: mergeValue(seen.openOnHolidays, mine.openOnHolidays, now.openOnHolidays),
  everyone: mergeValue(seen.everyone, mine.everyone, now.everyone),
});
