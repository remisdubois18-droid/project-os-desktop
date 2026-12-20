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

/** U1 (audit du 18/12/2026) : section repliée de la saisie rapide d'un élément. */
export const MORE_DETAILS_LABEL = 'Plus de détails';

/**
 * Saisie rapide d'un élément (audit du 18/12/2026, chantier U1 : TRV-15, GES-08, PAR-12) : « qui fait quoi pour quand » d'abord.
 * Pour un type de **tâche** (trait « action ») **sans mise en page déclarée** (`form`) qui nomme un responsable ou une échéance (`roles`),
 * la fiche montre sous le titre
 * le responsable, l'échéance (ou la date), la priorité et le début (dans cet ordre, champs calculés exclus), puis les champs obligatoires ; tout le
 * reste (description, champs calculés comme la durée, autres champs) va sous « Plus de détails », replié. Rien n'est masqué : la section
 * se déplie d'un clic. Les autres types (risque, décision, livrable…), un type avec sa mise en page (`form`) ou sans ces rôles gardent
 * l'ordre de `formSections` (`null`) : un risque garde probabilité et impact en vue.
 */
export function quickEntryLayout(type: ObjectTypeDef): { first: FieldDef[]; more: FieldDef[] } | null {
  const roles = type.roles ?? {};
  if (!type.traits.includes('action') || type.form || (!roles.assignee && !roles.due)) return null;
  const byKey = new Map(type.fields.map((f) => [f.key, f]));
  const first: FieldDef[] = [];
  for (const key of [roles.assignee, roles.due, roles.date, roles.priority, roles.start]) {
    const f = key ? byKey.get(key) : undefined;
    if (f && !f.formula && !first.includes(f)) first.push(f);
  }
  for (const f of type.fields) if (f.required && !f.formula && !first.includes(f)) first.push(f);
  return { first, more: type.fields.filter((f) => !first.includes(f)) };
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
