/**
 * T6c, leçon 2 de l'audit croisé (D-60 (14)) : opérations **forgées** de `board.copyColumn` **au point** (l'API) — colonne source d'un autre
 * projet ou d'un autre tableau, identifiant de forme hostile, nom hostile (saut de ligne, caractère de contrôle, 61 signes, vide), rang hostile
 * (vide, trop long, hors alphabet), clé en trop, critère absent : refusées **en entier**, rien n'est écrit, aucune ligne au Journal. Chez un
 * second poste : `t6-copie-deux-postes`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { setupSort, VIEW } from './t6-tri-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());
async function refused(p: Promise<unknown>): Promise<void> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect(['VALIDATION', 'NOT_FOUND', 'IMMUTABLE', 'FORBIDDEN']).toContain((e as PosError).code);
    return;
  }
  throw new Error('Refus attendu');
}

describe('T6c : copies forgées au point', () => {
  it('refusées en entier : rien n’est écrit, ni colonne, ni limite, ni ligne de Journal', async () => {
    const w = await setupSort();
    env = w.env;
    const { app, one, two } = w;
    await app.call('board.setLimit', { projectId: one.project.id, viewKey: VIEW, columnKey: one.a.id, limit: 3 });
    const snapshot = () =>
      JSON.stringify([
        app.requireSession().db.all('SELECT id, project_id, label, rank FROM board_columns ORDER BY id'),
        app.requireSession().db.all('SELECT * FROM board_limits ORDER BY project_id, column_key'),
        app.requireSession().db.all(`SELECT action FROM events WHERE action LIKE 'board.%' ORDER BY seq`),
      ]);
    const before = snapshot();
    const good = { projectId: one.project.id, viewKey: VIEW, sourceId: one.a.id, label: 'Copie', rank: '00000009V' };
    const call = (p: unknown) => (app.call as (m: string, p: unknown) => Promise<unknown>)('board.copyColumn', p);
    await refused(call({ ...good, sourceId: two.a.id }));
    await refused(call({ ...good, projectId: two.project.id }));
    await refused(call({ ...good, viewKey: 'liste' }));
    await refused(call({ ...good, sourceId: '11111111-1111-4111-8111-111111111111' }));
    for (const hostile of ['', '../x', '..\\x', '__proto__', 'x'.repeat(10_000), 'a\u0000b', 'pas-un-uuid']) await refused(call({ ...good, sourceId: hostile }));
    for (const label of ['', '   ', 'Deux\nlignes', 'Tab\there', 'x'.repeat(61), 'a b']) await refused(call({ ...good, label }));
    for (const rank of ['', '../x', 'é', 'x'.repeat(129), '__proto__ ', 'a b']) await refused(call({ ...good, rank }));
    await refused(call({ ...good, extra: true }));
    await refused(call({ projectId: good.projectId, viewKey: VIEW, sourceId: good.sourceId, label: good.label }));
    await refused(call({ ...good, label: ['Copie'] }));
    await refused(call({ ...good, sourceId: [one.a.id] }));
    expect(snapshot()).toBe(before);
  });
});
