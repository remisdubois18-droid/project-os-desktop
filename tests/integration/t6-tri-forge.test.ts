/**
 * T6b, leçon 2 de l'audit croisé (D-60 (14)) : opérations **forgées** de `board.sortColumn` **au point** (l'API) — identifiant de colonne d'un
 * autre projet (seul, puis avec des cartes valides), carte d'un autre projet mêlée à des cartes valides, carte supprimée, archivée ou d'une
 * autre colonne, doublons, 501 cartes, liste vide, formes hostiles (chaîne vide, 10 000 signes, sans forme d'UUID, rang trop long ou hors
 * alphabet, critère inconnu, clé en trop) : refusées **en entier**, rien n'est écrit, aucune ligne au Journal. Chez un second poste : `t6-tri-deux-postes`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { setupSort, VIEW } from './t6-tri-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

async function refused(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect(['VALIDATION', 'NOT_FOUND', 'IMMUTABLE', 'FORBIDDEN']).toContain((e as PosError).code);
    return e as PosError;
  }
  throw new Error('Refus attendu');
}
const snapshot = async (app: BackendApp, projectId: string) =>
  JSON.stringify([
    (await app.call('items.list', { projectId })).map((i) => [i.id, i.rank, i.rev]),
    app.requireSession().db.all(`SELECT action FROM events WHERE action IN ('board.columnSorted','reordered')`),
  ]);

describe('T6b : tris forgés au point', () => {
  it('une seule carte invalide refuse la liste entière, avec une phrase unique qui ne dit pas si la carte existe ailleurs ; rien n’est écrit', async () => {
    const w = await setupSort();
    env = w.env;
    const { app, one, two, charlie, alice, bob, note, foreign, elsewhere } = w;
    const good = [charlie, alice, bob].map((c, i) => ({ itemId: c.id, rank: `W${i}` }));
    const base = { projectId: one.project.id, viewKey: VIEW, columnId: one.a.id, criterion: 'title' as const };
    const phrases = new Set<string>();
    const gone = await app.call('items.get', { id: bob.id });
    await app.call('items.delete', { id: bob.id, rev: gone.rev });
    const archivedCard = alice;
    await app.call('board.archiveCards', { projectId: one.project.id, viewKey: VIEW, itemIds: [archivedCard.id] });
    const cases: [string, { itemId: string; rank: string }[]][] = [
      ['carte d’un autre projet', [{ itemId: foreign.id, rank: 'W9' }]],
      ['carte d’un autre projet mêlée', [{ itemId: charlie.id, rank: 'W0' }, { itemId: foreign.id, rank: 'W9' }]],
      ['carte supprimée', [{ itemId: charlie.id, rank: 'W0' }, { itemId: bob.id, rank: 'W1' }]],
      ['carte archivée', [{ itemId: charlie.id, rank: 'W0' }, { itemId: archivedCard.id, rank: 'W1' }]],
      ['carte d’une autre colonne', [{ itemId: charlie.id, rank: 'W0' }, { itemId: elsewhere.id, rank: 'W1' }]],
      ['carte d’un type hors du tableau', [{ itemId: charlie.id, rank: 'W0' }, { itemId: note.id, rank: 'W1' }]],
      ['identifiant inconnu', [{ itemId: '11111111-1111-4111-8111-111111111111', rank: 'W0' }]],
    ];
    for (const [name, cards] of cases) phrases.add((await refused(app.call('board.sortColumn', { ...base, cards }))).message || name);
    // Une phrase unique pour tous les cas de carte invalide (aucun oracle sur l'existence ailleurs).
    expect(phrases.size).toBe(1);
    expect([...phrases][0]).not.toMatch(/Carte|autre projet|supprimée|archivée/);
    // Colonne d'un autre projet, seule puis avec des cartes valides : refus en entier.
    await refused(app.call('board.sortColumn', { ...base, columnId: two.a.id, cards: good }));
    await refused(app.call('board.sortColumn', { ...base, projectId: two.project.id, cards: good }));
    // Après ces refus, l'état est celui d'après la suppression et l'archivage seuls : un second instantané ne change plus.
    const mid = await snapshot(app, one.project.id);
    await refused(app.call('board.sortColumn', { ...base, cards: [{ itemId: charlie.id, rank: 'W0' }, { itemId: foreign.id, rank: 'W9' }] }));
    expect(await snapshot(app, one.project.id)).toBe(mid);
  });

  it('formes hostiles : doublons, 501 cartes, liste vide, identifiants, rangs, critère, clé en trop', async () => {
    const w = await setupSort();
    env = w.env;
    const { app, one, charlie, alice, bob } = w;
    const base = { projectId: one.project.id, viewKey: VIEW, columnId: one.a.id, criterion: 'title' as const };
    const good = [charlie, alice, bob].map((c, i) => ({ itemId: c.id, rank: `W${i}` }));
    const before = await snapshot(app, one.project.id);
    await refused(app.call('board.sortColumn', { ...base, cards: [good[0]!, good[0]!] }));
    await refused(app.call('board.sortColumn', { ...base, cards: Array.from({ length: 501 }, () => good[0]!) }));
    await refused(app.call('board.sortColumn', { ...base, cards: [] }));
    for (const hostile of ['', '../x', '..\\x', '__proto__', 'x'.repeat(10_000), 'a\u0000b', 'pas-un-uuid']) {
      await refused(app.call('board.sortColumn', { ...base, cards: [{ itemId: hostile, rank: 'W0' }] }));
      await refused(app.call('board.sortColumn', { ...base, columnId: hostile, cards: good }));
    }
    for (const rank of ['', '../x', 'é', 'x'.repeat(129), '__proto__ ', 'a b']) await refused(app.call('board.sortColumn', { ...base, cards: good.map((g) => ({ ...g, rank })) }));
    await refused(app.call('board.sortColumn', { ...base, criterion: 'inconnu' as never, cards: good }));
    await refused(app.call('board.sortColumn', { ...base, cards: good, extra: true } as never));
    await refused(app.call('board.sortColumn', { ...base, cards: good.map((g) => ({ ...g, extra: 1 })) } as never));
    await refused(app.call('board.sortColumn', { ...base, cards: good[0] } as never));
    expect(await snapshot(app, one.project.id)).toBe(before);
  });

  it('500 cartes dans une colonne : un seul tri ; rangs tous distincts et valides, aucun dépassement de longueur', async () => {
    const w = await setupSort();
    env = w.env;
    const { app, one } = w;
    const db = app.requireSession().db;
    const ids: string[] = [];
    for (let i = 0; i < 500; i++) ids.push((await app.call('items.create', { projectId: one.project.id, typeKey: 'action', title: `Grande ${String(500 - i).padStart(3, '0')}` }))!.id);
    // Ces cartes arrivent dans « À faire » (aucun rangement) avec Charlie, Alice et Bob : on trie seulement les 500 neuves.
    const { planSort } = await import('../../src/core/domain/board-sort');
    const { columnCards } = await import('./t6-tri-montage');
    const cards = (await columnCards(app, one.project.id, one.a.id)).filter((c) => ids.includes(c.id));
    expect(cards).toHaveLength(500);
    const plan = planSort(cards, 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    const res = await app.call('board.sortColumn', { projectId: one.project.id, viewKey: VIEW, columnId: one.a.id, criterion: 'title', cards: plan.cards });
    expect(res.changedIds.length).toBeGreaterThan(0);
    const ranks = db.all<{ rank: string }>(`SELECT rank FROM items WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids).map((r) => r.rank);
    expect(new Set(ranks).size).toBe(500);
    expect(Math.max(...ranks.map((r) => r.length))).toBeLessThanOrEqual(128);
    expect(db.all(`SELECT 1 FROM events WHERE action = 'board.columnSorted'`)).toHaveLength(1);
  }, 120_000);
});
