/** Une décision « prise » ne peut pas l'être un jour à venir (D-1384) : dit dans la fiche et avant le passage, jamais refusé. */
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr } from '../domain/dates';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';

/** Jour de la décision s'il est après `today` ; `null` : autre type d'élément, pas de date, ou date passée. */
function dayToCome(def: MethodDefinition, typeKey: string, fields: FieldValues, today: string): string | null {
  const type = findType(def, typeKey);
  if (!type?.traits.includes('decision')) return null;
  const day = roleDate(type, fields, 'date');
  return day !== null && day > today ? day : null;
}

/** Fiche d'une décision déjà prise. */
export function futureDecisionText(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state' | 'fields'>, today: string): string | null {
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  const day = state?.category === 'done' ? dayToCome(def, item.typeKey, item.fields, today) : null;
  return day === null ? null : `cette décision est au statut « ${state!.label} », avec une date à venir (${formatDateFr(day)}). Corrigez la date ou le statut.`;
}

/** Avant de passer une décision dans un statut terminé. */
export function futureDecisionWarning(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>, today: string): string | null {
  const day = dayToCome(def, item.typeKey, item.fields, today);
  return day === null ? null : `La date de cette décision est à venir (${formatDateFr(day)}). Corrigez-la dans la fiche si la décision est déjà prise.`;
}
