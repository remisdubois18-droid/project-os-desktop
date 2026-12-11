/**
 * Mandat D-288, tranche x-c-connecteurs (CH-388), S28 sur deux postes (relecture indépendante, constat 2) : le numéro retenu au
 * rapprochement par titre voyage avec le lot répliqué (ligne mise à jour : numéro de l'écriture transportée). Sur le second
 * poste, le ticket renommé est retrouvé par son numéro, sans doublon. Point et postes réels, en processus ; fichiers GLPI
 * fabriqués (`tests/fixtures/mandat-x-t/`).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { applyToolProfile, TOOL_PROFILES } from '../../src/core/imports/profiles';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const FIX = join(__dirname, '..', 'fixtures', 'mandat-x-t');
const GLPI = TOOL_PROFILES.find((p) => p.key === 'glpi')!;
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env.cleanup();
});

const app = (name: string): BackendApp => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });

async function importGlpi(x: BackendApp, projectId: string, file: string) {
  const sourcePath = join(FIX, file);
  const first = await x.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action' });
  const applied = applyToolProfile(GLPI, first.columns.map((c) => c.header), first.targets);
  const settings = { mapping: applied.mapping, valueMappings: applied.valueMappings, externalSource: applied.source };
  const preview = await x.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings });
  await x.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings, fingerprint: preview.fingerprint });
  return preview;
}

it('rapprochement par titre sur le poste A, ticket renommé importé sur le poste B : retrouvé par son numéro, sans doublon', async () => {
  env = testEnv();
  const a = app('Claire');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const project = await a.call('projects.create', { name: 'Accueil du public', methodKey: 'builtin.phases' });
  const action = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Raccorder l’imprimante du hall' });
  const claire = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, pointDir) });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tok = await a.call('sync.issueAccountToken', { accountId: claire.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tok.token });
  await a.call('sync.register');
  const b = app('Claire-2');
  await b.call('sync.join', { url, profile: 'poste', token: tok.token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: claire.id });

  // Poste A : premier export, 312 rapproché de A-1 par son titre (statut repris : ligne mise à jour), 313 créé.
  const p1 = await importGlpi(a, project.id, 'glpi-s28-1.csv');
  expect(p1.rows.find((r) => r.line === 2)).toMatchObject({ status: 'update', match: { itemId: action.id, by: 'title' } });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });

  // Poste B : second export, 312 renommé puis résolu.
  const p2 = await importGlpi(b, project.id, 'glpi-s28-2.csv');
  expect(p2.rows.find((r) => r.line === 2)!.match).toMatchObject({ itemId: action.id, by: 'external' });
  const onB = (await b.call('items.list', { projectId: project.id, typeKeys: ['action'] })).filter((i) => !i.deletedAt);
  expect(onB).toHaveLength(2);
}, 60_000);
