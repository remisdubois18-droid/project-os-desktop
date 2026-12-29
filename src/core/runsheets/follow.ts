/**
 * Un déroulé suit la vague de déploiement qu'il prépare quand elle change de date (D-833 ; UC-16, UC-18). Fonctions pures.
 *
 * La vague se compare par sa même date avant et après : son début, sinon sa fin. Une date ajoutée ou retirée n'est pas un déplacement.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, dayNumber } from '../domain/dates';
import { findType, roleDate } from '../domain/method-model';
import { localDay, localInstant, localTime } from '../reminders/personal';
import { waveTypeOf } from '../rollout/config';

/** Déroulé déplacé avec sa vague, à dire à l'écran. */
export interface MovedRunsheet {
  id: string;
  projectId: string;
  title: string;
  startAt: string;
}

/** Jours d'avant et d'après d'une vague déplacée ; `null` si ce n'est pas une vague, ou si elle n'a pas changé de jour. */
export function waveMove(def: MethodDefinition, before: Item, after: Item): { from: string; to: string } | null {
  if (waveTypeOf(def) !== after.typeKey) return null;
  const type = findType(def, after.typeKey);
  const day = (i: Item, role: 'start' | 'due') => roleDate(type, i.fields, role);
  const role = day(before, 'start') === null && day(after, 'start') === null ? 'due' : 'start';
  const [from, to] = [day(before, role), day(after, role)];
  return from === null || to === null || from === to ? null : { from, to };
}

/** Nouveau début, à la même heure du lieu ; `null` s'il ne bouge pas : une répétition avant la vague reste à sa date. */
export function movedStart(startAt: string, { from, to }: { from: string; to: string }): string | null {
  const at = new Date(startAt);
  const day = localDay(at);
  return day < from ? null : localInstant(addDays(day, dayNumber(to) - dayNumber(from)), localTime(at));
}
