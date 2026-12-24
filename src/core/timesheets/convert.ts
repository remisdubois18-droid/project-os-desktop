/**
 * D'une durée en minutes à l'unité de charge d'une méthode (D-562). Seules les heures et les jours se convertissent, et un jour vaut le
 * nombre d'heures que la personne indique ; toute autre unité se saisit telle quelle.
 */
import type { MethodDefinition } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import { roundAmount } from '../finance/format';

export const DAY_HOURS_DEFAULT = 7;

export function unitKind(unit: string): 'hours' | 'days' | null {
  const u = unit.trim().toLowerCase();
  if (/^(h|heures?)$/.test(u)) return 'hours';
  if (/^(j|jours?|j[.\s/-]?h(ommes?)?|jours?[\s-]hommes?)$/.test(u)) return 'days';
  return null;
}

/** Quantité dans l'unité ; `null` : unité que l'application ne sait pas convertir. */
export function quantityOf(minutes: number, unit: string, dayHours: number): number | null {
  const kind = unitKind(unit);
  if (kind === null || !(dayHours > 0)) return null;
  return roundAmount(minutes / 60 / (kind === 'days' ? dayHours : 1));
}

/** Minutes écoulées depuis le départ d'un minuteur, une au moins ; horloge reculée : une minute. */
export const elapsedMinutes = (startedAt: string, now: number): number => Math.max(1, Math.round((now - Date.parse(startedAt)) / 60_000));

/** Le temps se saisit sur ce type d'élément : la méthode lui donne une charge. */
export function tracksTime(def: MethodDefinition, typeKey: string): boolean {
  return resolveFinanceConfig(def).config?.workload?.types.some((t) => t.typeKey === typeKey) ?? false;
}
