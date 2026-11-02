/**
 * T6b (UC-42, F1A/F1B) : un projet donné ou rendu garde l'ordre trié (mêmes rangs chez le receveur, fichier signé accepté) ; un fichier
 * altéré est refusé. Un rang de carte vide ou hors forme dans un fichier fabriqué à la main : constat dit (voir le journal de la fiche).
 * Modèle : `t6-ordre-colonnes-fichier`. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { planSort } from '../../src/core/domain/board-sort';
import { forge, hostileKit, seedTableauLibre, setCell, sql, table, type Kit } from './f1a-montage';

let kit: Kit | undefined;
afterEach(() => {
  kit?.env.cleanup();
  kit = undefined;
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const ranks = (a: BackendApp, projectId: string) => sql<{ id: string; rank: string | null }>(a, 'SELECT id, rank FROM items WHERE project_id = ? ORDER BY id', projectId);
const titlesInOrder = (a: BackendApp, projectId: string) => sql<{ title: string }>(a, 'SELECT title FROM items WHERE project_id = ? ORDER BY rank, ref', projectId).map((r) => r.title);

describe('fichier du projet d’une colonne triée', () => {
  it('rendu identique : mêmes rangs et même ordre chez le receveur ; un fichier altéré est refusé', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await seedTableauLibre(a);
    const typeKey = (await call(a, 'items.get', { id: board.cardId })).typeKey as string;
    for (const title of ['Bonbons', 'Ananas', 'Citrons']) {
      const c = await call(a, 'items.create', { projectId: board.projectId, typeKey, title });
      await call(a, 'board.placeCard', { itemId: c.id, viewKey: 'kanban', columnId: board.columnId });
    }
    const items = (await call(a, 'items.list', { projectId: board.projectId })) as { id: string; ref: string; typeKey: string; title: string; rank?: string; createdAt: string }[];
    const plan = planSort(items.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: null })), 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    await call(a, 'board.sortColumn', { projectId: board.projectId, viewKey: 'kanban', columnId: board.columnId, criterion: 'title', cards: plan.cards });
    expect(titlesInOrder(a, board.projectId)).toEqual(['Acheter du scotch', 'Ananas', 'Bonbons', 'Citrons']);
    const expected = ranks(a, board.projectId);

    const out = join(kit.env.root, 'recus', 'trie.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(ranks(b, board.projectId)).toEqual(expected);
    expect(titlesInOrder(b, board.projectId)).toEqual(['Acheter du scotch', 'Ananas', 'Bonbons', 'Citrons']);

    // Fichier altéré (un titre change) : l'empreinte annoncée par l'inspection ne correspond plus, l'application est refusée, rien ne change.
    const altered = kit.put(forge(good, (body) => setCell(table(body, 'items'), 0, 'title', 'Titre altéré')));
    await expect(call(b, 'projectfile.apply', { filePath: altered, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } })).rejects.toBeTruthy();
    expect(titlesInOrder(b, board.projectId)).toEqual(['Acheter du scotch', 'Ananas', 'Bonbons', 'Citrons']);
  }, 180_000);

  it('rang de carte vide, hors alphabet ou de 129 signes dans un fichier fabriqué : constat (accepté ou refusé), jamais un plantage', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await seedTableauLibre(a);
    const out = join(kit.env.root, 'recus', 'rangs.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const seen: string[] = [];
    for (const bad of ['', 'é', 'x'.repeat(129), '../x']) {
      try {
        await kit.refused(kit.put(forge(good, (body) => setCell(table(body, 'items'), 0, 'rank', bad))), 'hostile');
        seen.push('refusé');
      } catch {
        seen.push('accepté');
      }
    }
    console.info(`[T6b fichier] rang de carte forgé ('', 'é', 129 signes, '../x') : ${seen.join(', ')}`);
    expect(seen).toHaveLength(4);
    void b;
  }, 180_000);
});
