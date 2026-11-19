/**
 * BAO-18 — droits de l'échéance qui se répète d'une action à statuts, lus **sans trace** (un `access.status`, un `access.myPermissions`) : « selon
 * l'élément » compte pour « non ». Fichier à part pour que la fenêtre « Automatisations… » (`views/use-automations.ts`) les lise sans boucle d'imports.
 */
import { accountOfStatus, call, type AccountPin } from '../../../api/client';
import { capabilitiesFor } from '../../../components/permissions';
import type { StatusRepeatRights } from './status-repeat-run';

export interface StatusRights {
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
