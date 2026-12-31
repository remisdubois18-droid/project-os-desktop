/**
 * Liens typés avec décalage (GANTT-LIENS, D-258 ; UC-16, UC-21) : les règles d'un lien de dépendance, écrites **une seule fois** et employées par le
 * calcul du chemin critique (`critical-path.ts`) **et** par le plan de repoussement des successeurs (`successor-shift.ts`). Noyau pur : aucune base,
 * aucune horloge, aucune exception (une date hors de 2000 à 2999 rend `null`).
 *
 * ## Notations
 *
 * P prédécesseur, S successeur (un lien `depends_on` « `fromId` dépend de `toId` » donne P = `toId`, S = `fromId`) ; d décalage en jours de travail
 * (entier de −365 à 365 ; positif = attente, négatif = chevauchement) ; c calendrier du lien ; `sh(c, x, n)` = `shiftWorkdays` : le n-ième jour de travail
 * de c après x (x exclu ; n = 0 rend x tel quel ; n négatif : en arrière) ; `veille(x)` et `lendemain(x)` : jour civil d'avant, d'après.
 *
 * ## Instants
 *
 * Une date de début se lit « au matin de ce jour », une date de fin « au soir de ce jour » (fin comprise, comme la frise). Un **jalon** dure 0 jour, au soir
 * de sa date (règle de BAO-3) : son début et sa fin sont le même instant, au soir. Chaque type relie un **bout** de P à un **bout** de S :
 *
 * | Type | Bout de P | Bout de S | En toutes lettres |
 * |---|---|---|---|
 * | `fs` fin → début | fin (soir) | début (matin) | S commence après la fin de P |
 * | `ss` début → début | début (matin) | début (matin) | S commence au plus tôt quand P commence |
 * | `ff` fin → fin | fin (soir) | fin (soir) | S finit au plus tôt quand P finit |
 * | `sf` début → fin | début (matin) | fin (soir) | S ne finit pas avant que P commence |
 *
 * Le bout d'un jalon est toujours au soir de sa date, quel que soit le type.
 *
 * ## Contrainte vers l'avant (au plus tôt du bout de S)
 *
 * Pv = `sh(c, jour du bout de P, d)` (le bout de P, décalé). La contrainte est « instant du bout de S ≥ instant de Pv » :
 * - soir de Pv → matin du bout de S (`fs`, ou `ss` depuis un jalon) : jour du bout de S ≥ `lendemain(Pv)` ;
 * - même moment (`ss`, `ff`, et tout lien vers un jalon depuis un bout au soir) : jour du bout de S ≥ Pv ;
 * - matin de Pv → soir du bout de S (`sf` entre deux tâches) : jour du bout de S ≥ `veille(Pv)` ;
 * - matin de Pv → jalon (`ss` ou `sf` vers un jalon, D-329 (1)) : jour du jalon ≥ Pv, comme Microsoft Project qui place le jalon au jour du début de
 *   P (avant D-329 : la veille au soir).
 *
 * Avec d = 0 : `fs` = aucun chevauchement ; `ss` = même jour de début permis ; `ff` = même jour de fin permis ; `sf` = S peut finir la veille du début de P
 * (le soir d'avant est le même instant que le matin du début). **Proposition de la session** pour `sf` (la fiche proposait « fin de S ≥ début de P ») :
 * même lecture des instants que `fs`, écrite en question au propriétaire.
 *
 * ## Écart du lien (marge libre et retard)
 *
 * Écart = jours de travail de c entre la borne et le bout de S, par `workdayGap` (]de, à], négatif dans l'autre sens) :
 * - soir → matin : `workdayGap(c, Pv, veille(début de S))` — pour `fs`, 0 jour, **exactement** la formule de BAO-3 ;
 * - même moment : `workdayGap(c, Pv, jour du bout de S)` ;
 * - matin → soir : `workdayGap(c, veille(Pv), jour du bout de S)` ; matin → jalon : `workdayGap(c, Pv, jour du jalon)` (D-329 (1)).
 * Écart négatif : retard sur le lien (`lateLinks`), en jours de travail du calendrier du lien. Marge libre de P = le plus petit écart de ses liens sortants
 * (sans successeur : jusqu'à la fin du projet, comme BAO-3).
 *
 * ## Passage arrière (borne pour P)
 *
 * L = jour au plus tard du bout de S : début au plus tard (bout au matin), fin au plus tard (bout au soir ; jalon : sa fin au plus tard). Borne B sur Pv :
 * soir → matin : `veille(L)` ; même moment et matin → jalon : L ; matin → soir : `lendemain(L)`. Puis le jour du bout de P :
 * - d = 0 : B tel quel (BAO-3 : le dernier jour de travail de P au plus tard B est pris ensuite sur le calendrier de P) ;
 * - d ≠ 0 : `sh(c, dernier jour de travail de c au plus tard B, −d)`.
 * Bout de P à la fin : la fin au plus tard de P ≤ ce jour. Bout de P au début : le début au plus tard de P ≤ ce jour, donc fin au plus tard ≤ le dernier jour
 * de travail de P au plus tard ce jour, avancé de durée − 1 jours de travail **sur le calendrier de P**. La fin au plus tard de P est la plus petite de ces
 * bornes et de la fin du projet ; son début au plus tard en recule de durée − 1 jours de travail (calendrier de P).
 *
 * ## Calendrier du lien
 *
 * Celui du **successeur** (la personne responsable de S, sinon l'équipe — la vue le dit), sauf « fin → début, 0 jour », qui garde celui du
 * **prédécesseur** (règle de BAO-3 : ses valeurs ne bougent pas). Question 1 au propriétaire, proposition appliquée.
 *
 * ## Décalage négatif, jalon, bornes
 *
 * - Décalage négatif : `sh` recule d'autant de jours de travail ; la borne peut tomber avant le début de P (chevauchement permis).
 * - Jalon : 0 jour, au soir de sa date ; S « fin → début » peut commencer le jour de travail suivant sans écart (BAO-3).
 * - Borne de 2000 à 2999 : si `sh` rend `null`, la date au plus tard vaut `null` ; l'écart du lien est inconnu et le lien est listé
 *   (`CriticalPathResult.outOfRangeLinks`) ; aucune exception.
 *
 * ## Repoussement (plan de `successor-shift.ts`)
 *
 * Un successeur est repoussé du plus petit nombre k de **ses** jours de travail (`shifted` : son début avance de k, sa durée est gardée) qui rend l'écart
 * du lien positif ou nul ; jamais avancé (D-258 : « Non, seulement repousser »).
 *
 * ## Une seule règle pour le Gantt et le portefeuille (MANDAT-AUTONOMIE, lot 1, tranche L1-A)
 *
 * `dependencyGap` (calendrier du lien, puis `linkGap`) est **la** règle d'un lien entre deux tâches datées : le chemin critique du Gantt
 * (`critical-path.ts`, retards `lateLinks`) et les conflits de dates du portefeuille (`portfolio/dependencies.ts`, onglet « Dépendances ») l'emploient
 * tous deux, sans seconde copie. Dates comprises et « fin → début, 0 jour » : S doit commencer le premier jour de travail après la fin de P ; S qui
 * commence le jour où P finit a 1 jour de travail de retard. `isMilestoneType` dit quel type est un jalon, comme le Gantt (`gantt-model.ts`).
 */
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, fromDayNumber, isIsoDate } from './dates';
import { fitsHours, halfCalendar, halfOfPlace, halvesFit, toHalves, type DayHalves } from './day-halves';
import { findType } from './method-model';
import { unpaused } from './task-pauses';
import { decimalText } from './text';
import { workdayGap } from './workday-spans';
import { addWorkdays, countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';
import { DEPENDENCY_TYPES, type DependencyType } from '../contracts/entities';

export { DEPENDENCY_TYPES, type DependencyType };

/** Bornes du décalage, en jours de travail (proposées par la fiche, CH-128). */
export const LAG_MIN = -365;
export const LAG_MAX = 365;

/** Le type par défaut : un lien sans type est un lien fin → début. */
export const DEFAULT_DEPENDENCY_TYPE: DependencyType = 'fs';

export const isDependencyType = (v: unknown): v is DependencyType => typeof v === 'string' && (DEPENDENCY_TYPES as readonly string[]).includes(v);
export const isValidLag = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= LAG_MIN && v <= LAG_MAX;

/** Type et décalage effectifs d'un lien (absent = « fin → début, 0 jour »). */
export function effectiveTiming(t: { type?: DependencyType | null | undefined; lag?: number | null | undefined }): { type: DependencyType; lag: number } {
  return { type: t.type ?? DEFAULT_DEPENDENCY_TYPE, lag: t.lag ?? 0 };
}

/** Vrai pour « fin → début, 0 jour » (le lien de BAO-3, écrit sans type ni décalage). */
export const isDefaultTiming = (t: { type?: DependencyType | null | undefined; lag?: number | null | undefined }): boolean => {
  const e = effectiveTiming(t);
  return e.type === 'fs' && e.lag === 0;
};

const inRange = (iso: string): boolean => iso >= MIN_DATE && iso <= MAX_DATE;

/** Veille de `iso`, `null` avant 2000. */
export function dayBefore(iso: string | null): string | null {
  if (iso === null) return null;
  const d = fromDayNumber(dayNumber(iso) - 1);
  return inRange(d) ? d : null;
}

/** Lendemain de `iso`, `null` après 2999. */
export function dayAfter(iso: string | null): string | null {
  if (iso === null) return null;
  const d = fromDayNumber(dayNumber(iso) + 1);
  return inRange(d) ? d : null;
}

/**
 * Décale un jour civil de `n` jours de travail de `cal` : vers l'avant par `addWorkdays` (le n-ième jour de travail après `iso`, `iso` exclu ; 0 rend `iso`),
 * vers l'arrière jusqu'au n-ième jour de travail précédent. `null` hors de 2000 à 2999 ou si aucun jour de travail n'est trouvé. Seule définition du produit
 * (CH-12) : la vue Gantt la réexporte (`gantt-dates.ts`), le chemin critique l'emploie (ancien `workdaysBack`).
 */
export function shiftWorkdays(cal: WorkCalendar, iso: string, n: number): string | null {
  try {
    if (!isIsoDate(iso) || !Number.isInteger(n)) return null;
    if (n >= 0) return addWorkdays(cal, iso, n);
    let left = -n;
    for (let d = dayNumber(iso) - 1; d >= dayNumber(MIN_DATE); d -= 1) {
      const day = fromDayNumber(d);
      if (isWorkday(cal, day)) {
        left -= 1;
        if (left === 0) return day;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Période de `days` jours de travail (au moins un) qui commence à `iso`, ou au premier jour de travail suivant ; jalon : ce seul jour. `null` hors de
 * 2000 à 2999.
 */
export function spanFrom(cal: WorkCalendar, iso: string, days: number, milestone: boolean): TimedTask | null {
  return placeFor(cal, isWorkday(cal, iso) ? iso : shiftWorkdays(cal, iso, 1), days, milestone, 1);
}

/** Période de `days` jours de travail (au moins un) qui finit à `iso`, ou au dernier jour de travail d'avant. */
export function spanUntil(cal: WorkCalendar, iso: string, days: number, milestone: boolean): TimedTask | null {
  return placeFor(cal, isWorkday(cal, iso) ? iso : shiftWorkdays(cal, iso, -1), days, milestone, -1);
}

/**
 * Période de `days` places depuis `from` (son début si `way` vaut 1, sa fin si -1). En demi-journées, elle avance dans ce sens jusqu'à ne plus commencer ni
 * finir sur une moitié que la personne ne travaille pas : la marque n'y compterait pas, et la tâche s'allongerait à chaque recalcul.
 */
function placeFor(cal: WorkCalendar, from: string | null, days: number, milestone: boolean, way: 1 | -1): TimedTask | null {
  const other = (at: string): string | null => (milestone || days <= 1 ? at : shiftWorkdays(cal, at, way * (days - 1)));
  const span = (at: string | null): TimedTask | null => {
    const to = at === null ? null : other(at);
    return at === null || to === null ? null : way === 1 ? { start: at, end: to, milestone } : { start: to, end: at, milestone };
  };
  const first = span(from);
  if (first === null || milestone || !cal.halfOf) return first;
  let [t, at] = [first, from!];
  for (let tries = 2 * days + 14; tries > 0 && !fitsHours(cal, t); tries -= 1) {
    const next = shiftWorkdays(cal, at, way);
    const to = span(next);
    if (next === null || to === null) return null;
    [t, at] = [to, next];
  }
  return t;
}

/**
 * Seule règle d'un déplacement (geste, suivante repoussée, lissage, report d'une demande) : le début va au `k`-ième jour de travail après lui (avant,
 * si `k` est négatif), puis la fin est recomptée pour garder la durée en jours de travail. Décaler chaque date à part allongerait une tâche écrite à
 * partir d'un jour chômé. Jalon : d'un bloc, à sa date. `k` nul : inchangée. `least` : durée d'une tâche écrite sur des jours chômés. `null` hors de 2000
 * à 2999.
 */
export function shifted(cal: WorkCalendar, t: TimedTask, k: number, least = 1): TimedTask | null {
  if (k === 0) return t;
  const first = lagged(cal, t.milestone ? t.end : t.start, k);
  const to = first === null ? null : spanFrom(cal, first, t.milestone ? 0 : Math.max(least, countWorkdays(cal, t.start, t.end)), t.milestone);
  return to && t.halves ? { ...to, halves: t.halves } : to;
}

/** Dernier jour de travail de `cal` au plus tard le jour `iso` ; `null` si aucun depuis 2000. */
export function lastWorkdayAtOrBefore(cal: WorkCalendar, iso: string): string | null {
  try {
    for (let n = dayNumber(iso); n >= dayNumber(MIN_DATE); n -= 1) {
      const day = fromDayNumber(n);
      if (isWorkday(cal, day)) return day;
    }
  } catch {
    return null;
  }
  return null;
}

/** Une tâche vue par un lien : période prévue (fin comprise), jalon. */
export interface TimedTask {
  start: string;
  end: string;
  milestone: boolean;
  /** Commence l'après-midi, finit à midi (D-1368) : lu par `dependencyGap`. */
  halves?: DayHalves | undefined;
}

export type Side = 'start' | 'end';

/** Bout de P relié par le type (un jalon : toujours sa fin, au soir). */
export const predSide = (type: DependencyType, p: Pick<TimedTask, 'milestone'>): Side => (p.milestone ? 'end' : type === 'fs' || type === 'ff' ? 'end' : 'start');
/** Bout de S relié par le type (un jalon : toujours sa fin, au soir). */
export const succSide = (type: DependencyType, s: Pick<TimedTask, 'milestone'>): Side => (s.milestone ? 'end' : type === 'fs' || type === 'ss' ? 'start' : 'end');

const dayOf = (t: TimedTask, side: Side): string => (side === 'start' ? t.start : t.end);

/**
 * Jalon relié au **début** de P (« début → début », « début → fin ») : comme Microsoft Project, le jalon prend le jour du début (décalé) de P, et non la
 * veille au soir (D-329 (1)). Lu « même moment » : jour du jalon ≥ Pv, écart `workdayGap(c, Pv, jour du jalon)`, borne arrière = jour au plus tard du
 * jalon. Un jalon reste au soir de sa date pour tous les autres liens.
 */
const startToMilestone = (ps: Side, s: Pick<TimedTask, 'milestone'>): boolean => ps === 'start' && s.milestone;

/**
 * Calendrier du lien : celui du successeur, sauf « fin → début, 0 jour » (celui du prédécesseur, BAO-3). L'arrêt du successeur (D-1555) ne compte pas dans
 * le décalage : attendre trois jours ne dure pas plus longtemps parce que la tâche s'arrête plus tard.
 */
export function linkCalendar(t: { type?: DependencyType | null | undefined; lag?: number | null | undefined }, predCal: WorkCalendar, succCal: WorkCalendar): WorkCalendar {
  return isDefaultTiming(t) ? predCal : unpaused(succCal);
}

/** Écart au sens de BAO-3 (`critical-path.ts`) : borne `null` (avant 2000) → tous les jours de travail depuis 2000, en retard. */
function gapTo(c: WorkCalendar, from: string, to: string | null): number {
  return to === null ? -countWorkdays(c, MIN_DATE, from) : (workdayGap(c, from, to) ?? 0);
}
/** En demi-journées, le matin d'un jour chômé se compte comme le matin du jour de travail d'avant : l'écart entre deux matins reste en jours entiers. */
export const workedMorning = (c: WorkCalendar, at: string): string => (c.halfOf && halfOfPlace(at) === 0 && !isWorkday(c, at) ? (shiftWorkdays(c, at, -2) ?? at) : at);

/**
 * Écart du lien, en jours de travail de `c` : positif = marge, négatif = retard. `null` si le bout décalé de P sort de 2000 à 2999. Pour « fin → début,
 * 0 jour », exactement la formule de BAO-3.
 */
/**
 * Place décalée de `lag` jours de travail (deux places par jour en demi-journées, `day-halves.ts`). À partir d'un jour chômé : un début (`side`) posé
 * au matin arrive un matin, une fin arrive un soir ; sans `side` (une tâche déplacée), un matin reste un matin et un soir reste un soir.
 */
export function lagged(c: WorkCalendar, iso: string, lag: number, side: Side = halfOfPlace(iso) === 0 ? 'start' : 'end'): string | null {
  const onward = c.halfOf !== undefined && lag !== 0 && !isWorkday(c, iso) && (side === 'start' ? lag > 0 && halfOfPlace(iso) === 0 : lag < 0);
  return shiftWorkdays(c, iso, onward ? lag - Math.sign(lag) : lag);
}

export function linkGap(c: WorkCalendar, type: DependencyType, lag: number, p: TimedTask, s: TimedTask): number | null {
  const ps = predSide(type, p);
  const ss = succSide(type, s);
  const pv = lagged(c, dayOf(p, ps), lag, ps);
  if (pv === null) return null;
  const sDay = dayOf(s, ss);
  if (ps === 'end' && ss === 'start') return gapTo(c, pv, dayBefore(sDay));
  // En demi-journées, un jalon du soir tient le jour même, que P y commence le matin ou l'après-midi.
  if (startToMilestone(ps, s)) return gapTo(c, c.halfOf && halfOfPlace(sDay) === 1 && halfOfPlace(pv) === 0 ? (dayAfter(pv) ?? pv) : pv, sDay);
  if (ps === ss) return ps === 'start' ? gapTo(c, workedMorning(c, pv), workedMorning(c, sDay)) : gapTo(c, pv, sDay);
  const from = dayBefore(pv);
  return from === null ? null : gapTo(c, from, sDay);
}

/**
 * Écart d'un lien entre deux tâches datées, sur le calendrier du lien (`linkCalendar` : celui de P pour « fin → début, 0 jour », sinon celui de S) :
 * positif = marge, négatif = retard, `null` = inconnu (hors de 2000 à 2999). **Seule règle** du Gantt (chemin critique) et du portefeuille (L1-A).
 */
export function dependencyGap(
  t: { type?: DependencyType | null | undefined; lag?: number | null | undefined },
  p: TimedTask,
  predCal: WorkCalendar,
  s: TimedTask,
  succCal: WorkCalendar,
): number | null {
  const { type, lag } = effectiveTiming(t);
  const cal = linkCalendar(t, predCal, succCal);
  // Demi-journées (D-1368) : même règle, deux places par jour ; l'écart peut finir par 0,5.
  if ((p.halves || s.halves) && halvesFit([p.start, p.end, s.start, s.end])) {
    const gap = linkGap(halfCalendar(cal), type, lag * 2, toHalves(predCal, p), toHalves(succCal, s));
    return gap === null ? null : gap / 2;
  }
  return linkGap(cal, type, lag, p, s);
}

/**
 * Un type est-il un jalon (0 jour, au soir de sa date) ? Trait « jalon », ou seule date (rôle `date`, sans début ni échéance ; une
 * décision reste un jour même avec une date limite). Même règle que le
 * Gantt (`isMilestoneType` de `gantt-model.ts`, égalité vérifiée par `tests/unit/mandat-l1-dependances.test.ts`), lue ici par le portefeuille.
 */
export function isMilestoneType(def: MethodDefinition, typeKey: string): boolean {
  const type = findType(def, typeKey);
  if (!type) return false;
  if (type.traits.includes('milestone')) return true;
  return type.roles?.start === undefined && (type.roles?.due === undefined || type.traits.includes('decision')) && type.roles?.date !== undefined;
}

/** Jalon dessiné comme un point dans la frise et son PDF : le trait « jalon » seul. Une réunion ou une décision datée, sans ce trait, reste une barre. */
export const isPointMilestone = (def: MethodDefinition, typeKey: string): boolean => findType(def, typeKey)?.traits.includes('milestone') ?? false;

/**
 * Passage arrière : le jour au plus tard du bout de P (`side`) permis par ce lien, sachant le début et la fin au plus tard de S. `null` hors bornes (la
 * date au plus tard de P vaut alors `null`, comme BAO-3).
 */
export function predLateBound(
  c: WorkCalendar,
  type: DependencyType,
  lag: number,
  p: TimedTask,
  s: Pick<TimedTask, 'milestone'>,
  sLate: { start: string | null; end: string | null },
): { side: Side; day: string | null } {
  const ps = predSide(type, p);
  const ss = succSide(type, s);
  const late = ss === 'start' ? sLate.start : sLate.end;
  // En demi-journées, un jalon du soir laisse P commencer le jour même : le matin s'il commence un matin.
  const sameDay = startToMilestone(ps, s) && c.halfOf !== undefined && late !== null && halfOfPlace(late) === 1 && halfOfPlace(p.start) === 0;
  const bound = (ps === 'end' && ss === 'start') || sameDay ? dayBefore(late) : ps === ss || startToMilestone(ps, s) ? late : dayAfter(late);
  if (bound === null) return { side: ps, day: null };
  if (lag === 0) return { side: ps, day: bound };
  const last = lastWorkdayAtOrBefore(c, workedMorning(c, bound));
  return { side: ps, day: last === null ? null : lagged(c, last, -lag) };
}

/** Libellé d'un type en toutes lettres (écran, historique, portefeuille). */
export const DEPENDENCY_TYPE_LABELS: Readonly<Record<DependencyType, string>> = { fs: 'fin → début', ss: 'début → début', ff: 'fin → fin', sf: 'début → fin' };

/** « + 2 j », « − 1 j », « 0 j ». */
export const lagShort = (lag: number): string => (lag > 0 ? `+ ${decimalText(lag)} j` : lag < 0 ? `− ${decimalText(-lag)} j` : '0 j');
/** « + 2 jours », « − 1 jour », « 0 jour ». */
export const lagLong = (lag: number): string => `${lag > 0 ? '+ ' : lag < 0 ? '− ' : ''}${Math.abs(lag)} ${Math.abs(lag) > 1 ? 'jours' : 'jour'}`;
/** « début → début, + 2 j ». */
export const timingShort = (type: DependencyType, lag: number): string => `${DEPENDENCY_TYPE_LABELS[type]}, ${lagShort(lag)}`;
/** « début → début, + 2 jours ». */
export const timingLong = (type: DependencyType, lag: number): string => `${DEPENDENCY_TYPE_LABELS[type]}, ${lagLong(lag)}`;

/**
 * Phrase d'un changement de type ou de décalage (historique, action `updated` de `links.update`) : « début → début, + 2 jours (avant : fin → début,
 * 0 jour) » ; `null` si les changements ne portent ni type ni décalage lisibles.
 */
export function timingChangeText(changes: readonly { field: string; before: unknown; after: unknown }[] | null | undefined): string | null {
  const type = changes?.find((c) => c.field === 'dependencyType');
  const lag = changes?.find((c) => c.field === 'lagDays');
  if (!type && !lag) return null;
  const typeOf = (v: unknown): DependencyType => (isDependencyType(v) ? v : 'fs');
  const lagOf = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) ? v : 0);
  const before = { type: typeOf(type?.before ?? type?.after), lag: lagOf(lag?.before ?? lag?.after) };
  const after = { type: typeOf(type?.after ?? type?.before), lag: lagOf(lag?.after ?? lag?.before) };
  return `${timingLong(after.type, after.lag)} (avant : ${timingLong(before.type, before.lag)})`;
}
