/**
 * Suite de l'échéance qui se répète (T11b, UC-16, UC-37, UC-42) : sans React, `call` injecté (un essai la rejoue contre le vrai module),
 * ne lève jamais, tout échec est dans `failures`. Modèle : `card-copy-run.ts` et `automation-run.ts`. **Aucune méthode du serveur n'enchaîne
 * ces gestes** : ce sont des appels de méthodes existantes, faits par l'écran de la personne qui vient de cocher « Terminé ».
 *
 * Décision du propriétaire (D-112, modifiée) : quand la carte d'une série est cochée « Terminé », **l'occurrence du mois est rangée telle
 * quelle** (commentaires, cases cochées, informations : archive de T4, consultable, restaurable, jamais supprimée) et **une seule carte propre**
 * reste sur le tableau : échéance suivante, commentaires vides, cases décochées, titre, étiquettes et champs gardés (la recette de la copie de T5a).
 *
 * Ordre fixe : (a) tout se vérifie **avant d'écrire** (échéance valide, jours) ; (b) `automation.beginRun` (clé = série + ancienne
 * échéance : cocher deux fois la même échéance n'avance qu'une fois) ; (c) la carte propre est créée et rangée sous l'occurrence ; (d) l'occurrence
 * est archivée **seulement si la copie est complète** ; (e) `automation.finishRun` (bilan et carte suivante). Un plantage entre (b) et (e) laisse une
 * ligne « interrompue » : jamais de seconde carte en silence. Aucune écriture d'ici ne publie `card.done` (`call` direct, origine `due-repeat`).
 */
import type { AutomationState, RunRecord, StartedRun } from '../../../../core/contracts/api/automations';
import type { Item } from '../../../../core/contracts/entities';
import { asNew } from '../../../../core/domain/happened-fields';
import { advanceDates, advanceScheduling, advanceWorkdayDates, dueKeyOf, startKeyOf, type RepeatRule } from '../../../../core/domain/automation-dates';
import { templateAssigneeOf } from '../../../../core/domain/automation-repeat';
import { DUE_DAYS_UNREAD, serializeEffects, type RunEffects } from '../../../../core/domain/automation-steps';
import type { BoardState } from '../../../../core/contracts/api/boards';
import { findType } from '../../../../core/domain/method-model';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { passFollow, repeatShare } from '../transfer/carry-over';
import { LENT_REASON, type ButtonContext } from './automation-run';
import { undoRun, type UndoResult } from './automation-undo';
import { planCopyPlacements, runCardCopy, type CopyCall, type CopyResult } from './card-copy-run';
import { dueSkipped, DUE_NO_DATE, DUE_NOT_ON_BOARD, DUE_UNDO_NEWER } from './automation-due-messages';

export type DueCall = CopyCall;

export interface DueFailure {
  stage: 'begin' | 'create' | 'place' | 'copy' | 'archive' | 'finish';
  message: string;
  reason: string | null;
}

export interface DueRunResult {
  /** `false` : rien n'a été écrit (déjà avancé, pause…). La carte reste cochée « Terminé ». */
  started: boolean;
  refusal: string | null;
  run: RunRecord | null;
  status: 'done' | 'partial' | null;
  /** La carte propre qui reste sur le tableau : créée, ou celle d'une avance annulée, revenue des archives et reprise telle quelle (`reused`, D-564). */
  next: Item | null;
  reused?: true;
  nextDue: string | null;
  /** Périodes passées sautées (on était en retard de plusieurs périodes). */
  skipped: number;
  /** CAL-l : échéance « tous les N jours de travail » — d'où viennent les jours comptés. Absent pour les autres cadences. */
  counted?: { origin: string };
  /** `true` : l'occurrence est rangée dans les mois précédents. */
  archived: boolean;
  failures: DueFailure[];
  effects: RunEffects;
}

const errOf = (e: unknown): { message: string; reason: string | null } => {
  const err = e as { message?: unknown; details?: { reason?: unknown } | null };
  return { message: typeof err?.message === 'string' ? err.message : 'Échec inattendu.', reason: typeof err?.details?.reason === 'string' ? err.details.reason : null };
};

const empty = (refusal: string | null): DueRunResult => ({ started: false, refusal, run: null, status: null, next: null, nextDue: null, skipped: 0, archived: false, failures: [], effects: { cards: [] } });

export interface DueArgs {
  ctx: ButtonContext;
  /** La carte qui vient d'être cochée « Terminé », relue (`items.get`). */
  item: Item;
  series: string;
  rule: RepeatRule;
  /** AAAA-MM-JJ, passé par l'écran : jamais lu ici. */
  today: string;
  station: string;
}

/** Relance 1, R4 : une raison de refus se termine par un point final (les raisons qui en ont déjà un restent telles quelles). */
const ended = (why: string): string => (/[.!?…»]$/.test(why) ? why : `${why}.`);

/** Calcul pur de ce que ferait l'avance (sans rien écrire) : la date suivante, ou la phrase qui dit pourquoi pas. */
export function planDue(
  ctx: ButtonContext,
  item: Item,
  rule: RepeatRule,
  today: string,
): { ok: true; due: string; start: string | null; skipped: number; dueKey: string; startKey: string | null; counted?: { origin: string } } | { ok: false; why: string } {
  const type = findType(ctx.def, item.typeKey);
  const dueKey = dueKeyOf(type);
  const startKey = startKeyOf(type);
  const due = dueKey && typeof item.fields[dueKey] === 'string' ? (item.fields[dueKey] as string) : null;
  const start = startKey && typeof item.fields[startKey] === 'string' ? (item.fields[startKey] as string) : null;
  if (!type || type.workflow || !dueKey) return { ok: false, why: DUE_NOT_ON_BOARD };
  if (rule.unit === 'workday') {
    // CAL-l (D-184 QL-1) : les jours de la personne responsable de la carte **créée** (valeur de la carte, sinon valeur par défaut du champ), sinon l'équipe ; jamais deviné.
    if (due === null) return { ok: false, why: DUE_NO_DATE };
    if (!ctx.dueDays) return { ok: false, why: ended(DUE_DAYS_UNREAD) };
    let found: ReturnType<NonNullable<ButtonContext['dueDays']>>;
    try {
      found = ctx.dueDays(templateAssigneeOf(ctx.def, item.typeKey, item.fields));
    } catch {
      return { ok: false, why: ended(DUE_DAYS_UNREAD) };
    }
    if (!found.ok) return { ok: false, why: ended(found.why) };
    const adv = advanceWorkdayDates(found.calendar, rule.every, due, start, today);
    if (!adv.ok) return { ok: false, why: adv.why };
    return { ok: true, due: adv.due, start: adv.start, skipped: adv.skipped, dueKey, startKey, counted: { origin: found.origin } };
  }
  const next = advanceDates(rule, due, start, today);
  if (!next) return { ok: false, why: DUE_NO_DATE };
  return { ok: true, due: next.due, start: next.start, skipped: next.skipped, dueKey, startKey };
}

export async function runDueRepeat(call: DueCall, a: DueArgs): Promise<DueRunResult> {
  const { ctx, item } = a;
  const plan = planDue(ctx, item, a.rule, a.today);
  if (!plan.ok) return empty(plan.why);
  const type = findType(ctx.def, item.typeKey)!;
  const oldDue = item.fields[plan.dueKey] as string;
  const result = empty(null);
  result.nextDue = plan.due;
  result.skipped = plan.skipped;
  if (plan.counted) result.counted = plan.counted;

  // (b) Réclamer l'exécution : refusée si la clé existe déjà (« déjà avancé »), si la répétition est en pause, la carte n'est plus cochée…
  let run: StartedRun;
  try {
    run = (await call('automation.beginRun', { projectId: ctx.projectId, sourceKind: 'due', sourceId: a.series, cardId: item.id, occurrenceOn: oldDue, today: a.today, station: a.station })) as StartedRun;
  } catch (e) {
    const f = errOf(e);
    return { ...empty(f.message), failures: [{ stage: 'begin', message: f.message, reason: f.reason }] };
  }
  result.started = true;
  result.run = run;

  // (c) La carte propre : la recette de la copie (titre, champs, étiquettes, cases décochées ; ni commentaires, ni pièces, ni « Terminé »),
  // avec l'échéance (et le début, la contrainte de date, la date limite) suivants, rangée juste sous l'occurrence.
  const fields = { ...item.fields, [plan.dueKey]: plan.due };
  if (plan.startKey) {
    if (plan.start !== null) fields[plan.startKey] = plan.start;
  }
  let placement = null as Parameters<typeof runCardCopy>[3];
  try {
    const board = (await call('board.get', { projectId: ctx.projectId, viewKey: ctx.viewKey })) as BoardState;
    const types = new Set(ctx.def.views.find((v) => v.key === ctx.viewKey)?.typeKeys ?? []);
    const plans = planCopyPlacements(
      {
        viewKey: ctx.viewKey,
        columns: board.columns.map((c) => ({ id: c.id, label: c.label, rank: c.rank })),
        placements: board.placements.map((p) => ({ itemId: p.itemId, columnId: p.columnId })),
        limits: (board.limits ?? []).map((l) => ({ columnKey: l.columnKey, limit: l.limit })),
        archivedColumnIds: new Set(ctx.columns.filter((c) => c.archived).map((c) => c.id)),
        archivedCardIds: ctx.archivedCards,
        intakeId: ctx.intakeId,
        items: ctx.items.filter((i) => types.has(i.typeKey)),
        doneIds: ctx.doneIds,
      },
      [item.id],
    );
    placement = plans.byOriginal.get(item.id) ?? null;
  } catch (e) {
    const f = errOf(e);
    result.failures.push({ stage: 'place', message: f.message, reason: f.reason });
  }
  if (run.returned) result.reused = true;
  const copy: CopyResult = run.returned
    ? { item: (await call('items.get', { id: run.returned })) as Item, placed: true, labelsTotal: 0, labelsDone: 0, entriesTotal: 0, entriesDone: 0, failures: [] }
    : await runCardCopy(call, asNew(ctx.def, { ...item, fields }), type, placement, { scheduling: advanceScheduling(schedulingOf(item), oldDue, plan.due) });
  for (const f of copy.failures) result.failures.push({ stage: f.stage === 'create' ? 'create' : f.stage === 'place' ? 'place' : 'copy', message: f.message, reason: f.reason });
  if (copy.item && !result.reused) {
    try {
      const why = await repeatShare(call, ctx.def, item, copy.item);
      if (why) result.failures.push({ stage: 'copy', message: why, reason: null });
    } catch (e) {
      const f = errOf(e);
      result.failures.push({ stage: 'copy', message: f.message, reason: f.reason });
    }
  }
  if (copy.item) await passFollow(call, item.id, copy.item.id);
  result.next = copy.item;
  const complete = copy.item !== null && copy.failures.every((f) => f.stage === 'place');

  const cards: RunEffects['cards'] = [];
  if (copy.item && !result.reused) cards.push({ id: copy.item.id, created: true, changes: [] });

  // (d) L'occurrence est rangée telle quelle, seulement si la carte propre est complète : sinon elle reste sur le tableau et la phrase le dit.
  if (complete && !result.failures.some((f) => f.reason === LENT_REASON)) {
    try {
      await call('board.archiveCards', { projectId: ctx.projectId, viewKey: ctx.viewKey, itemIds: [item.id] });
      result.archived = true;
      cards.push({ id: item.id, changes: [{ kind: 'archive', before: false, after: true }] });
    } catch (e) {
      const f = errOf(e);
      result.failures.push({ stage: 'archive', message: f.message, reason: f.reason });
    }
  }

  // (e) Le bilan : la carte suivante n'est donnée que si elle existe.
  const effects: RunEffects = { cards };
  result.effects = effects;
  result.status = result.failures.length === 0 && result.archived ? 'done' : 'partial';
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
 * Annule une avance : l'occurrence rangée revient sur le tableau, la carte propre est rangée à son tour (archivée, jamais supprimée), la série
 * revient sur l'occurrence. Refusée **sans rien écrire** si une occurrence plus récente existe (la série a déjà avancé depuis). Les écritures
 * passent par `call` direct : aucun événement n'est publié, rien ne se redéclenche.
 */
export async function undoDueRun(call: DueCall, a: { ctx: ButtonContext; run: RunRecord; state: AutomationState }): Promise<UndoResult> {
  const occurrence = a.state.dueOccurrences.find((o) => o.id === a.run.id);
  const series = a.state.dueRepeats.find((r) => r.series === a.run.sourceId);
  if (occurrence && series && series.cardId !== occurrence.nextCardId) {
    return { restored: 0, kept: [], commentsLeft: 0, status: 'partly_undone', run: null, failure: DUE_UNDO_NEWER };
  }
  // Suivie, la carte suivante rend le suivi à l'occurrence qui revient.
  if (occurrence?.nextCardId && a.run.cardId) await passFollow(call, occurrence.nextCardId, a.run.cardId);
  return undoRun(call, { ctx: a.ctx, runId: a.run.id, effects: a.run.effects ?? { cards: [] } });
}

export { dueSkipped };
