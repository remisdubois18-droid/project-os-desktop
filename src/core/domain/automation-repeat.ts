/**
 * Cartes qui se répètent à l'ouverture du tableau (T11c, UC-16, UC-37) : règle de rattrapage **pure**. « Aujourd'hui » est toujours un paramètre.
 *
 * Une répétition dit : quel modèle de carte, quelle colonne, tous les N jours, semaines ou mois **à partir d'une date**, et l'échéance de la carte
 * créée (aucune, le jour même, ou N jours après). À l'ouverture : si une date est venue, la carte est créée ; si plusieurs ont été manquées (le poste
 * est resté éteint), **UNE seule** carte est créée (la plus récente) et les autres dates sont dites, avec un bouton pour créer aussi les manquées
 * (10 au plus). Une répétition ne crée jamais plus de cartes qu'elle n'a de dates venues, et n'archive jamais. Ce fichier n'importe que le noyau.
 */
import { isIsoDate } from './dates';
import { dueInWorkdays, type DueDaysOf, type DueOutcome } from './automation-steps';
import { MISSED_MAX } from './automation-limits';
import { isOnSequence, lastIndexOnOrBefore, occurrenceAt, REPEAT_EVERY_MAX, REPEAT_UNITS, validateRule, type RepeatRule, type RepeatUnit } from './automation-dates';

export const DUE_OFFSET_MAX = 365;

export interface CardRepeatRule {
  unit: RepeatUnit;
  every: number;
  /** Première date (AAAA-MM-JJ) : elle donne aussi le jour d'ancrage des mois. */
  firstOn: string;
  /** Échéance de la carte créée : `null` aucune ; 0 le jour même de la date ; N jours de travail après cette date (CAL-f). */
  dueOffset: number | null;
}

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
  return isIsoDate(day) && day >= r.firstOn && isOnSequence(sequenceOf(r), r.firstOn, day);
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

export { REPEAT_EVERY_MAX, REPEAT_UNITS };
