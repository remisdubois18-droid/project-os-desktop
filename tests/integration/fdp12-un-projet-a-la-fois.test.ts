/**
 * FDP-12 (audit du 21/12/2026 ; choix du propriétaire du 23/12/2026 : « Un seul projet à la fois ») — une extension qui lit
 * les données ET déclare un accès au réseau ne lit qu'un seul projet : à l'accord, à la mise à jour et à chaque appel.
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation) ; le transport réseau est simulé.
 */
import { stationOf } from '../../src/backend/modules/extensions/station';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { ExtensionScope } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;
let p2: string;
let a1: string;
let a2: string;

const ID = 'exemple.lecture';
const API = 'https://api.exemple.org';
const network = { hosts: [{ url: API }] };
const BOTH = ['data.read', 'network.hosts'];
const WS: ExtensionScope = { kind: 'workspace' };
const project = (projectId: string): ExtensionScope => ({ kind: 'project', projectId });
const read = (scope: ExtensionScope) => ({ permission: 'data.read', scope });
const NET = { permission: 'network.hosts', scope: WS, hosts: [API] };
type Reply = { ok: boolean; data?: unknown; error?: { code: string; message: string } };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
  p1 = (await app.call('projects.create', { name: 'Projet A', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Projet B', methodKey: 'builtin.simple' })).id;
  a1 = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action de A' })).id;
  a2 = (await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Action de B' })).id;
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

async function prepare(spec: Parameters<typeof buildCodeExtension>[2] = {}) {
  const path = buildCodeExtension(join(env.root, `e${Math.random().toString(36).slice(2)}.posext`), `return ${JSON.stringify(spec.version ?? '1')};`, { permissions: BOTH, network, ...spec });
  return { path, inspection: await app.call('extensions.inspect', { path }) };
}
async function install(grants: { permission: string; scope: ExtensionScope; hosts?: string[] }[], spec: Parameters<typeof buildCodeExtension>[2] = {}, keepGrants?: string[]) {
  const { path, inspection } = await prepare(spec);
  return app.call('extensions.install', { path, checksum: inspection.checksum, acceptUnsigned: true, grants, ...(keepGrants ? { keepGrants } : {}) });
}
const reads = async () => (await app.call('extensions.get', { id: ID })).grants.filter((g) => g.permission === 'data.read' && g.revokedAt === null);
/** Ce que l'extension lit réellement : objets et fiches des deux projets. */
async function reachable() {
  host.program = async (ctx) => ({
    a: await ctx.call('items.list', { projectId: p1 }),
    b: await ctx.call('items.list', { projectId: p2 }),
    ficheA: await ctx.call('projects.get', { projectId: p1 }),
    ficheB: await ctx.call('projects.get', { projectId: p2 }),
    actionA: await ctx.call('items.get', { id: a1 }),
    actionB: await ctx.call('items.get', { id: a2 }),
  });
  const r = (await app.call('extensions.run', { id: ID })).result as Record<string, Reply>;
  return { r, ok: Object.keys(r).filter((k) => r[k]!.ok) };
}
/** Accord écrit directement en base, donné sur ce poste sauf mention contraire, comme en portait un espace d'avant cette règle. */
function oldGrant(scope: ExtensionScope, node: string | null = stationOf(app)) {
  const id = `ancien-${Math.random().toString(36).slice(2)}`;
  app.currentSession!.db.run(
    "INSERT INTO extension_grants (id, extension_id, permission, scope, version, granted_at, granted_by, node) VALUES (?, ?, 'data.read', ?, '1.0.0', '2026-01-01T00:00:00.000Z', 'Avant', ?)",
    id, ID, JSON.stringify(scope), node,
  );
}

describe('à l’accord', () => {
  it('tout l’espace et un type sans projet sont refusés ; un projet, un type d’un projet et un objet sont admis', async () => {
    await install([NET]);
    for (const scope of [WS, { kind: 'type', typeKey: 'action' } as ExtensionScope]) {
      await expect(app.call('extensions.grant', { id: ID, grant: read(scope) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('un seul projet à la fois') });
    }
    expect(await reads()).toEqual([]);
    for (const scope of [project(p1), { kind: 'type', typeKey: 'action', projectId: p1 } as ExtensionScope, { kind: 'object', objectId: a1 } as ExtensionScope]) {
      await app.call('extensions.grant', { id: ID, grant: read(scope) });
    }
    expect(await reads()).toHaveLength(3); // même projet : les accords se complètent
    expect((await reachable()).ok).toEqual(['a', 'ficheA', 'actionA']);
  });

  it('à l’installation : portée large ou deux projets refusés avant toute écriture', async () => {
    await expect(install([read(WS), NET])).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(install([read(project(p1)), read(project(p2)), NET])).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('en couvrent plusieurs') });
    expect(await app.call('extensions.list', {})).toEqual([]);
  });

  it('la règle tient à ce que la version déclare, même sans accord réseau', async () => {
    await install([]);
    await expect(app.call('extensions.grant', { id: ID, grant: read(WS) })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('sans réseau, la lecture de tout l’espace reste possible', async () => {
    await install([read(WS)], { permissions: ['data.read'], network: undefined as never });
    expect((await reachable()).ok).toEqual(['a', 'b', 'ficheA', 'ficheB', 'actionA', 'actionB']);
  });

  it('l’accord sur un objet vaut pour le projet de cet objet : il remplace la lecture d’un autre projet', async () => {
    await install([read(project(p1)), NET]);
    await app.call('extensions.grant', { id: ID, grant: read({ kind: 'object', objectId: a2 }) });
    const { r, ok } = await reachable();
    expect(ok).toEqual(['b', 'actionB']);
    expect(r.b!.data).toEqual([expect.objectContaining({ id: a2 })]); // la liste ne rend que cet objet
  });
});

describe('changer de projet', () => {
  it('le nouvel accord remplace le précédent, avec sa trace ; l’ancien projet n’est plus lisible', async () => {
    await install([read(project(p1)), NET]);
    expect((await reachable()).ok).toEqual(['a', 'ficheA', 'actionA']);
    const after = await app.call('extensions.grant', { id: ID, grant: read(project(p2)) });
    expect((await reads()).map((g) => g.scope)).toEqual([project(p2)]);
    expect(after.grants.find((g) => g.revokedAt !== null)).toMatchObject({ scope: project(p1), revokeReason: expect.stringContaining('un seul projet à la fois') });
    expect(after.grants.some((g) => g.permission === 'network.hosts' && g.revokedAt === null)).toBe(true);
    expect((await reachable()).ok).toEqual(['b', 'ficheB', 'actionB']);
    const events = app.currentSession!.db.all<{ action: string }>("SELECT action FROM events WHERE action = 'extensions.permission_revoked'");
    expect(events).toHaveLength(1);
  });

  it('une exécution en cours est arrêtée : elle ne passe pas d’un projet à l’autre', async () => {
    await install([read(project(p1)), NET]);
    const seen: Reply[] = [];
    host.program = async (ctx) => {
      seen.push(await ctx.call('items.get', { id: a1 }));
      await app.call('extensions.grant', { id: ID, grant: read(project(p2)) });
      seen.push(await ctx.call('items.get', { id: a2 }));
      return {};
    };
    const { run } = await app.call('extensions.run', { id: ID });
    await host.programDone;
    expect(run.outcome).toBe('stopped');
    expect(seen.map((r) => r.ok)).toEqual([true, false]);
  });
});

describe('à la mise à jour', () => {
  it('une version qui ajoute le réseau perd la lecture de tout l’espace, annoncée à l’inspection', async () => {
    const key = publisherKey();
    await install([read(WS)], { permissions: ['data.read'], network: undefined as never, sign: { key } });
    const { inspection } = await prepare({ version: '1.1.0', sign: { key } });
    expect(inspection.grantsNeedReconfirmation).toBe(false);
    expect(inspection.findings.find((f) => f.code === 'read_network_scope')).toMatchObject({ severity: 'warning', message: expect.stringContaining('tout l’Espace de travail') });
    expect(inspection.permissionRequests.find((r) => r.permission === 'data.read')?.granted).toBe(false);
    await install([], { version: '1.1.0', sign: { key } });
    expect(await reads()).toEqual([]);
    expect((await reachable()).ok).toEqual([]);
  });

  it('un accord large reconduit à la main est retiré quand même ; un accord sur un projet est gardé', async () => {
    const v1 = await install([read(WS)], { permissions: ['data.read'], network: undefined as never });
    await install([], { version: '1.1.0' }, v1.extension.grants.map((g) => g.id));
    expect(await reads()).toEqual([]);
    const v11 = await app.call('extensions.grant', { id: ID, grant: read(project(p1)) });
    await install([], { version: '1.2.0' }, v11.grants.filter((g) => g.revokedAt === null).map((g) => g.id));
    expect((await reads()).map((g) => g.scope)).toEqual([project(p1)]);
  });

  it('un accord donné avec la mise à jour remplace celui d’un autre projet', async () => {
    const v1 = await install([read(project(p1)), NET]);
    await install([read(project(p2))], { version: '1.1.0' }, v1.extension.grants.map((g) => g.id));
    expect((await reads()).map((g) => g.scope)).toEqual([project(p2)]);
  });
});

describe('exécution, journal et panneaux', () => {
  it('une mise à jour qui change de projet arrête l’exécution en cours, et le journal ne dit pas l’ancien accord gardé', async () => {
    const v1 = await install([read(project(p1)), NET]);
    const kept = v1.extension.grants.map((g) => g.id);
    const seen: Reply[] = [];
    host.program = async (ctx) => {
      seen.push(await ctx.call('items.get', { id: a1 }));
      await install([read(project(p2))], { version: '1.1.0' }, kept);
      seen.push(await ctx.call('items.get', { id: a2 }));
      return {};
    };
    const { run } = await app.call('extensions.run', { id: ID });
    await host.programDone;
    expect(run.outcome).toBe('stopped');
    expect(seen.map((r) => r.ok)).toEqual([true, false]);
    const last = app.currentSession!.db.get<{ data: string }>("SELECT data FROM events WHERE action = 'extensions.installed' AND json_extract(data, '$.version') = '1.1.0'")!;
    expect((JSON.parse(last.data) as { grantsKept: { permission: string }[] }).grantsKept.map((g) => g.permission)).toEqual(['network.hosts']);
  });

  it('un panneau publié disparaît dès que les accords de lecture couvrent deux projets', async () => {
    await install([read(project(p1)), NET, { permission: 'ui.panel', scope: WS }], { permissions: [...BOTH, 'ui.panel'] });
    host.program = async (ctx) => ctx.call('ui.render', { blocks: [{ kind: 'link', itemId: a1 }] });
    const shown = async () => (await app.call('extensions.panels', { placement: 'workspace' })).map((p) => p.description !== null);
    await app.call('extensions.panelAction', { id: ID, placement: 'workspace', projectId: null });
    expect(await shown()).toEqual([true]);
    oldGrant(project(p2));
    expect(await shown()).toEqual([false]);
  });
});

describe('accords d’avant la règle', () => {
  it('accord inerte d’un autre poste : il ne fait pas retirer l’accord valable à la mise à jour', async () => {
    const key = publisherKey();
    await install([read(project(p1)), NET], { sign: { key } });
    oldGrant(project(p2), 'autre-poste');
    await install([], { version: '1.1.0', sign: { key } });
    expect((await reachable()).ok).toEqual(['a', 'ficheA', 'actionA']);
  });

  it('plafond : l’accord hors plafond n’empêche pas de lire l’autre, à l’écran comme au courtier', async () => {
    await install([NET]);
    oldGrant(project(p1));
    oldGrant(project(p2));
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: [{ permission: 'data.read', scope: project(p1) }] });
    expect((await reachable()).ok).toEqual(['a', 'ficheA', 'actionA']);
    expect((await reads()).filter((g) => !g.scopeText.includes('n’ouvre aucun accès')).map((g) => g.scope)).toEqual([project(p1)]);
  });

  it('accord large : sans effet, dit à l’écran et dans le refus ; un nouvel accord le remplace', async () => {
    await install([NET]);
    oldGrant(WS);
    const { r, ok } = await reachable();
    expect(ok).toEqual([]);
    expect(r.a!.error).toMatchObject({ code: 'permission', message: expect.stringContaining('un seul projet à la fois') });
    expect((await reads())[0]!.scopeText).toBe('tout l’Espace de travail (n’ouvre aucun accès : cette extension ne lit qu’un seul projet à la fois)');
    await app.call('extensions.grant', { id: ID, grant: read(project(p1)) });
    expect((await reads()).map((g) => g.scopeText)).toEqual(['le projet « Projet A »']);
    expect((await reachable()).ok).toEqual(['a', 'ficheA', 'actionA']);
  });

  it('accords sur deux projets : aucun n’ouvre rien', async () => {
    await install([NET]);
    oldGrant(project(p1));
    oldGrant(project(p2));
    expect((await reachable()).ok).toEqual([]);
  });
});
