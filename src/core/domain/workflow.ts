/**
 * Moteur de workflow déclaratif (UC-10) : une transition est autorisée si elle est déclarée
 * (ou si le workflow est libre) et si toutes ses conditions sont vraies. Sinon, les raisons
 * du blocage sont retournées pour être présentées à l'utilisateur.
 */
import type { FieldDef, TransitionDef, TransitionEffect, WorkflowDef } from '../contracts/method';
import type { FieldValues, TransitionOption } from '../contracts/entities';
import { canonicalJson } from './canonical';
import { conditionFields, evaluateAll, type ConditionSubject, type LinkedResolver } from './conditions';
import { isEmpty } from './empty';
import { applyFormulas } from './expressions';
import { isRequiredNow, missingRequired } from './field-rules';
import { applyFieldPatch } from './fields';
import { addDays } from './dates';
import { reservationOf, type PassageReserve, type PassageWho } from './passage-who';

export interface TransitionCheck {
  allowed: boolean;
  reasons: string[];
  transition: TransitionDef | null;
  commentRequired: boolean;
  /** Vrai si la transition est prévue, bloquée par ses conditions, et déclarée dérogeable. */
  derogable: boolean;
}

export function stateLabels(workflow: WorkflowDef): Record<string, string> {
  return Object.fromEntries(workflow.states.map((s) => [s.key, s.label]));
}

/**
 * Vrai si la transition s'applique au type d'objet (EC-11) : sans `typeKeys`, à tous les types du workflow. Sans
 * type connu (appelant qui ne le précise pas), la portée n'est pas restreinte.
 */
export function appliesToType(t: TransitionDef, typeKey: string | undefined): boolean {
  return !t.typeKeys || typeKey === undefined || t.typeKeys.includes(typeKey);
}

export function matchingTransitions(workflow: WorkflowDef, from: string | null, to: string, typeKey?: string): TransitionDef[] {
  return (workflow.transitions ?? []).filter(
    (t) => t.to === to && (t.from === '*' || (from !== null && t.from.includes(from))) && appliesToType(t, typeKey),
  );
}

/**
 * Passage sans condition, ni réserve de plus, qui couvre déjà celui-ci et rend ses conditions sans aucun effet : il est essayé avant, ou il demande et écrit la même
 * chose. Sinon la condition choisit au moins ce qui est demandé (commentaire, champs) : rien n'est signalé. `null` : aucun.
 */
export function openPassage(workflow: WorkflowDef, t: TransitionDef): TransitionDef | null {
  const limits = (u: TransitionDef) => canonicalJson(reservationOf(u));
  const open = limits({ from: '*', to: t.to });
  if (!t.conditions?.length && limits(t) === open) return null;
  const rank = workflow.transitions?.indexOf(t) ?? -1;
  const demands = (u: TransitionDef) => canonicalJson([u.commentRequired ?? false, u.ask ?? [], u.set ?? []]);
  const covers = (u: TransitionDef, i: number) =>
    u !== t &&
    (i < rank || demands(u) === demands(t)) &&
    u.to === t.to &&
    !u.conditions?.length &&
    (limits(u) === open || (limits(u) === limits(t) && !!t.conditions?.length)) &&
    (u.from === '*' || (t.from !== '*' && t.from.every((k) => u.from.includes(k)))) &&
    (!u.typeKeys || (t.typeKeys?.every((k) => u.typeKeys!.includes(k)) ?? false));
  return workflow.transitions?.find(covers) ?? null;
}

/**
 * Statuts de départ d'un passage réservé d'où un autre passage, ouvert à tous et sans condition, mène au même statut : la réserve n'y retient
 * personne (D-631). Vide pour un passage non réservé.
 */
export function reserveGaps(workflow: WorkflowDef, t: TransitionDef): string[] {
  const { roles, otherPerson } = reservationOf(t);
  if (!roles.length && !otherPerson) return [];
  const others = (workflow.transitions ?? []).filter((u) => u !== t && u.to === t.to && !u.conditions?.length && !u.roles?.length && !u.otherPerson && (!u.typeKeys || !t.typeKeys || u.typeKeys.some((k) => t.typeKeys!.includes(k))));
  const covers = (u: TransitionDef, key: string) => u.from === '*' || u.from.includes(key);
  return workflow.states.map((s) => s.key).filter((key) => key !== t.to && covers(t, key) && others.some((u) => covers(u, key)));
}

export function checkTransition(
  workflow: WorkflowDef,
  subject: ConditionSubject,
  to: string,
  fields: FieldDef[] = [],
  typeKey?: string,
  /** Objets liés à l'objet évalué, pour les conditions `linked` (fournis par l'appelant). */
  linked?: LinkedResolver,
  /** Qui fait le changement (D-631) ; absent : aucun passage n'est jugé réservé. */
  who?: PassageWho,
): TransitionCheck {
  const labels = stateLabels(workflow);
  const target = workflow.states.find((s) => s.key === to);
  if (!target) return { allowed: false, reasons: [`Statut inconnu : ${to}.`], transition: null, commentRequired: false, derogable: false };
  if (subject.state === to) {
    return { allowed: false, reasons: [`L’élément est déjà au statut « ${target.label} ».`], transition: null, commentRequired: false, derogable: false };
  }
  if (!workflow.transitions) return { allowed: true, reasons: [], transition: null, commentRequired: false, derogable: false };

  const candidates = matchingTransitions(workflow, subject.state, to, typeKey);
  if (candidates.length === 0) {
    const from = subject.state ? labels[subject.state] ?? subject.state : '(aucun)';
    // Transition prévue pour d'autres types du workflow seulement : le dire (EC-11).
    const forOthers = matchingTransitions(workflow, subject.state, to).length > 0;
    return {
      allowed: false,
      reasons: [`Le passage de « ${from} » à « ${target.label} » n’est pas prévu ${forOthers ? 'pour ce type d’élément' : 'par les statuts du type'}.`],
      transition: null,
      commentRequired: false,
      derogable: false,
    };
  }
  // Plusieurs transitions peuvent mener au même état : une seule suffit. Une réserve non remplie, même sans refus, passe après les autres (D-631).
  let noted: TransitionDef | null = null;
  let firstFailure: string[] = [];
  let failed: TransitionDef | null = null;
  for (const t of candidates) {
    const judged = evaluateAll(t.conditions, subject, { fields, stateLabels: labels, ...(linked ? { linked } : {}) });
    const reserved = who?.(t);
    const r = reserved?.blocks ? { ok: false, reasons: [reserved.text, ...judged.reasons] } : judged;
    if (r.ok && !reserved) return { allowed: true, reasons: [], transition: t, commentRequired: t.commentRequired ?? false, derogable: false };
    if (r.ok) noted ??= t;
    else if (firstFailure.length === 0) {
      firstFailure = r.reasons;
      failed = t;
    }
  }
  if (noted) return { allowed: true, reasons: [], transition: noted, commentRequired: noted.commentRequired ?? false, derogable: false };
  const derogableTransition = candidates.find((t) => t.derogable) ?? null;
  return {
    allowed: false,
    reasons: firstFailure,
    transition: derogableTransition ?? failed,
    commentRequired: false,
    derogable: derogableTransition !== null,
  };
}

/** Champs que le statut d'arrivée rend obligatoires et qui manquent (D-595) ; ceux qui manquaient déjà ne bloquent pas le passage. */
export function newlyRequired(fields: readonly FieldDef[], before: ConditionSubject, after: ConditionSubject): string[] {
  const keys = (x: ConditionSubject) => missingRequired(fields, x.fields, x).map((i) => i.path!.slice('fields.'.length));
  const already = new Set(keys(before));
  return keys(after).filter((k) => !already.has(k));
}

/** Jour local et personne qui change le statut, pour les mises à jour automatiques. */
export interface EffectContext {
  today?: string | undefined;
  me?: string | undefined;
  /** Échéance du type, et le jour où elle tombe : le jour demandé, ou le jour de travail suivant du responsable (D-1424). Absent : le jour demandé. */
  due?: { key: string | undefined; on: (day: string, values: FieldValues) => string } | undefined;
}

/** Les mises à jour du passage, puis celles qui suivent le statut (D-1497), sauf sur un champ que le passage écrit déjà. */
export function withEffects(transition: TransitionDef | null, also: readonly TransitionEffect[] = []): Pick<TransitionDef, 'set'> | null {
  const own = transition?.set ?? [];
  const more = also.filter((e) => !own.some((o) => o.field === e.field));
  return more.length ? { set: [...own, ...more] } : transition;
}

/** Valeurs après les mises à jour automatiques du passage (D-596) ; un champ absent du type est ignoré (statuts communs à plusieurs types). */
export function applyTransitionEffects(fields: readonly FieldDef[], transition: Pick<TransitionDef, 'set'> | null, values: FieldValues, who: EffectContext): FieldValues {
  const patch: Record<string, unknown> = {};
  for (const e of transition?.set ?? []) {
    if (!fields.some((f) => f.key === e.field && !f.formula)) continue;
    if (e.onlyIfEmpty && !isEmpty(values[e.field])) continue;
    patch[e.field] = e.to === 'today' ? addDays(who.today!, e.days ?? 0) : e.to === 'me' ? who.me! : e.to === 'clear' ? null : e.value;
  }
  // Une échéance « dans n jours » attend un jour de travail, comme celle d'un automatisme (D-868) ; le responsable a pu être posé juste au-dessus.
  const due = who.due?.key;
  if (due !== undefined && typeof patch[due] === 'string' && (transition?.set ?? []).findLast((e) => e.field === due && (!e.onlyIfEmpty || isEmpty(values[due])))?.days) {
    patch[due] = who.due!.on(patch[due], { ...values, ...(patch as FieldValues) });
  }
  // Une valeur que le champ refuserait est écartée par `applyFieldPatch` : la validation de la méthode l'a déjà interdite.
  return Object.keys(patch).length ? applyFieldPatch([...fields], values, patch).values : values;
}

/** Jour et personne fictifs : seul compte le fait que le champ sera rempli. */
const SOMEONE: EffectContext = { today: '2000-01-01', me: '—' };

/**
 * Champs à demander pour ce passage (D-596) : ceux de la transition que le type possède, puis ceux que l'élément devra avoir une fois
 * les réponses et les mises à jour posées, au statut d'arrivée. Un champ qui manquait déjà n'est pas demandé. `answers` : réponses
 * déjà données ; un champ exigé à cause d'elles s'ajoute, et y reste une fois rempli.
 */
export function transitionAsks(t: TransitionDef | null, subject: ConditionSubject, to: string, fields: readonly FieldDef[], answers: Record<string, unknown> = {}): NonNullable<TransitionOption['ask']> {
  const answered = Object.keys(answers).length ? applyFieldPatch([...fields], subject.fields, answers).values : subject.fields;
  const after = applyFormulas([...fields], applyTransitionEffects(fields, t, answered, SOMEONE), subject.title);
  const written = new Set((t?.set ?? []).map((e) => e.field));
  const already = new Set(missingRequired(fields, subject.fields, subject).map((i) => i.path));
  const required = fields
    .filter((f) => !f.formula && !written.has(f.key) && isEmpty(subject.fields[f.key]) && !already.has(`fields.${f.key}`) && isRequiredNow(f, fields, after, { title: subject.title, state: to }))
    .map((f) => f.key);
  const declared = (t?.ask ?? []).filter((a) => fields.some((f) => f.key === a.field)).map((a) => ({ field: a.field, required: a.required === true }));
  return [
    ...declared.map((a) => (required.includes(a.field) ? { ...a, required: true } : a)),
    ...required.filter((k) => !declared.some((a) => a.field === k)).map((field) => ({ field, required: true })),
  ];
}

/**
 * Champs à demander au fil de la saisie : ceux de l'option lue, puis ceux que les réponses rendent obligatoires. Les conditions sur les
 * éléments liés ne se jugent pas ici : la partie locale décide.
 */
export function asksWithAnswers(workflow: WorkflowDef, type: { key: string; fields: FieldDef[] }, subject: ConditionSubject, option: Pick<TransitionOption, 'to' | 'ask' | 'unmet'>, answers: Record<string, unknown>): NonNullable<TransitionOption['ask']> {
  const values = applyFieldPatch(type.fields, subject.fields, answers).values;
  const { transition } = checkTransition(workflow, { ...subject, fields: values }, option.to, type.fields, type.key, undefined, unmetWho(workflow, option.unmet));
  const now = transitionAsks(transition, subject, option.to, type.fields, answers);
  const base = option.ask ?? [];
  return [...base, ...now.filter((a) => a.required && !base.some((b) => b.field === a.field))];
}

/** Les réserves déjà jugées par la partie locale, pour rejuger un passage à l'écran avec les réponses. */
export function unmetWho(workflow: WorkflowDef, unmet: TransitionOption['unmet']): PassageWho | undefined {
  if (!unmet) return undefined;
  const said: PassageReserve = { text: '', blocks: unmet.blocks };
  return (t) => (unmet.passages.includes(workflow.transitions?.indexOf(t) ?? -1) ? said : null);
}

/** Passage bloqué seulement par des conditions qui lisent un champ demandé : la réponse peut les remplir (D-596). */
function answerable(candidates: readonly TransitionDef[], subject: ConditionSubject, ctx: Parameters<typeof evaluateAll>[2], who?: PassageWho): TransitionDef | null {
  const open = candidates.filter((t) => {
    const asked = new Set(t.ask?.map((a) => a.field));
    return asked.size > 0 && !who?.(t)?.blocks && evaluateAll((t.conditions ?? []).filter((c) => !conditionFields(c).some((k) => asked.has(k))), subject, ctx).ok;
  });
  return open.find((t) => !who?.(t)) ?? open[0] ?? null;
}

/** Passage qui se fait d'un clic : permis, sans commentaire ni champ à demander, sans rien à dire avant. */
export const isDirectTransition = (o: TransitionOption): boolean => o.allowed && !o.commentRequired && !o.ask?.length && !o.warning;

/** Transitions présentées à l'utilisateur depuis l'état courant, autorisées ou non avec raisons. */
export function transitionOptions(workflow: WorkflowDef, subject: ConditionSubject, fields: FieldDef[] = [], typeKey?: string, linked?: LinkedResolver, who?: PassageWho): TransitionOption[] {
  const options: TransitionOption[] = [];
  for (const state of workflow.states) {
    if (state.key === subject.state) continue;
    const declared = workflow.transitions ? matchingTransitions(workflow, subject.state, state.key, typeKey) : [];
    if (workflow.transitions && declared.length === 0) continue; // non prévu (pour ce type) : pas proposé
    const check = checkTransition(workflow, subject, state.key, fields, typeKey, linked, who);
    const open = check.allowed ? null : answerable(declared, subject, { fields, stateLabels: stateLabels(workflow), ...(linked ? { linked } : {}) }, who);
    const passage = open ?? (check.allowed ? check.transition : null);
    const reserved = passage && who?.(passage);
    const unmet = who ? declared.filter((t) => who(t)) : [];
    const ask = transitionAsks(open ?? check.transition, subject, state.key, fields);
    options.push({
      to: state.key,
      label: declared.find((t) => t.label)?.label ?? state.label,
      allowed: check.allowed || open !== null,
      commentRequired: check.commentRequired || declared.some((t) => t.commentRequired),
      reasons: open ? [] : check.reasons,
      derogable: check.derogable,
      ...(ask.length ? { ask } : {}),
      ...(reserved ? { reserved: reserved.text } : {}),
      ...(unmet.length ? { unmet: { passages: unmet.map((t) => workflow.transitions!.indexOf(t)), blocks: who!(unmet[0]!)!.blocks } } : {}),
    });
  }
  return options;
}
