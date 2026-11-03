/**
 * T9b (UC-42) — copier un tableau sur deux postes et un point réels, en processus (même harnais que `t5-modeles-deux-postes`). Postes simulés dans un
 * seul processus : jamais deux PC. Preuves : le projet copié par un poste a, au point, les **mêmes identifiants** (projet, colonnes, cartes,
 * étiquettes) de forme UUID et la même structure ; la copie n'est visible que de qui l'a faite (aucun droit, aucun partage n'est copié) ; deux
 * copies, une par poste, ne se gênent pas.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { copyLikeTheScreen, VIEW } from './t9-copie-montage';
import { failedHere, noConflict, settle, state, world, type World } from './t5-modeles-postes';

afterEach(() => undefined);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const q = <T,>(x: BackendApp, sql: string, ...a: unknown[]): T[] => x.requireSession().db.all<T>(sql, ...a);

async function source(w: World) {
  const p = await w.a.call('projects.create', { name: 'Origine', methodKey: 'builtin.board' });
  await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
  const cols = (await w.a.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
  await w.a.call('board.setLimit', { projectId: p.id, viewKey: VIEW, columnKey: cols[0]!.id, limit: 4 });
  await w.a.call('label.create', { projectId: p.id, name: 'Urgent', color: 'rouge' });
  const c = await w.a.call('items.create', { projectId: p.id, typeKey: 'carte', title: 'Alice', fields: { echeance: '2026-03-01' } });
  await w.a.call('board.placeCard', { itemId: c.id, viewKey: VIEW, columnId: cols[0]!.id, rank: 'a' });
  await w.a.call('label.attach', { itemId: c.id, labelId: (await w.a.call('label.get', { projectId: p.id })).labels[0]!.id });
  await w.a.call('checklist.add', { itemId: c.id, text: 'Une case' });
  await settle(w);
  return p;
}

describe('T9b : copier un tableau sur deux postes et un point (UC-42)', () => {
  it('le projet copié a les mêmes identifiants (UUID) et la même structure au poste et au point ; il n’est visible que de qui l’a fait', async () => {
    const w = await world();
    const p = await source(w);
    const { result } = await copyLikeTheScreen(w.a, p.id, { withCards: true });
    expect(result.complete).toBe(true);
    const copy = result.project!;
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const read = (x: BackendApp) => ({
      project: q<{ id: string; name: string; code: string | null }>(x, 'SELECT id, name, code FROM projects WHERE id = ?', copy.id),
      columns: q<{ id: string; label: string; rank: string }>(x, 'SELECT id, label, rank FROM board_columns WHERE project_id = ? ORDER BY rank', copy.id),
      limits: q(x, 'SELECT column_key, max_cards FROM board_limits WHERE project_id = ? ORDER BY column_key', copy.id),
      labels: q<{ id: string; name: string }>(x, 'SELECT id, name FROM labels WHERE project_id = ? ORDER BY id', copy.id),
      items: q<{ id: string; title: string; rank: string | null }>(x, 'SELECT id, title, rank FROM items WHERE project_id = ? ORDER BY id', copy.id),
      placements: q(x, 'SELECT item_id, column_id FROM board_placements WHERE project_id = ? ORDER BY item_id', copy.id),
      assignments: q(x, 'SELECT item_id, label_id FROM label_assignments WHERE item_id IN (SELECT id FROM items WHERE project_id = ?) ORDER BY item_id', copy.id),
      entries: q(x, 'SELECT item_id, text FROM checklist_items WHERE item_id IN (SELECT id FROM items WHERE project_id = ?) ORDER BY item_id', copy.id),
    });
    const atPoint = read(w.p);
    expect(read(w.a)).toEqual(atPoint);
    expect(atPoint.project).toEqual([{ id: copy.id, name: 'Copie de Origine', code: null }]);
    for (const id of [copy.id, ...atPoint.columns.map((c) => c.id), ...atPoint.items.map((i) => i.id), ...atPoint.labels.map((l) => l.id)]) expect(id).toMatch(UUID);
    expect(atPoint.columns.map((c) => c.label)).toEqual(['À faire', 'Fait']);
    expect(atPoint.items.map((i) => i.title)).toEqual(['Alice']);
    expect(atPoint.entries).toHaveLength(1);
    expect(atPoint.limits).toHaveLength(1);
    // Aucun partage n'est copié : Nina lit l'origine mais pas la copie.
    expect(q(w.n, 'SELECT 1 FROM projects WHERE id = ?', p.id)).toHaveLength(1);
    expect(read(w.n).project).toEqual([]);
    expect(read(w.n).items).toEqual([]);
    expect(state.env).not.toBeNull();
  }, 300_000);

  it('deux copies de la même origine, une par poste : deux projets distincts, identiques au point, sans conflit', async () => {
    const w = await world();
    const p = await source(w);
    const one = await copyLikeTheScreen(w.a, p.id, { withCards: false, name: 'Copie de A' });
    const two = await copyLikeTheScreen(w.n, p.id, { withCards: false, name: 'Copie de N' });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    expect(one.result.project!.id).not.toBe(two.result.project!.id);
    const names = q<{ name: string }>(w.p, "SELECT name FROM projects WHERE name LIKE 'Copie de %' ORDER BY name").map((r) => r.name);
    expect(names).toEqual(['Copie de A', 'Copie de N']);
    for (const c of [one, two]) expect(q(w.p, 'SELECT 1 FROM board_columns WHERE project_id = ?', c.result.project!.id)).toHaveLength(2);
  }, 300_000);
});
