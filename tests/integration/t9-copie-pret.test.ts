/**
 * T9b (F3B, D-87 (2)) : copier un tableau **prêté** ou **donné** ne demande aucun accord et n'écrit rien sur la source — la suite de copie ne fait que
 * lire l'origine ; la garde de prêt s'applique au projet neuf comme à tout projet (il n'est pas prêté). Modèle : `t6-pret-confirmation`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { seedTableauLibre } from './f1a-montage';
import { copyLikeTheScreen, snapshot } from './t9-copie-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

describe('T9b : copier un tableau prêté ou donné', () => {
  it('prêté : la copie réussit sans confirmation, la source est identique ; le projet neuf n’est pas prêté et reste librement modifiable', async () => {
    kit = await relayKit();
    const app = kit.paul.app;
    const board = await seedTableauLibre(app);
    await call(app, 'projectfile.give', { projectId: board.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const before = await snapshot(app, board.projectId);
    const { result } = await copyLikeTheScreen(app, board.projectId, { withCards: true });
    expect(result.failure).toBeNull();
    expect(result.complete).toBe(true);
    expect(await snapshot(app, board.projectId)).toBe(before);
    // Le projet neuf n'est pas prêté : une écriture ordinaire passe sans accord.
    await call(app, 'board.createColumn', { projectId: result.project!.id, viewKey: 'kanban', label: 'Ajoutée', rank: 'Z' });
    const relays = await call(app, 'projectfile.relays', {});
    expect(JSON.stringify(relays)).not.toContain(result.project!.id);
  }, 120_000);

  it('donné (puis rendu) : la copie réussit de même, sans écrire sur la source', async () => {
    kit = await relayKit();
    const app = kit.paul.app;
    const board = await seedTableauLibre(app);
    await call(app, 'projectfile.give', { projectId: board.projectId, plain: true, to: 'Marie' });
    const before = await snapshot(app, board.projectId);
    const { result } = await copyLikeTheScreen(app, board.projectId, { withCards: false });
    expect(result.complete).toBe(true);
    expect(await snapshot(app, board.projectId)).toBe(before);
  }, 120_000);
});
