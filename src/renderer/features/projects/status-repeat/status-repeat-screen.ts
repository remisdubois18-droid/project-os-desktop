/**
 * BAO-18, étape A — côté écran, sans React : créer l'action suivante (`runStatusRepeat`) ou l'annuler
 * (`undoStatusRepeat`). Appelé seulement par le geste d'une personne : un statut terminé choisi dans la fiche (canal `status-events.ts`) ou le bouton
 * « Créer l'action suivante ». Rien ne tourne seul : pas de minuterie, rien application fermée, rien pour ce qu'un autre poste reçoit.
 */
import type { AutomationState, RunRecord } from '../../../../core/contracts/api/automations';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { call, toApiError } from '../../../api/client';
import { LENT_REASON, readButtonContext } from '../views/automation-run';
import { dueLentRefused } from '../views/automation-due-messages';
import { loadDueDays, STATION } from '../views/use-automations';
import { readScreenScope } from '../views/use-current-person';
import { runStatusRepeat, undoStatusRepeat, type StatusCall } from './status-repeat-run';
import { STATUS_PAUSED_NOTE, STATUS_PROJECT_PAUSED_NOTE, STATUS_UNDONE, statusCreated, statusPartial, statusRefused } from './status-repeat-messages';
import { inOneLot } from '../views/one-lot';

/** Ce qu'il faut pour annuler tout de suite : l'exécution, l'action suivante et sa version au moment de la création. */
export interface StatusUndoInfo {
  run: RunRecord;
  nextId: string;
  nextRev: number | null;
}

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
    const undo = out.run && out.next ? { run: out.run, nextId: out.next.id, nextRev: out.nextRev } : null;
    if (out.status === 'done' && out.next) return { text: statusCreated(out.next.ref, out.nextDue!, out.skipped, out.parentDropped), undo };
    return { text: statusPartial(out.next?.ref ?? null, out.failures[0]?.message ?? 'une étape a échoué.', out.parentDropped), undo };
  } catch (e) {
    return { text: statusRefused(toApiError(e).message), undo: null };
  }
}

/** « Annuler » juste après la création. Rend la phrase à dire. */
export async function undoStatus(projectId: string, info: StatusUndoInfo): Promise<string> {
  try {
    const state = (await call('automation.list', { projectId })) as AutomationState;
    const out = await inOneLot((c) => undoStatusRepeat(c, { projectId, run: info.run, nextId: info.nextId, nextRev: info.nextRev, state }));
    return out.ok ? STATUS_UNDONE : (out.why ?? STATUS_UNDONE);
  } catch (e) {
    return toApiError(e).message;
  }
}
