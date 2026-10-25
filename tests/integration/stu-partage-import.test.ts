/**
 * stu-T6 — Partage en équipe d'une méthode importée depuis un fichier (REV-ST-3 d) : l'écran lit le pack
 * (`studio.readPack`, définition dans l'aperçu) puis l'importe au premier niveau (`methods.importDefinition`) : l'opération
 * est captée, reçue par l'autre poste, et un projet qu'il crée avec elle est accepté par le point. En contraste,
 * `studio.importPack` (chemin local) reste sur le poste ; import sous une autre clé (conflit) partagé de même.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { checksumOf } from '../../src/backend/util/hash';
import { testEnv, type TestEnv } from '../helpers/backend';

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

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

async function team() {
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
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  const b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  return { a, b };
}

/** Pack d'une méthode venue d'un autre espace, écrit dans un fichier. */
function packFile(key: string, name: string): string {
  const def: MethodDefinition = { ...structuredClone(phasesMethod_1_0_0), key, version: '1.0.0', name };
  const file = join(env.root, `${key}.json`);
  writeFileSync(file, serializePack(buildPack(def, { author: '', exportedAt: '2026-10-25T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
  return file;
}

describe('stu-T6 : méthode importée depuis un fichier, partagée en équipe', () => {
  it('aperçu → import au premier niveau sur A ; reçue par B ; projet créé sur B accepté par le point', async () => {
    const { a, b } = await team();
    const preview = await a.call('studio.readPack', { path: packFile('user.structure', 'Méthode Structure') });
    expect(preview.install).toBe('absent');
    expect(preview.definition?.key).toBe('user.structure');
    const r = await a.call('methods.importDefinition', { definition: preview.definition! });
    expect(r.created).toBe(true);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await b.call('sync.syncNow');
    expect((await b.call('methods.get', { key: 'user.structure', version: '1.0.0' })).status).toBe('published');
    await b.call('projects.create', { name: 'Sur B', methodKey: 'user.structure' });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
  });

  it('contraste : `studio.importPack` (chemin local) reste sur le poste', async () => {
    const { a, b } = await team();
    const file = packFile('user.locale', 'Méthode locale');
    const preview = await a.call('studio.readPack', { path: file });
    await a.call('studio.importPack', { path: file, checksum: preview.checksum });
    expect((await a.call('methods.get', { key: 'user.locale', version: '1.0.0' })).status).toBe('published');
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    await expect(b.call('methods.get', { key: 'user.locale', version: '1.0.0' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('aperçu : définition seulement pour un pack sans erreur ; cas « déjà présente » et « réservé » identiques par les deux chemins', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'Seul'), name: 'Seul' });
    // Déjà présente à l'identique : sans effet.
    const file = packFile('user.structure', 'Méthode Structure');
    const first = await a.call('studio.readPack', { path: file });
    await a.call('methods.importDefinition', { definition: first.definition! });
    const again = await a.call('studio.readPack', { path: file });
    expect(again.install).toBe('identical');
    expect((await a.call('methods.importDefinition', { definition: again.definition! })).created).toBe(false);
    // Clé réservée (`pret.` falsifiée) : refusée sous sa clé, acceptée sous la clé proposée.
    const forged = await a.call('studio.readPack', { path: packFile('pret.etapes', 'Faux') });
    expect(forged.install).toBe('reserved');
    await expect(a.call('methods.importDefinition', { definition: forged.definition! })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await a.call('methods.importDefinition', { definition: { ...forged.definition!, key: forged.suggestedKey! } })).created).toBe(true);
    // Pack invalide : pas de définition dans l'aperçu.
    const bad = join(env.root, 'invalide.json');
    const invalidDef = { ...structuredClone(phasesMethod_1_0_0), key: 'user.invalide', version: '1.0.0', name: 'Invalide', views: [{ key: 'v', label: 'V', kind: 'kanban', typeKeys: ['inconnu'] }] } as MethodDefinition;
    writeFileSync(bad, serializePack(buildPack(invalidDef, { author: '', exportedAt: '2026-10-25T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
    const invalid = await a.call('studio.readPack', { path: bad });
    expect(invalid.issues.length).toBeGreaterThan(0);
    expect(invalid.definition).toBeUndefined();
  });

  it('compte limité au groupe Studio : `methods.importDefinition` refusé, `studio.importPack` permis (repli de l’écran, poste seul)', async () => {
    const { a } = await team();
    const studioOnly = await a.call('access.createRole', {
      name: 'Studio seulement',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'group', group: 'studio', nature: 'admin' }, scope: { kind: 'workspace' } },
      ],
    });
    const max = await a.call('access.createAccount', { name: 'Max' });
    await a.call('access.assign', { accountId: max.id, roleId: studioOnly.id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: max.id });
    const file = packFile('user.studio', 'Méthode du Studio');
    const preview = await a.call('studio.readPack', { path: file });
    await expect(a.call('methods.importDefinition', { definition: preview.definition! })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await a.call('studio.importPack', { path: file, checksum: preview.checksum })).created).toBe(true);
  });

  it('conflit de clé : import sous la clé proposée, partagé de même', async () => {
    const { a, b } = await team();
    await a.call('methods.importDefinition', { definition: { ...structuredClone(phasesMethod_1_0_0), key: 'user.structure', version: '1.0.0', name: 'Déjà là' } });
    const preview = await a.call('studio.readPack', { path: packFile('user.structure', 'Méthode Structure') });
    expect(preview.install).toBe('conflict');
    const key = preview.suggestedKey!;
    await a.call('methods.importDefinition', { definition: { ...preview.definition!, key } });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await b.call('sync.syncNow');
    expect((await b.call('methods.get', { key, version: '1.0.0' })).name).toBe('Méthode Structure');
  });
});
