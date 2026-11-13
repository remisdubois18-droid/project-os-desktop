/** AUD-6 : cas limites du module documents par l’API réelle (projet archivé, titre vide ou énorme, doublons, relance). */
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';

let env: TestEnv; let app: BackendApp; let projectId: string; let src: string;
beforeEach(async () => {
  env = testEnv(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
  src = join(env.root, 'sources'); mkdirSync(src, { recursive: true });
  writeFileSync(join(src, 'a.pdf'), makePdf(1));
});
afterEach(() => env.cleanup());
const add = (title: string, p = projectId) => app.call('documents.importFile', { projectId: p, typeKey: 'document', sourcePath: join(src, 'a.pdf'), title });

describe('limites', () => {
  it('titre vide / blanc', async () => {
    await expect(add('')).rejects.toBeTruthy();
    await expect(add('   ')).rejects.toBeTruthy();
    expect(await app.call('documents.list', { projectId })).toEqual([]);
  });
  it('deux fois le même fichier, même titre : deux documents', async () => {
    const a = await add('Même'); const b = await add('Même');
    expect(a.item.id).not.toBe(b.item.id);
    expect(a.versions[0]!.absolutePath).not.toBe(b.versions[0]!.absolutePath);
    expect(a.item.ref).not.toBe(b.item.ref);
  });
  it('projet archivé : ajout, version, archivage refusés ; lecture permise', async () => {
    const d = await add('Avant');
    const p = await app.call('projects.get', { id: projectId });
    const closed = await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await app.call('projects.archive', { id: projectId, rev: closed.rev });
    await expect(add('Après')).rejects.toBeTruthy();
    await expect(app.call('documents.importVersion', { documentId: d.item.id, sourcePath: join(src, 'a.pdf') })).rejects.toBeTruthy();
    await expect(app.call('documents.setArchived', { documentId: d.item.id, archived: true })).rejects.toBeTruthy();
    const open = await app.call('documents.pathToOpen', { documentId: d.item.id });
    expect(open.readOnly).toBe(true);
    expect((await app.call('documents.search', { projectId, query: 'avant' })).length).toBe(1);
  });
  it('recherche : % et _ littéraux, accents', async () => {
    await add('Budget 100% prêt_final');
    expect((await app.call('documents.search', { projectId, query: '100%' })).length).toBe(1);
    expect((await app.call('documents.search', { projectId, query: 'PRET_' })).length).toBe(1);
    expect((await app.call('documents.search', { projectId, query: '%%%' })).length).toBe(0);
  });
});
