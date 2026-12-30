/**
 * Un champ ajouté depuis un projet (D-915) : la fiche d'un type d'élément, ou la fiche du projet. Fonctions pures ; la méthode est préparée,
 * publiée et suivie par `ProjectSpaceService`, comme pour une rubrique ajoutée (D-783).
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef, QuickFieldType } from '../contracts/method';
import { validateMethodDefinition } from '../domain/method-validation';
import { newField, uniqueKey } from './editing';
import { placeFieldAt, projectLayoutType, withProjectForm } from './form-layout';

export const hasChoices = (type: string): boolean => type === 'enum' || type === 'multienum';

export interface AddedField {
  /** Type d'élément ; `null` : la fiche du projet. */
  typeKey: string | null;
  label: string;
  type: QuickFieldType;
  /** Choix d'une liste, dans l'ordre. */
  options?: string[] | undefined;
  /** Section qui le reçoit, à la fin ; `null` : hors section. */
  section: string | null;
}

export type FieldResult = { definition: MethodDefinition; refusal: null } | { definition: null; refusal: string };

const refuse = (refusal: string): FieldResult => ({ definition: null, refusal });
const same = (a: string, b: string): boolean => a.trim().toLocaleLowerCase('fr') === b.trim().toLocaleLowerCase('fr');

/** Fiche visée, ou `null` si la méthode ne l'a pas. */
export function sheetOf(def: MethodDefinition, typeKey: string | null): ObjectTypeDef | null {
  return typeKey === null ? projectLayoutType(def) : (def.objectTypes.find((t) => t.key === typeKey) ?? null);
}

export function addFieldToMethod(def: MethodDefinition, wanted: AddedField): FieldResult {
  const sheet = sheetOf(def, wanted.typeKey);
  if (!sheet) return refuse('Ce type d’élément n’existe plus dans la méthode du projet.');
  const label = wanted.label.trim();
  if (!label) return refuse('Donnez un nom au champ.');
  if (sheet.fields.some((f) => same(f.label, label))) return refuse(`La fiche a déjà un champ « ${label} ».`);
  if (wanted.type === 'file' && wanted.typeKey === null) return refuse('La fiche du projet ne reçoit pas de champ « Fichier ou image ».');
  if (wanted.section !== null && !sheet.form?.sections.some((s) => s.key === wanted.section)) return refuse('Cette section n’existe plus dans la fiche.');
  let field: FieldDef = newField(sheet.fields, label, wanted.type);
  if (hasChoices(wanted.type)) {
    const labels = (wanted.options ?? []).map((o) => o.trim()).filter((o, i, all) => o !== '' && all.findIndex((x) => same(x, o)) === i);
    if (labels.length === 0) return refuse('Écrivez au moins un choix pour la liste.');
    const options: NonNullable<FieldDef['options']> = [];
    for (const l of labels) options.push({ key: uniqueKey(l, options.map((o) => o.key)), label: l });
    field = { ...field, options };
  }
  const next = placeFieldAt({ ...sheet, fields: [...sheet.fields, field] }, field.key, wanted.section, Number.MAX_SAFE_INTEGER);
  const definition = wanted.typeKey === null ? withProjectForm({ ...def, projectFields: next.fields }, next) : { ...def, objectTypes: def.objectTypes.map((t) => (t.key === next.key ? next : t)) };
  const v = validateMethodDefinition(definition);
  return v.ok ? { definition, refusal: null } : refuse(`La méthode ne peut pas recevoir ce champ : ${v.issues[0]?.message ?? 'sa définition contient une erreur.'}`);
}
