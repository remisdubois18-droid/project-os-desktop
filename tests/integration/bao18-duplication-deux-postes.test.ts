/**
 * BAO-18, étape B (UC-42) — dupliquer un projet sur deux postes et un point réels, en processus (harnais de `t5-modeles-postes`, comme
 * `t9-copie-deux-postes`). Postes simulés dans un seul processus : jamais deux PC. Preuves : Nina duplique sur son poste un projet partagé ; le projet
 * copié arrive au point et sur le poste de Camille avec les **mêmes identifiants** (projet, éléments, étiquettes, liens), le même parent, le même type et
 * le même décalage de dépendance ; aucune opération refusée ni conflit ; le projet source est le même partout.
 */
import { describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { failedHere, noConflict, refusedHere, settle, world, type World } from './t5-modeles-postes';

const q = <T,>(x: BackendApp, sql: string, ...a: unknown[]): T[] => x.requireSession().db.all<T>(sql, ...a);
const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p?: unknown) => Promise<unknown>)(m, p);

async function source(w: World) {
  const p = await w.a.call('projects.create', { name: 'Origine', methodKey: 'builtin.phases' });
  await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
  await w.a.call('phases.plan', { projectId: p.id, phaseKey: 'cadrage', plannedEnd: '2026-02-27' });
  const L1 = await w.a.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Note', fields: { echeance: '2026-02-20' } });
  const A1 = await w.a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Recenser', parentId: L1.id, fields: { echeance: '2026-01-20' } });
  const A2 = await w.a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Rédiger' });
  await w.a.call('links.create', { projectId: p.id, fromId: A2.id, toId: A1.id, kind: 'depends_on', dependencyType: 'ff', lagDays: -1 });
  const label = (await w.a.call('label.create', { projectId: p.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
  await w.a.call('label.attach', { itemId: A1.id, labelId: label.id });
  await w.a.call('checklist.add', { itemId: A1.id, text: 'Une case' });
  await settle(w);
  return p;
}

const read = (x: BackendApp, projectId: string) => ({
  project: q(x, 'SELECT id, name, code, method_key, method_version FROM projects WHERE id = ?', projectId),
  items: q(x, 'SELECT id, title, type_key, state, phase, parent_id, fields FROM items WHERE project_id = ? ORDER BY id', projectId),
  links: q(x, 'SELECT id, from_id, to_id, kind, dep_type, lag_days FROM links WHERE project_id = ? ORDER BY id', projectId),
  labels: q(x, 'SELECT id, name FROM labels WHERE project_id = ? ORDER BY id', projectId),
  assignments: q(x, 'SELECT item_id, label_id FROM label_assignments WHERE item_id IN (SELECT id FROM items WHERE project_id = ?) ORDER BY item_id', projectId),
  entries: q(x, 'SELECT item_id, text, done FROM checklist_items WHERE item_id IN (SELECT id FROM items WHERE project_id = ?) ORDER BY item_id', projectId),
});

describe('BAO-18 B : dupliquer un projet sur deux postes et un point (UC-42)', () => {
  it('le projet dupliqué sur un poste arrive au point et sur l’autre poste, identique, sans conflit ni refus', async () => {
    const w = await world();
    const p = await source(w);
    const sourceBefore = read(w.p, p.id);
    const out = await performProjectCopy(callOf(w.n), { sourceId: p.id, name: 'Copie de Origine', typeKeys: ['livrable', 'action'], dates: { mode: 'shift', days: 7 } });
    expect(out.refusal).toBeNull();
    expect(out.result!.failure).toBeNull();
    expect(out.result!.complete).toBe(true);
    const copy = out.result!.project!;
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(refusedHere(x)).toEqual([]);
    }
    const atPoint = read(w.p, copy.id);
    expect(read(w.n, copy.id)).toEqual(atPoint);
    expect(read(w.a, copy.id)).toEqual(atPoint);
    expect(atPoint.project).toEqual([{ id: copy.id, name: 'Copie de Origine', code: null, method_key: 'builtin.phases', method_version: (sourceBefore.project[0] as { method_version: string }).method_version }]);
    const items = atPoint.items as { id: string; title: string; parent_id: string | null; state: string; fields: string }[];
    const note = items.find((i) => i.title === 'Note')!;
    const recenser = items.find((i) => i.title === 'Recenser')!;
    expect(recenser.parent_id).toBe(note.id);
    expect(recenser.state).toBe('a_faire');
    expect(JSON.parse(recenser.fields)).toMatchObject({ echeance: '2026-01-27' });
    expect(atPoint.links).toHaveLength(1);
    expect(atPoint.links[0]).toMatchObject({ kind: 'depends_on', dep_type: 'ff', lag_days: -1, to_id: recenser.id });
    expect(atPoint.entries).toEqual([{ item_id: recenser.id, text: 'Une case', done: 0 }]);
    // Le projet source est le même partout, et inchangé.
    expect(read(w.p, p.id)).toEqual(sourceBefore);
    expect(read(w.a, p.id)).toEqual(sourceBefore);
  }, 300_000);
});
