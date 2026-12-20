/**
 * Évaluation des prérequis de jalon (UC-20) et de clôture (UC-22), en logique pure.
 * Le résultat explique chaque prérequis et cite les objets qui l'empêchent : jamais de blocage muet.
 */
import type { CheckResult, FieldValues, Item, MilestoneDecisionKind, PhaseStatus, PointState } from '../contracts/entities';
export type { PointState };
import type { MethodDefinition, MilestoneDef, PhaseCheck } from '../contracts/method';
import { evaluateCondition, type ConditionSubject } from './conditions';
import { formatDateFr, isIsoDate, toIsoDate } from './dates';
import { findState, findType, findWorkflow } from './method-model';
import { stepDurationWords, stepEnd, type StepCounting } from './step-durations';
import { plural } from './text';
import type { PointModel } from './method-reader';

/**
 * Libellé du jalon de sortie d'une étape (BAO-13 D8, CH-280) : le libellé de sortie de la méthode s'il est donné, sinon
 * « Fin de l’étape « … » ». Seul endroit où ce texte est écrit (garde `tests/unit/bao13-libelle-jalon.test.ts`).
 */
export const phaseMilestoneLabel = (phaseLabel: string, exitLabel?: string | null): string => exitLabel ?? `Fin de l’étape « ${phaseLabel} »`;

export interface CheckContext {
  def: MethodDefinition;
  items: Item[];
  projectName: string;
  projectFields: FieldValues;
  /** Phase évaluée (portée `phase`) ; null pour la clôture. */
  phaseKey: string | null;
}

export function itemSubject(def: MethodDefinition, item: Item): ConditionSubject {
  return {
    title: item.title,
    state: item.state,
    fields: item.fields,
    category: findState(findWorkflow(def, item.typeKey), item.state)?.category ?? null,
  };
}

/** Élément encore ouvert : son état n'est ni de catégorie « terminé » ni « annulé » (un élément sans statut compte comme ouvert). */
export function isOpenItem(def: MethodDefinition, item: Item): boolean {
  const category = findState(findWorkflow(def, item.typeKey), item.state)?.category ?? null;
  return category !== 'done' && category !== 'cancelled';
}

/**
 * Élément resté ouvert dans une étape passée (audit du 16/12/2026, FUN-N14, D-366) : rattaché à une étape placée avant `phaseKey` dans
 * la méthode, et ni terminé ni annulé. Un tel élément n'est plus le travail d'une étape déjà franchie : le jalon de l'étape en cours le
 * compte avec les siens, jusqu'à ce qu'il soit traité ou reporté explicitement à une étape suivante (`items.update`, champ `phase`).
 * Une étape inconnue de la méthode (retirée par une nouvelle version) n'est pas « passée » : l'élément n'est pas repris.
 */
export function isCarriedOver(def: MethodDefinition, item: Item, phaseKey: string): boolean {
  if (item.deletedAt || item.phase === null || item.phase === phaseKey) return false;
  // Un type sans statuts n'est jamais « terminé » : il n'est pas repris d'une étape à l'autre.
  if (!findWorkflow(def, item.typeKey)) return false;
  const at = def.phases.findIndex((p) => p.key === phaseKey);
  const from = def.phases.findIndex((p) => p.key === item.phase);
  return at >= 0 && from >= 0 && from < at && isOpenItem(def, item);
}

/**
 * Éléments regardés par un contrôle. Portée `phase` : ceux de l'étape ; pour `all_items` (« tous sont terminés »), aussi ceux restés
 * ouverts dans une étape passée (FUN-N14) : sans cela, un projet planifié pendant le cadrage passait le jalon de réalisation avec tout
 * son travail ouvert. `min_items` (« au moins N ») ne compte que les éléments de l'étape.
 */
function candidates(check: Extract<PhaseCheck, { typeKeys: string[] }>, ctx: CheckContext): Item[] {
  return ctx.items.filter((i) => {
    if (i.deletedAt || !check.typeKeys.includes(i.typeKey)) return false;
    if (check.scope === 'project' || ctx.phaseKey === null || i.phase === ctx.phaseKey) return true;
    return check.kind === 'all_items' && isCarriedOver(ctx.def, i, ctx.phaseKey);
  });
}

/**
 * Éléments ouverts que le jalon de l'étape `phaseKey` regarde (FUN-N14) : types des contrôles « tous terminés » de portée `phase` de sa
 * sortie et de ses points, rattachés à l'étape (`current`) ou restés dans une étape passée (`carried`). Sert l'écran « Étapes et jalons » : citer les
 * éléments restés en arrière et proposer de les reporter à l'étape suivante en un geste.
 */
export function openItemsForMilestone(def: MethodDefinition, items: readonly Item[], phaseKey: string): { current: Item[]; carried: Item[] } {
  const phase = def.phases.find((p) => p.key === phaseKey);
  const checks = [...(phase?.exit?.checks ?? []), ...(phase?.points ?? []).flatMap((p) => p.checks ?? [])];
  const typeKeys = new Set(checks.flatMap((c) => (c.kind === 'all_items' && c.scope === 'phase' ? c.typeKeys : [])));
  const byRef = (a: Item, b: Item) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });
  const watched = items.filter((i) => !i.deletedAt && typeKeys.has(i.typeKey));
  return {
    current: watched.filter((i) => i.phase === phaseKey && isOpenItem(def, i)).sort(byRef),
    carried: watched.filter((i) => isCarriedOver(def, i, phaseKey)).sort(byRef),
  };
}

/**
 * Éléments couverts par un contrôle `all_items` ou `min_items` (SM-08, D-60 (14), ARB-I-17) : sert au seul service
 * d'accès, qui recompte le texte sur les éléments qu'un compte à lecture partielle lit. Rangé à part du résultat
 * (jamais sérialisé, jamais gardé avec une décision, absent des contrats) : la clé est le résultat lui-même.
 */
export interface CheckCoverage {
  /** `deliverables` (SM-17) et `meetings` (SM-20) : documents ou réunions attendus, comptés un par un (`docs`), jamais par élément. */
  kind: 'all_items' | 'min_items' | 'deliverables' | 'meetings';
  /** Tous les éléments concernés, et ceux qui satisfont la condition. */
  ids: string[];
  matchingIds: string[];
  min: number;
  /** `deliverables` et `meetings` : pour chaque document ou réunion obligatoire, les éléments qui le fournissent ou le tiennent. */
  docs?: { matchingIds: string[] }[];
}
const coverage = new WeakMap<object, CheckCoverage>();
export const checkCoverage = (result: object): CheckCoverage | undefined => coverage.get(result);
/** Déclare la couverture d'un résultat calculé hors de ce fichier (SM-17 : documents attendus). */
export const setCheckCoverage = (result: object, cov: CheckCoverage): void => void coverage.set(result, cov);

export const INCOMPLETE_CHECK = 'Vérification incomplète : votre compte ne lit pas tous les éléments concernés.';

/** Textes d'un contrôle d'éléments, accordés au nombre (jamais « (s) ») ; les anciens textes enregistrés restent reconnus par `ITEM_CHECK_TEXT`. */
// Audit du 18/12/2026 (REG-03) : « 1 sur 8 conformes » devient « 1 élément sur 8 remplit la condition ».
const allItemsDetail = (conform: number, total: number): string =>
  conform === 0
    ? `Aucun élément sur ${total} ne remplit la condition.`
    : `${conform} ${conform > 1 ? 'éléments' : 'élément'} sur ${total} ${conform > 1 ? 'remplissent' : 'remplit'} la condition.`;
const minItemsDetail = (found: number, expected: number): string => `${plural(found, 'élément', 'éléments')} pour ${plural(expected, 'attendu', 'attendus')}.`;

/** Texte d'un contrôle d'éléments quand le compte n'en lit qu'une partie : recompté sur les seuls éléments lus. */
export function partialCheckDetail(cov: CheckCoverage, readable: ReadonlySet<string>): string {
  const total = cov.ids.filter((id) => readable.has(id)).length;
  if (total === 0) return INCOMPLETE_CHECK;
  if (cov.kind === 'deliverables' || cov.kind === 'meetings') {
    const docs = cov.docs ?? [];
    const done = docs.filter((d) => d.matchingIds.some((id) => readable.has(id))).length;
    const word = cov.kind === 'meetings' ? 'tenue' : 'fourni';
    return `${done} sur ${docs.length} ${word}${docs.length > 1 ? 's' : ''}. ${INCOMPLETE_CHECK}`;
  }
  const matching = cov.matchingIds.filter((id) => readable.has(id)).length;
  const text = cov.kind === 'all_items' ? allItemsDetail(matching, total) : minItemsDetail(matching, cov.min);
  return `${text} ${INCOMPLETE_CHECK}`;
}

/** Texte enregistré d'un contrôle d'éléments (décision de jalon) : sans la liste couverte, aucun nombre n'est sûr. */
const ITEM_CHECK_TEXT = /^(Aucun élément concerné\.|\d+ sur \d+ conforme(?:s|\(s\))?\.|\d+ éléments? sur \d+ rempli(?:t|ssent) la condition\.|Aucun élément sur \d+ ne remplit la condition\.|\d+ élément(?:s|\(s\))? pour \d+ attendus?\.|\d+ élément\(s\) pour \d+ attendu\(s\)\.|\d+ sur \d+ (fournis?|tenues?)\.( Manquant(e?s?) : .*)?)$/u;
export const isItemCheckDetail = (detail: string): boolean => ITEM_CHECK_TEXT.test(detail);

const brief = (i: Item) => ({ id: i.id, ref: i.ref, title: i.title });

export function evaluatePhaseCheck(check: PhaseCheck, ctx: CheckContext): CheckResult {
  switch (check.kind) {
    case 'all_items': {
      const list = candidates(check, ctx);
      const failing = list.filter((i) => {
        const type = findType(ctx.def, i.typeKey);
        return !evaluateCondition(check.condition, itemSubject(ctx.def, i), { fields: type?.fields ?? [] }).ok;
      });
      const result: CheckResult = {
        message: check.message,
        ok: failing.length === 0,
        detail: list.length === 0 ? 'Aucun élément concerné.' : allItemsDetail(list.length - failing.length, list.length),
        failing: failing.map(brief),
      };
      const failingIds = new Set(failing.map((i) => i.id));
      coverage.set(result, { kind: 'all_items', ids: list.map((i) => i.id), matchingIds: list.filter((i) => !failingIds.has(i.id)).map((i) => i.id), min: 0 });
      return result;
    }
    case 'min_items': {
      const list = candidates(check, ctx);
      const matching = check.condition
        ? list.filter((i) => evaluateCondition(check.condition!, itemSubject(ctx.def, i), { fields: findType(ctx.def, i.typeKey)?.fields ?? [] }).ok)
        : list;
      const result: CheckResult = {
        message: check.message,
        ok: matching.length >= check.min,
        detail: minItemsDetail(matching.length, check.min),
        failing: [],
      };
      coverage.set(result, { kind: 'min_items', ids: list.map((i) => i.id), matchingIds: matching.map((i) => i.id), min: check.min });
      return result;
    }
    case 'project': {
      const r = evaluateCondition(check.condition, { title: ctx.projectName, state: null, fields: ctx.projectFields }, { fields: ctx.def.projectFields });
      return { message: check.message, ok: r.ok, detail: r.ok ? 'Conforme.' : r.reasons.join(' '), failing: [] };
    }
  }
}

export function evaluateMilestone(milestone: MilestoneDef | undefined, ctx: CheckContext): CheckResult[] {
  return (milestone?.checks ?? []).map((c) => evaluatePhaseCheck(c, ctx));
}

/* ------------------------------------------------ Dates suggérées des jalons (décision R-11, écart EC-38) */

export interface PhaseTiming {
  key: string;
  status: PhaseStatus;
  enteredAt: string | null;
  exitedAt: string | null;
  plannedEnd: string | null;
}

export interface MilestoneSuggestion {
  suggestedEnd: string | null;
  suggestionBasis: string | null;
}

/** Date civile (AAAA-MM-JJ) d'un horodatage, dans le fuseau du poste ; une date civile est rendue telle quelle. */
function civilDate(value: string): string | null {
  if (isIsoDate(value)) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : toIsoDate(d);
}

/**
 * Dates suggérées des jalons de sortie, à partir de la durée indicative de chaque phase déclarée par la méthode
 * (`suggestedDurationDays`). Début d'une phase : son entrée si elle a commencé ; sinon, pour la première phase, la
 * création du projet ; sinon la fin de la phase précédente (passage du jalon, date prévue, ou à défaut sa date
 * suggérée). Une phase passée ou sans durée indicative n'a pas de suggestion. Suggestion seulement : la date prévue
 * du projet n'est jamais modifiée par ce calcul.
 */
export function suggestMilestoneDates(
  def: MethodDefinition,
  phases: readonly PhaseTiming[],
  projectCreatedAt: string,
  /** SM-33 : comment compter la durée de l'étape (unité et calendrier) ; absent ou `null` : jours du calendrier, comme avant. */
  counting?: (phaseKey: string) => StepCounting | null,
): Map<string, MilestoneSuggestion> {
  const out = new Map<string, MilestoneSuggestion>();
  let previousEnd: { date: string; text: string } | null = null;
  def.phases.forEach((phaseDef, i) => {
    const state = phases.find((p) => p.key === phaseDef.key);
    const entered = state?.enteredAt ? civilDate(state.enteredAt) : null;
    const created = i === 0 ? civilDate(projectCreatedAt) : null;
    const start = entered
      ? { date: entered, text: `l’entrée dans l’étape (${formatDateFr(entered)})` }
      : created
        ? { date: created, text: `la création du projet (${formatDateFr(created)})` }
        : previousEnd;
    const n = phaseDef.suggestedDurationDays;
    let suggestion: MilestoneSuggestion = { suggestedEnd: null, suggestionBasis: null };
    if (state?.status !== 'passed' && n && start) {
      const how = counting?.(phaseDef.key) ?? null;
      const end = stepEnd(start.date, n, how);
      if (end) suggestion = { suggestedEnd: end, suggestionBasis: `${stepDurationWords(n, how?.unit ?? 'calendar')} après ${start.text}` };
    }
    out.set(phaseDef.key, suggestion);
    const exited = state?.status === 'passed' && state.exitedAt ? civilDate(state.exitedAt) : null;
    previousEnd = exited
      ? { date: exited, text: `le passage du jalon précédent (${formatDateFr(exited)})` }
      : state?.plannedEnd
        ? { date: state.plannedEnd, text: `la date prévue du jalon précédent (${formatDateFr(state.plannedEnd)})` }
        : suggestion.suggestedEnd
          ? { date: suggestion.suggestedEnd, text: `la date suggérée du jalon précédent (${formatDateFr(suggestion.suggestedEnd)})` }
          : null;
  });
  return out;
}

/* ------------------------------------------------ Points de validation (SM-14, D-139 Q-VALIDATIONS) */

/** Ce que l'état d'un point demande d'une décision (seuls `pointKey` et `kind` sont lus). */
export interface PointDecisionLike {
  pointKey?: string | null;
  kind: MilestoneDecisionKind;
}

const STATE_OF_KIND: Record<MilestoneDecisionKind, PointState> = {
  approved: 'approved',
  approved_with_reserves: 'approved_with_reserves',
  rejected: 'refused',
  derogation: 'derogated',
};

/** Dernière décision d'un point (`decisions` : la plus récente d'abord, comme `PhaseService.decisions`). */
export function pointState(decisions: readonly PointDecisionLike[], pointKey: string): PointState {
  const last = decisions.find((d) => d.pointKey === pointKey);
  return last ? STATE_OF_KIND[last.kind] : 'undecided';
}

/** Un point satisfait le passage : validé, validé avec réserves ou passé par exception justifiée (« refusé » ne le satisfait pas). */
export function isPointSatisfied(state: PointState): boolean {
  return state === 'approved' || state === 'approved_with_reserves' || state === 'derogated';
}

/** Points « obligatoires » de l'étape qui s'appliquent et ne sont pas satisfaits : ce qui empêche la sortie. Un seul parcours des décisions. */
export function missingRequiredPoints(points: readonly PointModel[], decisions: readonly PointDecisionLike[]): PointModel[] {
  const last = new Map<string, MilestoneDecisionKind>();
  for (const d of decisions) if (d.pointKey && !last.has(d.pointKey)) last.set(d.pointKey, d.kind);
  return points.filter((p) => {
    if (p.kind !== 'point' || p.level !== 'required' || !p.appliesByDefault || p.id === null) return false;
    const kind = last.get(p.id);
    return !(kind !== undefined && isPointSatisfied(STATE_OF_KIND[kind]));
  });
}

export interface PointEvaluation {
  checks: CheckResult[];
  /** « Validé » possible sans exception : toujours vrai pour un point « pour information » (il n'arrête rien). */
  canApprove: boolean;
}

/** Prérequis d'un point évalués comme ceux d'une sortie ; seuls ceux d'un point « obligatoire » empêchent de le valider. */
export function evaluatePoint(point: PointModel, ctx: CheckContext): PointEvaluation {
  const checks = point.checks.map((c) => evaluatePhaseCheck(c, ctx));
  return { checks, canApprove: point.level === 'info' || checks.every((c) => c.ok) };
}
