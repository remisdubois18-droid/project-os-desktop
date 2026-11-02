/**
 * T6a, T6b, T6c (F3B, D-87 (2), D-91, D-95) : sur un projet donné (prêté) à un autre poste, insérer, déplacer, trier, copier ou choisir la colonne des cartes
 * nouvelles est refusé sans l'accord de celui qui a donné le projet (rien n'est écrit), et accepté après l'accord. La garde est générique
 * (`lent-guard.ts`, `Projects.assertWritable`) : ces méthodes existantes y sont déjà soumises ; l'essai le prouve pour les gestes de T6a.
 * Modèle : `f3b-garde-api.test.ts`. Essai écrit dans la même passe que le code (écart dit au journal).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';
import { seedTableauLibre } from './f1a-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const REASON = 'lent_confirmation_required';
const fail = async (p: Promise<unknown>): Promise<any> => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('un refus était attendu');
};

describe('T6a : projet prêté — insérer, déplacer et régler la colonne des cartes nouvelles demandent l’accord', () => {
  it('refusés sans accord (rien d’écrit), acceptés après l’accord', async () => {
    kit = await relayKit();
    const app = kit.paul.app;
    const board = await seedTableauLibre(app);
    const made = (await call(app, 'board.createColumns', { projectId: board.projectId, viewKey: 'kanban', columns: [{ label: 'En cours', rank: 'W' }, { label: 'Fait', rank: 'X' }] })).columns as { id: string; label: string }[];
    const all = (await call(app, 'board.get', { projectId: board.projectId, viewKey: 'kanban' })).columns as { id: string; label: string }[];
    const first = all.find((c) => c.id === board.columnId)!;
    const doing = made.find((c) => c.label === 'En cours')!;
    await call(app, 'projectfile.give', { projectId: board.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const before = spaceFingerprint(app.requireSession().db, ['project_relays']);

    const sortCards = (await call(app, 'items.list', { projectId: board.projectId })) as { id: string }[];
    const gestures = [
      () => call(app, 'board.createColumn', { projectId: board.projectId, viewKey: 'kanban', label: 'Insérée', rank: '00000000V' }),
      () => call(app, 'board.updateColumn', { projectId: board.projectId, id: doing.id, rank: '00000000A' }),
      () => call(app, 'board.setIntakeColumn', { projectId: board.projectId, viewKey: 'kanban', columnId: doing.id, previousId: first.id, cardIds: [] }),
      // T6b : trier une colonne est refusé sans l'accord (garde de `assertWritable`), rien n'est écrit.
      () => call(app, 'board.sortColumn', { projectId: board.projectId, viewKey: 'kanban', columnId: first.id, criterion: 'title', cards: sortCards.map((c, i) => ({ itemId: c.id, rank: `W${i}` })) }),
      // T6c : copier une colonne est refusé sans l'accord (garde de `assertWritable`), rien n'est écrit.
      () => call(app, 'board.copyColumn', { projectId: board.projectId, viewKey: 'kanban', sourceId: first.id, label: 'Copie de la première', rank: '00000000B' }),
    ];
    for (const gesture of gestures) {
      const err = await fail(gesture());
      expect(err.code).toBe('FORBIDDEN');
      expect(err.details).toMatchObject({ reason: REASON, projectId: board.projectId });
      expect(spaceFingerprint(app.requireSession().db, ['project_relays'])).toBe(before);
    }
    // Après l'accord, le geste refusé passe (une fenêtre de 2 minutes pour ce projet).
    const err = await fail(gestures[0]!());
    await call(app, 'projectfile.confirmLentWrite', { projectId: board.projectId, token: err.details.token });
    await gestures[0]!();
    await gestures[1]!();
    await call(app, 'board.copyColumn', { projectId: board.projectId, viewKey: 'kanban', sourceId: first.id, label: 'Copie de la première', rank: '00000000B' });
    const after = (await call(app, 'board.get', { projectId: board.projectId, viewKey: 'kanban' })).columns as { label: string; rank: string }[];
    expect(after.map((c) => c.label)).toEqual(expect.arrayContaining(['Insérée', 'Copie de la première']));
    expect(after.find((c) => c.label === 'En cours')!.rank).toBe('00000000A');
  }, 120_000);
});
