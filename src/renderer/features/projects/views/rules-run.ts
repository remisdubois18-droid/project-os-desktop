/**
 * Suite d'exécution des règles automatiques du Kanban (T12a, UC-37, UC-42) : sans React, `call` injecté, ne lève jamais. Modèle : `automation-run.ts`
 * de T11 (**pas de second moteur** : le socle d'événements, la lecture du tableau et l'état des cartes sont ceux de T11).
 *
 * Réagit à **un événement publié par la personne** (le concentrateur de T11 ne remet rien d'autre à un abonné). Ordre fixe :
 * (a) la pause, la carte (supprimée, archivée, à étapes), puis toutes les règles du tableau sont **jugées sur l'état de la carte au moment du geste**
 *     — avant qu'aucune n'agisse : ce que fait une règle ne réveille donc jamais une autre règle (boucle impossible) ;
 * (b) pour chaque règle retenue, dans l'ordre (rang puis identifiant) : garde-fous (plafond de l'heure compris), droits **déjà lus** (jamais d'appel d'une
 *     méthode refusée), `rule.begin`, les actions par les méthodes existantes, `rule.finish` ;
 * (c) une règle qui ne peut pas agir laisse une ligne « sautée » avec sa raison de la liste fermée ; le geste de la personne, lui, est déjà écrit et continue.
 * Les écritures de la règle sont des appels directs : **aucun événement n'est publié** (origine `rule` jamais remise). Une règle ne change jamais
 * l'échéance, le responsable ni l'étape. S'arrête au premier refus de confirmation de prêt au lieu de le répéter.
 */
import type { RulesState, RuleRecord } from '../../../../core/contracts/api/rules';
import type { CardEventKind } from '../../../../core/domain/automation-events';
import {
  byRuleOrder,
  guard,
  matches,
  type RuleAction,
  type RuleCardView,
  type SkipReason,
} from '../../../../core/domain/automation-rules';
import { LENT_REASON, columnOf, planCard, type ButtonContext, type RunCall } from './automation-run';

export type { RunCall };

/** Droits **déjà lus** sans trace : la suite n'appelle jamais une méthode qu'ils refusent. `partial` compte pour « non ». */
export interface RuleRights {
  place: boolean;
  setDone: boolean;
  labels: boolean;
  archive: boolean;
  comment: boolean;
  /** `rule.begin`, `rule.finish` et `rule.skip` : sans eux, rien n'est tenté (une règle n'agit jamais sans laisser sa trace). */
  trace: boolean;
}

export interface RuleEventInput {
  kind: CardEventKind;
  itemId: string;
  /** Étiquette posée (pose d'étiquette seulement). */
  labelId?: string | undefined;
}

export type RuleOutcomeStatus = 'done' | 'partial' | 'skipped' | 'nothing' | 'stopped';
export interface RuleOutcome {
  ruleId: string;
  status: RuleOutcomeStatus;
  reason: SkipReason | null;
}

export interface RulesRunResult {
  outcomes: RuleOutcome[];
  /** `true` : le plafond de l'heure a coupé au moins une règle pendant ce passage. */
  capped: boolean;
  /** Nombre d'actions de règles commencées pendant ce passage. */
  started: number;
}

export const errOf = (e: unknown): { code: string | null; reason: string | null } => {
  const err = e as { code?: unknown; details?: { reason?: unknown; why?: unknown } | null };
  return { code: typeof err?.code === 'string' ? err.code : null, reason: typeof err?.details?.reason === 'string' ? err.details.reason : typeof err?.details?.why === 'string' ? err.details.why : null };
};

/** Raison de la liste fermée d'après un échec d'écriture. */
export function reasonOf(e: unknown): SkipReason {
  const x = errOf(e);
  if (x.reason === LENT_REASON) return 'lent';
  if (x.code === 'FORBIDDEN') return 'rights';
  return 'cardGone';
}

/** Droit que demande une action. */
export const needs = (a: RuleAction, r: RuleRights): boolean => {
  switch (a.kind) {
    case 'move':
      return r.place;
    case 'done':
      return r.setDone;
    case 'label':
      return r.labels;
    case 'archive':
      return r.archive;
    case 'comment':
      return r.comment;
  }
};

export type Applied = 'changed' | 'unchanged' | { skip: SkipReason };

/** Applique une action sur la carte ; lève en cas d'échec d'écriture. `unchanged` : l'état demandé est déjà là (rien n'est écrit). */
export async function applyAction(call: RunCall, ctx: ButtonContext, itemId: string, a: RuleAction): Promise<Applied> {
  switch (a.kind) {
    case 'move': {
      const col = ctx.columns.find((c) => c.id === a.column);
      if (!col || col.archived) return { skip: 'columnGone' };
      if (columnOf(ctx, itemId) === a.column) return 'unchanged';
      await call('board.placeCard', { itemId, viewKey: ctx.viewKey, columnId: a.column });
      ctx.placements.set(itemId, a.column);
      return 'changed';
    }
    case 'done': {
      if (ctx.doneIds.has(itemId) === a.done) return 'unchanged';
      await call('board.setDone', { itemId, done: a.done });
      if (a.done) ctx.doneIds.add(itemId);
      else ctx.doneIds.delete(itemId);
      return 'changed';
    }
    case 'label': {
      const label = ctx.labels.find((l) => l.id === a.label);
      if (!label) return { skip: 'labelGone' };
      const has = ctx.assignments.some((x) => x.itemId === itemId && x.labelId === label.id);
      if ((a.mode === 'add') === has) return 'unchanged';
      await call(a.mode === 'add' ? 'label.attach' : 'label.detach', { itemId, labelId: label.id });
      if (a.mode === 'add') ctx.assignments.push({ itemId, labelId: label.id });
      else ctx.assignments = ctx.assignments.filter((x) => !(x.itemId === itemId && x.labelId === label.id));
      return 'changed';
    }
    case 'archive': {
      await call('board.archiveCards', { projectId: ctx.projectId, viewKey: ctx.viewKey, itemIds: [itemId] });
      ctx.archivedCards.add(itemId);
      return 'changed';
    }
    case 'comment': {
      await call('comment.add', { itemId, text: a.text });
      return 'changed';
    }
  }
}

/** Actions qui changeraient vraiment quelque chose : celles dont l'état demandé n'est pas déjà là (un commentaire et un archivage changent toujours). */
export function pendingActions(ctx: ButtonContext, itemId: string, actions: readonly RuleAction[]): RuleAction[] {
  return actions.filter((x) => {
    if (x.kind === 'move') return columnOf(ctx, itemId) !== x.column || !ctx.columns.some((c) => c.id === x.column && !c.archived);
    if (x.kind === 'done') return ctx.doneIds.has(itemId) !== x.done;
    if (x.kind === 'label') return !ctx.labels.some((l) => l.id === x.label) || ctx.assignments.some((y) => y.itemId === itemId && y.labelId === x.label) !== (x.mode === 'add');
    return true;
  });
}

/** Ce que la règle sait de la carte, d'après l'état lu (jamais l'horloge). */
export function cardViewOf(ctx: ButtonContext, itemId: string): RuleCardView {
  return {
    columnId: columnOf(ctx, itemId),
    done: ctx.doneIds.has(itemId),
    labelIds: new Set(ctx.assignments.filter((x) => x.itemId === itemId).map((x) => x.labelId)),
  };
}

/** Règles du tableau qui s'appliquent à cet événement, **jugées maintenant** sur l'état de la carte (avant qu'aucune n'agisse). */
export function rulesMatching(state: RulesState, viewKey: string, ctx: ButtonContext, event: RuleEventInput): RuleRecord[] {
  const view = cardViewOf(ctx, event.itemId);
  return byRuleOrder(state.rules.filter((r) => r.viewKey === viewKey))
    .filter((r) => r.archivedAt === null && r.enabled && r.problem === null && r.spec !== null)
    .filter((r) => matches(r.spec!, { kind: event.kind, labelId: event.labelId }, view));
}

/** Suite complète pour un événement de la personne. Ne lève jamais. */
export async function runRulesForEvent(
  call: RunCall,
  ctx: ButtonContext,
  a: { state: RulesState; event: RuleEventInput; rights: RuleRights; station: string },
): Promise<RulesRunResult> {
  const result: RulesRunResult = { outcomes: [], capped: false, started: 0 };
  const item = ctx.items.find((i) => i.id === a.event.itemId);
  if (!item || a.state.paused) return result;
  const card = planCard(ctx, item);
  if (card.deleted || card.archived) return result;
  // (a) Jugé AVANT qu'aucune règle n'agisse : rien de ce que fait une règle n'en réveille une autre.
  const chosen = rulesMatching(a.state, ctx.viewKey, ctx, a.event);
  let used = a.state.usedInHour;
  let stopped = false;
  const trace = async (fn: () => Promise<unknown>): Promise<boolean> => {
    try {
      await fn();
      return true;
    } catch (e) {
      if (errOf(e).reason === LENT_REASON) stopped = true;
      return false;
    }
  };
  const skip = async (rule: RuleRecord, reason: SkipReason): Promise<void> => {
    result.outcomes.push({ ruleId: rule.id, status: 'skipped', reason });
    if (!a.rights.trace) return;
    await trace(() => call('rule.skip', { projectId: ctx.projectId, ruleId: rule.id, cardId: item.id, reason, station: a.station }));
  };
  for (const rule of chosen) {
    if (stopped) {
      result.outcomes.push({ ruleId: rule.id, status: 'stopped', reason: 'lent' });
      continue;
    }
    // (b) Garde-fous de la règle : carte à étapes (sautée, dite), plafond de l'heure.
    const verdict = guard({ origin: 'person', paused: false, enabled: true, archived: false, readable: true, cardOnSteps: card.onSteps, usedInHour: used, cap: a.state.capPerHour });
    if (!verdict.run) {
      if (verdict.why === 'steps') await skip(rule, 'steps');
      else if (verdict.why === 'cap') {
        result.capped = true;
        await skip(rule, 'cap');
      }
      continue;
    }
    const actions = rule.spec!.then;
    const allowed = actions.filter((x) => needs(x, a.rights));
    if (!a.rights.trace || allowed.length === 0) {
      // Aucun droit pour aucune action (ou pas de droit de laisser une trace) : jamais d'appel refusé ; la raison est dite quand on peut la tracer.
      if (a.rights.trace) await skip(rule, 'rights');
      else result.outcomes.push({ ruleId: rule.id, status: 'skipped', reason: 'rights' });
      continue;
    }
    // Rien à faire (tout est déjà dans l'état demandé) : ni exécution ni ligne — cela ne consomme pas le plafond.
    const todo = pendingActions(ctx, item.id, allowed);
    if (todo.length === 0 && allowed.length === actions.length) {
      result.outcomes.push({ ruleId: rule.id, status: 'nothing', reason: null });
      continue;
    }
    let run: { id: string } | null = null;
    try {
      run = (await call('rule.begin', { projectId: ctx.projectId, ruleId: rule.id, cardId: item.id, station: a.station })) as { id: string };
    } catch (e) {
      const x = errOf(e);
      if (x.reason === LENT_REASON) {
        stopped = true;
        result.outcomes.push({ ruleId: rule.id, status: 'stopped', reason: 'lent' });
      } else if (x.reason === 'cap') {
        result.capped = true;
        await skip(rule, 'cap');
      } else result.outcomes.push({ ruleId: rule.id, status: 'skipped', reason: x.reason === 'card' ? 'cardGone' : 'rights' });
      continue;
    }
    used += 1;
    result.started += 1;
    let reason: SkipReason | null = allowed.length < actions.length ? 'rights' : null;
    for (const action of allowed) {
      try {
        const done = await applyAction(call, ctx, item.id, action);
        if (typeof done === 'object') reason ??= done.skip;
        if (action.kind === 'archive' && done === 'changed') break; // une carte archivée n'est plus touchée par les actions suivantes
      } catch (e) {
        reason = reasonOf(e);
        if (reason === 'lent') stopped = true;
        break;
      }
    }
    const status = reason === null ? 'done' : 'partial';
    await trace(() => call('rule.finish', { projectId: ctx.projectId, runId: run!.id, status, ...(reason !== null ? { reason } : {}) }));
    result.outcomes.push({ ruleId: rule.id, status, reason });
  }
  return result;
}
