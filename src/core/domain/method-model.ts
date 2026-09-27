/** Accès en lecture aux éléments d'une définition de méthode. */
import type { FieldDef, FormLayoutDef, MethodDefinition, ObjectTypeDef, RoleKey, StateCategory, Trait, WorkflowDef, WorkflowStateDef } from '../contracts/method';
import type { FieldValues } from '../contracts/entities';
import { isIsoDate } from './dates';

export function findType(method: MethodDefinition, typeKey: string): ObjectTypeDef | undefined {
  return method.objectTypes.find((t) => t.key === typeKey);
}

export function findWorkflow(method: MethodDefinition, typeKey: string): WorkflowDef | undefined {
  const type = findType(method, typeKey);
  if (!type?.workflow) return undefined;
  return method.workflows.find((w) => w.key === type.workflow);
}

export function findState(workflow: WorkflowDef | undefined, stateKey: string | null): WorkflowStateDef | undefined {
  if (!workflow || stateKey === null) return undefined;
  return workflow.states.find((s) => s.key === stateKey);
}

export function stateCategory(method: MethodDefinition, typeKey: string, stateKey: string | null): StateCategory | null {
  return findState(findWorkflow(method, typeKey), stateKey)?.category ?? null;
}

/** Valeur d'un champ désigné par un rôle (ex. `due`), si le type déclare ce rôle. */
export function roleValue(type: ObjectTypeDef | undefined, role: RoleKey, fields: FieldValues): unknown {
  const key = type?.roles?.[role];
  return key ? fields[key] : undefined;
}

/**
 * Première date (AAAA-MM-JJ) renseignée parmi les rôles donnés, dans l'ordre (ex. échéance, sinon date ponctuelle) :
 * règle unique des vues, du tableau de bord, du portefeuille et des connecteurs (contrôle des chevauchements, CH-25).
 */
export function roleDate(type: ObjectTypeDef | undefined, fields: FieldValues, ...roles: RoleKey[]): string | null {
  for (const r of roles) {
    const v = roleValue(type, r, fields);
    if (isIsoDate(v)) return v;
  }
  return null;
}

export function roleField(type: ObjectTypeDef | undefined, role: RoleKey) {
  const key = type?.roles?.[role];
  return key ? type?.fields.find((f) => f.key === key) : undefined;
}

export function typesWithTrait(method: MethodDefinition, trait: ObjectTypeDef['traits'][number]): ObjectTypeDef[] {
  return method.objectTypes.filter((t) => t.traits.includes(trait));
}

/** Libellés des usages (traits) d'un type, avec la fonction qui s'en sert : Studio et écran de migration. */
export const TRAIT_LABELS: Record<Trait, string> = {
  action: 'Action suivie',
  decision: 'Décision',
  meeting: 'Réunion',
  risk: 'Risque (module Risques : matrice et registre)',
  milestone: 'Jalon (prochain jalon du tableau de bord)',
  deliverable: 'Livrable',
  change: 'Demande de changement (références du projet)',
  cost: 'Ligne budgétaire (module Budget)',
  document: 'Document géré (module Documents)',
};

export interface FormSectionView {
  key: string;
  /** Intitulé ; null pour un formulaire sans mise en page (une seule section sans titre). */
  label: string | null;
  description: string | null;
  collapsed: boolean;
  fields: FieldDef[];
}

/** Clé de la section finale qui reçoit les champs non cités par la mise en page. */
export const OTHER_FIELDS_SECTION = '_autres';

/**
 * Sections du formulaire d'un type (UC-08), dans l'ordre : sections déclarées (champs inconnus ignorés, chaque champ
 * une seule fois), puis « Autres informations » pour les champs non cités. Sans mise en page : une section sans titre.
 */
export function formSections(type: ObjectTypeDef): FormSectionView[] {
  return layoutSections(type.fields, type.form);
}

/** Sections de la fiche projet (EC-10) : mêmes règles que `formSections`, sur les champs de projet. */
export function projectFormSections(def: MethodDefinition): FormSectionView[] {
  return layoutSections(def.projectFields, def.projectForm);
}

/** Règle commune aux formulaires d'objet et à la fiche projet : rien n'est masqué par la mise en page. */
export function layoutSections(allFields: FieldDef[], form: FormLayoutDef | undefined): FormSectionView[] {
  if (!form) return [{ key: OTHER_FIELDS_SECTION, label: null, description: null, collapsed: false, fields: allFields }];
  const byKey = new Map(allFields.map((f) => [f.key, f]));
  const placed = new Set<string>();
  const sections: FormSectionView[] = [];
  for (const s of form.sections) {
    const fields = s.fields.filter((k) => byKey.has(k) && !placed.has(k)).map((k) => byKey.get(k)!);
    fields.forEach((f) => placed.add(f.key));
    if (fields.length) sections.push({ key: s.key, label: s.label, description: s.description ?? null, collapsed: !!s.collapsed, fields });
  }
  const rest = allFields.filter((f) => !placed.has(f.key));
  if (rest.length) sections.push({ key: OTHER_FIELDS_SECTION, label: 'Autres informations', description: null, collapsed: false, fields: rest });
  return sections;
}
