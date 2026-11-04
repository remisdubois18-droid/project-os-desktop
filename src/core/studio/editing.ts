/**
 * Aides d'édition d'une définition de méthode (Studio, UC-07 à UC-10) : fonctions pures qui
 * retournent une nouvelle définition sans modifier l'entrée. Elles gardent les références
 * internes cohérentes quand c'est sans ambiguïté (rôles, colonnes, transitions) ; les autres
 * incohérences sont laissées à la validation, qui les explique.
 */
import {
  KEY_PATTERN,
  REF_PREFIX_PATTERN,
  RESERVED_FIELD_KEYS,
  type FieldDef,
  type FieldType,
  type MethodDefinition,
  type ObjectTypeDef,
  type TransitionDef,
  type WorkflowDef,
} from '../contracts/method';
import { COMPUTABLE_TYPES } from '../domain/expressions';
import { GUARD_FORBIDDEN_KEYS } from '../domain/input-guard';
import { DRAFT_RESERVED_FIELD_KEYS } from '../domain/method-validation';
import { slugify, stripAccents } from '../domain/text';
import { isModuleColumn } from '../domain/view-columns';
import { MODULE_DASHBOARD_CARDS, moduleCardsFor } from '../domain/dashboard';

/**
 * Clé technique unique dérivée d'un libellé (`Charge (j)` → `charge_j`). Jamais une clé que la garde d'entrée refuse
 * (`constructor`, `prototype`, SM-04, ARB-R-20) : « Prototype » donne `prototype_2`.
 */
export function uniqueKey(label: string, existing: readonly string[], reserved: readonly string[] = []): string {
  let base = slugify(label, 40);
  if (!KEY_PATTERN.test(base)) base = `k_${base}`.replace(/[^a-z0-9_]/g, '_');
  const taken = new Set([...existing, ...reserved, ...GUARD_FORBIDDEN_KEYS]);
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
  return key;
}

/** Clé de champ unique, hors clés réservées par le noyau et hors clés refusées à l'écriture d'un brouillon (SM-04, ARB-R-20). */
export function uniqueFieldKey(label: string, fields: readonly FieldDef[]): string {
  return uniqueKey(label, fields.map((f) => f.key), [...RESERVED_FIELD_KEYS, ...DRAFT_RESERVED_FIELD_KEYS]);
}

/** Préfixe de référence unique (`Risque` → `R`, puis `RI`, `RIS`…, sinon `R2`…). */
export function uniqueRefPrefix(label: string, existing: readonly string[]): string {
  const letters = stripAccents(label)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const base = /^[A-Z]/.test(letters) ? letters : `X${letters}`;
  const taken = new Set(existing);
  for (let n = 1; n <= Math.min(6, base.length); n++) {
    const candidate = base.slice(0, n);
    if (REF_PREFIX_PATTERN.test(candidate) && !taken.has(candidate)) return candidate;
  }
  for (let i = 2; i < 100_000; i++) {
    const candidate = `${base.slice(0, 1)}${i}`.slice(0, 6);
    if (!taken.has(candidate)) return candidate;
  }
  return 'X';
}

/** Déplace un élément d'une liste (réordonnancement au clavier). */
export function move<T>(list: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(index, 1);
  out.splice(target, 0, item as T);
  return out;
}

/** Change le type d'un champ en retirant les propriétés devenues incompatibles. */
export function changeFieldType(field: FieldDef, type: FieldType): FieldDef {
  const { options, refType, min, max, defaultValue, formula, ...rest } = field;
  const next: FieldDef = { ...rest, type };
  const keepsOptions = type === 'enum' || type === 'multienum';
  if (keepsOptions) next.options = options && options.length > 0 ? options : [{ key: 'option_1', label: 'Option 1' }];
  if (type === 'reference' && refType) next.refType = refType;
  if (type === 'number') {
    if (min !== undefined) next.min = min;
    if (max !== undefined) next.max = max;
  }
  if (defaultValue !== undefined && field.type === type) next.defaultValue = defaultValue;
  // Une formule n'est gardée que pour un type calculable (le contrôle de cohérence reste à la validation).
  if (formula && COMPUTABLE_TYPES.includes(type)) next.formula = formula;
  return next;
}

/** Nouveau champ à la fin de la liste, avec clé unique. */
export function newField(fields: readonly FieldDef[], label: string, type: FieldType): FieldDef {
  return changeFieldType({ key: uniqueFieldKey(label, fields), label: label.trim(), type }, type);
}

/**
 * Retire un champ d'un type, avec ses rôles, ses mentions dans les sections du formulaire (une section vidée est
 * retirée) et les colonnes de vue qui ne désignent plus rien.
 */
export function removeTypeField(def: MethodDefinition, typeKey: string, fieldKey: string): MethodDefinition {
  const objectTypes = def.objectTypes.map((t) => {
    if (t.key !== typeKey) return t;
    const roles = t.roles ? Object.fromEntries(Object.entries(t.roles).filter(([, v]) => v !== fieldKey)) : undefined;
    const next: ObjectTypeDef = { ...t, fields: t.fields.filter((f) => f.key !== fieldKey) };
    if (roles && Object.keys(roles).length > 0) next.roles = roles;
    else delete next.roles;
    if (t.form) {
      const sections = t.form.sections.map((x) => ({ ...x, fields: x.fields.filter((k) => k !== fieldKey) })).filter((x) => x.fields.length > 0);
      if (sections.length > 0) next.form = { sections };
      else delete next.form;
    }
    return next;
  });
  const views = def.views.map((v) => {
    if (!v.columns || !v.typeKeys.includes(typeKey)) return v;
    const stillKnown = (c: string) =>
      ['ref', 'title', 'state', 'phase'].includes(c) ||
      isModuleColumn(c) ||
      objectTypes.some((t) => v.typeKeys.includes(t.key) && t.fields.some((f) => f.key === c));
    return { ...v, columns: v.columns.filter(stillKnown) };
  });
  return { ...def, objectTypes, views };
}

/** Retire un type d'objet et ses mentions dans les vues (une vue vidée de ses types est retirée). */
export function removeObjectType(def: MethodDefinition, typeKey: string): MethodDefinition {
  const views = def.views.map((v) => ({ ...v, typeKeys: v.typeKeys.filter((k) => k !== typeKey) })).filter((v) => v.typeKeys.length > 0);
  return withoutUnavailableCards({ ...def, objectTypes: def.objectTypes.filter((t) => t.key !== typeKey), views });
}

/**
 * Encarts de tableau de bord devenus impossibles, retirés avec ce qui les portait : liste d'une vue disparue (revue
 * NOUVEAU-C-12), encart d'un module dont plus aucun type ne porte l'usage (NOUVEAU-D-13). Un tableau de bord composé
 * qui n'aurait plus d'encart revient au tableau de bord par défaut.
 */
export function withoutUnavailableCards(def: MethodDefinition): MethodDefinition {
  if (!def.dashboard) return def;
  const keys = new Set(def.views.map((v) => v.key));
  const modules = new Set(moduleCardsFor(def).map((c) => c.key));
  const cards = def.dashboard.cards.filter((c) => (c.kind === 'view' ? keys.has(c.view) : c.kind === 'module' ? modules.has(c.key) || !MODULE_DASHBOARD_CARDS.some((m) => m.key === c.key) : true));
  if (cards.length === def.dashboard.cards.length) return def;
  if (cards.length > 0) return { ...def, dashboard: { cards } };
  const { dashboard: _removed, ...rest } = def;
  return rest;
}

/** Retire un workflow ; les types qui l'utilisaient n'ont plus de workflow. */
export function removeWorkflow(def: MethodDefinition, workflowKey: string): MethodDefinition {
  return {
    ...def,
    workflows: def.workflows.filter((w) => w.key !== workflowKey),
    objectTypes: def.objectTypes.map((t) => {
      if (t.workflow !== workflowKey) return t;
      const { workflow: _removed, ...rest } = t;
      return rest;
    }),
  };
}

/**
 * Passe un workflow libre en transitions déclarées sans changer son comportement :
 * une transition « depuis tout état » vers chaque état.
 */
export function declareAllTransitions(workflow: WorkflowDef): WorkflowDef {
  return { ...workflow, transitions: workflow.states.map((s): TransitionDef => ({ from: '*', to: s.key })) };
}

/** Repasse un workflow en mode libre (toutes les transitions entre états distincts). */
export function makeFree(workflow: WorkflowDef): WorkflowDef {
  const { transitions: _removed, ...rest } = workflow;
  return rest;
}

/** Retire un état, les transitions qui y mènent et sa mention comme état de départ. */
export function removeState(workflow: WorkflowDef, stateKey: string): WorkflowDef {
  const states = workflow.states.filter((s) => s.key !== stateKey);
  const next: WorkflowDef = {
    ...workflow,
    states,
    initial: workflow.initial === stateKey ? states[0]?.key ?? workflow.initial : workflow.initial,
  };
  if (workflow.transitions) {
    next.transitions = workflow.transitions
      .filter((t) => t.to !== stateKey)
      .map((t) => (t.from === '*' ? t : { ...t, from: t.from.filter((f) => f !== stateKey) }))
      .filter((t) => t.from === '*' || t.from.length > 0);
  }
  return next;
}

/** Nouveau workflow générique à trois états (libellés neutres, modifiables). */
export function newWorkflow(existing: readonly WorkflowDef[], label: string): WorkflowDef {
  return {
    key: uniqueKey(label, existing.map((w) => w.key)),
    label: label.trim(),
    initial: 'a_faire',
    states: [
      { key: 'a_faire', label: 'À faire', category: 'todo' },
      { key: 'en_cours', label: 'En cours', category: 'active' },
      { key: 'termine', label: 'Terminé', category: 'done' },
    ],
  };
}

/** Nouveau type d'objet (sans champ), avec clé et préfixe uniques. */
export function newObjectType(def: MethodDefinition, label: string, workflowKey?: string): ObjectTypeDef {
  const t: ObjectTypeDef = {
    key: uniqueKey(label, def.objectTypes.map((x) => x.key)),
    label: label.trim(),
    pluralLabel: label.trim(),
    refPrefix: uniqueRefPrefix(label, def.objectTypes.map((x) => x.refPrefix)),
    traits: [],
    fields: [],
  };
  if (workflowKey) t.workflow = workflowKey;
  return t;
}
