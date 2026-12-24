/**
 * BAO-18, étape A — côté écran, sans React : créer l'action suivante (`runStatusRepeat`) ou l'annuler
 * (`undoStatusRepeat`). Appelé seulement par le geste d'une personne : un statut terminé choisi dans la fiche (canal `status-events.ts`) ou le bouton
 * « Créer l'action suivante ». Rien ne tourne seul : pas de minuterie, rien application fermée, rien pour ce qu'un autre poste reçoit.
 */
import type { AutomationState } from '../../../../core/contracts/api/automations';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { call, toApiError, type CallFn } from '../../../api/client';
import { LENT_REASON, readButtonContext } from '../views/automation-run';
import { dueLentRefused } from '../views/automation-due-messages';
import { loadDueDays, STATION } from '../views/use-automations';
import { readScreenScope } from '../views/use-current-person';
import { runStatusRepeat, undoStatusRepeat, type StatusCall, type StatusUndoInfo, type StatusUndoResult } from './status-repeat-run';
import { nextTrashed, STATUS_PAUSED_NOTE, STATUS_PROJECT_PAUSED_NOTE, statusCreated, statusPartial, statusRefused, statusReused, statusUndone } from './status-repeat-messages';
import { inOneLot } from '../views/one-lot';

export interface StatusNote {
  text: string;
  undo: StatusUndoInfo | null;
}

const screenCall: StatusCall = (m, p) => (call as unknown as (m: string, p: unknown) => Promise<unknown>)(m, p);

/**
 * Crée l'action suivante de l'action `itemId` (qui vient d'être passée à un statut terminé) et rend le message, ou `null` quand il n'y a rien à dire (aucune
 * répétition sur cette action). `stillHere` : l'écran est resté sur ce projet.
 */
export async function advanceStatus(cur: { projectId: string; def: MethodDefinition }, itemId: string, stillHere: () => boolean): Promise<StatusNote | null> {
  try {
    const state = (await call('automation.list', { projectId: cur.projectId })) as AutomationState;
    if (!stillHere()) return null;
    const repeat = state.dueRepeats.find((x) => x.cardId === itemId && x.archivedAt === null);
    if (!repeat) return null;
    if (state.paused) return { text: STATUS_PROJECT_PAUSED_NOTE, undo: null };
    if (repeat.paused) return { text: STATUS_PAUSED_NOTE, undo: null };
    const scope = await readScreenScope();
    const item = (await screenCall('items.get', { id: itemId })) as Item;
    const today = toIsoDate(new Date());
    const dueDays = repeat.unit === 'workday' ? await loadDueDays(today, cur.projectId) : undefined;
    const ctx = await readButtonContext(screenCall, { projectId: cur.projectId, viewKey: repeat.viewKey, def: cur.def, me: scope.me ?? '', withoutTemplates: true, ...(dueDays ? { dueDays } : {}) });
    const out = await inOneLot((c) => runStatusRepeat(c, { ctx, item, series: repeat.series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today, station: STATION }));
    if (!stillHere()) return null;
    if (!out.started) return { text: statusRefused(out.refusal ?? 'la création n’a pas pu démarrer.'), undo: null };
    if (out.failures.some((f) => f.reason === LENT_REASON)) return { text: dueLentRefused, undo: null };
    const undo = out.run && out.next ? { run: out.run, nextId: out.next.id, nextRef: out.next.ref, nextRev: out.nextRev } : null;
    if (out.reused && out.next) return { text: statusReused(out.next.ref), undo };
    if (out.status === 'done' && out.next) return { text: statusCreated(out.next.ref, out.nextDue!, out.skipped, out.parentDropped), undo };
    return { text: statusPartial(out.next?.ref ?? null, out.failures[0]?.message ?? 'une étape a échoué.', out.parentDropped), undo };
  } catch (e) {
    return { text: statusRefused(toApiError(e).message), undo: null };
  }
}

const readState = async (c: StatusCall, projectId: string) => (await c('automation.list', { projectId })) as AutomationState;
const undoNext = (c: StatusCall, projectId: string, { run, nextId, nextRev }: StatusUndoInfo, state: AutomationState): Promise<StatusUndoResult> => undoStatusRepeat(c, { projectId, run, nextId, nextRev, state });

/** « Annuler » l'action suivante seulement. Rend la phrase à dire. */
export async function undoStatus(projectId: string, info: StatusUndoInfo): Promise<string> {
  try {
    return statusUndone(await inOneLot(async (c) => undoNext(c, projectId, info, await readState(c, projectId))));
  } catch (e) {
    return toApiError(e).message;
  }
}

/**
 * Annule, **dans le lot du geste qu'on défait** (liste, Kanban), les actions suivantes qu'il avait fait créer : le statut et la répétition reviennent
 * ensemble ou pas du tout. Rend les phrases à ajouter à celle du geste.
 */
export async function undoWithGesture(inBatch: CallFn, projectId: string, made: readonly (StatusUndoInfo | null)[]): Promise<string[]> {
  const infos = made.filter((x) => x !== null);
  if (infos.length === 0) return [];
  const c = inBatch as unknown as StatusCall;
  // Une seule lecture : chaque action a sa propre série, l'annulation de l'une ne change pas l'état des autres.
  const state = await readState(c, projectId);
  const trashed: string[] = [];
  const kept = new Set<string>();
  for (const info of infos) {
    const out = await undoNext(c, projectId, info, state);
    if (out.trashed) trashed.push(info.nextRef);
    else if (out.why) kept.add(out.why);
  }
  return [nextTrashed(trashed), ...kept].filter(Boolean);
}
