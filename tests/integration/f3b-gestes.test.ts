/**
 * F3B — MESURE (point P2, jamais une promesse) : combien de confirmations demande chaque geste courant chez celui qui a donné un
 * projet ? Un geste = la suite d'appels que l'écran envoie (relevée dans les fichiers de l'écran, lus sans être modifiés) ; une
 * confirmation est comptée à chaque refus `lent_confirmation_required` suivi d'un accord. Les chiffres sont écrits au Journal de la
 * fiche pour qu'ORCH décide du repli par série (point P2) ; l'essai ne fige que les chiffres mesurés ce jour.
 * Écrit dans la même passe que le garde.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { seedTableauLibre } from './f1a-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

/** Joue une suite d'appels comme l'écran : chaque refus est confirmé puis rejoué une fois ; rend le nombre de confirmations. */
async function windowsFor(steps: Array<() => Promise<unknown>>, alone = true): Promise<number> {
  // Chaque geste est mesuré seul : l'accord de 2 minutes du geste précédent est échu (horloge injectée).
  if (alone) kit.paul.clock.shift(121_000);
  let windows = 0;
  const origin = kit.paul.app.call.bind(kit.paul.app) as (m: string, p?: unknown) => Promise<unknown>;
  const counting = (async (m: string, p?: unknown) => {
    try {
      return await origin(m, p);
    } catch (e: any) {
      if (e?.details?.reason !== 'lent_confirmation_required' || !e.details.token) throw e;
      await origin('projectfile.confirmLentWrite', { projectId: e.details.projectId, token: e.details.token });
      windows++;
      return origin(m, p);
    }
  }) as never;
  const app = kit.paul.app as { call: unknown };
  const saved = app.call;
  app.call = counting;
  try {
    for (const step of steps) await step();
  } finally {
    app.call = saved;
  }
  return windows;
}

describe('F3B — nombre de confirmations par geste courant (mesure)', () => {
  it('mesure', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const a = kit.seed.items.a1;
    const p = kit.seed.projectId;
    const board = await call(kit.paul.app, 'board.get', { projectId: p, viewKey: 'kanban' });
    const col = board.columns[1]?.id ?? board.columns[0].id;
    const item = () => call(kit.paul.app, 'items.get', { id: a });
    const c = (m: string, params: unknown) => () => call(kit.paul.app, m, params);
    // « Terminé » existe dans la méthode « Tableau libre » : projet à part, donné lui aussi.
    const free = await seedTableauLibre(kit.paul.app);
    await call(kit.paul.app, 'projectfile.give', { projectId: free.projectId, plain: true, to: 'Léa', until: '2026-11-15' });
    const measured: Record<string, number> = {
      'cocher « Terminé » (Tableau libre)': await windowsFor([c('board.setDone', { itemId: free.cardId, done: true })]),
      'modifier une fiche': await windowsFor([async () => call(kit.paul.app, 'items.update', { id: a, rev: (await item()).rev, title: 'Mesure 1' })]),
      'commenter': await windowsFor([c('comment.add', { itemId: a, text: 'Mesure' })]),
      'ajouter une case': await windowsFor([c('checklist.add', { itemId: a, text: 'Mesure' })]),
      'glisser une carte (changer de colonne)': await windowsFor([c('board.placeCard', { itemId: a, viewKey: 'kanban', columnId: col })]),
      'Alt + flèche (un cran)': await windowsFor([c('items.reorder', { id: a, rank: 'm' })]),
      'ajout rapide dans une colonne (créer puis placer)': await windowsFor([
        async () => {
          const created = await call(kit.paul.app, 'items.create', { projectId: p, typeKey: 'action', title: 'Rapide', fields: {} });
          return call(kit.paul.app, 'board.placeCard', { itemId: created.id, viewKey: 'kanban', columnId: col });
        },
      ]),
    };
    // Les mêmes gestes enchaînés dans les 2 minutes (accord pour ce projet, D-91) : une seule fenêtre en tout.
    kit.paul.clock.shift(121_000);
    const chained = await windowsFor(
      [
        c('comment.add', { itemId: a, text: 'Enchaîné' }),
        c('checklist.add', { itemId: a, text: 'Enchaîné' }),
        c('board.placeCard', { itemId: a, viewKey: 'kanban', columnId: col }),
        c('items.reorder', { id: a, rank: 'n' }),
        async () => {
          const created = await call(kit.paul.app, 'items.create', { projectId: p, typeKey: 'action', title: 'Rapide 2', fields: {} });
          return call(kit.paul.app, 'board.placeCard', { itemId: created.id, viewKey: 'kanban', columnId: col });
        },
      ],
      false,
    );
    expect(chained).toBe(1);
    // Chiffres mesurés ce jour (ils vont au Journal de la fiche), chaque geste seul : une fenêtre ; l'ajout rapide aussi (le repli par série).
    expect(measured).toEqual({
      'cocher « Terminé » (Tableau libre)': 1,
      'modifier une fiche': 1,
      'commenter': 1,
      'ajouter une case': 1,
      'glisser une carte (changer de colonne)': 1,
      'Alt + flèche (un cran)': 1,
      'ajout rapide dans une colonne (créer puis placer)': 1,
    });
  });
});
