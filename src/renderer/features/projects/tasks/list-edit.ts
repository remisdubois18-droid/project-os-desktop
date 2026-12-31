/** Modifier une information sans quitter la liste (D-561, UC-16) : ce qui se modifie sur place, et ce qu'on écrit. Sans React. */
import type { FieldValue, Item } from '../../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../../core/contracts/method';
import { addDays, isIsoDate } from '../../../../core/domain/dates';
import { namesIn, PEOPLE_MAX } from '../../../../core/domain/fields';
import { isShown } from '../../../../core/domain/field-rules';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { plural } from '../../../../core/domain/text';
import { dueKey } from '../../../../core/domain/work-due';
import { sameName } from '../../../../core/domain/workcal-resolve';
import { CHANGED_SINCE, type TaskPatch } from './task-gestures';

/** Un long texte, plusieurs éléments ou un fichier demandent la place d'une fiche. Un lien vers un élément se choisit dans une liste (D-708). */
const INLINE = new Set<FieldDef['type']>(['text', 'number', 'boolean', 'date', 'enum', 'multienum', 'person', 'people', 'url', 'reference']);
export const editsInPlace = (f: FieldDef): boolean => INLINE.has(f.type) && !f.formula;

/** Plusieurs choix ou plusieurs personnes (D-1382) : la case garde une liste, qui se complète autant qu'elle se remplace. */
export const holdsMany = (f: Pick<FieldDef, 'type'>): boolean => f.type === 'multienum' || f.type === 'people';
const filled = (v: FieldValue | undefined): FieldValue => (v === undefined || v === '' || (Array.isArray(v) && v.length === 0) ? null : v);
/** Même valeur : vide, absente et liste sans rien ne font qu'une ; deux listes se comparent sans tenir compte de l'ordre. */
export function sameField(a: FieldValue | undefined, b: FieldValue | undefined): boolean {
  const [x, y] = [filled(a), filled(b)];
  return Array.isArray(x) && Array.isArray(y) ? x.length === y.length && x.every((v) => y.includes(v)) : x === y;
}

/** Champ modifiable sur place de cette colonne, pour cet élément. */
export function editableField(def: MethodDefinition, item: Pick<Item, 'typeKey'>, column: string): FieldDef | null {
  const field = findType(def, item.typeKey)?.fields.find((f) => f.key === column);
  return field && editsInPlace(field) ? field : null;
}

/** Une information que la situation de l'élément ne demande pas (D-595) ne se remplit pas depuis sa case. */
export function cellEditable(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'title' | 'state' | 'fields'>, column: string): boolean {
  if (column === 'state') return !!findWorkflow(def, item.typeKey);
  if (column === 'phase') return def.phases.length > 0;
  const field = editableField(def, item, column);
  return field !== null && isShown(field, findType(def, item.typeKey)!.fields, item.fields, { title: item.title, state: item.state });
}

/** Même information pour plusieurs types : la première définition trouvée sert à la saisie. */
export function sharedFields(def: MethodDefinition, items: readonly Pick<Item, 'typeKey'>[]): FieldDef[] {
  const seen = new Map<string, FieldDef>();
  for (const typeKey of new Set(items.map((i) => i.typeKey))) for (const f of findType(def, typeKey)?.fields ?? []) if (editsInPlace(f) && !seen.has(f.key)) seen.set(f.key, f);
  return [...seen.values()];
}

const NO_FIELD = { why: 'n’a pas cette information' };

/** Écrit une valeur dans un champ, si le type de l'élément a ce champ. */
export const fieldPatch =
  (def: MethodDefinition, key: string, value: FieldValue) =>
  (item: Item): TaskPatch | { why: string } => {
    const field = editableField(def, item, key);
    if (!field) return NO_FIELD;
    return field.type === 'reference' && value === item.id ? { why: 'ne peut pas se désigner lui-même' } : { fields: { [key]: value } };
  };

/** Ajoute à ce que la liste contient déjà : rien n'en est retiré (D-1382). */
export const addPatch =
  (def: MethodDefinition, key: string, added: readonly string[]) =>
  (item: Item): TaskPatch | { why: string } => {
    const field = editableField(def, item, key);
    if (!field || !holdsMany(field)) return NO_FIELD;
    const now = namesIn(item.fields[key]);
    const has = (v: string) => (field.type === 'people' ? now.some((n) => sameName(n, v)) : now.includes(v));
    const next = [...now, ...added.filter((v) => !has(v))];
    return field.type === 'people' && next.length > PEOPLE_MAX ? { why: `cite déjà ${plural(now.length, 'personne', 'personnes')}` } : { fields: { [key]: next.length > 0 ? next : null } };
  };

/** Valeur saisie dans une case : refusée si l'élément a changé depuis l'ouverture de la case. */
export const cellPatch =
  (def: MethodDefinition, column: string, value: FieldValue, from: FieldValue) =>
  (item: Item): TaskPatch | { why: string } => {
    const now = column === 'phase' ? (item.phase ?? null) : (item.fields[column] ?? null);
    if (!sameField(now, from)) return { why: CHANGED_SINCE };
    return column === 'phase' ? { phase: (value as string | null) || null } : fieldPatch(def, column, filled(value))(item);
  };

/** Champ qui tient un rôle (responsable, échéance) : chaque type a le sien. */
export const roleKey = (def: MethodDefinition, typeKey: string, role: 'assignee' | 'due'): string | undefined => (role === 'due' ? dueKey(def, typeKey) : findType(def, typeKey)?.roles?.assignee);

export const rolePatch =
  (def: MethodDefinition, role: 'assignee' | 'due', value: FieldValue) =>
  (item: Item): TaskPatch | { why: string } => {
    const key = roleKey(def, item.typeKey, role);
    return key && editableField(def, item, key) ? { fields: { [key]: value } } : NO_FIELD;
  };

/** Décale l'échéance de N jours. Un élément sans échéance est laissé de côté. */
export const shiftDue =
  (def: MethodDefinition, days: number) =>
  (item: Item): TaskPatch | { why: string } => {
    const key = dueKey(def, item.typeKey);
    if (!key || !editableField(def, item, key)) return NO_FIELD;
    const due = item.fields[key];
    return isIsoDate(due) ? { fields: { [key]: addDays(due, days) } } : { why: 'n’a pas d’échéance' };
  };

/** Ce que l'annonce dit du décalage, sans signe moins : « échéance avancée de 6 jours ». */
export const dueShifted = (days: number): string => `échéance ${days < 0 ? 'avancée' : 'repoussée'} de ${plural(Math.abs(days), 'jour', 'jours')}`;

/** Lignes choisies après un clic : avec Majuscule, toutes celles entre la dernière case touchée et celle-ci. */
export function selectionAfter(selected: ReadonlySet<string>, shown: readonly string[], id: string, on: boolean, from: string | null, range: boolean): Set<string> {
  const next = new Set(selected);
  const a = range && from ? shown.indexOf(from) : -1;
  const b = shown.indexOf(id);
  const ids = a >= 0 && b >= 0 ? shown.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
  for (const x of ids) if (on) next.add(x); else next.delete(x);
  return next;
}
