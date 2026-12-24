/**
 * Mandat D-288, essai croisé de la coordination (CH-341) entre CH-RD (D-293 Q27, réserves suivies) et l3-6 (D-293 Q28, « déplacer une
 * carte change son statut »). CH-RD crée l'action qui lève une réserve sans rangement (aucun `board.placeCard`) ; la note de CH-RD laisse
 * à la coordination l'essai du mode « Oui ». Phrase du guide 04 vérifiée : « Une action née d'une réserve apparaît dans la colonne des
 * cartes nouvelles, ou dans la colonne de son statut si le projet l'a choisi. »
 *
 * Méthode de CH-RD (`methodeSuivi`), action créée par les mêmes appels que le déroulé (`items.create` à l'état initial, puis lien
 * `relates` vers la réserve) ; colonne affichée lue par la règle unique du noyau (`effectivePlacement`), la même que l'écran.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BoardState } from '../../src/core/contracts/api/boards';
import { effectivePlacement, followsStatusOf } from '../../src/core/domain/board-status';
import { CHAIN_LINK_KIND } from '../../src/core/raid/treatments';
import { actionFollowDraft, followTypes, reserveFollowDraft } from '../../src/core/quality/reserve-follow';
import { methodeSuivi } from '../fixtures/mandat-ch-rd/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const VIEW = 'kanban';
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const def = methodeSuivi('test.croise');
  const types = followTypes(def);
  if (!types.ok) throw new Error(types.reason);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe fictive' });
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'Recette fictive', methodKey: 'test.croise' })).id as string;
  // Mêmes brouillons et mêmes appels que le déroulé de CH-RD (`ReserveFollowRun.create`).
  const origin = 'Décision « Validé avec réserves » du point « Go MEP » (fictive)';
  const r = reserveFollowDraft(types.reserveType, 'Former les agents', origin);
  const reserve = await app.call('items.create', { projectId, typeKey: r.typeKey, title: r.title, fields: r.fields });
  const a = actionFollowDraft(types.actionTypes[0]!, reserve.ref, 'Former les agents', origin);
  const action = await app.call('items.create', { projectId, typeKey: a.typeKey, title: a.title, fields: a.fields });
  await app.call('links.create', { projectId, fromId: action.id, toId: reserve.id, kind: CHAIN_LINK_KIND });
  return { app, projectId, action };
}

/** Colonne où l'écran affiche la carte (règle unique du noyau) ; `undefined` : colonne des cartes nouvelles. */
function shownColumn(board: BoardState, item: { id: string; state: string | null }): string | undefined {
  // Aucune colonne archivée dans cet essai : toutes les colonnes du tableau sont visibles.
  const ids = new Set(board.columns.map((c) => c.id));
  return effectivePlacement({
    follows: followsStatusOf(board.statusChoice),
    statusColumns: board.statusColumns ?? [],
    archivedStatusColumns: [],
    initialState: null,
    visibleIds: ids,
    knownIds: ids,
    raw: board.placements.find((p) => p.itemId === item.id)?.columnId,
    state: item.state,
  });
}

describe('action née d’une réserve et choix « le statut suit la colonne » (CH-RD × l3-6)', () => {
  it('sans réponse (D-321 : le statut suit la colonne) : colonne de son statut ; « Non » : aucun rangement, colonne des cartes nouvelles', async () => {
    const { app, projectId, action } = await setup();
    let board = (await call(app, 'board.get', { projectId, viewKey: VIEW })) as BoardState;
    expect(board.statusChoice).toBeNull();
    expect(shownColumn(board, action)).toBe(board.statusColumns!.find((c) => c.stateKey === action.state)!.columnId);
    await call(app, 'board.setStatusChoice', { projectId, followsStatus: false });
    board = (await call(app, 'board.get', { projectId, viewKey: VIEW })) as BoardState;
    expect(board.placements.filter((p) => p.itemId === action.id)).toEqual([]);
    expect(shownColumn(board, action)).toBeUndefined();
  });

  it('« Oui » : l’action s’affiche dans la colonne de son statut, puis la suit quand son statut change par la fiche ; rien n’est rangé', async () => {
    const { app, projectId, action } = await setup();
    await call(app, 'board.setStatusChoice', { projectId, followsStatus: true });
    let board = (await call(app, 'board.get', { projectId, viewKey: VIEW })) as BoardState;
    const columnOf = (state: string) => board.statusColumns!.find((c) => c.stateKey === state)?.columnId;
    expect(action.state).toBe('a_faire');
    expect(columnOf('a_faire')).toBeDefined();
    expect(shownColumn(board, action)).toBe(columnOf('a_faire'));
    const moved = await app.call('items.transition', { id: action.id, rev: action.rev, to: 'en_cours' });
    board = (await call(app, 'board.get', { projectId, viewKey: VIEW })) as BoardState;
    expect(shownColumn(board, moved)).toBe(columnOf('en_cours'));
    expect(board.placements.filter((p) => p.itemId === action.id)).toEqual([]);
  });
});
