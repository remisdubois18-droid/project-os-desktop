/**
 * EQUIPE-DROITS, étape 1c (D-274 ; demande 3 de G-0, règle des fuites D-267) : le responsable (N+1) ne lit jamais plus
 * que son subordonné, sur les API réelles d'un poste, puis sur deux postes et un point réels.
 *
 * Sophie est la N+1 de Carla, Dir la N+2. Marc est propriétaire d'Alpha. Un rôle fait main limité au type « action »
 * (« Actions d'Alpha ») ne fait naître aucune lecture dérivée : Sophie ne lit ni le projet, ni ses éléments, ni sa liste
 * (refus neutre) ; l'onglet Partage, la réception (`accountReach`) et l'aperçu des permissions ne la nomment pas. Lecture
 * ou un préréglage à lectures sans l'assistant en font naître une, sans l'historique des demandes à l'assistant.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { accessService } from '../../src/backend/modules/access';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { ACCESS_GROUPS, DEFAULT_GROUP } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

const WS = { kind: 'workspace' } as const;
const N1 = 'Responsable (N+1) : lecture seule';
const ACTIONS_ONLY: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }];
const READ_AND_ITEMS: AccessPermission[] = [
  { grant: { kind: 'nature', nature: 'read' }, scope: WS },
  { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: WS },
];
/** Chaque groupe lu sauf l'historique (et l'assistant) : ne couvre plus la lecture du N+1. */
const READ_WITHOUT_HISTORY: AccessPermission[] = ACCESS_GROUPS.filter((g) => ![DEFAULT_GROUP, 'providers', 'history'].includes(g.key)).map((g) => ({
  grant: { kind: 'group', group: g.key, nature: 'read' },
  scope: WS,
}));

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

async function refused(p: Promise<unknown>, code = 'FORBIDDEN'): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

/* ------------------------------------------------------------------------------------------------ Un poste */

async function team() {
  env = testEnv();
  const app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Camille',
    modules: BACKEND_MODULES,
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  const account = async (name: string) => {
    await as(admin.id);
    return app.call('access.createAccount', { name });
  };
  const dir = await account('Dir');
  const sophie = await account('Sophie');
  const carla = await account('Carla');
  const marc = await account('Marc');
  const zoe = await account('Zoé');
  await as(admin.id);
  await app.call('access.updateAccount', { id: sophie.id, rev: sophie.rev, managerId: dir.id });
  await app.call('access.updateAccount', { id: carla.id, rev: carla.rev, managerId: sophie.id });
  await as(marc.id);
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
  await as(admin.id);
  const actionsRole = await app.call('access.createRole', { name: 'Actions d’Alpha', permissions: ACTIONS_ONLY });
  const limited = await app.call('access.assign', { accountId: carla.id, roleId: actionsRole.id, scope: { kind: 'project', projectId: alpha.id } });
  return { app, as, admin, dir, sophie, carla, marc, zoe, alpha, actionsRole, limited };
}

describe('1c, un poste : le N+1 ne lit jamais plus que son subordonné', () => {
  it('rôle « Actions d’Alpha » : Sophie (N+1) et Dir (N+2) ne lisent ni le projet, ni ses éléments, ni sa liste ; refus neutre ; Partage, réception et aperçu ne les nomment pas', async () => {
    const t = await team();
    // Carla lit ce que son rôle lui donne (les actions), pas la fiche du projet.
    await t.as(t.carla.id);
    await refused(t.app.call('projects.get', { id: t.alpha.id }));
    for (const who of [t.sophie, t.dir]) {
      await t.as(who.id);
      expect(await t.app.call('projects.list'), who.name).toEqual([]);
      const e = await refused(t.app.call('projects.get', { id: t.alpha.id }));
      await refused(t.app.call('items.list', { projectId: t.alpha.id }));
      await refused(t.app.call('history.list', { projectId: t.alpha.id, limit: 10 }));
      // Rien de plus que le refus d'un compte hors équipe : ni Carla, ni la hiérarchie, ni le rôle.
      expect(e.message).not.toMatch(/Carla|N\+1|Responsable|Actions d’Alpha/);
    }
    await t.as(t.zoe.id);
    const stranger = await refused(t.app.call('projects.get', { id: t.alpha.id }));
    await t.as(t.sophie.id);
    const sophieDenied = await refused(t.app.call('projects.get', { id: t.alpha.id }));
    expect(sophieDenied.message.replaceAll('Sophie', '·')).toBe(stranger.message.replaceAll('Zoé', '·'));
    // Onglet Partage du propriétaire : aucune lecture par la hiérarchie.
    await t.as(t.marc.id);
    expect((await t.app.call('access.projectShares', { projectId: t.alpha.id })).managerReaders).toEqual([]);
    // Réception sur le poste de Sophie : rien ; aperçu : aucune raison « Responsable (N+1) ».
    const access = accessService(t.app.requireSession());
    expect(access.accountReach(t.sophie.id, t.alpha.id)).toBe('none');
    expect(access.accountReach(t.dir.id, t.alpha.id)).toBe('none');
    await t.as(t.admin.id);
    const eff = await t.app.call('access.effective', { accountId: t.sophie.id, projectId: t.alpha.id });
    expect(eff.capabilities.flatMap((c) => c.reasons).filter((r) => r.roleName === N1)).toEqual([]);
    expect(eff.capabilities.find((c) => c.method === 'projects.get')?.decision).toBe('denied');
  });

  it('Lecture puis Modification données à Carla : Sophie lit Alpha, sans l’historique des demandes à l’assistant (que Carla ne lit plus non plus, S3a-1b ; le propriétaire le lit) ; retrait : lecture retirée', async () => {
    const t = await team();
    for (const level of ['read', 'write'] as const) {
      await t.as(t.marc.id);
      await t.app.call('access.shareProject', { projectId: t.alpha.id, accountId: t.carla.id, level });
      await t.as(t.sophie.id);
      expect((await t.app.call('projects.list')).map((p) => p.name), level).toEqual(['Alpha']);
      expect((await t.app.call('items.list', { projectId: t.alpha.id })).map((i) => i.title)).toEqual(['Action d’Alpha']);
      await refused(t.app.call('items.create', { projectId: t.alpha.id, typeKey: 'action', title: 'Intrus' }));
      await refused(t.app.call('providers.runs', { projectId: t.alpha.id }));
      // S3a-1b (perte décidée par la bascule) : ni la Lecture ni la Modification ne lisent plus l'historique des demandes ; le propriétaire, lui, le lit.
      await t.as(t.carla.id);
      await refused(t.app.call('providers.runs', { projectId: t.alpha.id }));
      await t.as(t.marc.id);
      expect(await t.app.call('providers.runs', { projectId: t.alpha.id })).toEqual([]);
    }
    await t.as(t.marc.id);
    expect((await t.app.call('access.projectShares', { projectId: t.alpha.id })).managerReaders.map((r) => [r.name, r.viaName])).toEqual([
      ['Dir', 'Carla'],
      ['Sophie', 'Carla'],
    ]);
    await t.app.call('access.shareProject', { projectId: t.alpha.id, accountId: t.carla.id, level: 'none' });
    await t.as(t.sophie.id);
    expect(await t.app.call('projects.list')).toEqual([]);
    await refused(t.app.call('projects.get', { id: t.alpha.id }));
  });

  it('préréglages copiés : Contributeur → Sophie lit Alpha mais pas `providers.runs` ; Responsable de projet → lit ; « Lire un projet » seul → ne lit pas', async () => {
    const t = await team();
    await t.as(t.admin.id);
    const contrib = await t.app.call('access.createRole', { name: 'Contributeur', fromPreset: 'contributeur' });
    const resp = await t.app.call('access.createRole', { name: 'Responsable de projet', fromPreset: 'responsable-projet' });
    const sheet = await t.app.call('access.createRole', { name: 'Fiche seule', permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS }] });
    const scope = { kind: 'project' as const, projectId: t.alpha.id };

    const one = await t.app.call('access.assign', { accountId: t.carla.id, roleId: sheet.id, scope });
    await t.as(t.sophie.id);
    await refused(t.app.call('projects.get', { id: t.alpha.id }));
    await t.as(t.admin.id);
    await t.app.call('access.unassign', { id: one.id });

    const two = await t.app.call('access.assign', { accountId: t.carla.id, roleId: contrib.id, scope });
    await t.as(t.sophie.id);
    expect((await t.app.call('projects.get', { id: t.alpha.id })).project.name).toBe('Alpha');
    await refused(t.app.call('providers.runs', { projectId: t.alpha.id }));
    await t.as(t.admin.id);
    await t.app.call('access.unassign', { id: two.id });
    await t.as(t.sophie.id);
    await refused(t.app.call('projects.get', { id: t.alpha.id }));

    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.carla.id, roleId: resp.id, scope });
    await t.as(t.sophie.id);
    expect((await t.app.call('items.list', { projectId: t.alpha.id })).length).toBe(1);
    await refused(t.app.call('providers.runs', { projectId: t.alpha.id }));
  });

  it('rôle libre de Carla modifié (`updateRole`) pour perdre une lecture : la lecture de Sophie est retirée aussitôt ; rendue : elle revient', async () => {
    const t = await team();
    await t.as(t.admin.id);
    const wide = await t.app.call('access.createRole', { name: 'Lecture et objets', permissions: READ_AND_ITEMS });
    await t.app.call('access.assign', { accountId: t.carla.id, roleId: wide.id, scope: { kind: 'project', projectId: t.alpha.id } });
    await t.as(t.sophie.id);
    expect((await t.app.call('projects.get', { id: t.alpha.id })).project.name).toBe('Alpha');
    await t.as(t.admin.id);
    const shrunk = await t.app.call('access.updateRole', { id: wide.id, rev: wide.rev, permissions: READ_WITHOUT_HISTORY });
    await t.as(t.sophie.id);
    await refused(t.app.call('projects.get', { id: t.alpha.id }));
    expect(await t.app.call('projects.list')).toEqual([]);
    await t.as(t.admin.id);
    await t.app.call('access.updateRole', { id: wide.id, rev: shrunk.rev, permissions: READ_AND_ITEMS });
    await t.as(t.sophie.id);
    expect((await t.app.call('projects.get', { id: t.alpha.id })).project.name).toBe('Alpha');
  });
});

/* ------------------------------------------------------------------------------------- Deux postes et un point */

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

function stationApp(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: BACKEND_MODULES,
  });
}

const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const a = stationApp('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const max = await a.call('access.createAccount', { name: 'Max' });
  await a.call('access.updateAccount', { id: nina.id, rev: nina.rev, managerId: max.id });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
  const actionsRole = await a.call('access.createRole', { name: 'Actions d’Alpha', permissions: ACTIONS_ONLY });
  await a.call('access.assign', { accountId: nina.id, roleId: actionsRole.id, scope: { kind: 'project', projectId: alpha.id } });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = stationApp('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: max.id, bootstrapToken: BOOT })).token;
  const m = stationApp('M');
  await m.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'M') });
  await m.call('access.selectAccount', { accountId: max.id });
  return { a, p, m, camille, nina, max, alpha };
}

describe('1c, deux postes et un point : même résultat partout', () => {
  it('rôle limité de Nina : Max (N+1) ne reçoit ni ne lit Alpha ; rôle couvrant la lecture : il le lit ; rôle réduit par `updateRole` : il le perd après synchronisation', async () => {
    const w = await world();
    const pointAccess = () => accessService(w.p.requireSession());
    // Au point comme sur le poste de Max : rien n'est remis, rien n'est lu.
    expect(pointAccess().accountReach(w.max.id, w.alpha.id)).toBe('none');
    expect(await w.m.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(await w.m.call('projects.list')).toEqual([]);
    await refused(w.m.call('projects.get', { id: w.alpha.id }));
    await refused(w.m.call('items.list', { projectId: w.alpha.id }));

    // L'administratrice (poste A) attribue à Nina un rôle qui lit tout (et plus) : Max lit Alpha sur son poste.
    const wide = await w.a.call('access.createRole', { name: 'Lecture et objets', permissions: READ_AND_ITEMS });
    await w.a.call('access.assign', { accountId: w.nina.id, roleId: wide.id, scope: { kind: 'project', projectId: w.alpha.id } });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(pointAccess().accountReach(w.max.id, w.alpha.id)).toBe('entire');
    const run = await w.m.call('sync.syncNow');
    // Alpha existait avant que Max y ait accès : la copie du poste est réalignée sur la nouvelle portée (projet ajouté).
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await w.m.call('projects.list')).map((x) => x.name)).toEqual(['Alpha']);
    expect((await w.m.call('items.list', { projectId: w.alpha.id })).map((i) => i.title)).toEqual(['Action d’Alpha']);
    await refused(w.m.call('providers.runs', { projectId: w.alpha.id }));
    await refused(w.m.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Intrus' }));

    // Le rôle perd la lecture de l'historique (poste A) : retirée au point, puis sur le poste de Max après synchronisation.
    await w.a.call('access.updateRole', { id: wide.id, rev: wide.rev, permissions: READ_WITHOUT_HISTORY });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(pointAccess().accountReach(w.max.id, w.alpha.id)).toBe('none');
    const after = await w.m.call('sync.syncNow');
    expect(after).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(failedHere(w.m)).toEqual([]);
    expect(failedHere(w.a)).toEqual([]);
    expect(await w.m.call('projects.list')).toEqual([]);
    await refused(w.m.call('projects.get', { id: w.alpha.id }));
    // Mêmes rôles et attributions partout.
    const rows = (x: BackendApp) => x.requireSession().db.all('SELECT id, permissions, rev FROM access_roles ORDER BY id');
    expect(rows(w.m)).toEqual(rows(w.p));
    expect(rows(w.a)).toEqual(rows(w.p));
  }, 180_000);
});
