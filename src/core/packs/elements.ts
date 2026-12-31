/**
 * Éléments d'un pack tirés d'une méthode (ADR G-2) : un workflow avec les champs cités par ses conditions, un
 * formulaire (sections d'un type) avec les champs qu'il suppose. Copies profondes : le pack ne garde aucun lien avec la
 * méthode d'origine. Comparaison de deux versions d'un pack, pour choisir ce qu'on applique.
 */
import { PosError } from '../contracts/errors';
import type { MethodDefinition, TransitionDef, WorkflowDef } from '../contracts/method';
import type { ElementPackContent, FormElement, TemplateRef, WorkflowElement } from './format';
import { fieldClosure, workflowFieldKeys } from './remap';

/**
 * Workflow d'une méthode comme élément de pack : les `typeKeys` des transitions (propres à la méthode source) sont
 * retirés ; les champs cités par les conditions viennent des types qui utilisent le workflow (premier qui les porte).
 */
export function workflowElement(def: MethodDefinition, workflowKey: string): WorkflowElement {
  const source = def.workflows.find((w) => w.key === workflowKey);
  if (!source) throw new PosError('NOT_FOUND', `Statuts inconnus dans la méthode : ${workflowKey}.`);
  const workflow: WorkflowDef = structuredClone(source);
  // La place des cases vaut pour le dessin de cette méthode seulement (D-686) ; la limite prise dans la fiche du projet, pour cette fiche (D-1497).
  delete workflow.anyAt;
  for (const s of workflow.states) {
    delete s.at;
    delete s.limitField;
  }
  if (workflow.transitions) {
    workflow.transitions = workflow.transitions.map((t): TransitionDef => {
      const { typeKeys: _scope, ...rest } = t;
      return rest;
    });
  }
  const users = def.objectTypes.filter((t) => t.workflow === workflowKey);
  const pool = users.flatMap((t) => t.fields).filter((f, i, all) => all.findIndex((x) => x.key === f.key) === i);
  const keys = workflowFieldKeys(workflow, pool);
  const cited = new Set((workflow.transitions ?? []).flatMap((t) => t.roles ?? []));
  const roles = (def.projectRoles ?? []).filter((r) => cited.has(r.key));
  return { workflow, fields: structuredClone(fieldClosure(keys, pool)), ...(roles.length ? { roles: structuredClone(roles) } : {}) };
}

/** Mise en page d'un type comme élément de pack : sections et champs supposés (formules comprises). */
export function formElement(def: MethodDefinition, typeKey: string): FormElement {
  const type = def.objectTypes.find((t) => t.key === typeKey);
  if (!type) throw new PosError('NOT_FOUND', `Type d’élément inconnu dans la méthode : ${typeKey}.`);
  if (!type.form) throw new PosError('VALIDATION', `Le type « ${type.label} » n’a pas de formulaire en sections : organisez-le d’abord dans Méthodes.`);
  const placed = type.form.sections.flatMap((s) => s.fields);
  return { key: type.key, label: type.label, fields: structuredClone(fieldClosure(placed, type.fields)), form: structuredClone(type.form) };
}

export function contentFromMethod(def: MethodDefinition, choice: { workflows: string[]; forms: string[] }, templates: TemplateRef[]): ElementPackContent {
  return {
    workflows: choice.workflows.map((k) => workflowElement(def, k)),
    forms: choice.forms.map((k) => formElement(def, k)),
    templates: templates.map((t) => ({ ...t })),
  };
}

/* ------------------------------------------------------------------------ Comparaison */

export interface ContentComparison {
  added: string[];
  removed: string[];
  changed: string[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Différences entre deux contenus de pack (ancienne → nouvelle version), en phrases françaises. */
export function compareContents(before: ElementPackContent, after: ElementPackContent): ContentComparison {
  const out: ContentComparison = { added: [], removed: [], changed: [] };
  const diff = <T>(a: T[], b: T[], key: (x: T) => string, label: (x: T) => string, detail: (x: T, y: T) => string[]) => {
    for (const y of b) {
      const x = a.find((v) => key(v) === key(y));
      if (!x) out.added.push(label(y));
      else if (!same(x, y)) out.changed.push(`${label(y)} : ${detail(x, y).join(' ; ') || 'modifié'}`);
    }
    for (const x of a) if (!b.some((v) => key(v) === key(x))) out.removed.push(label(x));
  };
  diff(
    before.workflows,
    after.workflows,
    (w) => w.workflow.key,
    (w) => `statuts « ${w.workflow.label} »`,
    (x, y) => {
      const d: string[] = [];
      const newStates = y.workflow.states.filter((s) => !x.workflow.states.some((t) => t.key === s.key)).map((s) => s.label);
      const goneStates = x.workflow.states.filter((s) => !y.workflow.states.some((t) => t.key === s.key)).map((s) => s.label);
      if (newStates.length) d.push(`statuts ajoutés : ${newStates.join(', ')}`);
      if (goneStates.length) d.push(`statuts retirés : ${goneStates.join(', ')}`);
      if (!same(x.workflow.transitions, y.workflow.transitions)) d.push('transitions modifiées');
      if (!same(x.fields, y.fields)) d.push('champs modifiés');
      if (!same(x.roles, y.roles)) d.push('rôles modifiés');
      return d;
    },
  );
  diff(
    before.forms,
    after.forms,
    (f) => f.key,
    (f) => `formulaire « ${f.label} »`,
    (x, y) => {
      const d: string[] = [];
      const newSections = y.form.sections.filter((s) => !x.form.sections.some((t) => t.key === s.key)).map((s) => s.label);
      if (newSections.length) d.push(`sections ajoutées : ${newSections.join(', ')}`);
      const newFields = y.fields.filter((f) => !x.fields.some((g) => g.key === f.key)).map((f) => f.label);
      if (newFields.length) d.push(`champs ajoutés : ${newFields.join(', ')}`);
      if (!same(x.form, y.form) && !newSections.length) d.push('sections modifiées');
      return d;
    },
  );
  diff(
    before.templates,
    after.templates,
    (t) => t.sha256,
    (t) => `référence au modèle « ${t.name} »`,
    () => [],
  );
  return out;
}
