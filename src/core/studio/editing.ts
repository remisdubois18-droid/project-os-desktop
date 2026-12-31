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
  type PhaseDef,
  STARTER_MODULE_ID,
  type TransitionDef,
  type ViewDef,
  type WorkflowDef,
} from '../contracts/method';
import { COMPUTABLE_TYPES } from '../domain/expressions';
import { GUARD_FORBIDDEN_KEYS } from '../domain/input-guard';
import { DRAFT_RESERVED_FIELD_KEYS } from '../domain/method-validation';
import { formatsFor } from '../domain/number-format';
import { slugify, stripAccents } from '../domain/text';
import { isModuleColumn } from '../domain/view-columns';
import { rollupColumn, withoutLostRollups } from '../domain/rollups';
import { withoutLostStart } from '../domain/view-start';
import { methodElementIds, newMethodElementId } from './ids';
import { suggestPlural } from './plural';
import { MODULE_DASHBOARD_CARDS, moduleCardsFor } from '../domain/dashboard';
import { isLinkField } from '../domain/link-fields';
import { pushTo } from '../domain/grouping';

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

const LABEL_MAX = 120;

/** « Coût (copie) », puis « Coût (copie 2) » : jamais un nom déjà pris. */
export function copyLabel(label: string, taken: readonly string[]): string {
  const base = label.replace(/ \(copie(?: \d+)?\)$/, '');
  for (let n = 1; ; n += 1) {
    const mark = n === 1 ? ' (copie)' : ` (copie ${n})`;
    const next = `${base.slice(0, LABEL_MAX - mark.length).trimEnd()}${mark}`;
    if (!taken.includes(next)) return next;
  }
}

/** Change le type d'un champ en retirant les propriétés devenues incompatibles. */
export function changeFieldType(field: FieldDef, type: FieldType): FieldDef {
  const { options, refType, min, max, defaultValue, formula, format, unit, decimals, optionsFrom, ...rest } = field;
  const next: FieldDef = { ...rest, type };
  const keepsOptions = type === 'enum' || type === 'multienum';
  if (keepsOptions) next.options = options && options.length > 0 ? options : [{ key: 'option_1', label: 'Option 1' }];
  if (isLinkField({ type }) && refType) next.refType = refType;
  if (type === 'number') {
    if (min !== undefined) next.min = min;
    if (max !== undefined) next.max = max;
    if (unit !== undefined) next.unit = unit;
    if (decimals !== undefined) next.decimals = decimals;
  }
  if (format && formatsFor(type).includes(format)) next.format = format;
  if (keepsOptions && optionsFrom) next.optionsFrom = optionsFrom;
  if (defaultValue !== undefined && field.type === type) next.defaultValue = defaultValue;
  // Une formule n'est gardée que pour un type calculable (le contrôle de cohérence reste à la validation).
  if (formula && COMPUTABLE_TYPES.includes(type)) next.formula = formula;
  return next;
}

/** Nouveau champ à la fin de la liste, avec clé unique. */
export function newField(fields: readonly FieldDef[], label: string, type: FieldType): FieldDef {
  return changeFieldType({ key: uniqueFieldKey(label, fields), label: label.trim(), type }, type);
}

/** Liste de champs sans celui-là ; une liste dont les choix en dépendaient (D-595) propose de nouveau tous ses choix. */
export function withoutField(fields: readonly FieldDef[], fieldKey: string): FieldDef[] {
  return fields
    .filter((f) => f.key !== fieldKey)
    .map((f) => {
      if (f.optionsFrom !== fieldKey) return f;
      const { optionsFrom: _o, ...rest } = f;
      return { ...rest, ...(f.options ? { options: f.options.map(({ parents: _p, ...o }) => o) } : {}) };
    });
}

/** Transitions qui demandaient ou mettaient à jour le champ (D-596) : elles ne le citent plus, sauf s'il existe dans un autre type de ces statuts. */
function transitionsWithoutField(def: MethodDefinition, workflowKey: string | undefined, fieldKey: string): MethodDefinition['workflows'] {
  if (def.objectTypes.some((t) => t.workflow === workflowKey && t.fields.some((f) => f.key === fieldKey))) return def.workflows;
  return def.workflows.map((w) => {
    if (w.key !== workflowKey || !w.transitions) return w;
    return {
      ...w,
      transitions: w.transitions.map((t) => {
        const { ask, set, ...rest } = t;
        const asks = ask?.filter((a) => a.field !== fieldKey) ?? [];
        const sets = set?.filter((e) => e.field !== fieldKey) ?? [];
        return { ...rest, ...(asks.length ? { ask: asks } : {}), ...(sets.length ? { set: sets } : {}) };
      }),
    };
  });
}

/**
 * Retire un champ d'un type, avec ses rôles, ses mentions dans les sections du formulaire (une section vidée est
 * retirée) et les colonnes de vue qui ne désignent plus rien.
 */
export function removeTypeField(def: MethodDefinition, typeKey: string, fieldKey: string): MethodDefinition {
  const objectTypes = def.objectTypes.map((t) => {
    if (t.key !== typeKey) return t;
    const roles = t.roles ? Object.fromEntries(Object.entries(t.roles).filter(([, v]) => v !== fieldKey)) : undefined;
    const next: ObjectTypeDef = { ...t, fields: withoutField(t.fields, fieldKey) };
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
    if (!v.typeKeys.includes(typeKey)) return v;
    const kept = withoutLostStart({ ...def, objectTypes }, v);
    if (!v.columns) return kept;
    const stillKnown = (c: string) =>
      ['ref', 'title', 'state', 'phase'].includes(c) ||
      isModuleColumn(c) ||
      objectTypes.some((t) => v.typeKeys.includes(t.key) && t.fields.some((f) => f.key === c));
    return { ...kept, columns: v.columns.filter(stillKnown) };
  });
  const workflows = transitionsWithoutField({ ...def, objectTypes }, def.objectTypes.find((t) => t.key === typeKey)?.workflow, fieldKey);
  return withoutLostRollups(def, { ...def, objectTypes, workflows, views });
}

/** Retire un type d'objet et ses mentions dans les vues (une vue vidée de ses types est retirée). */
export function removeObjectType(def: MethodDefinition, typeKey: string): MethodDefinition {
  const views = def.views
    .map((v) => (v.typeKeys.includes(typeKey) ? withoutLostStart(def, { ...v, typeKeys: v.typeKeys.filter((k) => k !== typeKey) }) : v))
    .filter((v) => v.typeKeys.length > 0);
  return withoutUnavailableCards(withoutLostRollups(def, { ...def, objectTypes: def.objectTypes.filter((t) => t.key !== typeKey), views }));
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

/** Nouveau type d'objet (sans champ), avec clé et préfixe uniques ; le pluriel est proposé (`suggestPlural`), modifiable ensuite. */
export function newObjectType(def: MethodDefinition, label: string, workflowKey?: string): ObjectTypeDef {
  const t: ObjectTypeDef = {
    key: uniqueKey(label, def.objectTypes.map((x) => x.key)),
    label: label.trim(),
    pluralLabel: suggestPlural(label) || label.trim(),
    refPrefix: uniqueRefPrefix(label, def.objectTypes.map((x) => x.refPrefix)),
    traits: [],
    fields: [],
  };
  if (workflowKey) t.workflow = workflowKey;
  return t;
}

/**
 * Vues d'un type ajouté à la main (D-753) : sa liste, et un Kanban pour le premier type à statuts d'une méthode sans vue.
 * Sans vue, ses éléments ne se trouveraient nulle part dans le menu d'un projet. Elles se changent ou se retirent dans « Vues ».
 */
export function viewsOfNewType(def: MethodDefinition, type: ObjectTypeDef): ViewDef[] {
  const keys = def.views.map((v) => v.key);
  const list: ViewDef = { key: uniqueKey(type.pluralLabel, keys), label: type.pluralLabel, kind: 'list', typeKeys: [type.key], columns: ['ref', 'title', ...(type.workflow ? ['state'] : [])] };
  if (!type.workflow || def.views.length > 0) return [list];
  return [list, { key: uniqueKey('Kanban', [list.key]), label: 'Kanban', kind: 'kanban', typeKeys: [type.key] }];
}

/**
 * Copie d'un type d'élément (D-914), juste après lui : mêmes champs, mêmes statuts, même fiche, et sa propre liste. Ses usages ne sont pas
 * repris : un réglage de module (risques, budget…) désigne le type d'origine, et deux types ne se partagent pas ce rôle.
 */
export function duplicateType(def: MethodDefinition, typeKey: string): { def: MethodDefinition; index: number } | null {
  const at = def.objectTypes.findIndex((t) => t.key === typeKey);
  const source = def.objectTypes[at];
  if (!source) return null;
  const label = copyLabel(source.label, def.objectTypes.map((t) => t.label));
  const fresh = newObjectType(def, label, source.workflow);
  const type: ObjectTypeDef = { ...structuredClone(source), key: fresh.key, refPrefix: fresh.refPrefix, label, pluralLabel: copyLabel(source.pluralLabel, def.objectTypes.map((t) => t.pluralLabel)), traits: [] };
  // Un total qui passe par une référence suit un champ qui désigne le type d'origine : il ne compterait rien pour la copie.
  const lost = (source.rollups ?? []).filter((r) => typeof r.via === 'object').map((r) => rollupColumn(r.key));
  if (lost.length > 0) {
    const kept = source.rollups!.filter((r) => typeof r.via !== 'object');
    if (kept.length > 0) type.rollups = structuredClone(kept);
    else delete type.rollups;
  }
  const objectTypes = [...def.objectTypes.slice(0, at + 1), type, ...def.objectTypes.slice(at + 1)];
  // Un changement de statut limité à certains types vaut aussi pour la copie, sinon elle n'aurait pas les mêmes passages.
  const workflows = def.workflows.map((w) => (w.key !== source.workflow || !w.transitions ? w : { ...w, transitions: w.transitions.map((t) => (t.typeKeys?.includes(typeKey) ? { ...t, typeKeys: [...t.typeKeys, type.key] } : t)) }));
  const shown = def.views.find((v) => v.kind === 'list' && v.typeKeys.length === 1 && v.typeKeys[0] === typeKey);
  const key = uniqueKey(type.pluralLabel, def.views.map((v) => v.key));
  const next = { ...def, workflows, objectTypes };
  const view = shown ? withoutLostStart(next, { ...structuredClone(shown), key, label: type.pluralLabel, typeKeys: [type.key], ...(shown.columns && { columns: shown.columns.filter((c) => !lost.includes(c)) }) }) : viewsOfNewType(def, type)[0]!;
  return { def: { ...next, views: [...def.views, view] }, index: at + 1 };
}

/** Copie d'une vue (D-914), juste après elle. */
export function duplicateView(def: MethodDefinition, index: number): MethodDefinition {
  const source = def.views[index];
  if (!source) return def;
  const label = copyLabel(source.label, def.views.map((v) => v.label));
  const copy: ViewDef = { ...structuredClone(source), key: uniqueKey(label, def.views.map((v) => v.key)), label };
  return { ...def, views: [...def.views.slice(0, index + 1), copy, ...def.views.slice(index + 1)] };
}

/* ------------------------------------------------------------------ Étapes (SM-09, §16 ; une étape est une `phase`) */

const STEP_LABEL_MAX = 120;

/**
 * Clé d'étape neuve (ARB-I-12) : jamais celle d'une étape de la méthode ni d'aucune version antérieure
 * (`usedKeys` : clés d'étape de toutes les autres versions de la méthode, même retirées depuis). Un projet qui suit une
 * version publiée garde sa clé : la reprendre pour une autre étape changerait son sens.
 */
export function uniqueStepKey(label: string, phases: readonly PhaseDef[], usedKeys: readonly string[] = []): string {
  return uniqueKey(label, phases.map((p) => p.key), usedKeys);
}

/** Ajoute une étape à la fin (libellé vide : rien). */
export function addStep(def: MethodDefinition, label: string, usedKeys: readonly string[] = []): MethodDefinition {
  const clean = label.trim().slice(0, STEP_LABEL_MAX);
  if (!clean) return def;
  return { ...def, phases: [...def.phases, { key: uniqueStepKey(clean, def.phases, usedKeys), label: clean }] };
}

/** Renomme une étape ; sa clé ne change jamais. */
export function renameStep(def: MethodDefinition, key: string, label: string): MethodDefinition {
  return { ...def, phases: def.phases.map((p) => (p.key === key ? { ...p, label: label.slice(0, STEP_LABEL_MAX) } : p)) };
}

/** Nom d'étape comparé sans casse ni espaces de début et de fin ; vide : jamais un doublon (le nom vide est bloqué ailleurs). */
const stepLabelKey = (label: string): string => label.trim().toLocaleLowerCase('fr-FR');

/**
 * Étapes qui portent le même nom qu'une autre (STU-07) : nom comparé (sans casse ni espaces autour) → rangs des étapes qui le
 * portent, dans l'ordre de la méthode. Seuls les noms portés par au moins deux étapes figurent ; un nom vide n'en fait jamais partie.
 */
export function duplicateStepLabels(def: MethodDefinition): Map<string, number[]> {
  const by = new Map<string, number[]>();
  def.phases.forEach((p, i) => {
    const k = stepLabelKey(p.label ?? '');
    if (k) pushTo(by, k, i);
  });
  for (const [k, idx] of by) if (idx.length < 2) by.delete(k);
  return by;
}

/** Phrase dite sous le champ « Nom de l'étape » quand une autre étape porte déjà ce nom. */
export function duplicateStepLabelMessage(label: string): string {
  return `Une autre étape s’appelle déjà « ${label.trim()} » : donnez-lui un nom différent pour les distinguer.`;
}

/** Déplace une étape d'un cran (`-1` : plus tôt, `1` : plus tard), borné aux extrémités. */
export function moveStep(def: MethodDefinition, key: string, delta: number): MethodDefinition {
  const index = def.phases.findIndex((p) => p.key === key);
  return index < 0 ? def : { ...def, phases: move(def.phases, index, delta) };
}

/** Déplace une étape vers une position donnée (glisser natif). */
export function moveStepTo(def: MethodDefinition, key: string, toIndex: number): MethodDefinition {
  const index = def.phases.findIndex((p) => p.key === key);
  if (index < 0) return def;
  return { ...def, phases: move(def.phases, index, Math.max(0, Math.min(def.phases.length - 1, toIndex)) - index) };
}

/** Duplique une étape juste après elle : même contenu (copié), libellé « … (copie) », clé dérivée de la sienne et jamais employée. */
export function duplicateStep(def: MethodDefinition, key: string, usedKeys: readonly string[] = []): MethodDefinition {
  const index = def.phases.findIndex((p) => p.key === key);
  const source = def.phases[index];
  if (!source) return def;
  const label = `${source.label} (copie)`.slice(0, STEP_LABEL_MAX);
  const copy: PhaseDef = { ...structuredClone(source), key: uniqueStepKey(source.key, def.phases, usedKeys), label };
  renewElementIds(copy, methodElementIds(def));
  return { ...def, phases: [...def.phases.slice(0, index + 1), copy, ...def.phases.slice(index + 1)] };
}

/**
 * Identifiants des points et du jalon de sortie d'une étape copiée : neufs (uniques dans toute la méthode, ADR-0019) ; un identifiant
 * absent le reste. Modifie la copie sur place.
 */
function renewElementIds(phase: PhaseDef, taken: readonly string[]): void {
  const used = new Set(taken);
  const renew = (node: { id?: string; checks?: { id?: string }[] } | undefined): void => {
    if (!node) return;
    if (node.id !== undefined) {
      node.id = newMethodElementId('point', used);
      used.add(node.id);
    }
    for (const c of node.checks ?? []) {
      if (c.id === undefined) continue;
      c.id = newMethodElementId('check', used);
      used.add(c.id);
    }
  };
  const p = phase as PhaseDef & { exit?: { id?: string; checks?: { id?: string }[] }; points?: { id?: string; checks?: { id?: string }[] }[] };
  renew(p.exit);
  for (const point of p.points ?? []) renew(point);
}

/** Étape retirée, avec sa place : de quoi la remettre (« Annuler le retrait »). */
export interface RemovedStep {
  step: PhaseDef;
  index: number;
  /** Documents et réunions attendus de l'étape, passés à l'étape voisine (`heir`) ; `point` : le point de validation qui les demandait. */
  attached?: { heir: string | null; items: { id: string; point?: string | undefined }[] };
}

type Expected = { id: string; phase: string | null; point?: string | undefined };
function mapExpected(def: MethodDefinition, change: <T extends Expected>(x: T) => T): MethodDefinition {
  return { ...def, ...(def.deliverables ? { deliverables: def.deliverables.map(change) } : {}), ...(def.expectedMeetings ? { expectedMeetings: def.expectedMeetings.map(change) } : {}) };
}

/** Étape qui reçoit les documents et réunions attendus d'une étape retirée : la suivante, sinon la précédente ; `null` : la fin du projet. */
export function stepHeir(def: MethodDefinition, key: string): PhaseDef | null {
  const i = def.phases.findIndex((p) => p.key === key);
  return i < 0 ? null : (def.phases[i + 1] ?? def.phases[i - 1] ?? null);
}

/**
 * Retire une étape ; `removed` est `null` si la clé est inconnue. Ses documents et réunions attendus passent à l'étape voisine : restés sur une
 * étape disparue, ils empêcheraient de publier sans se voir nulle part. Rien d'autre n'est modifié.
 */
export function removeStep(def: MethodDefinition, key: string): { def: MethodDefinition; removed: RemovedStep | null } {
  const index = def.phases.findIndex((p) => p.key === key);
  const step = def.phases[index];
  if (!step) return { def, removed: null };
  const heir = stepHeir(def, key)?.key ?? null;
  const items = [...(def.deliverables ?? []), ...(def.expectedMeetings ?? [])].filter((x) => x.phase === key).map((x) => ({ id: x.id, ...(x.point ? { point: x.point } : {}) }));
  const next = { ...def, phases: def.phases.filter((_, i) => i !== index) };
  const removed: RemovedStep = { step: structuredClone(step), index, ...(items.length > 0 ? { attached: { heir, items } } : {}) };
  if (items.length === 0) return { def: next, removed };
  return {
    def: mapExpected(next, (x) => {
      if (x.phase !== key) return x;
      const { point: _point, ...rest } = x;
      return { ...rest, phase: heir } as typeof x;
    }),
    removed,
  };
}

/**
 * Remet une étape retirée à sa place (bornée à la longueur actuelle). Si sa clé a été reprise entre-temps (onglet « Phases »,
 * étape neuve), elle revient sous une clé neuve : son contenu n'est jamais perdu, et `renamed` le dit à l'appelant, qui ne
 * doit annoncer que ce qui s'est passé. Garde les modifications faites depuis.
 */
export function restoreStepKeyed(def: MethodDefinition, removed: RemovedStep | null, usedKeys: readonly string[] = []): { def: MethodDefinition; key: string | null; renamed: boolean } {
  if (!removed) return { def, key: null, renamed: false };
  const taken = def.phases.some((p) => p.key === removed.step.key);
  const step: PhaseDef = taken ? { ...structuredClone(removed.step), key: uniqueStepKey(removed.step.label || removed.step.key, def.phases, usedKeys) } : structuredClone(removed.step);
  const at = Math.min(removed.index, def.phases.length);
  const back = { ...def, phases: [...def.phases.slice(0, at), step, ...def.phases.slice(at)] };
  const moved = removed.attached;
  if (!moved) return { def: back, key: step.key, renamed: taken };
  // Un document déplacé ou rattaché depuis par la personne reste où il est.
  const restored = mapExpected(back, (x) => {
    const was = moved.items.find((i) => i.id === x.id);
    return was && x.phase === moved.heir && x.point === undefined ? { ...x, phase: step.key, ...(was.point ? { point: was.point } : {}) } : x;
  });
  return { def: restored, key: step.key, renamed: taken };
}

export function restoreStep(def: MethodDefinition, removed: RemovedStep | null, usedKeys: readonly string[] = []): MethodDefinition {
  return restoreStepKeyed(def, removed, usedKeys).def;
}

/** Clés d'étape encore citées dans la définition (éléments de départ, autres blocs de modules), même si aucune étape ne les porte. */
export function citedStepKeys(def: MethodDefinition): string[] {
  const found = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== 'object') return;
    for (const [name, value] of Object.entries(node)) {
      if ((name === 'phase' || name === 'phaseKey') && typeof value === 'string') found.add(value);
      else if (name === 'phases' && Array.isArray(value)) value.forEach((v) => typeof v === 'string' && found.add(v));
      else walk(value);
    }
  };
  walk(def.modules ?? {});
  return [...found];
}

/** Clés des méthodes dont celle-ci est une copie, de proche en proche (filiation `derivedFromKey`), sans elle-même ; garde contre les cycles. */
export function relatedMethodKeys(methodKey: string, summaries: readonly { key: string; derivedFromKey?: string | undefined }[]): string[] {
  const parent = new Map<string, string>();
  for (const m of summaries) if (m.derivedFromKey && m.derivedFromKey !== m.key) parent.set(m.key, m.derivedFromKey);
  const out: string[] = [];
  const seen = new Set<string>([methodKey]);
  for (let k = parent.get(methodKey); k !== undefined && !seen.has(k); k = parent.get(k)) {
    seen.add(k);
    out.push(k);
  }
  return out;
}

/**
 * Clés d'étape de toutes les autres versions de la méthode et de toutes les versions de ses ancêtres (ARB-I-12 : un projet de
 * l'origine peut migrer vers la copie). Les lectures sont injectées ; un échec de lecture remonte à l'appelant.
 */
export async function collectOtherStepKeys(
  methodKey: string,
  version: string,
  listAll: () => Promise<readonly { key: string; version: string; derivedFromKey?: string | undefined }[]>,
  getRecord: (key: string, version: string) => Promise<{ definition: { phases: readonly { key: string }[] } }>,
): Promise<string[]> {
  const all = await listAll();
  const family = new Set([methodKey, ...relatedMethodKeys(methodKey, all)]);
  const records = await Promise.all(all.filter((m) => family.has(m.key) && !(m.key === methodKey && m.version === version)).map((m) => getRecord(m.key, m.version)));
  return [...new Set(records.flatMap((r) => r.definition.phases.map((p) => p.key)))];
}

/** Ce qui cite une étape (liste de la confirmation de retrait, E07). */
/** Nom d'un type d'éléments attendu que la méthode ne déclare plus : jamais sa clé. */
export const UNKNOWN_TYPE_LABEL = 'Type d’éléments inconnu';

export interface StepCitations {
  /** Libellés des points de validation de l'étape (aujourd'hui : son jalon de sortie). */
  exitPoints: string[];
  /** Types d'éléments attendus dans l'étape. */
  expectedTypes: { key: string; label: string }[];
  /** Titres des éléments de départ rattachés à l'étape. */
  starterItems: string[];
  /** Mentions de la clé dans les autres blocs de modules (`phase`, `phaseKey`, `phases`). */
  moduleRefs: number;
  /** Libellés des documents attendus rattachés à l'étape (format 2) ; absent quand il n'y en a aucun. */
  documents?: string[];
  /** Libellés des réunions attendues rattachées à l'étape (format 2) ; absent quand il n'y en a aucune. */
  meetings?: string[];
}

function countKeyRefs(node: unknown, key: string): number {
  if (Array.isArray(node)) return node.reduce<number>((n, x) => n + countKeyRefs(x, key), 0);
  if (node === null || typeof node !== 'object') return 0;
  let n = 0;
  for (const [name, value] of Object.entries(node)) {
    if ((name === 'phase' || name === 'phaseKey') && value === key) n += 1;
    else if (name === 'phases' && Array.isArray(value) && value.includes(key)) n += 1;
    else n += countKeyRefs(value, key);
  }
  return n;
}

export function stepCitations(def: MethodDefinition, key: string): StepCitations {
  const step = def.phases.find((p) => p.key === key);
  const starter = def.modules?.[STARTER_MODULE_ID];
  const items = starter && typeof starter === 'object' && Array.isArray((starter as { items?: unknown }).items) ? ((starter as { items: unknown[] }).items) : [];
  const others = Object.fromEntries(Object.entries(def.modules ?? {}).filter(([id]) => id !== STARTER_MODULE_ID));
  const documents = (def.deliverables ?? []).filter((d) => d.phase === key).map((d) => d.label);
  const meetings = (def.expectedMeetings ?? []).filter((m) => m.phase === key).map((m) => m.label);
  return {
    exitPoints: step?.exit ? [step.exit.label ?? 'Passage à l’étape suivante'] : [],
    expectedTypes: (step?.deliverableTypes ?? []).map((k) => ({ key: k, label: def.objectTypes.find((t) => t.key === k)?.label ?? UNKNOWN_TYPE_LABEL })),
    starterItems: items.flatMap((i) => (i && typeof i === 'object' && (i as { phase?: unknown }).phase === key && typeof (i as { title?: unknown }).title === 'string' ? [(i as { title: string }).title] : [])),
    moduleRefs: countKeyRefs(others, key),
    ...(documents.length > 0 ? { documents } : {}),
    ...(meetings.length > 0 ? { meetings } : {}),
  };
}
