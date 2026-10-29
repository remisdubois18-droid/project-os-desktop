/**
 * Règle unique « carte terminée ou ouverte » (D3-CARTE-TERMINEE, UC-15, UC-16, UC-21). Le cockpit, les rappels, le
 * portefeuille, les vues, la charge et les dépendances la lisent ici : aucune copie locale.
 *
 * - Type **à étapes** : la catégorie de l'état, comme avant. La marque `doneAt` est ignorée (mais conservée par les
 *   données) : aucune règle de passage ni condition de la méthode n'est contournée.
 * - Type **sans étapes**, connu, ni risque ni coût ni réunion ni jalon ni décision ni document (ces objets ont leurs
 *   propres modules) : `done` si `doneAt` est un instant canonique, sinon sans catégorie (ouvert).
 * - Type inconnu : sans catégorie (ouvert), marque ignorée.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, StateCategory } from '../contracts/method';
import { OPEN_STATE_CATEGORIES } from './dashboard';
import { findType, stateCategory } from './method-model';

/** Ce que la règle lit d'un objet : le type, l'état et la marque (lignes SQL comprises). */
export type DoneSubject = Pick<Item, 'typeKey' | 'state'> & { doneAt?: string | null | undefined };

/** Usages dont les objets ne reçoivent pas la case : leurs modules lisent leur propre catégorie. */
const WITHOUT_BOX: readonly ObjectTypeDef['traits'][number][] = ['risk', 'cost', 'meeting', 'milestone', 'decision', 'document'];

/** Instant ISO UTC canonique (`2026-10-09T10:00:00.000Z`) : la seule forme qu'une vraie coche écrit. */
export function isCanonicalInstant(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 24) return false;
  const t = Date.parse(value);
  return Number.isFinite(t) && new Date(t).toISOString() === value;
}

/** Le type peut porter la case : connu, sans étapes, hors risque, coût, réunion, jalon, décision et document. */
export function typeHasDoneBox(type: ObjectTypeDef | undefined): boolean {
  return !!type && !type.workflow && !type.traits.some((t) => WITHOUT_BOX.includes(t));
}

export function hasDoneBox(def: MethodDefinition, typeKey: string): boolean {
  return typeHasDoneBox(findType(def, typeKey));
}

/**
 * Catégorie d'un objet à partir de son type, de la catégorie de son état (déjà lue par l'appelant) et de sa marque :
 * pour les appelants qui ont déjà résolu l'état (portefeuille). `null` : sans catégorie, donc ouvert.
 */
export function categoryOfType(type: ObjectTypeDef | undefined, fromState: StateCategory | null, doneAt: string | null | undefined): StateCategory | null {
  if (typeHasDoneBox(type)) return isCanonicalInstant(doneAt) ? 'done' : null;
  return fromState;
}

/** Catégorie d'un objet : voir l'en-tête. `null` : sans catégorie, donc ouvert. */
export function itemCategory(def: MethodDefinition, item: DoneSubject): StateCategory | null {
  return categoryOfType(findType(def, item.typeKey), stateCategory(def, item.typeKey, item.state), item.doneAt);
}

/** Catégorie ouverte : aucune, « à faire » ou « en cours » (même constante que le tableau de bord). */
export function isOpenCategory(category: StateCategory | null): boolean {
  return category === null || OPEN_STATE_CATEGORIES.includes(category);
}

export const isItemDone = (def: MethodDefinition, item: DoneSubject): boolean => itemCategory(def, item) === 'done';
export const isItemOpen = (def: MethodDefinition, item: DoneSubject): boolean => isOpenCategory(itemCategory(def, item));
