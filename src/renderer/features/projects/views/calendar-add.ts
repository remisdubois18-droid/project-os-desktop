/** Ajouter un élément depuis une case du calendrier (D-557), ou sur les jours que la souris a parcourus (D-1387) : types offerts et champs écrits. Sans React. */
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dayLongName } from '../../../../core/domain/calendar-weeks';
import { findType } from '../../../../core/domain/method-model';
import { rangeKeys } from '../calendar-move/calendar-stretch-plan';
import { announceAdded, announceAddedRange } from './calendar-messages';

/** Jours choisis, et la case qui montre la saisie. */
export interface AddDays {
  at: string;
  start: string;
  end: string;
}
export const oneDay = (iso: string): AddDays => ({ at: iso, start: iso, end: iso });

/** Projet où l'élément peut naître, et ses types, les tâches d'abord. */
export interface AddPlace {
  id: string;
  name: string;
  def: MethodDefinition;
  typeKeys: readonly string[];
}

const dateKeyOf = (def: MethodDefinition, typeKey: string): string | null => {
  const roles = findType(def, typeKey)?.roles;
  return roles?.date ?? roles?.due ?? null;
};

/** Types qui ont une date, parmi ceux que la personne peut créer (`mayAdd`) ; les tâches d'abord. */
export function addTypes(def: MethodDefinition, typeKeys: Iterable<string>, mayAdd: (typeKey: string) => boolean): string[] {
  const isAction = (k: string): boolean => findType(def, k)?.traits.includes('action') === true;
  return [...typeKeys].filter((k) => dateKeyOf(def, k) !== null && mayAdd(k)).sort((a, b) => Number(isAction(b)) - Number(isAction(a)));
}
/** Les seuls types qui tiennent sur ces jours : sur plusieurs, il faut un début et une fin. Un projet sans type possible n'est pas offert. */
export const placesFor = (places: readonly AddPlace[], days: Pick<AddDays, 'start' | 'end'>): AddPlace[] =>
  days.start === days.end ? places.filter((p) => p.typeKeys.length > 0) : places.map((p) => ({ ...p, typeKeys: p.typeKeys.filter((k) => rangeKeys(p.def, k) !== null) })).filter((p) => p.typeKeys.length > 0);

/** Dates écrites à la création : un jour, la date que le calendrier montre ; plusieurs, le début et la fin. */
export function addFields(def: MethodDefinition, typeKey: string, { start, end }: Pick<AddDays, 'start' | 'end'>): Record<string, string> {
  const keys = start === end ? null : rangeKeys(def, typeKey);
  return keys ? { [keys.start]: start, [keys.end]: end } : { [dateKeyOf(def, typeKey)!]: end };
}
export const addedText = (ref: string, { start, end }: Pick<AddDays, 'start' | 'end'>): string => (start === end ? announceAdded(ref, dayLongName(end)) : announceAddedRange(ref, start, end));
