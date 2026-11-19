/**
 * BAO-2 (D-259) — parent d'un élément dans le fichier du projet (`.posprojet`) et dans l'export JSON (UC-16, UC-42).
 * Fichier déposé puis repris : le parent est gardé. Fichier fait avant `core.0019` : refusé (`schema_differs`, côté
 * `here-newer`), rien d'écrit. Fichier d'un poste plus récent sur un poste qui n'a pas `core.0019` : refusé (`file-newer`).
 * Export JSON, anonymisé ou non : `parentId` présent seulement quand il existe. Postes simulés, jamais deux PC.
 * Modèles : `sm17-donner-reprendre`, `t7-listes-versions`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { forge, setForgeSigner } from './f1a-montage';
import { call, signKit, takeFile, type SignKit } from './f1b-montage';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PARENT = 'core.0019_item_parent';

describe('BAO-2 — fichier du projet et export', () => {
  let kit: SignKit;
  let projectId: string;
  let parent: Json;
  let enfant: Json;
  let seul: Json;
  beforeAll(async () => {
    kit = await signKit();
    await call(kit.paul.app, 'projectfile.createSigner', {});
    setForgeSigner(kit.paul.vault.inner);
    projectId = (await call(kit.paul.app, 'projects.create', { name: 'Projet découpé', code: 'WBS', methodKey: 'builtin.simple' })).id;
    parent = await call(kit.paul.app, 'items.create', { projectId, typeKey: 'action', title: 'Lot 1' });
    enfant = await call(kit.paul.app, 'items.create', { projectId, typeKey: 'action', title: 'Tâche 1.1', parentId: parent.id });
    seul = await call(kit.paul.app, 'items.create', { projectId, typeKey: 'action', title: 'Tâche seule' });
    const petit = await call(kit.paul.app, 'items.create', { projectId, typeKey: 'action', title: 'Tâche 1.1.1' });
    await call(kit.paul.app, 'items.setParent', { id: petit.id, parentId: enfant.id });
  }, 240_000);
  afterAll(() => kit?.env.cleanup());

  const parents = (app: SignKit['paul']['app']) =>
    app.requireSession().db.all<Json>(
      'SELECT i.title AS title, p.title AS parent FROM items i LEFT JOIN items p ON p.id = i.parent_id WHERE i.project_id = ? ORDER BY i.ref',
      projectId,
    );

  it('fichier déposé puis repris : le parent est gardé, le même arbre chez la personne qui reprend', async () => {
    const chezPaul = parents(kit.paul.app);
    expect(chezPaul).toEqual([
      { title: 'Lot 1', parent: null },
      { title: 'Tâche 1.1', parent: 'Lot 1' },
      { title: 'Tâche seule', parent: null },
      { title: 'Tâche 1.1.1', parent: 'Tâche 1.1' },
    ]);
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' }).catch(() => undefined);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.blockers ?? []).toEqual([]);
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(projectId);
    expect(parents(kit.marie.app)).toEqual(chezPaul);
    expect((await call(kit.marie.app, 'items.get', { id: enfant.id })).parentId).toBe(parent.id);
    expect('parentId' in (await call(kit.marie.app, 'items.get', { id: seul.id }))).toBe(false);
  }, 180_000);

  describe('versions', () => {
    let good: Buffer;
    let dir: string;
    beforeAll(async () => {
      dir = join(kit.env.root, 'versions');
      const path = join(dir, 'bon.posprojet');
      mkdirSync(dir, { recursive: true });
      await call(kit.paul.app, 'projectfile.build', { projectId, filePath: path, plain: true });
      good = readFileSync(path);
    }, 120_000);
    const put = (bytes: Buffer, name: string) => {
      const p = join(dir, name);
      writeFileSync(p, bytes);
      return p;
    };
    const lea = () => kit.lea ?? kit.marie;
    const footprint = (app: SignKit['paul']['app']) => JSON.stringify(app.requireSession().db.all('SELECT id, parent_id, rev FROM items ORDER BY id'));

    it('fichier fait avant core.0019 : refusé (schema_differs, here-newer), phrase « version plus ancienne », rien d’écrit', async () => {
      const without = (m: string[]) => m.filter((id) => id !== PARENT);
      const bytes = forge(good, (body, h) => {
        h.schema.migrations = without(h.schema.migrations);
        body.meta.migrations = without(body.meta.migrations);
        const items = body.tables.find((t: Json) => t.name === 'items');
        const k = items.columns.indexOf('parent_id');
        items.columns.splice(k, 1);
        for (const r of items.rows) r.splice(k, 1);
      });
      const station = lea().app;
      const before = footprint(station);
      const e = await call(station, 'projectfile.inspect', { filePath: put(bytes, 'avant.posprojet') }).then(() => null, (x) => x);
      expect(e).toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'here-newer' } });
      expect(e.message).toMatch(/version plus ancienne/);
      expect(footprint(station)).toBe(before);
    });

    it('fichier d’un poste plus récent sur un poste sans core.0019 : refusé (file-newer), rien d’écrit', async () => {
      const station = lea().app;
      const db = station.requireSession().db;
      const row = db.get<Json>('SELECT * FROM _migrations WHERE id = ?', PARENT)!;
      // Poste ancien simulé au niveau de sa liste de versions (limite écrite : le code reste celui d'aujourd'hui).
      db.run('DELETE FROM _migrations WHERE id = ?', PARENT);
      try {
        const before = footprint(station);
        const e = await call(station, 'projectfile.inspect', { filePath: put(good, 'recent.posprojet') }).then(() => null, (x) => x);
        expect(e).toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'file-newer' } });
        expect(e.message).toMatch(/version plus récente/);
        expect(footprint(station)).toBe(before);
      } finally {
        db.run('INSERT INTO _migrations (id, module, description, applied_at, app_version) VALUES (?, ?, ?, ?, ?)', row.id, row.module, row.description, row.applied_at, row.app_version);
      }
    });
  });

  it('export JSON, en clair et anonymisé : parentId présent seulement quand il existe', async () => {
    for (const anonymize of [false, true]) {
      const dest = join(kit.env.root, `export-${anonymize}.json`);
      await call(kit.paul.app, 'backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const doc = JSON.parse(readFileSync(dest, 'utf8'));
      const mine = (doc.items as Json[]).filter((i) => i.projectId === projectId);
      const byTitle = new Map(mine.map((i) => [i.title, i]));
      expect(byTitle.get('Tâche 1.1')!.parentId, String(anonymize)).toBe(parent.id);
      expect(byTitle.get('Tâche 1.1.1')!.parentId).toBe(enfant.id);
      for (const t of ['Lot 1', 'Tâche seule']) expect('parentId' in byTitle.get(t)!, `${t} ${anonymize}`).toBe(false);
    }
  }, 120_000);
});
