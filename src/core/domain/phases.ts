/**
 * Évaluation des prérequis de jalon (UC-20) et de clôture (UC-22), en logique pure.
 * Le résultat explique chaque prérequis et cite les objets qui l'empêchent : jamais de blocage muet.
 */
import type { CheckResult, FieldValues, Item, PhaseStatus } from '../contracts/entities';
import type { MethodDefinition, MilestoneDef, PhaseCheck } from '../contracts/method';
import { evaluateCondition, type ConditionSubject } from './conditions';
import { addDays, formatDateFr, isIsoDate, toIsoDate } from './dates';
import { findState, findType, findWorkflow } from './method-model';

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

function candidates(check: Extract<PhaseCheck, { typeKeys: string[] }>, ctx: CheckContext): Item[] {
  return ctx.items.filter(
    (i) => !i.deletedAt && check.typeKeys.includes(i.typeKey) && (check.scope === 'project' || ctx.phaseKey === null || i.phase === ctx.phaseKey),
  );
}

const brief = (i: Item) => ({ id: i.id, ref: i.ref, title: i.title });

export function evaluatePhaseCheck(check: PhaseCheck, ctx: CheckContext): CheckResult {
  switch (check.kind) {
    case 'all_items': {
      const list = candidates(check, ctx);
      const failing = list.filter((i) => {
        const type = findType(ctx.def, i.typeKey);
        return !evaluateCondition(check.condition, itemSubject(ctx.def, i), { fields: type?.fields ?? [] }).ok;
      });
      return {
        message: check.message,
        ok: failing.length === 0,
        detail: list.length === 0 ? 'Aucun élément concerné.' : `${list.length - failing.length} sur ${list.length} conforme(s).`,
        failing: failing.map(brief),
      };
    }
    case 'min_items': {
      const list = candidates(check, ctx);
      const matching = check.condition
        ? list.filter((i) => evaluateCondition(check.condition!, itemSubject(ctx.def, i), { fields: findType(ctx.def, i.typeKey)?.fields ?? [] }).ok)
        : list;
      return {
        message: check.message,
        ok: matching.length >= check.min,
        detail: `${matching.length} élément(s) pour ${check.min} attendu(s).`,
        failing: [],
      };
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

const days = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;

/**
 * Dates suggérées des jalons de sortie, à partir de la durée indicative de chaque phase déclarée par la méthode
 * (`suggestedDurationDays`). Début d'une phase : son entrée si elle a commencé ; sinon, pour la première phase, la
 * création du projet ; sinon la fin de la phase précédente (passage du jalon, date prévue, ou à défaut sa date
 * suggérée). Une phase passée ou sans durée indicative n'a pas de suggestion. Suggestion seulement : la date prévue
 * du projet n'est jamais modifiée par ce calcul.
 */
export function suggestMilestoneDates(def: MethodDefinition, phases: readonly PhaseTiming[], projectCreatedAt: string): Map<string, MilestoneSuggestion> {
  const out = new Map<string, MilestoneSuggestion>();
  let previousEnd: { date: string; text: string } | null = null;
  def.phases.forEach((phaseDef, i) => {
    const state = phases.find((p) => p.key === phaseDef.key);
    const entered = state?.enteredAt ? civilDate(state.enteredAt) : null;
    const created = i === 0 ? civilDate(projectCreatedAt) : null;
    const start = entered
      ? { date: entered, text: `l’entrée dans la phase (${formatDateFr(entered)})` }
      : created
        ? { date: created, text: `la création du projet (${formatDateFr(created)})` }
        : previousEnd;
    const n = phaseDef.suggestedDurationDays;
    let suggestion: MilestoneSuggestion = { suggestedEnd: null, suggestionBasis: null };
    if (state?.status !== 'passed' && n && start) {
      suggestion = { suggestedEnd: addDays(start.date, n), suggestionBasis: `${days(n)} après ${start.text}` };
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
