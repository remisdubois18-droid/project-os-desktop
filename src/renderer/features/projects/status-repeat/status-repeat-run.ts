/**
 * BAO-18, étape A — suite de l'échéance qui se répète d'une **action à statuts** (UC-16 ; UC-36, UC-42) : sans React, `call` injecté (un essai la rejoue
 * contre le vrai module, avec deux postes), tout échec est dans `failures`. Modèle : `views/automation-due.ts` (T11b), **sans l'archivage** :
 * l'action terminée reste telle quelle (statut, commentaires, cases, historique), jamais archivée ni modifiée (réponse du propriétaire, D-259).
 *
 * Ordre fixe : (a) tout se vérifie avant d'écrire (statut terminé, dates) ; (b) `automation.beginRun` (clé = série + ancienne échéance :
 * deux postes, deux gestes → une seule avance) ; (c) l'action suivante par la recette de la copie (T5a : titre, champs, étiquettes, cases décochées),
 * rangée sous l'action terminée ; `items.create` lui donne le **statut de départ** de la méthode ; (e) `automation.finishRun` avec `nextCard` (la série
 * passe à l'action neuve). **Aucune méthode du serveur n'enchaîne ces gestes** : ce sont des appels existants, faits par l'écran de la personne qui vient de
 * passer l'action à un statut terminé (ou qui clique « Créer l'action suivante »). Rien ne tourne en arrière-plan.
 */
import type { AutomationState, RunRecord, StartedRun } from '../../../../core/contracts/api/automations';
import type { BoardState } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { asNew } from '../../../../core/domain/happened-fields';
import { advanceScheduling, type RepeatRule } from '../../../../core/domain/automation-dates';
import { serializeEffects, type RunEffects } from '../../../../core/domain/automation-steps';
import { layoutFromBoard, stateOfColumn, statusColumnOf, type StatusLayout } from '../../../../core/domain/board-status';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { isDoneStatus, isStatusType, nextActionFields, NOT_AT_DONE_STATE, planNextAction } from '../../../../core/domain/status-repeat';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import type { ButtonContext } from '../views/automation-run';
import { passFollow, repeatShare } from '../transfer/carry-over';
import { planCopyPlacements, runCardCopy, type CopyCall, type CopyPlacement } from '../views/card-copy-run';
import { STATUS_UNDO_ALREADY, STATUS_UNDO_CHANGED, STATUS_UNDO_NEWER, STATUS_UNDO_KEPT } from './status-repeat-messages';

export type StatusCall = CopyCall;

export interface StatusFailure {
  stage: 'begin' | 'create' | 'place' | 'copy' | 'finish';
  message: string;
  reason: string | null;
}

export interface StatusRepeatResult {
  /** `false` : rien n'a été écrit. L'action terminée reste telle quelle. */
  started: boolean;
  refusal: string | null;
  run: RunRecord | null;
  status: 'done' | 'partial' | null;
  /** L'action suivante : créée (statut de départ), ou revenue de la corbeille et reprise telle quelle (`reused`). */
  next: Item | null;
  reused?: true;
  /** Version de l'action suivante après la dernière écriture de la suite : « Annuler » ne la retire que si elle n'a pas changé depuis. */
  nextRev: number | null;
  nextDue: string | null;
  skipped: number;
  /** `true` : le parent de l'action terminée a été refusé (supprimé…) ; l'action suivante est à la racine (FINITIONS-D280 F3, BAO-18-D4). */
  parentDropped: boolean;
  counted?: { origin: string };
  failures: StatusFailure[];
  effects: RunEffects;
}

export interface StatusRepeatArgs {
  ctx: ButtonContext;
  /** L'action qui vient de passer à un statut terminé, relue (`items.get`). */
  item: Item;
  series: string;
  rule: RepeatRule;
  /** AAAA-MM-JJ, passé par l'écran : jamais lu ici. */
  today: string;
  station: string;
}

const errOf = (e: unknown): { message: string; reason: string | null } => {
  const err = e as { message?: unknown; details?: { reason?: unknown } | null };
  return { message: typeof err?.message === 'string' ? err.message : 'Échec inattendu.', reason: typeof err?.details?.reason === 'string' ? err.details.reason : null };
};

const empty = (refusal: string | null): StatusRepeatResult => ({ started: false, refusal, run: null, status: null, next: null, nextRev: null, nextDue: null, skipped: 0, parentDropped: false, failures: [], effects: { cards: [] } });

export async function runStatusRepeat(call: StatusCall, a: StatusRepeatArgs): Promise<StatusRepeatResult> {
  const { ctx, item } = a;
  // (a) Avant toute écriture.
  if (!isDoneStatus(ctx.def, item.typeKey, item.state)) return empty(NOT_AT_DONE_STATE);
  const plan = planNextAction(ctx.def, item, a.rule, a.today, ctx.dueDays);
  if (!plan.ok) return empty(plan.why);
  const type = findType(ctx.def, item.typeKey)!;
  const oldDue = item.fields[plan.dueKey] as string;
  const result = empty(null);
  result.nextDue = plan.due;
  result.skipped = plan.skipped;
  if (plan.counted) result.counted = plan.counted;

  // (b) Réclamer l'exécution : refusée si la clé existe déjà, si la répétition ou le projet est en pause, si l'action n'est plus à un statut terminé…
  let run: StartedRun;
  try {
    run = (await call('automation.beginRun', { projectId: ctx.projectId, sourceKind: 'due', sourceId: a.series, cardId: item.id, occurrenceOn: oldDue, today: a.today, station: a.station })) as StartedRun;
  } catch (e) {
    const f = errOf(e);
    return { ...empty(f.message), failures: [{ stage: 'begin', message: f.message, reason: f.reason }] };
  }
  result.started = true;
  result.run = run;
  if (run.returned) {
    await passFollow(call, item.id, run.returned);
    return reuseNext(call, ctx.projectId, run, run.returned, result);
  }

  // (c) L'action suivante : la recette de la copie, avec l'échéance (et le début, la contrainte de date, la date limite) suivants, rangée juste sous l'action terminée. Le statut n'est pas dans la
  // recette : `items.create` pose le statut de départ de la méthode.
  let placement = null as Parameters<typeof runCardCopy>[3];
  try {
    const board = (await call('board.get', { projectId: ctx.projectId, viewKey: ctx.viewKey })) as BoardState;
    const archivedColumnIds = new Set(ctx.columns.filter((c) => c.archived).map((c) => c.id));
    const types = new Set(ctx.def.views.find((v) => v.key === ctx.viewKey)?.typeKeys ?? []);
    const plans = planCopyPlacements(
      {
        viewKey: ctx.viewKey,
        columns: board.columns.map((c) => ({ id: c.id, label: c.label, rank: c.rank })),
        placements: board.placements.map((p) => ({ itemId: p.itemId, columnId: p.columnId })),
        limits: (board.limits ?? []).map((l) => ({ columnKey: l.columnKey, limit: l.limit })),
        archivedColumnIds,
        archivedCardIds: ctx.archivedCards,
        intakeId: ctx.intakeId,
        items: ctx.items.filter((i) => types.has(i.typeKey)),
        doneIds: ctx.doneIds,
      },
      [item.id],
    );
    placement = nextPlacement(plans.byOriginal.get(item.id) ?? null, layoutFromBoard(board, archivedColumnIds), findWorkflow(ctx.def, item.typeKey)?.initial ?? null);
  } catch (e) {
    const f = errOf(e);
    result.failures.push({ stage: 'place', message: f.message, reason: f.reason });
  }
  // L'élément parent de l'action terminée est repris (BAO-18-D4) ; s'il est refusé, l'action suivante est créée à la racine et le résultat le dit.
  const copy = await runCardCopy(call, asNew(ctx.def, { ...item, fields: nextActionFields(item.fields, plan) }), type, placement, { keepParent: true, scheduling: advanceScheduling(schedulingOf(item), oldDue, plan.due) });
  result.parentDropped = copy.parentDropped === true;
  for (const f of copy.failures) result.failures.push({ stage: f.stage === 'create' ? 'create' : f.stage === 'place' ? 'place' : 'copy', message: f.message, reason: f.reason });
  result.next = copy.item;
  if (copy.item) {
    try {
      const why = await repeatShare(call, ctx.def, item, copy.item);
      if (why) result.failures.push({ stage: 'copy', message: why, reason: null });
    } catch (e) {
      const f = errOf(e);
      result.failures.push({ stage: 'copy', message: f.message, reason: f.reason });
    }
    await passFollow(call, item.id, copy.item.id);
    try {
      const fresh = (await call('items.get', { id: copy.item.id })) as Item;
      result.next = fresh;
      result.nextRev = fresh.rev;
    } catch {
      result.nextRev = null;
    }
  }

  // (e) Le bilan : la série passe à l'action suivante seulement si elle existe. L'action terminée n'est jamais citée comme changée.
  const effects: RunEffects = { cards: copy.item ? [{ id: copy.item.id, created: true, changes: [] }] : [] };
  result.effects = effects;
  result.status = copy.item !== null && result.failures.length === 0 ? 'done' : 'partial';
  try {
    result.run = (await call('automation.finishRun', {
      projectId: ctx.projectId,
      runId: run.id,
      status: result.status,
      effects: serializeEffects(effects),
      ...(copy.item ? { nextCard: copy.item.id } : {}),
    })) as RunRecord;
  } catch (e) {
    const f = errOf(e);
    result.failures.push({ stage: 'finish', message: f.message, reason: f.reason });
    result.status = null;
  }
  return result;
}

/**
 * Une colonne qui porte un statut ne reçoit pas l'action suivante, qui repart au statut de départ : elle va dans la colonne de ce statut, ou
 * avec les cartes nouvelles s'il n'en a pas. Sinon l'Historique dirait « placée dans « Terminée » » d'une action à faire. Une colonne libre se garde.
 */
function nextPlacement(under: CopyPlacement | null, layout: StatusLayout | null, start: string | null): CopyPlacement | null {
  if (!under?.columnId || !layout || stateOfColumn(layout, under.columnId) === null) return under;
  return { ...under, columnId: statusColumnOf(layout, start) ?? null };
}

/**
 * L'action suivante d'une avance annulée est revenue dans le projet : la répétition continue avec elle, telle qu'elle est (D-564). Un refus lève :
 * le lot ne garde alors rien, l'action peut avancer plus tard.
 */
async function reuseNext(call: StatusCall, projectId: string, run: RunRecord, nextId: string, result: StatusRepeatResult): Promise<StatusRepeatResult> {
  const next = (await call('items.get', { id: nextId })) as Item;
  const done = (await call('automation.finishRun', { projectId, runId: run.id, status: 'done', effects: serializeEffects(result.effects), nextCard: next.id })) as RunRecord;
  return { ...result, run: done, status: 'done', next, nextRev: next.rev, reused: true };
}

/**
 * Version d'une action juste créée par `items.create` (`core/items.ts` : `rev` = 1). La suite ne la fait pas monter (rangement, étiquettes et cases ne
 * changent pas la version) : une action suivante encore à cette version n'a changé ni de titre, ni d'informations, ni de statut depuis sa création. Sert
 * à « Annuler » depuis la fenêtre « Boutons et cartes qui se répètent… », qui n'a pas gardé la version lue juste après la création.
 */
export const CREATED_REV = 1;

/** L'action suivante créée par une exécution (bilan `effects`), ou `null`. */
export function createdNextOf(run: RunRecord): string | null {
  return run.effects?.cards.find((c) => c.created)?.id ?? null;
}

/** Vrai si l'exécution est l'avance d'une échéance sur une action à statuts (l'action terminée, ou à défaut l'action suivante, est lue sur le tableau). */
export function isStatusRun(def: MethodDefinition, items: readonly { id: string; typeKey: string }[], run: RunRecord): boolean {
  if (run.sourceKind !== 'due') return false;
  const next = createdNextOf(run);
  const card = items.find((i) => i.id === run.cardId) ?? items.find((i) => i.id === next);
  return !!card && isStatusType(findType(def, card.typeKey));
}

/** Ce qu'il faut pour annuler tout de suite : l'exécution, l'action suivante et sa version au moment de la création. */
export interface StatusUndoInfo {
  run: RunRecord;
  nextId: string;
  nextRef: string;
  nextRev: number | null;
}

export interface StatusUndoResult {
  /** `true` : la répétition est revenue sur l'action terminée. */
  ok: boolean;
  /** Phrase à dire quand rien n'a été retiré (ou seulement en partie). */
  why: string | null;
  /** `true` : l'action suivante est dans la corbeille du projet (restaurable) ; sinon elle reste en place. */
  trashed: boolean;
}

/**
 * « Annuler » : **seulement** si l'action suivante n'a pas changé depuis sa création (même version), l'exécution est marquée annulée (la série revient sur
 * l'action terminée, qui peut avancer de nouveau), puis l'action suivante va à la corbeille (`items.delete`, restaurable). Déjà supprimée par la personne : la
 * série revient quand même, sinon la répétition serait perdue. Reprise au lieu d'être créée (D-564) : elle reste en place. Refusé sans rien écrire si une avance
 * plus récente existe ou si l'action a changé. L'action terminée n'est jamais touchée ; elle est de nouveau suivie si l'action suivante l'était.
 */
export async function undoStatusRepeat(
  call: StatusCall,
  a: { projectId: string; run: RunRecord; nextId: string; nextRev: number | null; state: AutomationState },
): Promise<StatusUndoResult> {
  const occurrence = a.state.dueOccurrences.find((o) => o.id === a.run.id);
  const series = a.state.dueRepeats.find((r) => r.series === a.run.sourceId);
  if (occurrence?.undone) return { ok: false, why: STATUS_UNDO_ALREADY, trashed: false };
  if (occurrence && series && series.cardId !== occurrence.nextCardId) return { ok: false, why: STATUS_UNDO_NEWER, trashed: false };
  let next: Item;
  try {
    next = (await call('items.get', { id: a.nextId })) as Item;
  } catch (e) {
    return { ok: false, why: errOf(e).message, trashed: false };
  }
  const reused = createdNextOf(a.run) !== next.id;
  if (!next.deletedAt && !reused && (a.nextRev === null || next.rev !== a.nextRev)) return { ok: false, why: STATUS_UNDO_CHANGED, trashed: false };
  // La série revient d'abord sur l'action terminée (le service refuse si une avance plus récente existe) ; ensuite seulement l'action suivante va à la corbeille.
  try {
    await call('automation.markUndone', { projectId: a.projectId, runId: a.run.id, status: 'undone', restored: 1 });
  } catch (e) {
    return { ok: false, why: errOf(e).message, trashed: false };
  }
  if (a.run.cardId) await passFollow(call, next.id, a.run.cardId);
  if (next.deletedAt || reused) return { ok: true, why: null, trashed: next.deletedAt !== null };
  try {
    await call('items.delete', { id: next.id, rev: next.rev });
  } catch (e) {
    return { ok: false, why: STATUS_UNDO_KEPT(errOf(e).message), trashed: false };
  }
  return { ok: true, why: null, trashed: true };
}
