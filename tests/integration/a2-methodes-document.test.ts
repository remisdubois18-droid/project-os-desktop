/**
 * A2-METHODES-DOCUMENT, par l'API réelle : les espaces reçoivent les nouvelles versions des méthodes fournies, un projet neuf
 * a le type « Document » (donc peut ranger un fichier), un projet resté sur l'ancienne version ne reçoit rien tout seul et
 * la migration existante ajoute le type sans rien retirer.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let pdf: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const dir = join(env.root, 'sources');
  mkdirSync(dir, { recursive: true });
  pdf = join(dir, 'plan.pdf');
  writeFileSync(pdf, makePdf(1));
});
afterEach(() => env.cleanup());

const CASES = [
  { key: 'builtin.simple', from: '1.3.0', to: '1.8.0', current: '1.14.0' },
  // ch-rd-m (D-294) : la dernière version de la méthode par phases est la 1.4.0 (type « Réserve ») ; la 1.3.0 reste installée
  // (`methods.test`) ; passage de la coordination, CH-342.
  // Audit FUN-04 (D-312) : la 1.5.0 renomme « objectif » et « responsable » (champs de la note de cadrage) ; son passage, qui
  // annonce ces deux pertes, est essayé par `audit-fun04-migration.test.ts`. Ici, le passage sans perte vers la 1.4.0.
  { key: 'builtin.phases', from: '1.0.0', to: '1.4.0', current: '1.12.0' },
  { key: 'builtin.blank', from: '1.0.0', to: '1.1.0', current: '1.1.0' },
] as const;

describe('A2 — versions installées dans un espace neuf', () => {
  it('methods.list contient les anciennes et les nouvelles versions', async () => {
    const ids = (await app.call('methods.list')).map((m) => `${m.key}@${m.version}`);
    for (const c of CASES) {
      expect(ids).toContain(`${c.key}@${c.from}`);
      expect(ids).toContain(`${c.key}@${c.to}`);
    }
    for (const id of ['builtin.simple@1.4.0', 'builtin.simple@1.5.0', 'builtin.phases@1.1.0', 'builtin.phases@1.2.0']) expect(ids).not.toContain(id);
  });

  it.each(CASES)('un projet $key créé sans version prend $current et accepte un fichier', async (c) => {
    const p = await app.call('projects.create', { name: 'Neuf', methodKey: c.key });
    expect(p.methodVersion).toBe(c.current);
    const d = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: pdf, title: 'Plan' });
    expect(d.item.title).toBe('Plan');
    expect((await app.call('documents.list', { projectId: p.id })).length).toBe(1);
  });

  it('un espace ouvert deux fois n’installe pas deux fois les versions et n’altère pas les anciennes', async () => {
    const before = await Promise.all(CASES.flatMap((c) => [c.from, c.to].map((v) => app.call('methods.get', { key: c.key, version: v }))));
    app.dispose();
    const again = env.makeApp();
    await again.reopenLast();
    const after = await Promise.all(CASES.flatMap((c) => [c.from, c.to].map((v) => again.call('methods.get', { key: c.key, version: v }))));
    expect(after.map((m) => m.checksum)).toEqual(before.map((m) => m.checksum));
    const list = (await again.call('methods.list')).map((m) => `${m.key}@${m.version}`);
    expect(new Set(list).size).toBe(list.length);
    again.dispose();
  });
});

describe('A2 — projet existant : migration explicite, rien en silence', () => {
  it.each(CASES)('$key $from → $to : plan sans blocage ni perte, données conservées, retour arrière avant tout import', async (c) => {
    const p0 = await app.call('projects.create', { name: 'Ancien', methodKey: c.key, methodVersion: c.from });
    expect(p0.methodVersion).toBe(c.from);
    // Un projet resté en ancienne version n'a ni document ni possibilité d'en ranger un.
    expect(await app.call('documents.list', { projectId: p0.id })).toEqual([]);
    await expect(app.call('documents.importFile', { projectId: p0.id, typeKey: 'document', sourcePath: pdf, title: 'Plan' })).rejects.toBeDefined();

    const a1 = await app.call('items.create', { projectId: p0.id, typeKey: 'action', title: 'Première' });
    const a2 = await app.call('items.create', { projectId: p0.id, typeKey: 'action', title: 'Seconde' });
    await app.call('items.create', { projectId: p0.id, typeKey: 'action', title: 'Troisième' });
    const done = c.key === 'builtin.blank' ? 'fait' : 'terminee';
    const states = (await app.call('items.availableTransitions', { id: a2.id })).map((t) => t.to);
    const target = states.includes(done) ? done : states.find((s) => s !== a2.state)!;
    const a2t = await app.call('items.transition', { id: a2.id, rev: a2.rev, to: target, comment: 'Fait en réunion' });
    await app.call('links.create', { projectId: p0.id, fromId: a1.id, toId: a2.id, kind: 'depends_on' }).catch(() => undefined);
    const withField = c.key === 'builtin.blank' ? p0 : await app.call('projects.update', { id: p0.id, rev: p0.rev, fields: { objectif: 'Un objectif' } });

    const itemsBefore = await app.call('items.list', { projectId: p0.id });
    const linksBefore = await app.call('links.list', { projectId: p0.id });
    const historyBefore = await app.call('history.list', { projectId: p0.id, limit: 1000 });

    const plan = await app.call('projects.migrationPlan', { id: p0.id, toVersion: c.to });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toEqual([]);
    expect(plan.stateMappings).toEqual([]);
    expect(plan.types.find((t) => t.typeKey === 'document')).toMatchObject({ change: 'added', itemCount: 0 });
    expect(plan.types.filter((t) => t.change === 'removed')).toEqual([]);
    // Rien ne change tant que la migration n'est pas acceptée.
    expect((await app.call('projects.get', { id: p0.id })).project.methodVersion).toBe(c.from);

    const { project, migration } = await app.call('projects.migrate', { id: p0.id, rev: withField.rev, toVersion: c.to });
    expect(project.methodVersion).toBe(c.to);
    const strip = (items: typeof itemsBefore) => items.map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields }));
    expect(strip(await app.call('items.list', { projectId: p0.id }))).toEqual(strip(itemsBefore));
    expect(await app.call('links.list', { projectId: p0.id })).toEqual(linksBefore);
    expect(a2t.state).toBe(target);
    const historyAfter = await app.call('history.list', { projectId: p0.id, limit: 1000 });
    // L'historique est conservé : les entrées antérieures sont identiques, la migration y ajoute la sienne.
    expect(historyAfter.length).toBeGreaterThan(historyBefore.length);
    for (const e of historyBefore) expect(historyAfter).toContainEqual(e);

    // Retour arrière possible tant que rien n'a été fait après la migration.
    const reverted = await app.call('projects.revertMigration', { id: p0.id, rev: project.rev, migrationId: migration.id });
    expect(reverted.methodVersion).toBe(c.from);
    expect(strip(await app.call('items.list', { projectId: p0.id }))).toEqual(strip(itemsBefore));

    // On migre de nouveau, puis un fichier peut être rangé.
    const again = await app.call('projects.migrate', { id: p0.id, rev: reverted.rev, toVersion: c.to });
    const d = await app.call('documents.importFile', { projectId: p0.id, typeKey: 'document', sourcePath: pdf, title: 'Plan' });
    expect(d.item.title).toBe('Plan');
    // Après cet import, le retour arrière est refusé : le projet a été modifié (constat, pas une anomalie).
    await expect(
      app.call('projects.revertMigration', { id: p0.id, rev: (await app.call('projects.get', { id: p0.id })).project.rev, migrationId: again.migration.id }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});
