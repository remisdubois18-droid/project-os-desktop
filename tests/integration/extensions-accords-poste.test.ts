/**
 * Accords d'une extension et poste : un accord vaut sur le poste où la personne l'a donné. Ailleurs, il reste montré, sans effet,
 * et se redonne d'un geste. Ouvert de nouveau sur le même poste (fermeture, sauvegarde restaurée), rien n'est redemandé.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation) ; un autre poste est un autre dossier de réglages.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import { buildCatalog } from '../../src/backend/modules/team/changes/catalog';
import type { ExtensionGrant, ExtensionScope } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

const ID = 'exemple.lecture';
const PW = 'mot-de-passe-de-test';
const WS: ExtensionScope = { kind: 'workspace' };
const READ = { permission: 'data.read', scope: WS };
const PANEL = { permission: 'ui.panel', scope: WS };
const PLAN = { permission: 'schedule', scope: WS, schedule: { everyMinutes: 60 } };
const ASKED = ['data.read', 'ui.panel', 'schedule'];
const plus = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();
type Reply = { ok: boolean; error?: { code: string; message: string } };

let env: TestEnv;
let a: BackendApp;
let dir: string;
let p1: string;

/** Une application avec son hôte, sur le poste dont les réglages sont dans `poste`. */
function open(poste: string): BackendApp {
  const app = env.makeApp({ settingsDir: join(env.root, poste) });
  const host = new FakeHost();
  host.program = async (ctx) => ctx.call('items.list', { projectId: p1 });
  registerExtensionHost(app, host);
  return app;
}
beforeEach(async () => {
  env = testEnv();
  a = open('poste-a');
  dir = join(env.workspacesDir, 'espace');
  await a.call('workspace.create', { directory: dir, name: 'Espace', password: PW, rememberOnStation: true });
  await a.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
  p1 = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  await a.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action' });
});
afterEach(() => env.cleanup());

async function install(app: BackendApp, grants: object[], spec: Parameters<typeof buildCodeExtension>[2] = {}) {
  const path = buildCodeExtension(join(env.root, `e${Math.random().toString(36).slice(2)}.posext`), `return ${JSON.stringify(spec.version ?? '1')};`, { permissions: ASKED, ...spec });
  const inspection = await app.call('extensions.inspect', { path });
  const done = await app.call('extensions.install', { path, checksum: inspection.checksum, ...(spec.sign ? {} : { acceptUnsigned: true }), grants: grants as never });
  return { inspection, extension: done.extension };
}
const grants = async (app: BackendApp) => (await app.call('extensions.get', { id: ID })).grants.filter((g) => g.revokedAt === null);
const brief = (list: ExtensionGrant[]) => list.map((g) => [g.permission, g.station, g.toRenew]).sort();
const reads = async (app: BackendApp) => (await app.call('extensions.run', { id: ID })).result as Reply;
const waiting = async (app: BackendApp) => (await app.call('extensions.list', {})).find((e) => e.id === ID)!.grantsToRenew;
/** Redonne un accord tel que l'écran le fait : la même permission, la même portée. */
const again = (app: BackendApp, g: ExtensionGrant) =>
  app.call('extensions.grant', { id: ID, grant: { permission: g.permission, scope: g.scope!, ...(g.hosts ? { hosts: g.hosts } : {}), ...(g.schedule ? { schedule: { everyMinutes: g.schedule.everyMinutes } } : {}) } });

/** Sauvegarde faite sur le poste A, puis restaurée et ouverte par `poste`. */
async function restoredOn(poste: string): Promise<BackendApp> {
  const path = join(env.root, 'sauvegarde.posbackup');
  await a.call('backup.create', { destination: path, password: PW });
  a.dispose();
  const app = open(poste);
  const directory = join(env.root, `repris-${poste}`);
  await app.call('backup.restore', { path, directory, password: PW });
  await app.call('workspace.open', { directory, password: PW });
  return app;
}

describe('sauvegarde restaurée', () => {
  it('sur un autre poste : les accords sont montrés à redonner, n’ouvrent rien, et se redonnent d’un geste', async () => {
    await install(a, [READ, PANEL, PLAN]);
    expect((await reads(a)).ok).toBe(true);
    const grantedAt = (await grants(a))[0]!.grantedAt;

    const b = await restoredOn('poste-b');
    expect(await reads(b)).toMatchObject({ ok: false, error: { code: 'permission' } });
    expect(await b.call('extensions.panels', { placement: 'workspace' })).toEqual([]);
    expect((await runScheduledTick(b, plus(grantedAt, 61))).started).toEqual([]);
    expect(brief(await grants(b))).toEqual([['data.read', 'other', true], ['schedule', 'other', true], ['ui.panel', 'other', true]]);
    expect(await waiting(b)).toBe(3);

    for (const g of await grants(b)) await again(b, g);
    expect(await waiting(b)).toBe(0);
    expect((await reads(b)).ok).toBe(true);
    expect(await b.call('extensions.panels', { placement: 'workspace' })).toHaveLength(1);
    const plan = (await grants(b)).find((g) => g.permission === 'schedule' && g.station === 'here')!;
    expect((await runScheduledTick(b, plus(plan.grantedAt, 61))).started).toEqual([ID]);
  });

  it('sur le même poste : rien n’est redemandé', async () => {
    await install(a, [READ, PLAN]);
    const same = await restoredOn('poste-a');
    expect(brief(await grants(same))).toEqual([['data.read', 'here', false], ['schedule', 'here', false]]);
    expect(await waiting(same)).toBe(0);
    expect((await reads(same)).ok).toBe(true);
  });
});

describe('même dossier ouvert tour à tour par deux postes', () => {
  const pass = async (from: BackendApp, poste: string) => {
    from.dispose();
    const app = open(poste);
    await app.call('workspace.open', { directory: dir, password: PW });
    return app;
  };

  it('chaque poste garde ses accords : redonner ici ne retire rien là-bas, retirer ici non plus', async () => {
    await install(a, [READ]);
    const b = await pass(a, 'poste-b');
    expect((await reads(b)).ok).toBe(false);
    await again(b, (await grants(b))[0]!);
    expect(brief(await grants(b))).toEqual([['data.read', 'here', false], ['data.read', 'other', false]]);
    await b.call('extensions.revoke', { id: ID, grantId: (await grants(b)).find((g) => g.station === 'here')!.id });
    expect((await reads(b)).ok).toBe(false);
    const back = await pass(b, 'poste-a');
    expect((await reads(back)).ok).toBe(true);
    expect(await waiting(back)).toBe(0);
  });

  it('le même accord donné sur deux autres postes n’est proposé qu’une fois', async () => {
    await install(a, [READ]);
    const b = await pass(a, 'poste-b');
    await again(b, (await grants(b))[0]!);
    const c = await pass(b, 'poste-c');
    expect(brief(await grants(c))).toEqual([['data.read', 'other', false], ['data.read', 'other', true]]);
    expect(await waiting(c)).toBe(1);
    await again(c, (await grants(c)).find((g) => g.toRenew)!);
    expect(await waiting(c)).toBe(0);
    expect((await reads(c)).ok).toBe(true);
  });

  it('mise à jour signée par la même clé : les accords de chaque poste restent, chacun chez soi', async () => {
    const sign = { key: publisherKey() };
    await install(a, [READ], { sign });
    const b = await pass(a, 'poste-b');
    const { inspection } = await install(b, [], { version: '1.1.0', sign });
    expect(inspection.existingGrants).toEqual([]);
    expect(inspection.permissionRequests.find((r) => r.permission === 'data.read')!.granted).toBe(false);
    expect((await reads(b)).ok).toBe(false);
    const back = await pass(b, 'poste-a');
    expect((await reads(back)).ok).toBe(true);
  });

  it('mise à jour sans identité commune : l’accord de l’autre poste ne passe pas au nouveau code', async () => {
    await install(a, [READ]);
    const b = await pass(a, 'poste-b');
    const { inspection } = await install(b, [], { version: '1.1.0' });
    // Le retrait est annoncé avant l'installation.
    expect(inspection.findings.find((f) => f.code === 'grants_elsewhere_dropped')?.severity).toBe('warning');
    const back = await pass(b, 'poste-a');
    expect(await grants(back)).toEqual([]);
    expect((await reads(back)).ok).toBe(false);
  });

  it('activité : chaque exécution dit si elle a eu lieu sur ce poste', async () => {
    await install(a, [READ]);
    await reads(a);
    const b = await pass(a, 'poste-b');
    await reads(b);
    b.currentSession!.db.run("INSERT INTO extension_runs (id, extension_id, version, started_at, started_by, outcome) VALUES ('ancienne', ?, '1.0.0', '2026-01-01T00:00:00.000Z', 'Avant', 'completed')", ID);
    expect((await b.call('extensions.activity', { id: ID })).runs.map((r) => r.station)).toEqual(['here', 'other', 'unknown']);
  });
});

describe('accords enregistrés avant que le poste ne soit noté', () => {
  it('sans effet et à redonner ; redonné, l’ancien est retiré, avec sa trace', async () => {
    await install(a, [READ]);
    a.currentSession!.db.run('UPDATE extension_grants SET node = NULL');
    expect((await reads(a)).ok).toBe(false);
    expect(brief(await grants(a))).toEqual([['data.read', 'unknown', true]]);
    expect(await waiting(a)).toBe(1);
    const old = (await grants(a))[0]!;
    await again(a, old);
    expect((await reads(a)).ok).toBe(true);
    expect(brief(await grants(a))).toEqual([['data.read', 'here', false]]);
    const all = (await a.call('extensions.get', { id: ID })).grants;
    expect(all.find((g) => g.id === old.id)).toMatchObject({ revokedAt: expect.any(String), revokeReason: 'remplacé par l’accord donné sur ce poste' });
  });

  it('réinstaller le même fichier ne les remet pas en vigueur', async () => {
    const path = buildCodeExtension(join(env.root, 'meme.posext'), 'return 1;', { permissions: ASKED });
    const i = await a.call('extensions.inspect', { path });
    await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [READ] });
    a.currentSession!.db.run('UPDATE extension_grants SET node = NULL');
    const j = await a.call('extensions.inspect', { path });
    expect(j.existingGrants).toEqual([]);
    expect(j.permissionRequests.find((r) => r.permission === 'data.read')!.granted).toBe(false);
    await a.call('extensions.install', { path, checksum: j.checksum, acceptUnsigned: true });
    expect((await reads(a)).ok).toBe(false);
  });
});

describe('planification accordée sous un autre profil de ce poste', () => {
  it('montrée à redonner, puis remplacée : plus aucun report', async () => {
    await install(a, [PLAN]);
    a.currentSession!.db.run("UPDATE extension_grants SET granted_by_id = 'autre-profil', granted_by = 'Marie'");
    expect(brief(await grants(a))).toEqual([['schedule', 'here', true]]);
    await again(a, (await grants(a))[0]!);
    const list = await grants(a);
    expect(brief(list)).toEqual([['schedule', 'here', false]]);
    const tick = await runScheduledTick(a, plus(list[0]!.grantedAt, 61));
    expect(tick).toEqual({ started: [ID], skipped: [] });
  });
});

describe('équipe', () => {
  it('ni les extensions ni leurs accords ne s’échangent entre ordinateurs', () => {
    const names = buildCatalog(a.currentSession!.db, BACKEND_MODULES).tables.map((t) => t.name);
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((n) => n.startsWith('extension'))).toEqual([]);
  });
});
