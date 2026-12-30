/**
 * Échéance et fin d'un travail à faire : une seule règle pour ce qui aide une personne à s'organiser (« Mon travail », plan du jour, listes,
 * recherche, planning de l'équipe, rappels personnels, automatismes). Fonctions pures.
 *
 * Une carte d'un tableau sans statuts (« Tableau libre ») n'a ni rôle « échéance », ni statut : sa date est celle du rôle `date`, sa fin est la
 * case « Terminé » du tableau, et une carte archivée n'attend plus rien. La date d'une réunion, d'une décision ou d'un jalon n'est pas une échéance.
 *
 * Une ligne suivie par étapes (« Déploiement », D-779) est due à la plus proche date prévue de ses étapes qui restent (D-863) : partout, y compris dans les
 * nombres du projet. C'est la seule règle que le tableau de bord, les rappels et le portefeuille lisent ici. Une lecture directe du rôle « échéance »
 * se justifie dans `tests/unit-web/d1229-echeance-par-etapes.test.ts` (D-1229).
 *
 * Les autres nombres du projet (avancement, retards du tableau de bord, rappels du projet, portefeuille, liste des projets, agenda exporté) ne lisent
 * rien d'ici : le tableau y reste un outil à part (D-66, D-69).
 */
import type { Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { cardHasDoneBox } from './board-done';
import { isIsoDate } from './dates';
import { findType, roleDate, stateCategory } from './method-model';
import { rolloutConfigOf } from '../rollout/config';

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

/**
 * Dates encore dues d'une ligne suivie par étapes, la plus proche d'abord : le prévu des étapes ni faites ni sans objet, et l'échéance du type quand
 * elle n'est pas celle d'une étape. Vide quand toutes les étapes sont faites ; `null` : ce type ne se suit pas par étapes.
 */
export function stepDues(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>): { key: string; date: string }[] | null {
  const grid = rolloutConfigOf(def)?.grids.find((g) => g.typeKey === item.typeKey);
  if (!grid) return null;
  const raw = grid.skippedField === undefined ? null : item.fields[grid.skippedField];
  const skipped = new Set<unknown>(Array.isArray(raw) ? raw : []);
  const counted = grid.steps.filter((s) => isIsoDate(item.fields[s.doneField]) || !skipped.has(s.key));
  const left = counted.filter((s) => !isIsoDate(item.fields[s.doneField]));
  if (counted.length > 0 && left.length === 0) return [];
  const due = findType(def, item.typeKey)?.roles?.due;
  const own = due !== undefined && !grid.steps.some((s) => s.plannedField === due || s.doneField === due) ? [due] : [];
  return [...left.map((s) => s.plannedField), ...own]
    .flatMap((key) => {
      const date = item.fields[key];
      return isIsoDate(date) ? [{ key, date }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Jour où l'élément est dû : celui de ses étapes s'il se suit ainsi, sinon `date`, lue par l'écran à sa façon. */
export function dueOr(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>, date: string | null): string | null {
  const steps = stepDues(def, item);
  return steps ? (steps[0]?.date ?? null) : date;
}

/** Date montrée comme échéance d'un élément : celle de ses étapes, sinon son échéance, sinon sa date (carte libre, jalon, réunion). */
export const dueShown = (def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>): string | null => dueOr(def, item, roleDate(findType(def, item.typeKey), item.fields, 'due', 'date'));

/** Champs à écrire pour reporter l'élément à `day` : la date due, et les étapes restantes prévues avant ce jour. `null` : rien à reporter. */
export function postponed(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>, day: string): Record<string, string> | null {
  const steps = stepDues(def, item);
  const key = dueKey(def, item.typeKey);
  if (!steps) return key ? { [key]: day } : null;
  if (steps.length === 0) return null;
  return Object.fromEntries(steps.filter((s, n) => n === 0 || s.date < day).map((s) => [s.key, day]));
}

/** Ce type peut être en retard : il a une échéance, ou des étapes datées. */
export const hasDueRule = (def: MethodDefinition, type: Pick<ObjectTypeDef, 'key' | 'roles'>): boolean =>
  !!type.roles?.due || rolloutConfigOf(def)?.grids.some((g) => g.typeKey === type.key) === true;

/** Échéance d'un élément (AAAA-MM-JJ), `null` si elle manque ou ne se lit pas. */
export function dueDate(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'fields'>): string | null {
  const key = dueKey(def, item.typeKey);
  const value = key ? item.fields[key] : undefined;
  return dueOr(def, item, isIsoDate(value) ? value : null);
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
