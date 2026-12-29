/**
 * Édition des jalons dans le Studio (UC-09, REV-ST-3 a) : livrables attendus d'une phase, prérequis d'un jalon de sortie
 * ou de clôture, dérogation permise. Fonctions pures sur le format de méthode existant (`PhaseCheck`, `MilestoneDef`) :
 * aucune règle propre à une organisation, aucune valeur imposée — les valeurs proposées à la création d'un prérequis sont
 * des points de départ que la personne modifie.
 *
 * Les conditions d'un prérequis peuvent porter sur le pseudo-champ `category` (catégorie de l'état de l'élément,
 * `core/domain/phases.ts`) : il est présenté ici comme un champ « liste » synthétique pour réutiliser le constructeur de
 * conditions et l'analyse des conditions impossibles du Studio, sans les modifier.
 */
import type { Condition, FieldDef, MethodDefinition, MilestoneApproval, MilestoneDef, PhaseCheck, PhaseDef, StateCategory, WorkflowStateDef } from '../contracts/method';
import { STATE_CATEGORIES } from '../contracts/method';
import type { MethodRuleCondition, PointLevel } from '../contracts/method-v2';
import { CATEGORY_LABELS } from '../domain/conditions';
import { conditionReads } from '../domain/obligations';
import { describeCondition, type DescribeContext } from './condition-builder';
import { impossibleReasons } from './condition-analysis';
import { METHOD_WRITE_LIMITS } from '../domain/method-validation';
import { methodElementIds, newMethodElementId } from './ids';
import { pointDetachments, pointRemovalRefusal, possibleContradictions } from './rule-editing';
import { foldText, plural } from '../domain/text';

export type CheckKind = PhaseCheck['kind'];

export const CHECK_KIND_LABELS: Record<CheckKind, string> = {
  all_items: 'Tous les éléments d’un type remplissent une condition',
  min_items: 'Un nombre minimal d’éléments d’un type',
  project: 'La fiche du projet remplit une condition',
};

const capitalize = (s: string) => (s.length ? s[0]!.toUpperCase() + s.slice(1) : s);

/** Champ synthétique « Catégorie d'état » (pseudo-champ `category`), options limitées si `categories` est donné. */
export function categoryField(categories: readonly StateCategory[] = STATE_CATEGORIES): FieldDef {
  return {
    key: 'category',
    label: 'Catégorie de statut',
    type: 'enum',
    options: categories.map((c) => ({ key: c, label: capitalize(CATEGORY_LABELS[c] ?? c) })),
  };
}

/** Catégories d'état réellement présentes dans le workflow d'un type (aucune si le type n'a pas de workflow). */
export function typeCategories(def: MethodDefinition, typeKey: string): StateCategory[] {
  const type = def.objectTypes.find((t) => t.key === typeKey);
  const workflow = type?.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
  return STATE_CATEGORIES.filter((c) => workflow?.states.some((s) => s.category === c));
}

/** Un type cité porte-t-il un vrai champ nommé `category` ? Il prime alors sur la catégorie d'état quand il est renseigné. */
export function hasRealCategoryField(def: MethodDefinition, typeKeys: string[]): boolean {
  return typeKeys.some((k) => def.objectTypes.find((t) => t.key === k)?.fields.some((f) => f.key === 'category'));
}

/**
 * Champs proposés dans les conditions d'un prérequis : catégorie d'état puis champs des types cités (union, sans doublon).
 * Si un type cité a un vrai champ `category`, c'est lui qui est proposé (l'exécution lit ce champ quand il est renseigné,
 * la catégorie d'état sinon : `core/domain/conditions.ts`) ; l'écran signale l'ambiguïté.
 */
export function checkFields(def: MethodDefinition, check: PhaseCheck): FieldDef[] {
  if (check.kind === 'project') return def.projectFields;
  const out: FieldDef[] = hasRealCategoryField(def, check.typeKeys) ? [] : [categoryField()];
  for (const key of check.typeKeys) {
    for (const f of def.objectTypes.find((t) => t.key === key)?.fields ?? []) if (!out.some((o) => o.key === f.key)) out.push(f);
  }
  return out;
}

/** États des workflows des types cités (union), pour les conditions sur le statut. */
export function checkStates(def: MethodDefinition, check: PhaseCheck): WorkflowStateDef[] {
  if (check.kind === 'project') return [];
  const out: WorkflowStateDef[] = [];
  for (const key of check.typeKeys) {
    const type = def.objectTypes.find((t) => t.key === key);
    const workflow = type?.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
    for (const s of workflow?.states ?? []) if (!out.some((o) => o.key === s.key)) out.push(s);
  }
  return out;
}

/** Condition unique d'un prérequis ↔ liste éditable (« toutes requises ») du constructeur de conditions. */
export function conditionToList(c: Condition | undefined): Condition[] | undefined {
  if (!c) return undefined;
  if (c.op === 'all' && !c.message) return [...c.conditions];
  return [c];
}

export function listToCondition(list: Condition[] | undefined): Condition | undefined {
  if (!list || list.length === 0) return undefined;
  if (list.length === 1) return list[0];
  return { op: 'all', conditions: list };
}

const CLOSED: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const DONE: Condition = { op: 'eq', field: 'category', value: 'done' };

/**
 * Type proposé par défaut dans un nouveau prérequis : un élément attendu de la phase, sinon un livrable, sinon le premier
 * type ; à chaque étape, un type qui a un état « terminé » est préféré (sinon le prérequis par défaut serait impossible).
 */
function defaultTypeKey(def: MethodDefinition, phase: PhaseDef | null): string | undefined {
  const known = (k: string) => def.objectTypes.some((t) => t.key === k);
  const finishable = (k: string) => typeCategories(def, k).includes('done');
  const steps = [
    (phase?.deliverableTypes ?? []).filter(known),
    def.objectTypes.filter((t) => t.traits.includes('deliverable')).map((t) => t.key),
    def.objectTypes.map((t) => t.key),
  ];
  for (const keys of steps) {
    const k = keys.find(finishable);
    if (k) return k;
  }
  return steps.find((keys) => keys.length > 0)?.[0];
}

/**
 * Nouveau prérequis prêt à modifier. `phase` : phase dont le jalon de sortie est édité (null pour la clôture).
 * Retourne `null` si le prérequis demandé n'a pas de sens pour la méthode (aucun type d'élément).
 */
export function newCheck(kind: CheckKind, def: MethodDefinition, phase: PhaseDef | null): PhaseCheck | null {
  if (kind === 'project') {
    const field = def.projectFields[0];
    return {
      kind: 'project',
      condition: { op: 'filled', field: field?.key ?? 'title' },
      message: field ? `« ${field.label} » est renseigné.` : 'Le titre du projet est renseigné.',
    };
  }
  const typeKey = defaultTypeKey(def, phase);
  if (!typeKey) return null;
  const label = def.objectTypes.find((t) => t.key === typeKey)!.pluralLabel;
  const scope = phase ? 'phase' : 'project';
  const where = phase ? ' de l’étape' : ' du projet';
  if (kind === 'all_items') {
    return { kind, typeKeys: [typeKey], scope, condition: CLOSED, message: `Tous les éléments « ${label} »${where} sont terminés ou annulés.` };
  }
  return { kind, typeKeys: [typeKey], scope, min: 1, condition: DONE, message: `Au moins 1 élément « ${label} »${where} est terminé.` };
}

/**
 * Change la nature d'un prérequis en gardant ce qui reste valable (types, portée, message) ; la condition est reprise
 * quand elle a un sens pour la nouvelle nature (jamais entre éléments et fiche du projet, dont les champs diffèrent).
 */
export function changeCheckKind(check: PhaseCheck, kind: CheckKind, def: MethodDefinition, phase: PhaseDef | null): PhaseCheck | null {
  if (check.kind === kind) return check;
  const fresh = newCheck(kind, def, phase);
  if (!fresh) return null;
  // L'identifiant d'un prérequis (format 2) est celui du prérequis, quelle que soit sa nature : il se garde (SM-14, L2 de SM-13).
  const id = (check as { id?: string }).id;
  const keep = id === undefined ? {} : { id };
  if (kind === 'project' || check.kind === 'project' || fresh.kind === 'project') return { ...keep, ...fresh, message: check.message };
  const base = { typeKeys: check.typeKeys, scope: check.scope, message: check.message };
  if (kind === 'all_items') return { ...keep, kind, ...base, condition: check.condition ?? CLOSED };
  return { ...keep, kind: 'min_items', ...base, min: 1, ...(check.condition ? { condition: check.condition } : {}) };
}

/** Jalon vide (décision humaine, aucun prérequis) ; les propriétés absentes restent absentes. */
export function emptyMilestone(): MilestoneDef {
  return { checks: [] };
}

/** Remplace le jalon de sortie d'une phase (`undefined` : pas de jalon déclaré, simple décision humaine). */
export function withExit(phase: PhaseDef, exit: MilestoneDef | undefined): PhaseDef {
  const { exit: _e, ...rest } = phase;
  return exit ? { ...rest, exit } : rest;
}

/** Remplace le jalon de clôture de la méthode. */
export function withClosure(def: MethodDefinition, closure: MilestoneDef | undefined): MethodDefinition {
  const { closure: _c, ...rest } = def;
  return closure ? { ...rest, closure } : rest;
}

/** Livrables attendus d'une phase ; une liste vide retire la propriété. */
export function withDeliverableTypes(phase: PhaseDef, keys: string[]): PhaseDef {
  const { deliverableTypes: _d, ...rest } = phase;
  return keys.length ? { ...rest, deliverableTypes: keys } : rest;
}

/** Contexte de description lisible d'un prérequis. */
function describeContext(def: MethodDefinition, check: PhaseCheck): DescribeContext {
  return {
    fields: checkFields(def, check),
    stateLabels: Object.fromEntries(checkStates(def, check).map((s) => [s.key, s.label])),
  };
}

/** Description lisible d'un prérequis, pour la consultation d'une méthode. */
export function describeCheck(def: MethodDefinition, check: PhaseCheck, inPhase: boolean): string {
  const ctx = describeContext(def, check);
  if (check.kind === 'project') return `Fiche du projet : ${describeCondition(check.condition, ctx)}`;
  const types = check.typeKeys.map((k) => def.objectTypes.find((t) => t.key === k)?.pluralLabel ?? k).join(', ');
  const where = check.scope === 'phase' && inPhase ? 'de l’étape' : 'du projet';
  if (check.kind === 'all_items') return `Tous les éléments (${types}) ${where} : ${describeCondition(check.condition, ctx)}`;
  const cond = check.condition ? ` tels que ${describeCondition(check.condition, ctx)}` : '';
  return `Au moins ${plural(check.min, 'élément', 'éléments')} (${types}) ${where}${cond}`;
}

const catLabel = (c: string) => `« ${capitalize(CATEGORY_LABELS[c] ?? c)} »`;

/**
 * Impossibilités certaines portant sur la catégorie d'état, avec des libellés français (l'analyse générale citerait la clé
 * interne) : catégorie exigée absente du workflow, catégorie exigée d'un type sans workflow, « différent de X » quand tous
 * les états sont de catégorie X. Seules les conditions de premier niveau, ou réunies par « et », sont examinées.
 */
function categoryReasons(cond: Condition, cats: StateCategory[], typeLabel: string): string[] {
  const parts = cond.op === 'all' ? cond.conditions : [cond];
  const none = cats.length === 0 ? `le type « ${typeLabel} » n’a pas de statuts : son élément n’a jamais de catégorie de statut.` : '';
  const out: string[] = [];
  for (const c of parts) {
    if (!('field' in c) || c.field !== 'category') continue;
    if (c.op === 'filled' || (c.op === 'neq' && 'value' in c && c.value === null)) {
      if (none) out.push(`« Catégorie de statut renseignée » est impossible : ${none}`);
    } else if (c.op === 'eq' && 'value' in c && typeof c.value === 'string') {
      if (!cats.includes(c.value as StateCategory)) out.push(none ? `Catégorie de statut ${catLabel(c.value)} exigée, mais ${none}` : `Les statuts du type « ${typeLabel} » n’ont aucun statut de catégorie ${catLabel(c.value)}.`);
    } else if (c.op === 'in') {
      const ok = c.values.filter((v) => typeof v === 'string' && cats.includes(v as StateCategory));
      if (ok.length === 0) out.push(none ? `Catégories de statut ${c.values.map((v) => catLabel(String(v))).join(', ')} exigées, mais ${none}` : `Les statuts du type « ${typeLabel} » n’ont aucun statut de catégorie ${c.values.map((v) => catLabel(String(v))).join(' ou ')}.`);
    } else if (c.op === 'neq' && 'value' in c && typeof c.value === 'string' && cats.length > 0 && cats.every((x) => x === c.value)) {
      out.push(`Tous les statuts du type « ${typeLabel} » sont de catégorie ${catLabel(c.value)} : « différent de » est impossible.`);
    }
  }
  return out;
}

export interface MilestoneProblem {
  path: string;
  message: string;
}

/* ------------------------------------------------ Contrôles « à vérifier » des objets neufs (SM-24, §22, TARGET §5.6) */

/** Contrôles de la liste « à vérifier » (une valeur par ligne du plan, SM-24). */
export type MethodCheckId =
  | 'empty_step'
  | 'step_without_point'
  | 'rule_never_applied'
  | 'unused_document'
  | 'complex_step'
  | 'contradictory_rules'
  | 'required_document_without_point'
  | 'rule_without_effect'
  | 'document_nothing_adds'
  | 'meeting_nothing_adds'
  | 'point_nothing_adds'
  | 'rule_adds_present'
  | 'same_name'
  | 'optional_question_read'
  | 'document_on_unapplied_point';

export interface MethodCheck {
  check: MethodCheckId;
  /** Chemin dans la définition : l'étape (`phases[i]`) qui porte l'élément, `closure`, ou la règle (`conditionalRules[i]`). */
  path: string;
  message: string;
}

/** Éléments attendus (documents, réunions, points) au-delà desquels une étape est « très complexe » : valeur de départ [P], à régler. */
export const STEP_COMPLEXITY_LIMIT = 15;

/** Une méthode ne reçoit les contrôles « à vérifier » neufs que si elle porte au moins un objet neuf : une v1 garde son comportement. */
function usesNewObjects(def: MethodDefinition): boolean {
  return (
    (def.deliverables?.length ?? 0) > 0 ||
    (def.expectedMeetings?.length ?? 0) > 0 ||
    (def.conditionalRules?.length ?? 0) > 0 ||
    (def.deliverableCategories?.length ?? 0) > 0 ||
    def.projectCriticality !== undefined ||
    def.phases.some((ph) => (ph.points?.length ?? 0) > 0)
  );
}

/** Nom d'une règle de la méthode dans une phrase : son libellé entre guillemets, à défaut son rang. */
const ruleNameIn = (rule: { label?: string | undefined }, index: number): string => (rule.label?.trim() ? `« ${rule.label.trim()} »` : `n° ${index + 1}`);

/**
 * « Si » d'une règle ramené aux conditions du format 1 pour `impossibleReasons` (analyse prudente) : « au moins » devient « l'un des
 * choix de ce rang ou au-dessus » (pour l'ANALYSE seulement ; l'évaluation, elle, ne le traduit jamais, ARB-I-13) ; un point lu est
 * inconnu (`null`) : il ne rend jamais une règle impossible.
 */
function analysable(c: MethodRuleCondition, fields: readonly FieldDef[]): Condition | null {
  switch (c.op) {
    case 'all': {
      const kept = c.conditions.map((x) => analysable(x, fields)).filter((x): x is Condition => x !== null);
      return { op: 'all', conditions: kept };
    }
    case 'any': {
      const all = c.conditions.map((x) => analysable(x, fields));
      return all.some((x) => x === null) ? null : { op: 'any', conditions: all as Condition[] };
    }
    case 'not': {
      const inner = analysable(c.condition, fields);
      return inner ? { op: 'not', condition: inner } : null;
    }
    case 'point':
      return null;
    case 'at_least': {
      const options = fields.find((f) => f.key === c.field)?.options ?? [];
      const from = options.findIndex((o) => o.key === c.value);
      return from < 0 ? null : { op: 'in', field: c.field, values: options.slice(from).map((o) => o.key) };
    }
    default:
      return c as Condition;
  }
}

/**
 * Contrôles « à vérifier » des objets neufs (SM-24, §22, TARGET §5.6) : étape vide, étape sans point, règle jamais appliquée,
 * document inutilisé, étape très complexe, règles contradictoires possibles, document obligatoire dans une étape sans point, règle
 * sans effet, document que rien n'ajoute, question non obligatoire lue par une règle, document rattaché à un point non appliqué.
 * Aucun ne bloque. Pure, une passe (tables par identifiant). Rend `[]` pour une méthode sans objet neuf (v1). Les références cassées
 * sont des BLOQUANTS (`method-validation.ts`) : ici un élément dont l'étape est inconnue est laissé de côté, sans second message.
 * « Document sans modèle associé » n'est jamais compté (écart au §22 écrit : une première version n'a jamais de modèle).
 */
export function methodChecks(def: MethodDefinition): MethodCheck[] {
  if (!usesNewObjects(def)) return [];
  const out: MethodCheck[] = [];
  const add = (check: MethodCheckId, path: string, message: string) => out.push({ check, path, message });
  const deliverables = def.deliverables ?? [];
  const meetings = def.expectedMeetings ?? [];
  const rules = def.conditionalRules ?? [];
  const phaseIndex = new Map(def.phases.map((ph, i) => [ph.key, i]));
  const pathOf = (phase: string | null): string | null => (phase === null ? 'closure' : phaseIndex.has(phase) ? `phases[${phaseIndex.get(phase)}]` : null);

  // Tables : ce que les règles visent, rendent obligatoire, ajoutent.
  const targeted = new Set<string>();
  const requiredByRule = new Set<string>();
  const includedByRule = new Set<string>();
  const excludedByRule = new Set<string>();
  for (const rule of rules) {
    for (const e of rule.then) {
      targeted.add(e.target.id);
      if (e.do === 'require' && e.target.kind === 'deliverable') requiredByRule.add(e.target.id);
      if (e.do === 'include') includedByRule.add(e.target.id);
      if (e.do === 'exclude') excludedByRule.add(e.target.id);
    }
  }
  const presentAtStart = new Map([
    ...deliverables.map((d) => ({ ...d, asked: 'demandé' })),
    ...meetings.map((m) => ({ ...m, asked: 'demandée' })),
    ...def.phases.flatMap((ph) => (ph.points ?? []).map((pt) => ({ ...pt, asked: 'demandé' }))),
  ].flatMap((x) => (x.appliesByDefault === false ? [] : [[x.id, { label: x.label, asked: x.asked }] as const])));
  const count = (list: readonly { phase: string | null }[], key: string) => list.reduce((n, x) => n + (x.phase === key ? 1 : 0), 0);
  const stepHasPoint = (key: string): boolean => {
    const ph = def.phases[phaseIndex.get(key) ?? -1];
    return !!ph && ((ph.points?.length ?? 0) > 0 || ph.exit !== undefined);
  };
  const stepPoint = new Map(def.phases.flatMap((ph) => (ph.points ?? []).map((pt) => [pt.id, pt] as const)));

  // Étapes : vide (comptée seule), sans point, très complexe.
  def.phases.forEach((ph, i) => {
    const path = `phases[${i}]`;
    const documents = count(deliverables, ph.key);
    const gatherings = count(meetings, ph.key);
    const points = (ph.points?.length ?? 0) + (ph.exit ? 1 : 0);
    if (documents + gatherings + points === 0 && (ph.deliverableTypes?.length ?? 0) === 0) {
      add('empty_step', path, `L’étape « ${ph.label} » est vide : elle n’a ni document, ni réunion, ni point de validation.`);
    } else if (!stepHasPoint(ph.key)) {
      add('step_without_point', path, `L’étape « ${ph.label} » n’a aucun point de validation.`);
    }
    const total = documents + gatherings + points;
    if (total > STEP_COMPLEXITY_LIMIT) {
      add('complex_step', path, `L’étape « ${ph.label} » est très complexe : elle compte ${total} éléments attendus (documents, réunions et points de validation).`);
    }
  });

  // Documents.
  for (const d of deliverables) {
    const path = pathOf(d.phase);
    if (path === null) continue; // étape inconnue : bloquant ailleurs
    const mustBeDone = d.obligation === 'required' || requiredByRule.has(d.id);
    if (mustBeDone && d.phase !== null && d.point === undefined && !stepHasPoint(d.phase)) {
      add(
        'required_document_without_point',
        path,
        d.obligation === 'required'
          ? `Le document obligatoire « ${d.label} » est dans une étape sans point de validation.`
          : `Le document « ${d.label} » peut devenir obligatoire et est dans une étape sans point de validation.`,
      );
    }
    if (d.obligation === 'optional' && d.appliesByDefault !== false && d.point === undefined && !targeted.has(d.id)) {
      add('unused_document', path, `Le document « ${d.label} » n’est demandé par aucun point ni aucune règle de la méthode.`);
    }
    if (d.appliesByDefault === false && !includedByRule.has(d.id)) {
      add('document_nothing_adds', path, `Le document « ${d.label} » ne s’applique pas d’office et aucune règle de la méthode ne l’ajoute : il ne sera jamais demandé.`);
    }
    const point = d.point === undefined ? undefined : stepPoint.get(d.point);
    if (point && point.appliesByDefault === false && !includedByRule.has(point.id)) {
      add(
        'document_on_unapplied_point',
        path,
        `Le document « ${d.label} » est rattaché au point de validation « ${point.label} », qui ne s’applique pas d’office et qu’aucune règle de la méthode n’ajoute : le document ne sera jamais demandé par ce point.`,
      );
    }
  }

  // Réunions et points que rien n'ajoute (D-875).
  for (const m of meetings) {
    const path = pathOf(m.phase);
    if (path !== null && m.appliesByDefault === false && !includedByRule.has(m.id)) {
      add('meeting_nothing_adds', path, `La réunion « ${m.label} » ne s’applique pas d’office et aucune règle de la méthode ne l’ajoute : elle ne sera jamais demandée.`);
    }
  }
  def.phases.forEach((ph, i) => {
    for (const pt of ph.points ?? []) {
      if (pt.appliesByDefault === false && !includedByRule.has(pt.id)) {
        add('point_nothing_adds', `phases[${i}]`, `Le point de validation « ${pt.label} » ne s’applique pas d’office et aucune règle de la méthode ne l’ajoute : il ne sera jamais demandé.`);
      }
    }
  });

  // Deux documents ou deux réunions du même nom dans la même étape ne se distinguent nulle part (D-877).
  for (const [list, words] of [[deliverables, 'Deux documents attendus'], [meetings, 'Deux réunions attendues']] as const) {
    const groups = new Map<string, { label: string; path: string; n: number }>();
    for (const x of list) {
      const path = pathOf(x.phase);
      if (path === null) continue;
      const key = `${path} ${foldText(x.label.trim())}`;
      const g = groups.get(key);
      if (g) g.n += 1;
      else groups.set(key, { label: x.label.trim(), path, n: 1 });
    }
    for (const g of groups.values()) if (g.n > 1) add('same_name', g.path, `${words} portent le même nom, « ${g.label} », ${g.path === 'closure' ? 'à la fin du projet' : 'dans la même étape'} : rien ne les distingue à l’écran.`);
  }

  // Règles : sans effet, jamais appliquée, question non obligatoire lue.
  const projectField = new Map(def.projectFields.map((f) => [f.key, f] as const));
  const scope = { typeLabel: 'fiche du projet', fields: def.projectFields, states: [] as WorkflowStateDef[], fromState: null };
  rules.forEach((rule, i) => {
    const path = `conditionalRules[${i}]`;
    const rn = ruleNameIn(rule, i);
    if (rule.then.length === 0) add('rule_without_effect', path, `La règle de la méthode ${rn} n’a aucun effet.`);
    // « Est ajouté » sur un élément déjà là : sans effet, sauf si une autre règle le retire (D-875).
    for (const e of rule.then) {
      const present = e.do === 'include' && !excludedByRule.has(e.target.id) ? presentAtStart.get(e.target.id) : undefined;
      if (present) add('rule_adds_present', path, `La règle de la méthode ${rn} ajoute « ${present.label} », déjà ${present.asked} dès le départ : elle ne change rien. Réglez « Dans le projet » sur « Seulement si une règle l’ajoute ».`);
    }
    const reads = conditionReads(rule.when);
    // Une question absente est un BLOQUANT : l'analyse de la règle ne dirait que la même chose en double.
    if (reads.fields.every((k) => k === 'title' || projectField.has(k))) {
      const cond = analysable(rule.when, def.projectFields);
      const reasons = cond ? impossibleReasons([cond], scope) : [];
      if (reasons.length > 0) add('rule_never_applied', path, `La règle de la méthode ${rn} ne s’applique jamais : ${reasons.join(' ')}`);
    }
    // Revue g38 : une question lue seulement par « est renseignée » est justement testée sur sa réponse : rien à signaler.
    for (const key of answerReads(rule.when)) {
      const f = projectField.get(key);
      if (f && !f.required) {
        add('optional_question_read', path, `La question « ${f.label} » est lue par la règle de la méthode ${rn} sans être obligatoire : sans réponse, la règle peut ne pas s’appliquer comme prévu.`);
      }
    }
  });

  // Règles contradictoires possibles : le calcul de l'écran (SM-22), sans copie ; le chemin est la première règle qui vise l'élément.
  for (const c of possibleContradictions(def)) {
    const first = rules.findIndex((r) => r.then.some((e) => e.target.id === c.targetId));
    add('contradictory_rules', first < 0 ? 'conditionalRules' : `conditionalRules[${first}]`, c.text);
  }
  return out;
}

/**
 * Prérequis qui ne peuvent jamais être remplis (UC-12, « prérequis impossibles ») : la condition est analysée pour chaque
 * type cité, avec la catégorie d'état limitée à celles que son workflow possède. « Tous les éléments » : un seul type
 * impossible bloque le jalon dès qu'un élément de ce type existe. « Au moins N » : impossible seulement si aucun type
 * cité ne peut compter. Analyse prudente : seules les impossibilités certaines sont signalées.
 */
export function milestoneProblems(def: MethodDefinition): MilestoneProblem[] {
  const out: MilestoneProblem[] = [];
  const analyse = (m: MilestoneDef | undefined, base: string, owner: string) => {
    (m?.checks ?? []).forEach((check, j) => {
      const path = `${base}.checks[${j}]`;
      if (check.kind === 'project') {
        const reasons = impossibleReasons([check.condition], { typeLabel: 'fiche du projet', fields: def.projectFields, states: [], fromState: null });
        if (reasons.length) out.push({ path, message: `Le prérequis « ${check.message} » (${owner}) ne peut jamais être rempli : ${reasons.join(' ')}` });
        return;
      }
      if (!check.condition) return;
      const perType = check.typeKeys.flatMap((key) => {
        const type = def.objectTypes.find((t) => t.key === key);
        if (!type) return []; // type inconnu : signalé par la validation
        // Un vrai champ « category » est lu quand il est renseigné, la catégorie d'état sinon (`core/domain/conditions.ts`) :
        // impossible de conclure sur ce type, il n'est pas analysé (analyse prudente).
        if (type.fields.some((f) => f.key === 'category')) return [{ type, reasons: [] as string[] }];
        const workflow = type.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
        const cats = typeCategories(def, key);
        const own = categoryReasons(check.condition!, cats, type.label);
        const reasons = own.length
          ? own
          : impossibleReasons([check.condition!], { typeLabel: type.label, fields: [categoryField(cats), ...type.fields], states: workflow?.states ?? [], fromState: null });
        return [{ type, reasons }];
      });
      const impossible = perType.filter((p) => p.reasons.length > 0);
      const blocking = check.kind === 'all_items' ? impossible : impossible.length === perType.length ? impossible : [];
      if (blocking.length === 0) return;
      const detail = blocking.map((p) => `type « ${p.type.label} » : ${p.reasons.join(' ')}`).join(' ; ');
      const effect =
        check.kind === 'all_items'
          ? 'il bloquera le jalon dès qu’un tel élément existera'
          : 'aucun élément ne pourra jamais compter';
      out.push({ path, message: `Le prérequis « ${check.message} » (${owner}) ne peut jamais être rempli (${effect}) : ${detail}` });
    });
  };
  def.phases.forEach((ph, i) => {
    analyse(ph.exit, `phases[${i}].exit`, `jalon de l’étape « ${ph.label} »`);
    // SM-24, « point inaccessible » : les prérequis d'un point d'étape s'analysent comme ceux d'une sortie.
    (ph.points ?? []).forEach((pt, j) => analyse(pt, `phases[${i}].points[${j}]`, `point de validation « ${pt.label} »`));
  });
  analyse(def.closure, 'closure', 'jalon de clôture');
  // SM-24 : la liste « à vérifier » des objets neufs prend ce chemin vers la simulation (voir la fiche, proposition P1).
  for (const c of methodChecks(def)) out.push({ path: c.path, message: c.message });
  return out;
}

/* ------------------------------------------------ Points de validation d'une étape (SM-14, D-139 Q-VALIDATIONS) */

/** Couleur d'étape proposée : toujours montrée avec son nom, jamais l'échantillon seul (ARB-R-15, §31). */
export interface StepColor {
  name: string;
  value: string;
}
export const STEP_COLORS: readonly StepColor[] = [
  { name: 'Bleu', value: '#1d4ed8' },
  { name: 'Vert', value: '#15803d' },
  { name: 'Orange', value: '#c2410c' },
  { name: 'Rouge', value: '#b91c1c' },
  { name: 'Violet', value: '#6d28d9' },
  { name: 'Gris', value: '#4b5563' },
  { name: 'Turquoise', value: '#0f766e' },
  { name: 'Rose', value: '#be185d' },
];

/** Nom écrit d'une couleur d'étape : « Aucune », le nom de la liste, ou « Couleur personnalisée ‹valeur› ». */
export function colorLabel(value: string | undefined): string {
  if (value === undefined || value === '') return 'Aucune';
  return STEP_COLORS.find((c) => c.value.toLowerCase() === value.toLowerCase())?.name ?? `Couleur personnalisée ${value}`;
}

const mapPhase = (def: MethodDefinition, phaseKey: string, change: (phase: MethodDefinition['phases'][number]) => MethodDefinition['phases'][number]): MethodDefinition => ({
  ...def,
  phases: def.phases.map((p) => (p.key === phaseKey ? change(p) : p)),
});

/** Étape de la méthode avec la couleur donnée (`null` : retirée). */
export function withStepColor(def: MethodDefinition, phaseKey: string, value: string | null): MethodDefinition {
  return mapPhase(def, phaseKey, (phase) => {
    const { color: _c, ...rest } = phase;
    return value ? { ...rest, color: value } : rest;
  });
}

/** Libellés des documents obligatoires qui demandent ce point. */
export function documentsDemanding(def: MethodDefinition, pointId: string): string[] {
  return (def.deliverables ?? []).filter((d) => d.point === pointId && d.obligation === 'required').map((d) => d.label);
}

/** Libellés des réunions obligatoires qui demandent ce point (D-198). */
export function meetingsDemanding(def: MethodDefinition, pointId: string): string[] {
  return (def.expectedMeetings ?? []).filter((m) => m.point === pointId && m.obligation === 'required').map((m) => m.label);
}

/** Ajoute un point « obligatoire » à l'étape (identifiant neuf, jamais tiré du libellé) ; refusé au-delà de la borne du contrat. */
export function addPoint(def: MethodDefinition, phaseKey: string): { def: MethodDefinition; pointId: string } | { refused: string } {
  const phase = def.phases.find((p) => p.key === phaseKey);
  if (!phase) return { refused: 'Cette étape n’existe plus.' };
  const existing = phase.points ?? [];
  if (existing.length >= METHOD_WRITE_LIMITS.pointsPerPhase) {
    return { refused: `Une étape compte ${METHOD_WRITE_LIMITS.pointsPerPhase} points de validation au plus.` };
  }
  const pointId = newMethodElementId('point', methodElementIds(def));
  let n = existing.length + 1;
  while (existing.some((p) => p.label === `Point de validation ${n}`)) n += 1;
  const point = { id: pointId, label: `Point de validation ${n}`, level: 'required' as const, checks: [] };
  return { def: mapPhase(def, phaseKey, (p) => ({ ...p, points: [...existing, point] })), pointId };
}

/**
 * Retire un point (D7 de SM-22). Refusé tant qu'une règle de la méthode le lit ou le vise (`pointRemovalRefusal`) : la méthode
 * n'est pas touchée. Sinon les documents et réunions attendus qui le demandaient ne le demandent plus (`pointDetachments`) : ils
 * restent attendus, contrôlés à la sortie de l'étape ; `documents` et `meetings` les nomment, `released` les réunit (ordre : documents, réunions).
 */
/** Après le retrait d'un point : rien d'obligatoire détaché (`none`), contrôlé à la sortie de l'étape (`checked`), ou plus contrôlé du tout (`unchecked`). */
export type DetachmentAfter = 'none' | 'checked' | 'unchecked';
export function removePoint(def: MethodDefinition, phaseKey: string, pointId: string): { def: MethodDefinition; released: string[]; documents: string[]; meetings: string[]; after: DetachmentAfter } | { refused: string } {
  const refusal = pointRemovalRefusal(def, pointId);
  if (refusal) return refusal;
  const { deliverables: documents, meetings } = pointDetachments(def, pointId);
  const release = <E extends { point?: string | undefined }>(list: readonly E[] | undefined): E[] | undefined =>
    list?.map((e) => {
      if (e.point !== pointId) return e;
      const { point: _p, ...rest } = e;
      return rest as E;
    });
  const next = mapPhase(def, phaseKey, (phase) => {
    const { points, ...rest } = phase;
    const kept = (points ?? []).filter((p) => p.id !== pointId);
    return kept.length > 0 ? { ...rest, points: kept } : rest;
  });
  const deliverables = release(next.deliverables);
  const expectedMeetings = release(next.expectedMeetings);
  // Revue g38 : ce que l'écran peut promettre. Obligatoire d'office ou rendu obligatoire par une règle ; contrôlé à la sortie seulement
  // si l'étape garde une sortie ou un point (sinon simple rappel, `checkpointOf` d'`obligations.ts`).
  const requiredByRules = new Set((def.conditionalRules ?? []).flatMap((r) => r.then.filter((e) => e.do === 'require').map((e) => `${e.target.kind}:${e.target.id}`)));
  const attachedRequired = [
    ...(def.deliverables ?? []).filter((d) => d.point === pointId && (d.obligation === 'required' || requiredByRules.has(`deliverable:${d.id}`))),
    ...(def.expectedMeetings ?? []).filter((m) => m.point === pointId && (m.obligation === 'required' || requiredByRules.has(`meeting:${m.id}`))),
  ];
  const phaseAfter = next.phases.find((p) => p.key === phaseKey);
  const after: DetachmentAfter = attachedRequired.length === 0 ? 'none' : phaseAfter && (phaseAfter.exit || (phaseAfter.points ?? []).length > 0) ? 'checked' : 'unchecked';
  return { def: { ...next, ...(deliverables ? { deliverables } : {}), ...(expectedMeetings ? { expectedMeetings } : {}) }, released: [...documents, ...meetings], documents, meetings, after };
}

/** Questions dont une condition lit la réponse elle-même (« est renseignée » exclue : elle teste l'absence de réponse). */
function answerReads(cond: MethodRuleCondition): string[] {
  const out = new Set<string>();
  const walk = (c: MethodRuleCondition): void => {
    if (c.op === 'all' || c.op === 'any') c.conditions.forEach(walk);
    else if (c.op === 'not') walk(c.condition);
    else if (c.op === 'point' || c.op === 'filled') return;
    else {
      out.add(c.field);
      if ('otherField' in c) out.add(c.otherField);
    }
  };
  walk(cond);
  return [...out];
}

/** Ce que dit l'écran après le retrait d'un point : les documents et les réunions qu'il ne demande plus ; `null` s'il n'en demandait aucun. */
export function detachmentSentence(pointLabel: string, documents: readonly string[], meetings: readonly string[], after: DetachmentAfter): string | null {
  const named = (list: readonly string[], one: string, many: string) => (list.length === 0 ? null : `${list.length > 1 ? many : one} ${list.map((x) => `« ${x} »`).join(', ')}`);
  const parts = [named(documents, 'le document', 'les documents'), named(meetings, 'la réunion', 'les réunions')].filter((x): x is string => x !== null);
  if (parts.length === 0) return null;
  const head = `Point « ${pointLabel} » retiré. Il ne demande plus ${parts.join(' et ')}.`;
  if (after === 'checked') return `${head} Ce qui reste obligatoire sera contrôlé à la sortie de l’étape.`;
  if (after === 'unchecked') return `${head} Ce qui reste obligatoire ne sera plus contrôlé : l’étape n’a plus ni sortie ni point de validation.`;
  return head;
}

/** Déplace un point d'un rang dans son étape (sans effet aux extrémités). */
export function movePoint(def: MethodDefinition, phaseKey: string, pointId: string, delta: -1 | 1): MethodDefinition {
  return mapPhase(def, phaseKey, (phase) => {
    const points = [...(phase.points ?? [])];
    const from = points.findIndex((p) => p.id === pointId);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= points.length) return phase;
    [points[from], points[to]] = [points[to]!, points[from]!];
    return { ...phase, points };
  });
}

/** Change le niveau d'un point ; « pour information » refusé tant qu'un document ou une réunion obligatoire le demande (ARB-I-08, ARB-I-23, D-198). */
export function setPointLevel(def: MethodDefinition, phaseKey: string, pointId: string, level: PointLevel): { def: MethodDefinition } | { refused: string } {
  if (level === 'info') {
    const documents = documentsDemanding(def, pointId);
    if (documents.length > 0) {
      const named = documents.map((d) => `« ${d} »`).join(', ');
      return {
        refused: `Ce point ne peut pas être « pour information » : ${documents.length > 1 ? `les documents ${named} sont obligatoires et le demandent` : `le document ${named} est obligatoire et le demande`}.`,
      };
    }
    const meetings = meetingsDemanding(def, pointId);
    if (meetings.length > 0) {
      const named = meetings.map((m) => `« ${m} »`).join(', ');
      return {
        refused: `Ce point ne peut pas être « pour information » : ${meetings.length > 1 ? `les réunions ${named} sont obligatoires et le demandent` : `la réunion ${named} est obligatoire et le demande`}.`,
      };
    }
  }
  return { def: mapPhase(def, phaseKey, (phase) => ({ ...phase, points: (phase.points ?? []).map((p) => (p.id === pointId ? { ...p, level } : p)) })) };
}

/** Clés d'un jalon qui ne comptent que si elles ont une valeur (jalon du format 1, retiré quand il est vide). */
const WHEN_SET = new Set(['label', 'derogable', 'deciderRole']);

/** Un jalon ne se retire que s'il ne porte aucun membre : prérequis, libellé, exception, décideur, mais aussi identifiant, description, niveau. */
export function milestoneIsEmpty(m: MilestoneDef): boolean {
  for (const [key, value] of Object.entries(m)) {
    if (key === 'checks') {
      if ((value as readonly unknown[]).length > 0) return false;
    } else if (WHEN_SET.has(key)) {
      if (value) return false;
    } else if (value !== undefined) return false;
  }
  return true;
}

/**
 * Rôle décideur d'un point de validation (mandat D-288, EXT-A-10) : clé d'un rôle de projet de la méthode, ou `null` pour le retirer
 * (le membre disparaît, jamais une chaîne vide). Information seulement, comme le décideur d'une sortie (ADR-R7 § 4) : qui peut
 * décider ne change pas. Rôle inconnu de la méthode : refusé (la validation le refuserait à l'enregistrement).
 */
export function withPointDeciderRole(def: MethodDefinition, phaseKey: string, pointId: string, roleKey: string | null): { def: MethodDefinition } | { refused: string } {
  if (roleKey !== null && !(def.projectRoles ?? []).some((r) => r.key === roleKey)) return { refused: 'Ce rôle n’existe pas dans la méthode : choisissez un rôle de projet déclaré.' };
  const phase = def.phases.find((p) => p.key === phaseKey);
  if (!phase?.points?.some((p) => p.id === pointId)) return { refused: 'Ce point de validation n’existe plus.' };
  return { def: mapPhase(def, phaseKey, (p) => ({ ...p, points: (p.points ?? []).map((pt) => (pt.id === pointId ? withMilestoneDecider(pt, roleKey) : pt)) })) };
}

/**
 * Décideur d'un jalon (sortie, point ou clôture), règle unique de l'éditeur (mandat D-288, EXT-A-4) : pose ou retire `deciderRole`
 * (jamais une chaîne vide). Retirer le décideur retire aussi l'approbation réservée et les délégataires (ils n'ont plus d'objet) ;
 * changer de décideur retire ce rôle des délégataires (un délégataire est un autre rôle), et la liste devenue vide disparaît.
 */
export function withMilestoneDecider<M extends MilestoneDef>(m: M, roleKey: string | null): M {
  const { deciderRole: _d, approval: _a, delegateRoles: delegates, strict, ...rest } = m;
  if (!roleKey) return rest as M;
  const kept = (delegates ?? []).filter((k) => k !== roleKey);
  return { ...rest, deciderRole: roleKey, ...(m.approval === 'reserved' ? { approval: 'reserved' as const } : {}), ...(m.approval === 'reserved' && kept.length > 0 ? { delegateRoles: kept } : {}), ...(m.approval === 'reserved' && strict ? { strict } : {}) } as M;
}

/** Jalon visé par un réglage d'approbation : sortie d'une étape, point de validation d'une étape, ou clôture. */
export type MilestoneTarget = { kind: 'exit'; phaseKey: string } | { kind: 'point'; phaseKey: string; pointId: string } | { kind: 'closure' };

/** Jalon visé dans la méthode, ou `undefined` s'il n'existe pas. */
export function milestoneAt(def: MethodDefinition, target: MilestoneTarget): MilestoneDef | undefined {
  if (target.kind === 'closure') return def.closure;
  const phase = def.phases.find((p) => p.key === target.phaseKey);
  if (target.kind === 'exit') return phase?.exit;
  return phase?.points?.find((p) => p.id === target.pointId);
}

/**
 * Approbation d'un jalon (mandat D-288, EXT-A-4, EXT-A-7) : `reserved` réserve la validation et l'exception justifiée au rôle décideur
 * et aux délégataires prévus ; `indicative` retire le membre (le Studio n'écrit jamais `approval: 'indicative'`) avec les délégataires.
 * Refus : jalon absent, aucun décideur choisi, délégataire inconnu, en double ou égal au décideur, délégataires sans approbation
 * réservée. Une liste de délégataires vide retire le membre. Les autres membres du jalon restent tels quels.
 * `strict` (D-770) : refuse la décision des autres personnes ; absent, le réglage du jalon est gardé ; `indicative` le retire.
 */
export function withMilestoneApproval(
  def: MethodDefinition,
  target: MilestoneTarget,
  approval: MilestoneApproval,
  delegateRoles: readonly string[] = [],
  strict?: boolean,
): { def: MethodDefinition } | { refused: string } {
  const m = milestoneAt(def, target);
  if (!m) return { refused: 'Ce jalon n’existe plus.' };
  if (approval === 'reserved' && !m.deciderRole) return { refused: 'Choisissez d’abord le rôle décideur du jalon : l’approbation se réserve à ce rôle.' };
  if (approval !== 'reserved' && delegateRoles.length > 0) return { refused: 'Des délégataires ne se prévoient qu’avec une approbation réservée au rôle décideur.' };
  const roles = new Set((def.projectRoles ?? []).map((r) => r.key));
  for (const [k, key] of delegateRoles.entries()) {
    if (!roles.has(key)) return { refused: 'Ce rôle n’existe pas dans la méthode : choisissez un rôle de projet déclaré.' };
    if (key === m.deciderRole) return { refused: 'Le rôle décideur ne peut pas être son propre délégataire.' };
    if (delegateRoles.indexOf(key) !== k) return { refused: 'Ce délégataire est déjà prévu.' };
  }
  const { approval: _a, delegateRoles: _r, strict: was, ...rest } = m;
  const next: MilestoneDef = approval === 'reserved' ? { ...rest, approval: 'reserved', ...(delegateRoles.length > 0 ? { delegateRoles: [...delegateRoles] } : {}), ...((strict ?? was) ? { strict: true as const } : {}) } : rest;
  return { def: replaceMilestone(def, target, next) };
}

function replaceMilestone(def: MethodDefinition, target: MilestoneTarget, next: MilestoneDef): MethodDefinition {
  if (target.kind === 'closure') return withClosure(def, next);
  if (target.kind === 'exit') return mapPhase(def, target.phaseKey, (p) => ({ ...p, exit: next }));
  return mapPhase(def, target.phaseKey, (p) => ({ ...p, points: (p.points ?? []).map((pt) => (pt.id === target.pointId ? (next as typeof pt) : pt)) }));
}

/**
 * Un rôle de projet est-il cité par la méthode (pilote d'étape, décideur d'une sortie, d'un point de validation ou de la clôture) ?
 * Règle unique lue par l'éditeur des rôles (« Retirer » désactivé) et par la simulation (« rôle jamais cité ») : depuis EXT-A-10,
 * un rôle peut n'être cité que par un point (MANDAT-AUTONOMIE J1, retouche de la coordination).
 */
export function projectRoleUsed(def: MethodDefinition, roleKey: string): boolean {
  // Décideur ou délégataire prévu (mandat D-288, EXT-A-7) : un rôle cité seulement comme délégataire ne se retire pas non plus.
  const cites = (m: MilestoneDef | undefined) => m?.deciderRole === roleKey || (m?.delegateRoles ?? []).includes(roleKey);
  return def.phases.some((p) => p.ownerRole === roleKey || cites(p.exit) || (p.points ?? []).some(cites)) || cites(def.closure) || def.workflows.some((w) => w.transitions?.some((t) => t.roles?.includes(roleKey)));
}

/**
 * Rôle décideur du jalon de clôture (EXT-A-10), même règle que pour un point. Sans jalon de clôture, choisir un rôle en crée un sans
 * prérequis ; retirer le rôle d'un jalon qui ne porte plus rien le retire (comme l'éditeur du jalon : `milestoneIsEmpty`).
 */
export function withClosureDeciderRole(def: MethodDefinition, roleKey: string | null): { def: MethodDefinition } | { refused: string } {
  if (roleKey !== null && !(def.projectRoles ?? []).some((r) => r.key === roleKey)) return { refused: 'Ce rôle n’existe pas dans la méthode : choisissez un rôle de projet déclaré.' };
  const closure = withMilestoneDecider(def.closure ?? emptyMilestone(), roleKey);
  return { def: withClosure(def, milestoneIsEmpty(closure) ? undefined : closure) };
}
