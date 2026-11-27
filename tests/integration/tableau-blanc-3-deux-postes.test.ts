/**
 * TABLEAU-BLANC TB-3 — deux postes et un point (sur le modèle de `schemas-t0-deux-postes`) : un tableau blanc créé sur A se
 * relit sur B, puis sa nouvelle version sur A. **Aucune ligne nouvelle dans la réplication** : il voyage comme un document
 * (`documents.recordCreation` / `documents.recordVersion`, octets par empreinte), tracés et notes compris. Les deux postes
 * sont à jour ; un poste d'avant le tableau blanc est l'objet de `tableau-blanc-3-reprise`.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { diagramOutline } from '../../src/core/diagrams';
import { sampleMindmap } from '../fixtures/schemas/models';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

async function team(): Promise<{ a: BackendApp; b: BackendApp }> {
  env = testEnv();
  const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const point = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(point, pointDir, archive);
  authority = new PointAuthority(point, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  return { a, b };
}

describe('TB-3 — un tableau blanc créé sur un poste se relit sur l’autre', () => {
  it('création sur A, lecture sur B ; nouvelle version sur B, lecture sur A ; aucune ligne refusée', async () => {
    const { a, b } = await team();
    const p = await a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    const d = await a.call('documents.createDiagram', { projectId: p.id, typeKey: 'document', title: 'Tableau commun', content: sampleWhiteboard() });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const onB = await b.call('documents.readDiagram', { documentId: d.item.id });
    expect(onB).toMatchObject({ version: 1, latestVersion: 1, title: 'Tableau commun' });
    expect(onB.content).toEqual(sampleWhiteboard());
    expect(onB.outline).toBe(diagramOutline(sampleWhiteboard()));
    // Le texte de recherche (plan) a voyagé avec la version.
    expect((await b.call('documents.search', { projectId: p.id, query: 'structure' })).map((h) => h.document.item.id)).toEqual([d.item.id]);

    const next = sampleWhiteboard();
    next.nodes.push({ id: 'e6', label: 'Vu par Lou\nà reprendre jeudi', shape: 'note', color: 'green', x: 600, y: 300 });
    next.strokes.push({ id: 't3', color: 'purple', width: 'thick', points: [0, 0, 12.5, 40, 80, 40.5], arrow: true });
    await b.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: next });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    const onA = await a.call('documents.readDiagram', { documentId: d.item.id });
    expect(onA).toMatchObject({ version: 2, latestVersion: 2 });
    expect(onA.content).toEqual(next);
    expect(onA.outline).toContain('  à reprendre jeudi');
    // A, resté sur la version 1, ne peut plus l'écraser, ni par un tableau blanc ni par une carte.
    await expect(a.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleWhiteboard() })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(a.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sampleMindmap() })).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});
