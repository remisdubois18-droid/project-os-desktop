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
import type { Condition, FieldDef, MethodDefinition, MilestoneDef, PhaseCheck, PhaseDef, StateCategory, WorkflowStateDef } from '../contracts/method';
import { STATE_CATEGORIES } from '../contracts/method';
import type { PointLevel } from '../contracts/method-v2';
import { CATEGORY_LABELS } from '../domain/conditions';
import { describeCondition, type DescribeContext } from './condition-builder';
import { impossibleReasons } from './condition-analysis';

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
    label: 'Catégorie d’état',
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
  const where = phase ? ' de la phase' : ' du projet';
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
  if (kind === 'project' || check.kind === 'project' || fresh.kind === 'project') return { ...fresh, message: check.message };
  const base = { typeKeys: check.typeKeys, scope: check.scope, message: check.message };
  if (kind === 'all_items') return { kind, ...base, condition: check.condition ?? CLOSED };
  return { kind: 'min_items', ...base, min: 1, ...(check.condition ? { condition: check.condition } : {}) };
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
  const where = check.scope === 'phase' && inPhase ? 'de la phase' : 'du projet';
  if (check.kind === 'all_items') return `Tous les éléments (${types}) ${where} : ${describeCondition(check.condition, ctx)}`;
  const cond = check.condition ? ` tels que ${describeCondition(check.condition, ctx)}` : '';
  return `Au moins ${check.min} élément(s) (${types}) ${where}${cond}`;
}

const catLabel = (c: string) => `« ${capitalize(CATEGORY_LABELS[c] ?? c)} »`;

/**
 * Impossibilités certaines portant sur la catégorie d'état, avec des libellés français (l'analyse générale citerait la clé
 * interne) : catégorie exigée absente du workflow, catégorie exigée d'un type sans workflow, « différent de X » quand tous
 * les états sont de catégorie X. Seules les conditions de premier niveau, ou réunies par « et », sont examinées.
 */
function categoryReasons(cond: Condition, cats: StateCategory[], typeLabel: string): string[] {
  const parts = cond.op === 'all' ? cond.conditions : [cond];
  const none = cats.length === 0 ? `le type « ${typeLabel} » n’a pas d’étapes : son élément n’a jamais de catégorie d’état.` : '';
  const out: string[] = [];
  for (const c of parts) {
    if (!('field' in c) || c.field !== 'category') continue;
    if (c.op === 'filled' || (c.op === 'neq' && 'value' in c && c.value === null)) {
      if (none) out.push(`« Catégorie d’état renseignée » est impossible : ${none}`);
    } else if (c.op === 'eq' && 'value' in c && typeof c.value === 'string') {
      if (!cats.includes(c.value as StateCategory)) out.push(none ? `Catégorie d’état ${catLabel(c.value)} exigée, mais ${none}` : `Les étapes du type « ${typeLabel} » n’ont aucun état de catégorie ${catLabel(c.value)}.`);
    } else if (c.op === 'in') {
      const ok = c.values.filter((v) => typeof v === 'string' && cats.includes(v as StateCategory));
      if (ok.length === 0) out.push(none ? `Catégories d’état ${c.values.map((v) => catLabel(String(v))).join(', ')} exigées, mais ${none}` : `Les étapes du type « ${typeLabel} » n’ont aucun état de catégorie ${c.values.map((v) => catLabel(String(v))).join(' ou ')}.`);
    } else if (c.op === 'neq' && 'value' in c && typeof c.value === 'string' && cats.length > 0 && cats.every((x) => x === c.value)) {
      out.push(`Tous les états des étapes du type « ${typeLabel} » sont de catégorie ${catLabel(c.value)} : « différent de » est impossible.`);
    }
  }
  return out;
}

export interface MilestoneProblem {
  path: string;
  message: string;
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
  def.phases.forEach((ph, i) => analyse(ph.exit, `phases[${i}].exit`, `jalon de la phase « ${ph.label} »`));
  analyse(def.closure, 'closure', 'jalon de clôture');
  return out;
}

/* ------------------------------------------------ Points de validation d'une étape (SM-14, D-139 Q-VALIDATIONS) */

/** Couleur d'étape proposée : toujours montrée avec son nom, jamais l'échantillon seul (ARB-R-15, §31). */
export interface StepColor {
  name: string;
  value: string;
}
export const STEP_COLORS: readonly StepColor[] = [];

/** Nom écrit d'une couleur d'étape : « Aucune », le nom de la liste, ou « Couleur personnalisée ‹valeur› ». */
export function colorLabel(_value: string | undefined): string {
  throw new Error('SM-14 : non implémenté');
}

/** Étape de la méthode avec la couleur donnée (`null` : retirée). */
export function withStepColor(_def: MethodDefinition, _phaseKey: string, _value: string | null): MethodDefinition {
  throw new Error('SM-14 : non implémenté');
}

/** Ajoute un point « obligatoire » à l'étape (identifiant neuf, jamais tiré du libellé) ; refusé au-delà de la borne. */
export function addPoint(_def: MethodDefinition, _phaseKey: string): { def: MethodDefinition; pointId: string } | { refused: string } {
  throw new Error('SM-14 : non implémenté');
}

/** Retire un point ; les documents et réunions attendus qui le citaient ne le citent plus (`released` : leurs libellés). */
export function removePoint(_def: MethodDefinition, _phaseKey: string, _pointId: string): { def: MethodDefinition; released: string[] } {
  throw new Error('SM-14 : non implémenté');
}

/** Déplace un point d'un rang dans son étape (sans effet aux extrémités). */
export function movePoint(_def: MethodDefinition, _phaseKey: string, _pointId: string, _delta: -1 | 1): MethodDefinition {
  throw new Error('SM-14 : non implémenté');
}

/** Libellés des documents obligatoires qui demandent ce point. */
export function documentsDemanding(_def: MethodDefinition, _pointId: string): string[] {
  throw new Error('SM-14 : non implémenté');
}

/** Change le niveau d'un point ; « pour information » refusé tant qu'un document obligatoire le demande (ARB-I-08, ARB-I-23). */
export function setPointLevel(_def: MethodDefinition, _phaseKey: string, _pointId: string, _level: PointLevel): { def: MethodDefinition } | { refused: string } {
  throw new Error('SM-14 : non implémenté');
}

/** Un jalon ne se retire que s'il ne porte aucun membre (prérequis, libellé, exception, décideur, mais aussi identifiant, description, niveau). */
export function milestoneIsEmpty(_m: MilestoneDef): boolean {
  throw new Error('SM-14 : non implémenté');
}
