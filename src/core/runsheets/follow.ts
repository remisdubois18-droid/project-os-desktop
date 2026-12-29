/**
 * Un déroulé suit la vague (D-833), la mise en production ou le jalon (D-862) qu'il prépare quand il change de date ; UC-16, UC-18. Fonctions pures.
 *
 * L'élément se compare par sa même date avant et après : le début d'une vague, sinon sa fin ; la date d'un jalon, sinon son échéance ou son début. Une date ajoutée ou retirée n'est pas un déplacement.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, dayNumber } from '../domain/dates';
import { findType, roleDate } from '../domain/method-model';
import { localDay, localInstant, localTime } from '../reminders/personal';
import { waveTypeOf } from '../rollout/config';

/** Déroulé déplacé avec ce qu'il prépare, à dire à l'écran. */
export interface MovedRunsheet {
  id: string;
  projectId: string;
  title: string;
  startAt: string;
}

/** Jours d'avant et d'après d'un élément déplacé ; `null` s'il n'a pas changé de jour. Les rôles sont ceux du début proposé à la création. */
export function itemMove(def: MethodDefinition, before: Item, after: Item): { from: string; to: string } | null {
  const type = findType(def, after.typeKey);
  const day = (i: Item, role: 'date' | 'start' | 'due') => roleDate(type, i.fields, role);
  const roles = waveTypeOf(def) === after.typeKey ? (['start', 'due'] as const) : (['date', 'due', 'start'] as const);
  const role = roles.find((r) => day(before, r) !== null || day(after, r) !== null);
  if (!role) return null;
  const [from, to] = [day(before, role), day(after, role)];
  return from === null || to === null || from === to ? null : { from, to };
}

/** Le même début, un autre jour, à la même heure du lieu. Une heure sautée au passage à l'heure d'été tombe une heure plus tard. */
export const onDay = (startAt: string, day: string): string => localInstant(day, localTime(new Date(startAt))) ?? startAt;

/** Nouveau début, à la même heure du lieu ; `null` s'il ne bouge pas : une répétition avant l'opération reste à sa date. */
export function movedStart(startAt: string, { from, to }: { from: string; to: string }): string | null {
  const at = new Date(startAt);
  const day = localDay(at);
  return day < from ? null : localInstant(addDays(day, dayNumber(to) - dayNumber(from)), localTime(at));
}
