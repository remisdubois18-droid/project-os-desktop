/**
 * Cartes qui se répètent à l'ouverture du tableau (T11c, UC-16, UC-37) : règle de rattrapage **pure**. « Aujourd'hui » est toujours un paramètre.
 *
 * Une répétition dit : quel modèle de carte, quelle colonne, tous les N jours, semaines ou mois **à partir d'une date**, et l'échéance de la carte
 * créée (aucune, le jour même, ou N jours après). À l'ouverture : si une date est venue, la carte est créée ; si plusieurs ont été manquées (le poste
 * est resté éteint), **UNE seule** carte est créée (la plus récente) et les autres dates sont dites, avec un bouton pour créer aussi les manquées
 * (10 au plus). Une répétition ne crée jamais plus de cartes qu'elle n'a de dates venues, et n'archive jamais. Ce fichier n'importe que le noyau.
 */
import { isIsoDate } from './dates';
import { DUE_DAYS_UNREAD, dueInWorkdays, type DueDaysOf, type DueOutcome } from './automation-steps';
import { MISSED_MAX } from './automation-limits';
import type { MethodDefinition } from '../contracts/method';
import { initialFieldValues } from './fields';
import { findType } from './method-model';
import { isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';
import {
  firstOnOrAfter,
  isOnSequence,
  lastIndexOnOrBefore,
  nextOccurrence,
  nextWorkdayOccurrence,
  occurrenceAt,
  repeatModeOf,
  REPEAT_EVERY_MAX,
  REPEAT_UNITS,
  RULE_UNIT_MESSAGE,
  validateRule,
  WORKDAY_BOUNDS_MESSAGE,
  WORKDAY_NONE_MESSAGE,
  WORKDAY_STEPS_MAX,
  WORKDAY_TOO_MANY_MESSAGE,
  type RepeatRule,
  type RepeatUnit,
} from './automation-dates';

export const DUE_OFFSET_MAX = 365;

export interface CardRepeatRule {
  unit: RepeatUnit;
  every: number;
  /** Première date (AAAA-MM-JJ) : elle donne aussi le jour d'ancrage des mois. */
  firstOn: string;
  /** Échéance de la carte créée : `null` aucune ; 0 le jour même de la date ; N jours de travail après cette date (CAL-f). */
  dueOffset: number | null;
}

/** Cadences d'une carte qui se répète : sa première date porte tout le réglage. « Jours choisis » et « 2e mardi » restent à l'échéance d'une tâche (D-564). */
export const CARD_REPEAT_UNITS = ['day', 'workday', 'week', 'month', 'year'] as const satisfies readonly RepeatUnit[];

export type RepeatCheck = { ok: true; value: CardRepeatRule } | { ok: false; message: string };

export const REPEAT_SHAPE_MESSAGE = 'Cette répétition est mal formée.';
export const REPEAT_FIRST_MESSAGE = 'Choisissez la première date de la répétition (jour, mois, année).';
export const DUE_DATE_INVALID = 'la date de la répétition est invalide';
export const REPEAT_OFFSET_MESSAGE = `L’échéance de la carte créée va de 0 à ${DUE_OFFSET_MAX} jours de travail après la date, ou aucune.`;

/** Règle de dates (cadence et jour d'ancrage) d'une répétition de cartes. */
export function sequenceOf(r: Pick<CardRepeatRule, 'unit' | 'every' | 'firstOn'>): RepeatRule {
  return { unit: r.unit, every: r.every, anchorDay: isIsoDate(r.firstOn) ? Number(r.firstOn.slice(8, 10)) : 1 };
}

/** Valide une répétition reçue (écran ou autre poste) : clé inconnue, unité, nombre, date invalide ou échéance hors bornes → refusée, jamais corrigée en silence. */
export function validateRepeat(raw: unknown): RepeatCheck {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, message: REPEAT_SHAPE_MESSAGE };
  const o = raw as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length !== 4 || !['unit', 'every', 'firstOn', 'dueOffset'].every((k) => keys.includes(k))) return { ok: false, message: REPEAT_SHAPE_MESSAGE };
  if (!isIsoDate(o.firstOn)) return { ok: false, message: REPEAT_FIRST_MESSAGE };
  const seq = validateRule({ unit: o.unit, every: o.every, anchorDay: Number(o.firstOn.slice(8, 10)) });
  if (!seq.ok) return { ok: false, message: seq.message };
  if (!(CARD_REPEAT_UNITS as readonly RepeatUnit[]).includes(seq.value.unit)) return { ok: false, message: RULE_UNIT_MESSAGE };
  // En jours de travail, la première date va de 2000-01-01 à 2999-12-31 (CAL-l) : hors bornes, refusée, jamais corrigée.
  if (seq.value.unit === 'workday' && (o.firstOn < MIN_DATE || o.firstOn > MAX_DATE)) return { ok: false, message: WORKDAY_BOUNDS_MESSAGE };
  const off = o.dueOffset;
  if (off !== null && (typeof off !== 'number' || !Number.isInteger(off) || off < 0 || off > DUE_OFFSET_MAX)) return { ok: false, message: REPEAT_OFFSET_MESSAGE };
  return { ok: true, value: { unit: seq.value.unit, every: seq.value.every, firstOn: o.firstOn, dueOffset: off } };
}

/** Répétition lue en base : `null` si discordante (jamais d'exception ; elle est alors « illisible » et ne s'exécute pas). */
export function readRepeat(unit: unknown, every: unknown, firstOn: unknown, dueOffset: unknown): CardRepeatRule | null {
  const r = validateRepeat({ unit, every, firstOn, dueOffset: dueOffset === undefined ? null : dueOffset });
  return r.ok ? r.value : null;
}

/** `day` est une date de la répétition (la première, ou une suivante de la cadence). */
export function isOccurrenceOf(r: CardRepeatRule, day: string): boolean {
  // Une cadence en jours de travail ne se juge pas sans calendrier (`isWorkdayOccurrence`) : jamais en jours du calendrier.
  return r.unit !== 'workday' && isIsoDate(day) && day >= r.firstOn && isOnSequence(sequenceOf(r), r.firstOn, day);
}

export interface OpeningPlan {
  /** La date à créer maintenant (la plus récente venue et pas encore faite), `null` : rien à faire. */
  due: string | null;
  /** Dates venues et manquées (plus anciennes que `due`), de la plus ancienne à la plus récente, `MISSED_MAX` au plus : les plus récentes. */
  missed: string[];
  /** Dates manquées encore plus anciennes, comptées mais ni listées ni proposées. */
  older: number;
}

/**
 * Ce que fait l'ouverture du tableau pour une répétition : `lastDone` est la plus récente date déjà faite (une exécution existe pour elle), `null` si
 * aucune. Les dates à considérer sont celles de la cadence qui sont **après `lastDone`** et **au plus `today`**. UNE seule est créée (la plus récente).
 */
export function planOpening(r: CardRepeatRule, lastDone: string | null, today: string): OpeningPlan {
  const none: OpeningPlan = { due: null, missed: [], older: 0 };
  if (r.unit === 'workday') return none; // voir `planWorkdayOpening`
  if (!isIsoDate(today) || !isIsoDate(r.firstOn) || r.firstOn > today) return none;
  const seq = sequenceOf(r);
  const last = lastIndexOnOrBefore(seq, r.firstOn, today);
  if (last < 0) return none;
  // Premier rang après `lastDone` (0 si rien n'a été fait).
  let start = 0;
  if (lastDone !== null && isIsoDate(lastDone)) {
    if (lastDone >= occurrenceAt(seq, r.firstOn, last)) return none;
    start = lastDone < r.firstOn ? 0 : lastIndexOnOrBefore(seq, r.firstOn, lastDone) + 1;
  }
  if (start > last) return none;
  const pending = last - start + 1;
  const listed = Math.min(pending - 1, MISSED_MAX);
  const missed: string[] = [];
  for (let k = last - listed; k < last; k++) missed.push(occurrenceAt(seq, r.firstOn, k));
  return { due: occurrenceAt(seq, r.firstOn, last), missed, older: pending - 1 - listed };
}

/**
 * Échéance de la carte créée pour la date `occurrence` (CAL-f, D-136 Q4 (a)) : `null` si la répétition n'en demande pas ; sinon N jours de **travail** après la
 * date (0 : la date, telle quelle) selon les jours de `who` (la personne du modèle, sinon l'équipe). Jours non lus : `{ due: null, why }`, jamais une date devinée.
 * Ne lève jamais. Les dates de la cadence, elles, restent des dates du calendrier (`isOccurrenceOf`, `planOpening`).
 */
export function dueOfOccurrence(r: Pick<CardRepeatRule, 'dueOffset'>, occurrence: string, who: string | null = null, daysOf?: DueDaysOf): DueOutcome | null {
  if (r.dueOffset === null) return null;
  if (!isIsoDate(occurrence)) return { due: null, why: DUE_DATE_INVALID };
  return dueInWorkdays(occurrence, r.dueOffset, who, daysOf);
}


/* ------------------------------------------------------------------------------------------------ Cadence en jours de travail (CAL-l) */

export { REPEAT_EVERY_MAX, REPEAT_UNITS, WORKDAY_BOUNDS_MESSAGE };

export type WorkdayOpening =
  | { ok: true; due: string | null; missed: string[]; older: number; dueOff: boolean }
  | { ok: false; why: string };

/** Suite enchaînée : dates pas après `today`, de la première (ou de la suivante de `lastDone`) ; `null` si le calcul s'arrête (bornes, garde-fou). */
function pendingWorkdays(r: CardRepeatRule, cal: WorkCalendar, lastDone: string | null, today: string): { dates: string[] } | { why: string } {
  if (r.firstOn < MIN_DATE || r.firstOn > MAX_DATE) return { why: WORKDAY_BOUNDS_MESSAGE };
  const dates: string[] = [];
  let current: string;
  if (lastDone !== null && isIsoDate(lastDone) && lastDone >= r.firstOn) {
    current = lastDone;
  } else {
    if (r.firstOn > today) return { dates };
    dates.push(r.firstOn); // la première date est gardée telle quelle, même un jour non travaillé (Q4 (a))
    current = r.firstOn;
  }
  for (;;) {
    const next = nextWorkdayOccurrence(cal, r.every, current);
    // Relance 1, R6 : les dates déjà venues se créent même quand la date d’après ne peut pas être comptée ; la phrase des bornes ne reste que si aucune date n’est due.
    if (next === null) return dates.length > 0 ? { dates } : { why: WORKDAY_NONE_MESSAGE };
    if (next > today) return { dates };
    dates.push(next);
    if (dates.length > WORKDAY_STEPS_MAX) return { why: WORKDAY_TOO_MANY_MESSAGE };
    current = next;
  }
}

/**
 * Ce que fait l'ouverture du tableau pour une répétition « tous les N jours de travail » (CAL-l, D-184 QL-2) : chaque date vient N jours de travail après la
 * **précédente** (la plus récente date faite si elle n'est pas avant la première date, sinon la première date, gardée telle quelle). Une fermeture saisie après
 * coup sur un jour passé ne déplace donc aucune carte déjà faite. Jours non lus (`cal` nul), bornes ou garde-fou de 11 000 dates : `{ ok: false, why }`, jamais d'exception.
 */
export function planWorkdayOpening(r: CardRepeatRule, cal: WorkCalendar | null, lastDone: string | null, today: string): WorkdayOpening {
  if (cal === null) return { ok: false, why: DUE_DAYS_UNREAD };
  if (!isIsoDate(today) || !isIsoDate(r.firstOn)) return { ok: false, why: WORKDAY_BOUNDS_MESSAGE };
  const found = pendingWorkdays(r, cal, lastDone, today);
  if ('why' in found) return { ok: false, why: found.why };
  const pending = found.dates;
  if (pending.length === 0) return { ok: true, due: null, missed: [], older: 0, dueOff: false };
  const due = pending[pending.length - 1]!;
  const listed = Math.min(pending.length - 1, MISSED_MAX);
  const missed = pending.slice(pending.length - 1 - listed, pending.length - 1);
  return { ok: true, due, missed, older: pending.length - 1 - listed, dueOff: !isWorkday(cal, due) };
}

/**
 * Contrôle pur de la date réclamée (le serveur, à l'origine ; règle de R1-8) : la première date, ou une date k × N jours de travail (k ≥ 1) après la date de
 * référence, qui est la plus récente date déjà faite **avant** la date réclamée et pas avant la première date (sinon la première date). Ne lève jamais.
 */
export function isWorkdayOccurrence(r: CardRepeatRule, cal: WorkCalendar, day: string, doneOn: readonly string[]): boolean {
  if (r.unit !== 'workday' || !isIsoDate(day) || day < r.firstOn || day > MAX_DATE || r.firstOn < MIN_DATE) return false;
  if (day === r.firstOn) return true;
  let reference = r.firstOn;
  for (const d of doneOn) if (d < day && d >= reference) reference = d;
  let current = reference;
  for (let i = 0; i < WORKDAY_STEPS_MAX; i += 1) {
    const next = nextWorkdayOccurrence(cal, r.every, current);
    if (next === null || next > day) return false;
    if (next === day) return true;
    current = next;
  }
  return false;
}

/**
 * Personne que recevra la carte créée d'un modèle (CAL-l, D-184 QL-1) : la valeur du champ du rôle « responsable » dans le modèle (ou la carte, pour l'échéance
 * qui se répète), sinon la valeur par défaut du champ (la création l'applique, `items.create`) ; `null` : aucune (type sans rôle, valeur vide). Sert à l'écran
 * et au serveur.
 */
export function templateAssigneeOf(def: MethodDefinition, typeKey: string, fields: Record<string, unknown>): string | null {
  const type = findType(def, typeKey);
  const key = type?.roles?.assignee ?? null;
  if (!type || key === null) return null;
  const v = initialFieldValues(type.fields, fields).values[key];
  return typeof v === 'string' && v.trim() !== '' ? v : null;
}

/* ---- Changer la façon de compter (D-184 QL-3) : « à partir d'aujourd'hui », depuis la dernière carte faite */

export const MODE_BOUNDS_MESSAGE = 'La prochaine date serait après le 31 décembre 2999 : la façon de compter n’est pas changée.';
export const MODE_IMPLICIT_CARD_MESSAGE =
  'La façon de compter de cette répétition a été changée sur un autre poste : rien n’a été modifié. Rouvrez-la pour voir ce changement, puis refaites votre réglage (s’il n’apparaît pas, mettez l’application à jour).';
export const MODE_IMPLICIT_DUE_MESSAGE =
  'La façon de compter de cette échéance a été réglée ou changée sur un autre poste : rien n’a été modifié. Rouvrez la carte pour voir ce réglage, puis refaites le vôtre (s’il n’apparaît pas, mettez l’application à jour).';
export const MODE_SAME_CARD_MESSAGE = 'Cette répétition compte déjà ainsi : rien n’a été modifié.';
export const MODE_SAME_DUE_MESSAGE = 'Cette échéance compte déjà ainsi : rien n’a été modifié.';
export const MODE_PAST_MESSAGE = 'La prochaine date ne peut pas être passée : rouvrez la répétition et refaites le changement.';
export const MODE_CHANGED_MESSAGE = 'La répétition a changé entre-temps (une carte a été faite) : rouvrez-la et refaites le changement.';
export const MODE_ASIDE_MESSAGE = 'Cette répétition est mise de côté : remettez-la en service avant de changer sa façon de compter.';
export const MODE_DUE_ADVANCED_MESSAGE = 'L’échéance de cette carte a avancé entre-temps : ouvrez la carte suivante et refaites le changement.';
export const MODE_DUE_NOT_SET_MESSAGE = 'Cochez d’abord « Répéter l’échéance » : il n’y a pas de façon de compter à changer.';

export type ModeChangeStart =
  | { ok: true; firstOn: string; from: 'last' | 'first'; after: string | null; keptDay: number | null }
  | { ok: false; why: string };

const dayOfIso = (iso: string): number => Number(iso.slice(8, 10));

/**
 * Prochaine date `D0` d'une carte qui se répète dont on change la façon de compter (D-184 QL-3 : « à partir d'aujourd'hui », « à partir de la dernière carte
 * faite »). Point de départ : la dernière carte faite si elle n'est pas avant la première date actuelle, sinon la première date. Depuis une carte faite : la
 * première date de la nouvelle cadence comptée depuis elle (exclue) qui n'est pas avant aujourd'hui. Depuis la première date : elle-même si elle n'est pas passée,
 * sinon la première date de la nouvelle cadence comptée depuis elle (incluse). En jours de travail, chaque pas est N jours de travail (`cal` requis, sinon refus) ;
 * en semaines et en mois, le jour de la semaine ou du mois devient celui de `D0` (`after` : la date d'après ; `keptDay` : le jour du mois gardé). Ne lève jamais.
 */
export function modeChangeStart(newRule: { unit: RepeatUnit; every: number }, current: { firstOn: string; lastOn: string | null }, today: string, cal: WorkCalendar | null): ModeChangeStart {
  if (!isIsoDate(today) || !isIsoDate(current.firstOn)) return { ok: false, why: MODE_BOUNDS_MESSAGE };
  const fromLast = current.lastOn !== null && isIsoDate(current.lastOn) && current.lastOn >= current.firstOn;
  const start = fromLast ? current.lastOn! : current.firstOn;
  let d0: string | null;
  if (repeatModeOf(newRule.unit) === 'workday') {
    if (cal === null) return { ok: false, why: DUE_DAYS_UNREAD };
    if (start < MIN_DATE || start > MAX_DATE) return { ok: false, why: WORKDAY_BOUNDS_MESSAGE };
    d0 = fromLast ? null : start >= today ? start : null;
    let cursor = start;
    for (let i = 0; d0 === null && i < WORKDAY_STEPS_MAX; i += 1) {
      const next = nextWorkdayOccurrence(cal, newRule.every, cursor);
      if (next === null) return { ok: false, why: WORKDAY_NONE_MESSAGE };
      if (next >= today) d0 = next;
      cursor = next;
    }
    if (d0 === null) return { ok: false, why: WORKDAY_TOO_MANY_MESSAGE };
  } else {
    const rule: RepeatRule = { unit: newRule.unit, every: newRule.every, anchorDay: dayOfIso(start) };
    if (fromLast) {
      const first = nextOccurrence(rule, start);
      d0 = first === null ? null : firstOnOrAfter(rule, start, today > first ? today : first);
    } else {
      d0 = firstOnOrAfter(rule, start, today);
    }
    if (d0 === null) return { ok: false, why: MODE_BOUNDS_MESSAGE };
  }
  if (d0 > MAX_DATE) return { ok: false, why: MODE_BOUNDS_MESSAGE };
  let after: string | null = null;
  let keptDay: number | null = null;
  if (newRule.unit === 'week' || newRule.unit === 'month') {
    after = nextOccurrence({ unit: newRule.unit, every: newRule.every, anchorDay: dayOfIso(d0) }, d0);
    if (newRule.unit === 'month') keptDay = dayOfIso(d0);
  }
  return { ok: true, firstOn: d0, from: fromLast ? 'last' : 'first', after, keptDay };
}

export type DroppedDates = { ok: true; dates: string[]; older: number } | { ok: false; why: string };

/**
 * Dates de l'ancienne façon qui n'ont pas donné de carte et ne seront plus proposées après le changement : après le point de départ, jusqu'à aujourd'hui compris
 * et strictement avant `D0`. Ancienne règle du calendrier : `planOpening` ; en jours de travail : le plan enchaîné avec le calendrier fourni (rien d'un dû et suite hors bornes : liste vide, `ok: true` ; `cal` nul :
 * `{ ok: false }`, aucune date). Ne lève jamais.
 */
export function datesDroppedByModeChange(oldRepeat: CardRepeatRule, lastOn: string | null, today: string, d0: string, cal: WorkCalendar | null): DroppedDates {
  if (oldRepeat.unit === 'workday') {
    const p = planWorkdayOpening(oldRepeat, cal, lastOn, today);
    // Relance 2, Q4 : rien n'est dû et la date suivante est hors bornes → aucune date perdue (liste vide), jamais la phrase des bornes ; les autres raisons (trop de dates) restent dites.
    if (!p.ok) return p.why === WORKDAY_NONE_MESSAGE ? { ok: true, dates: [], older: 0 } : { ok: false, why: p.why };
    return { ok: true, dates: [...p.missed, ...(p.due === null ? [] : [p.due])].filter((d) => d < d0), older: p.older };
  }
  const p = planOpening(oldRepeat, lastOn, today);
  return { ok: true, dates: [...p.missed, ...(p.due === null ? [] : [p.due])].filter((d) => d < d0), older: p.older };
}

export type StoredRepeatState = 'active' | 'paused' | 'aside';
/**
 * Une écriture de répétition porte-t-elle la marque du changement de la façon de compter (relance 1 de CAL-l, R1) ? `automation.saveRepeat` avec `modeChangeOn` (une date)
 * ou `automation.setDueRepeat` avec `modeChange: true`. Pur et sans exception : des paramètres absents ou illisibles ne sont jamais un changement. Le module de
 * synchronisation s'en sert pour réaligner un poste dont le changement est refusé définitivement par le point (jamais une autre écriture).
 */
export function isModeChangeOperation(method: string, params: unknown): boolean {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return false;
  const p = params as { modeChangeOn?: unknown; modeChange?: unknown };
  if (method === 'automation.saveRepeat') return typeof p.modeChangeOn === 'string' && p.modeChangeOn !== '';
  if (method === 'automation.setDueRepeat') return p.modeChange === true;
  return false;
}

export type StoredRepeat = { unit: RepeatUnit; state: StoredRepeatState } | 'unreadable' | null;
export type ModeChangeJudgeInput =
  | { kind: 'card'; stored: StoredRepeat; unit: RepeatUnit; firstOn: string; modeChangeOn: string | null; lastOn: string | null }
  | { kind: 'due'; stored: StoredRepeat; unit: RepeatUnit; modeChange: boolean; advancedFromCard: boolean };

/**
 * Contrôle pur d'une écriture de répétition au regard de sa façon de compter (D-184 QL-3), SANS calendrier : le changement implicite (sans la marque, autre mode)
 * est refusé ; le changement explicite (marque) est accepté s'il change bien de mode, si la répétition n'est pas mise de côté, si la prochaine date n'est ni passée
 * ni antérieure à la dernière carte faite (carte) ou si la série est en service (échéance). Création, répétition illisible, même mode sans marque : acceptés
 * comme aujourd'hui. Le serveur ne recompte jamais `D0` avec les jours d'une personne (pas de sonde sur des jours à venir). Aucune date n'entre dans une phrase.
 */
export function judgeModeChange(input: ModeChangeJudgeInput): { ok: true } | { ok: false; why: string } {
  const ok = { ok: true } as const;
  const stored = input.stored;
  if (input.kind === 'card') {
    if (stored === null || stored === 'unreadable') return ok;
    const same = repeatModeOf(stored.unit) === repeatModeOf(input.unit);
    if (input.modeChangeOn === null) return same ? ok : { ok: false, why: MODE_IMPLICIT_CARD_MESSAGE };
    if (same) return { ok: false, why: MODE_SAME_CARD_MESSAGE };
    if (stored.state === 'aside') return { ok: false, why: MODE_ASIDE_MESSAGE };
    if (input.firstOn < input.modeChangeOn) return { ok: false, why: MODE_PAST_MESSAGE };
    if (input.lastOn !== null && input.firstOn <= input.lastOn) return { ok: false, why: MODE_CHANGED_MESSAGE };
    return ok;
  }
  if (input.modeChange) {
    if (stored === 'unreadable') return ok;
    if (stored === null || stored.state === 'aside') return { ok: false, why: input.advancedFromCard ? MODE_DUE_ADVANCED_MESSAGE : MODE_DUE_NOT_SET_MESSAGE };
    return repeatModeOf(stored.unit) === repeatModeOf(input.unit) ? { ok: false, why: MODE_SAME_DUE_MESSAGE } : ok;
  }
  if (stored === null || stored === 'unreadable' || stored.state === 'aside') return ok;
  return repeatModeOf(stored.unit) === repeatModeOf(input.unit) ? ok : { ok: false, why: MODE_IMPLICIT_DUE_MESSAGE };
}

