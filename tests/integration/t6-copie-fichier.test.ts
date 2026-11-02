/**
 * T6c (UC-42, F1A/F1B) : le fichier du projet d'un tableau dont on a copié une colonne (avec sa limite) se rend identique chez le receveur
 * (mêmes colonnes, mêmes rangs, même limite) ; un fichier altéré est refusé . Modèle : `t6-ordre-colonnes-fichier`. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { compareFreeColumns } from '../../src/core/domain/board';
import { copyColumnName, rankAfterSource } from '../../src/core/domain/board-arrange';
import { forge, hostileKit, seedTableauLibre, setCell, sql, table, type Kit } from './f1a-montage';

let kit: Kit | undefined;
afterEach(() => {
  kit?.env.cleanup();
  kit = undefined;
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const columns = (a: BackendApp, projectId: string) => sql<{ id: string; label: string; rank: string }>(a, 'SELECT id, label, rank FROM board_columns WHERE project_id = ?', projectId).sort(compareFreeColumns).map((c) => `${c.id}:${c.label}:${c.rank}`);
const limits = (a: BackendApp, projectId: string) => sql<{ column_key: string; max_cards: number }>(a, 'SELECT column_key, max_cards FROM board_limits WHERE project_id = ? ORDER BY column_key', projectId);

describe('fichier du projet d’un tableau dont une colonne est copiée', () => {
  it('rendu identique chez le receveur (colonnes, rangs, limite) ; fichier altéré refusé', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await seedTableauLibre(a);
    await call(a, 'board.setLimit', { projectId: board.projectId, viewKey: 'kanban', columnKey: board.columnId, limit: 4 });
    const state = await call(a, 'board.get', { projectId: board.projectId, viewKey: 'kanban' });
    const rank = rankAfterSource(state.columns, board.columnId);
    if (!rank.ok) throw new Error(rank.message);
    const copy = await call(a, 'board.copyColumn', { projectId: board.projectId, viewKey: 'kanban', sourceId: board.columnId, label: copyColumnName('À acheter'), rank: rank.rank });
    const expectedColumns = columns(a, board.projectId);
    const expectedLimits = limits(a, board.projectId);
    expect(expectedColumns).toHaveLength(2);
    expect(expectedLimits.map((l) => l.column_key).sort()).toEqual([board.columnId, copy.id].sort());

    const out = join(kit.env.root, 'recus', 'copie.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(columns(b, board.projectId)).toEqual(expectedColumns);
    expect(limits(b, board.projectId)).toEqual(expectedLimits);

    const altered = kit.put(forge(good, (body) => setCell(table(body, 'board_columns'), 0, 'label', 'Nom altéré')));
    await expect(call(b, 'projectfile.apply', { filePath: altered, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } })).rejects.toBeTruthy();
    expect(columns(b, board.projectId)).toEqual(expectedColumns);
  }, 180_000);
});
