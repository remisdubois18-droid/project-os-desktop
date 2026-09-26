/**
 * Évaluation des prérequis de jalon (UC-20) et de clôture (UC-22), en logique pure.
 * Le résultat explique chaque prérequis et cite les objets qui l'empêchent : jamais de blocage muet.
 */
import type { CheckResult, FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition, MilestoneDef, PhaseCheck } from '../contracts/method';
import { evaluateCondition, type ConditionSubject } from './conditions';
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
