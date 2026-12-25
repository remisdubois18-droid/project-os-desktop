/**
 * Échéance et fin d'un travail à faire : une seule règle pour ce qui aide une personne à s'organiser (« Mon travail », plan du jour, listes,
 * recherche, planning de l'équipe, rappels personnels, automatismes). Fonctions pures.
 *
 * Une carte d'un tableau sans statuts (« Tableau libre ») n'a ni rôle « échéance », ni statut : sa date est celle du rôle `date`, sa fin est la
 * case « Terminé » du tableau, et une carte archivée n'attend plus rien. La date d'une réunion, d'une décision ou d'un jalon n'est pas une échéance.
 *
 * Les nombres du projet (avancement, retards du tableau de bord, rappels du projet, portefeuille, liste des projets, agenda exporté) ne lisent
 * rien d'ici : le tableau y reste un outil à part (D-66, D-69).
 */
import type { Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { cardHasDoneBox } from './board-done';
import { isIsoDate } from './dates';
import { findType, stateCategory } from './method-model';

/** Carte d'un tableau sans statuts dont le projet ne suit pas l'échéance lui-même : ni statut, ni rôle « échéance », ni jalon, réunion ou décision. */
export function isFreeCard(def: MethodDefinition, typeKey: string): boolean {
  const type = findType(def, typeKey);
  if (!type || type.roles?.due || !cardHasDoneBox(def, typeKey)) return false;
  return !type.traits.some((t) => t === 'milestone' || t === 'meeting' || t === 'decision');
}

/** Clé du champ qui porte l'échéance d'un type ; `undefined` : ce type n'en a pas. */
export function dueKey(def: MethodDefinition, typeKey: string): string | undefined {
  const type = findType(def, typeKey);
  return type?.roles?.due ?? (isFreeCard(def, typeKey) ? type?.roles?.date : undefined);
}

export function dueField(def: MethodDefinition, typeKey: string): FieldDef | undefined {
  const key = dueKey(def, typeKey);
  return key ? findType(def, typeKey)?.fields.find((f) => f.key === key) : undefined;
}

/** Échéance d'un élément (AAAA-MM-JJ), `null` si elle manque ou ne se lit pas. */
export function dueDate(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>): string | null {
  const key = dueKey(def, item.typeKey);
  const value = key ? item.fields[key] : undefined;
  return isIsoDate(value) ? value : null;
}

/** Repères du tableau lus d'un projet : cartes cochées « Terminé » et cartes archivées (seules ou avec leur colonne). */
export interface BoardMarks {
  done: ReadonlySet<string>;
  archived: ReadonlySet<string>;
}

/** Terminé ou annulé : par le statut ; sans statut, par la case « Terminé » du tableau (`marked`). */
export function isClosedItem(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state'>, marked: boolean): boolean {
  if (!findType(def, item.typeKey)?.workflow) return marked;
  const category = stateCategory(def, item.typeKey, item.state);
  return category === 'done' || category === 'cancelled';
}

/** La carte n'attend plus rien : cochée « Terminé » ou archivée. Un type à statuts n'est jamais jugé ici. */
export const isSetAside = (def: MethodDefinition, item: Pick<Item, 'id' | 'typeKey'>, marks: BoardMarks): boolean =>
  !findType(def, item.typeKey)?.workflow && (marks.done.has(item.id) || marks.archived.has(item.id));
