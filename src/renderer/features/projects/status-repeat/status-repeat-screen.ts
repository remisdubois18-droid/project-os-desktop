/**
 * BAO-18, étape A — côté écran, sans React : lire les droits **sans trace**, puis créer l'action suivante (`runStatusRepeat`) ou l'annuler
 * (`undoStatusRepeat`). Appelé seulement par le geste d'une personne : un statut terminé choisi dans la fiche (canal `status-events.ts`) ou le bouton
 * « Créer l'action suivante ». Rien ne tourne seul : pas de minuterie, rien application fermée, rien pour ce qu'un autre poste reçoit.
 * Droits lus comme `use-due-repeat.ts` (un `access.status`, un `access.myPermissions`) : « selon l'élément » compte pour « non ». Jamais un appel
 * « pour voir » (aucun refus inscrit au Journal en équipe).
 */
import type { AutomationState, RunRecord } from '../../../../core/contracts/api/automations';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { accountOfStatus, call, callFor, toApiError, type AccountPin } from '../../../api/client';
import { capabilitiesFor } from '../../../components/permissions';
import { LENT_REASON, readButtonContext } from '../views/automation-run';
import { dueLentRefused } from '../views/automation-due-messages';
import { loadDueDays, STATION } from '../views/use-automations';
import { readScreenScope } from '../views/use-current-person';
import { runStatusRepeat, undoStatusRepeat, type StatusCall, type StatusRepeatRights } from './status-repeat-run';
import { STATUS_NO_RIGHT, STATUS_PAUSED_NOTE, STATUS_PROJECT_PAUSED_NOTE, STATUS_UNDONE, statusCreated, statusPartial, statusRefused } from './status-repeat-messages';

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

interface StatusRights {
  account: AccountPin;
  list: boolean;
  /** Lectures du tableau (`board.get`, `board.getArchive`, `items.list`) : sans elles, rien n'est tenté. */
  board: boolean;
  run: StatusRepeatRights;
  trash: boolean;
  read: { labels: boolean; done: boolean; templates: boolean };
}

export async function readStatusRights(projectId: string): Promise<StatusRights> {
  const status = await call('access.status');
  const account = accountOfStatus(status);
  const decisions = status.team ? await capabilitiesFor(account, projectId) : [];
  const ok = (m: string): boolean => {
    if (!status.team) return true;
    const d = decisions.find((c) => c.method === m)?.decision;
    return d === 'always' || d === 'granted';
  };
  const press = ok('automation.beginRun') && ok('automation.finishRun') && ok('automation.markUndone');
  return {
    account,
    list: ok('automation.list'),
    board: ok('board.get') && ok('board.getArchive') && ok('items.list') && ok('items.get'),
    run: {
      readLabels: ok('label.get'),
      readChecklist: ok('checklist.list'),
      attachLabels: ok('label.attach'),
      addEntries: ok('checklist.add'),
      addLists: ok('checklist.addList'),
      placeCard: ok('board.placeCard'),
      reorder: ok('items.reorder'),
      create: ok('items.create'),
      press,
    },
    trash: ok('items.delete'),
    read: { labels: ok('label.get'), done: ok('board.getDone'), templates: false },
  };
}

const pinnedOf = (account: AccountPin): StatusCall => (m, p) => (callFor as unknown as (acc: AccountPin, m: string, p: unknown) => Promise<unknown>)(account, m, p);

/**
 * Crée l'action suivante de l'action `itemId` (qui vient d'être passée à un statut terminé) et rend le message, ou `null` quand il n'y a rien à dire (aucune
 * répétition sur cette action, ou le compte ne lit pas les répétitions). `stillHere` : l'écran est resté sur ce projet.
 */
export async function advanceStatus(cur: { projectId: string; def: MethodDefinition }, itemId: string, stillHere: () => boolean): Promise<StatusNote | null> {
  try {
    const r = await readStatusRights(cur.projectId);
    if (!r.list) return null;
    const state = (await callFor(r.account, 'automation.list', { projectId: cur.projectId })) as AutomationState;
    if (!stillHere()) return null;
    const repeat = state.dueRepeats.find((x) => x.cardId === itemId && x.archivedAt === null);
    if (!repeat) return null;
    if (state.paused) return { text: STATUS_PROJECT_PAUSED_NOTE, undo: null };
    if (repeat.paused) return { text: STATUS_PAUSED_NOTE, undo: null };
    if (!r.board || !r.run.press || !r.run.create) return { text: STATUS_NO_RIGHT, undo: null };
    const pinned = pinnedOf(r.account);
    const scope = await readScreenScope();
    const item = (await pinned('items.get', { id: itemId })) as Item;
    const today = toIsoDate(new Date());
    const dueDays = repeat.unit === 'workday' ? await loadDueDays(scope.me ?? '', today, cur.projectId) : undefined;
    const ctx = await readButtonContext(pinned, { projectId: cur.projectId, viewKey: repeat.viewKey, def: cur.def, me: scope.me ?? '', read: r.read, ...(dueDays ? { dueDays } : {}) });
    const out = await runStatusRepeat(pinned, { ctx, item, series: repeat.series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today, station: STATION, rights: r.run });
    if (!stillHere()) return null;
    if (!out.started) return { text: statusRefused(out.refusal ?? 'la création n’a pas pu démarrer.'), undo: null };
    if (out.failures.some((f) => f.reason === LENT_REASON)) return { text: dueLentRefused, undo: null };
    const undo = out.run && out.next ? { run: out.run, nextId: out.next.id, nextRev: out.nextRev } : null;
    if (out.status === 'done' && out.next) return { text: statusCreated(out.next.ref, out.nextDue!, out.skipped), undo };
    return { text: statusPartial(out.next?.ref ?? null, out.failures[0]?.message ?? 'une étape a échoué.'), undo };
  } catch (e) {
    return { text: statusRefused(toApiError(e).message), undo: null };
  }
}

/** « Annuler » juste après la création. Rend la phrase à dire. */
export async function undoStatus(projectId: string, info: StatusUndoInfo): Promise<string> {
  try {
    const r = await readStatusRights(projectId);
    if (!r.list || !r.board) return statusRefused('votre compte ne lit pas les répétitions ou les actions du tableau.');
    const state = (await callFor(r.account, 'automation.list', { projectId })) as AutomationState;
    const out = await undoStatusRepeat(pinnedOf(r.account), { projectId, run: info.run, nextId: info.nextId, nextRev: info.nextRev, state, rights: { trash: r.trash, press: r.run.press } });
    return out.ok ? STATUS_UNDONE : (out.why ?? STATUS_UNDONE);
  } catch (e) {
    return toApiError(e).message;
  }
}
