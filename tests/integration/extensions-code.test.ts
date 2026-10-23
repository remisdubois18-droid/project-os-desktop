/**
 * Extensions à code (R-17, R-29 ; lot X2 du chantier N) au niveau de l'API, sur un espace réel : manifeste additif,
 * signature et politique, accord explicite des permissions, échec explicite sans hôte isolé, courtier en lecture seule
 * (portée, retrait, rejeu de jeton, limites), journal des appels, extension déclarative inchangée.
 *
 * L'hôte utilisé ici est un DOUBLE DE TEST (`FakeHost`) : il n'exécute aucun code d'extension et ne prouve rien sur
 * l'isolation ; il joue le rôle du code isolé pour éprouver le courtier. L'hôte réel est vérifié par
 * `tests/e2e/extensions-host.spec.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost, unregisterExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import type { AccessScope } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { DEFAULT_RUN_LIMITS } from '../../src/core/extensions';
import { buildCodeExtension, buildExtension, publisherKey } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

// RW-N-1 (recette Windows du 2026-10-04) : essai de charge (500 appels, chacun tracé dans SQLite en `synchronous FULL`).
// Mesuré sous Linux, suite complète en concurrence par défaut : ~2 à 3 s ; sous Windows (NTFS, 4 processus d'essai), plus
// de 20 s. Délai propre à cet essai, plus long sous `win32` ; ailleurs, délai global de `vitest.config.mts` (MC56-N-3).
// La charge et la propriété vérifiée restent les mêmes. La durée est écrite sur la sortie, sans assertion (MC56-N-1).
const LOAD_TEST_TIMEOUT_MS = process.platform === 'win32' ? 120_000 : undefined;

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;
let p2: string;
let action1: string;
let decision1: string;
let decisionP2: string;
/** Contrôle d'accès de test (chantier K simulé) : méthodes refusées au compte courant. */
const forbidden = new Set<string>();

const guardModule: BackendModule = {
  id: 'essai',
  migrations: [],
  guardApi: () => (call) => {
    if (forbidden.has(call.method)) throw new PosError('FORBIDDEN', `Permission manquante : ${call.method}.`);
  },
};

beforeEach(async () => {
  env = testEnv();
  forbidden.clear();
  app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Testeur',
    modules: [...BACKEND_MODULES, guardModule],
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  p1 = (await app.call('projects.create', { name: 'Projet accordé', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Projet voisin', methodKey: 'builtin.simple' })).id;
  action1 = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action lisible' })).id;
  decision1 = (await app.call('items.create', { projectId: p1, typeKey: 'decision', title: 'Décision hors portée' })).id;
  await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Action du projet voisin' });
  decisionP2 = (await app.call('items.create', { projectId: p2, typeKey: 'decision', title: 'Décision voisine' })).id;
  host = new FakeHost();
  // Reprise SEC-2d (C-1) : sans hôte branché, la règle des extensions à code échoue fermée (installation et accord
  // refusés) ; l'hôte double est donc branché d'emblée, et retiré par les essais « sans hôte ».
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

const file = (name: string) => join(env.root, name);
const CODE = 'return await pos.call("items.list", { projectId: input.projectId });';

async function installCode(path: string, opts: { grants?: { permission: string; scope: AccessScope }[]; acceptUnsigned?: boolean } = {}) {
  const inspection = await app.call('extensions.inspect', { path });
  expect(inspection.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return app.call('extensions.install', { path, checksum: inspection.checksum, acceptUnsigned: opts.acceptUnsigned ?? true, grants: opts.grants ?? [] });
}

/** Portée du modèle de K (CH-35) : les objets de type « action » de tous les projets. */
const grantP1Actions: { permission: string; scope: AccessScope } = { permission: 'data.read', scope: { kind: 'type', typeKey: 'action' } };

describe('manifeste additif et inspection', () => {
  it('extension déclarative inchangée : aucune exigence nouvelle, aucun constat nouveau, statut « non signée » affiché', async () => {
    const path = buildExtension(file('decl.posext'));
    const i = await app.call('extensions.inspect', { path });
    expect(i.installable).toBe(true);
    expect(i.execution).toBeNull();
    expect(i.permissionRequests).toEqual([]);
    expect(i.requiresUnsignedConsent).toBe(false);
    expect(i.signature.status).toBe('unsigned');
    expect(i.findings.map((f) => f.code)).toEqual([]);
    expect(i.manifest).not.toHaveProperty('execution');
    const r = await app.call('extensions.install', { path, checksum: i.checksum });
    expect(r.extension).toMatchObject({ kind: 'content', grants: [] });
    // Une extension déclarative qui demande une permission reste refusée.
    const perm = await app.call('extensions.inspect', { path: buildExtension(file('perm.posext'), { id: 'exemple.perm', mutate: (m) => (m.permissions = ['data.read']) }) });
    expect(perm.findings.filter((f) => f.severity === 'blocking').map((f) => f.code)).toEqual(['permission']);
  });

  it('extension à code : code déclaré, permissions demandées, consentement exigé si non signée', async () => {
    const i = await app.call('extensions.inspect', { path: buildCodeExtension(file('code.posext'), CODE) });
    expect(i.installable).toBe(true);
    expect(i.execution).toMatchObject({ entry: 'code/main.js', api: 1 });
    expect(i.permissionRequests).toEqual([expect.objectContaining({ permission: 'data.read', available: true, granted: false })]);
    expect(i.requiresUnsignedConsent).toBe(true);
    expect(i.findings.map((f) => [f.severity, f.code])).toEqual(expect.arrayContaining([['warning', 'unsigned'], ['info', 'code']]));
  });

  it('refuse : permission inconnue, permission prévue non disponible, code non déclaré, code altéré, autre fichier exécutable', async () => {
    const codes = async (path: string) => (await app.call('extensions.inspect', { path })).findings.filter((f) => f.severity === 'blocking').map((f) => f.code);
    expect(await codes(buildCodeExtension(file('a.posext'), CODE, { permissions: ['tout.faire'] }))).toEqual(['permission']);
    // Mission 3 : `ui.panel` et `schedule` sont disponibles ; plus aucune permission du catalogue n'est « prévue, non
    // disponible » (le refus `permission_unavailable` reste pour une permission ajoutée au catalogue avant son lot).
    expect(await codes(buildCodeExtension(file('b.posext'), CODE, { permissions: ['ui.panel'] }))).toEqual([]);
    expect(await codes(buildCodeExtension(file('c.posext'), CODE, { tamper: { name: 'code/main.js', data: Buffer.from('/* autre */') } }))).toEqual(['checksum']);
    expect(await codes(buildCodeExtension(file('d.posext'), CODE, { extra: [{ name: 'code/autre.js', data: Buffer.from('1') }] }))).toEqual(['executable']);
    expect(
      await codes(buildCodeExtension(file('e.posext'), CODE, { mutate: (m) => ((m.execution as Record<string, unknown>).entry = 'lib/main.js') })),
    ).toEqual(expect.arrayContaining(['execution']));
  });
});

describe('signature et politique (R-29)', () => {
  it('signature valide affichée (éditeur et empreinte) ; manifeste altéré après signature, signature illisible : refus', async () => {
    const key = publisherKey();
    const ok = await app.call('extensions.inspect', { path: buildCodeExtension(file('s.posext'), CODE, { sign: { key, publisher: 'Éditeur signé' } }) });
    expect(ok.signature).toMatchObject({ status: 'valid', publisher: 'Éditeur signé' });
    expect(ok.signature.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(ok.requiresUnsignedConsent).toBe(false);
    const altered = await app.call('extensions.inspect', {
      path: buildCodeExtension(file('t.posext'), CODE, { sign: { key }, tamperManifest: (m) => (m.name = 'Nom changé après signature') }),
    });
    expect(altered.signature.status).toBe('invalid');
    expect(altered.findings.filter((f) => f.severity === 'blocking').map((f) => f.code)).toEqual(['signature_invalid']);
    await expect(app.call('extensions.install', { path: altered.path, checksum: altered.checksum, acceptUnsigned: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    const garbage = await app.call('extensions.inspect', { path: buildCodeExtension(file('g.posext'), CODE, { sigText: '{"format":"autre"}' }) });
    expect(garbage.findings.map((f) => f.code)).toContain('signature_invalid');
    // Déclarative signée puis altérée : refusée aussi.
    const decl = await app.call('extensions.inspect', { path: buildExtension(file('ds.posext'), { sign: { key }, tamperManifest: (m) => (m.description = 'x') }) });
    expect(decl.installable).toBe(false);
  });

  it('non signée sans consentement : refus ; avec consentement : installée et marquée non vérifiée', async () => {
    const path = buildCodeExtension(file('u.posext'), CODE);
    const i = await app.call('extensions.inspect', { path });
    await expect(app.call('extensions.install', { path, checksum: i.checksum })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('consentement') });
    expect(await app.call('extensions.list')).toEqual([]);
    const r = await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true });
    expect(r.extension).toMatchObject({ kind: 'code', signature: { status: 'unsigned' } });
  });

  it('politique : signature exigée, éditeurs approuvés ; mise à jour signée par une autre clé refusée', async () => {
    const key = publisherKey();
    const other = publisherKey();
    await app.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [] });
    const unsigned = await app.call('extensions.inspect', { path: buildCodeExtension(file('u.posext'), CODE) });
    expect(unsigned.findings.map((f) => f.code)).toContain('signature_required');
    const signed = await app.call('extensions.inspect', { path: buildCodeExtension(file('s.posext'), CODE, { sign: { key } }) });
    expect(signed.installable).toBe(true);
    await app.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [{ fingerprint: signed.signature.fingerprint!, name: 'Éditeur de test' }] });
    const stranger = await app.call('extensions.inspect', { path: buildCodeExtension(file('o.posext'), CODE, { sign: { key: other } }) });
    expect(stranger.findings.map((f) => f.code)).toContain('publisher_not_approved');
    await installCode(signed.path);
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
    const upgrade = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), CODE, { version: '1.1.0', sign: { key: other } }) });
    expect(upgrade.findings.filter((f) => f.severity === 'blocking').map((f) => f.code)).toEqual(['publisher_changed']);
    const unsignedUpgrade = await app.call('extensions.inspect', { path: buildCodeExtension(file('v3.posext'), CODE, { version: '1.2.0' }) });
    expect(unsignedUpgrade.findings.map((f) => f.code)).toContain('publisher_changed');
    const history = await app.call('history.list', { limit: 100 });
    expect(history.some((h) => h.action === 'extensions.policy_changed')).toBe(true);
  });
});

describe('accord explicite des permissions', () => {
  it('accord à l’installation avec portée ; rien au-delà de la demande ; projet inconnu refusé', async () => {
    const path = buildCodeExtension(file('code.posext'), CODE);
    const i = await app.call('extensions.inspect', { path });
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'ui.panel', scope: { kind: 'workspace' } }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.read', scope: { kind: 'project', projectId: 'inconnu' } }] }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await app.call('extensions.list')).toEqual([]);
    // Portée « objet » inconnue : refus aussi (les références d'une portée doivent exister).
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.read', scope: { kind: 'object', objectId: 'inconnu' } }] }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Portée absente : aucune portée « tout » implicite.
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.read' } as never] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    const scope: AccessScope = { kind: 'type', typeKey: 'action', projectId: p1 };
    const r = await installCode(path, { grants: [{ permission: 'data.read', scope }, { permission: 'data.read', scope: { projectId: p1, typeKey: 'action', kind: 'type' } }] });
    // Deux accords identiques (ordre des clés près) : un seul enregistré, dans le modèle de K.
    expect(r.extension.grants).toEqual([expect.objectContaining({ permission: 'data.read', scope, revokedAt: null })]);
    expect(r.extension.grants[0]!.scopeText).toBe('les objets de type « action » du projet « Projet accordé »');
    const history = await app.call('history.list', { limit: 100 });
    expect(history.some((h) => h.action === 'extensions.permission_granted')).toBe(true);
  });

  it('mise à jour qui demande une permission nouvelle : aucune élévation silencieuse', async () => {
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;', { permissions: [] }));
    const v2 = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), CODE, { version: '1.1.0' }) });
    expect(v2.findings.map((f) => f.code)).toContain('permission_new');
    const r = await app.call('extensions.install', { path: v2.path, checksum: v2.checksum, acceptUnsigned: true });
    expect(r.extension.grants).toEqual([]);
    registerExtensionHost(app, host);
    host.program = async (ctx) => ctx.call('items.list', { projectId: p1 });
    const run = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(run.result).toMatchObject({ ok: false, error: { code: 'permission' } });
  });
});

describe('exécution : échec explicite sans environnement isolé vérifié', () => {
  it('sans hôte branché : UNSUPPORTED, rien n’est exécuté ni inscrit ; installation refusée (règle fermée, reprise SEC-2d C-1)', async () => {
    await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    unregisterExtensionHost(app);
    expect(await app.call('extensions.isolation')).toMatchObject({ available: false });
    await expect(app.call('extensions.run', { id: 'exemple.lecture' })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('aucun repli') });
    // Refus de la règle avant toute inscription (reprise SEC-2d, C-3 et m-3) : aucune exécution « refusée » créée.
    expect((await app.call('extensions.activity', { id: 'exemple.lecture' })).runs).toEqual([]);
    expect(host.requests).toEqual([]);
    const other = await app.call('extensions.inspect', { path: buildCodeExtension(file('autre.posext'), CODE, { id: 'exemple.autre' }) });
    expect(other.installable).toBe(false);
    expect(other.findings.find((f) => f.code === 'code_platform_disabled')?.message).toMatch(/aucun repli/);
  });

  it('hôte branché mais isolation non disponible (plateforme non activée, bac à sable désactivé) : UNSUPPORTED, code jamais transmis', async () => {
    await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    host.isolation = { available: false, platform: 'linux', mechanism: null, reason: 'Le bac à sable est désactivé (--no-sandbox).' };
    registerExtensionHost(app, host);
    await expect(app.call('extensions.run', { id: 'exemple.lecture' })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('--no-sandbox') });
    expect(host.requests).toEqual([]);
  });

  it('paquet conservé modifié après installation : exécution refusée', async () => {
    const r = await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    registerExtensionHost(app, host);
    const stored = join(env.workspacesDir, 'espace', 'files', 'extensions', 'exemple.lecture');
    const { readdirSync } = await import('node:fs');
    const f = join(stored, readdirSync(stored)[0]!);
    const bytes = readFileSync(f);
    bytes[bytes.length - 30] = bytes[bytes.length - 30]! ^ 0xff;
    writeFileSync(f, bytes);
    await expect(app.call('extensions.run', { id: r.extension.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('modifié') });
    expect(host.requests).toEqual([]);
  });
});

describe('courtier en lecture seule (double de l’hôte)', () => {
  beforeEach(() => registerExtensionHost(app, host));

  it('lit ce qui est accordé ; refuse portée voisine, autre type, capacité inconnue, appel mal formé, mauvais jeton ; tout est tracé', async () => {
    await installCode(buildCodeExtension(file('code.posext'), CODE), {
      grants: [
        { permission: 'data.read', scope: { kind: 'project', projectId: p1 } },
        { permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId: p2 } },
      ],
    });
    host.program = async (ctx) => ({
      project: await ctx.call('projects.get', { projectId: p1 }),
      items: await ctx.call('items.list', { projectId: p1 }),
      one: await ctx.call('items.get', { id: action1 }),
      neighbour: await ctx.call('items.list', { projectId: p2 }),
      neighbourProject: await ctx.call('projects.get', { projectId: p2 }),
      otherType: await ctx.call('items.list', { projectId: p2, typeKeys: ['decision'] }),
      absent: await ctx.call('items.get', { id: 'objet-inexistant' }),
      hidden: await ctx.call('items.get', { id: decisionP2 }),
      write: await ctx.call('items.create', { projectId: p1, typeKey: 'action', title: 'x' }),
      malformed: await ctx.call('items.list', { projet: p1 }),
      badToken: await ctx.raw({ token: 'f'.repeat(64), seq: 99, capability: 'items.list', params: { projectId: p1 } }),
    });
    const { run, result } = await app.call('extensions.run', { id: 'exemple.lecture', input: { projectId: p1 } });
    const r = result as Record<string, { ok: boolean; data?: unknown; error?: { code: string } }>;
    expect(run).toMatchObject({ outcome: 'completed', calls: 4, refused: 7 });
    expect(r.project).toMatchObject({ ok: true, data: { id: p1, name: 'Projet accordé' } });
    expect(r.project!.data).not.toHaveProperty('rev');
    // Portée « projet » : fiche et tous les objets du projet.
    expect((r.items!.data as { title: string; typeKey: string }[]).map((i) => [i.typeKey, i.title])).toEqual([
      ['action', 'Action lisible'],
      ['decision', 'Décision hors portée'],
    ]);
    // Portée « type » (modèle de K) : les objets de ce type, jamais la fiche du projet.
    expect((r.neighbour!.data as { title: string }[]).map((i) => i.title)).toEqual(['Action du projet voisin']);
    // Objet absent et objet hors portée : même réponse (l'existence n'est pas révélée).
    expect(r.absent).toEqual(r.hidden);
    expect(r.one).toMatchObject({ ok: true, data: { id: action1 } });
    for (const [k, code] of [
      ['neighbourProject', 'scope'],
      ['otherType', 'scope'],
      ['absent', 'unavailable'],
      ['hidden', 'unavailable'],
      ['write', 'write_refused'],
      ['malformed', 'malformed'],
      ['badToken', 'token'],
    ] as const) {
      expect(r[k], k).toMatchObject({ ok: false, error: { code } });
      expect(r[k]).not.toHaveProperty('data');
    }
    const activity = await app.call('extensions.activity', { id: 'exemple.lecture' });
    expect(activity.calls).toHaveLength(11);
    expect(activity.calls.filter((c) => c.allowed)).toHaveLength(4);
    expect(activity.calls.find((c) => c.capability === 'items.create')).toMatchObject({ allowed: false, code: 'write_refused' });
    // Le code reçoit le texte vérifié et un jeton propre à l'exécution.
    expect(host.requests[0]!.code).toBe(CODE);
    expect(host.requests[0]!.token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refus du contrôle d’accès du compte (chantier K) : appliqué (lectures par le dispatcher), rendu comme la réponse unique, texte de K seulement tracé', async () => {
    await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    forbidden.add('items.list');
    host.program = async (ctx) => ctx.call('items.list', { projectId: p1 });
    const { result } = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(result).toEqual({ ok: false, error: { code: 'unavailable', message: 'Donnée introuvable ou hors du périmètre accordé : l’appel est refusé.' } });
    const activity = await app.call('extensions.activity', { id: 'exemple.lecture' });
    expect(activity.calls[0]!.message).toContain('Permission manquante : items.list');
  });

  it('retrait d’un seul des accords pendant la lecture : la donnée qu’il couvrait ne sort pas (essai E4)', async () => {
    const r = await installCode(buildCodeExtension(file('code.posext'), CODE), {
      grants: [
        { permission: 'data.read', scope: { kind: 'project', projectId: p1 } },
        { permission: 'data.read', scope: { kind: 'project', projectId: p2 } },
      ],
    });
    const grantP2 = r.extension.grants.find((g) => g.scope?.kind === 'project' && g.scope.projectId === p2)!.id;
    const session = app.currentSession!;
    const origCall = app.call.bind(app);
    (app as unknown as { call: typeof app.call }).call = (async (method: string, params: unknown) => {
      const out = await (origCall as (m: string, p: unknown) => Promise<unknown>)(method, params);
      if (method === 'items.get') session.db.run('UPDATE extension_grants SET revoked_at = ? WHERE id = ?', 'maintenant', grantP2);
      return out;
    }) as typeof app.call;
    host.program = async (ctx) => ctx.call('items.get', { id: decisionP2 });
    const { result } = await origCall('extensions.run', { id: 'exemple.lecture' });
    expect(result).toMatchObject({ ok: false, error: { code: 'permission' } });
    (app as unknown as { call: typeof app.call }).call = origCall;
  });

  it('durcissement de la politique pendant l’exécution : arrêt', async () => {
    await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    host.program = async () => {
      await app.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [] });
      return new Promise(() => undefined);
    };
    const { run } = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(run).toMatchObject({ outcome: 'stopped', message: expect.stringContaining('politique de signature') });
  });

  it('retrait pendant l’exécution : processus arrêté, appels suivants refusés ; rejeu du jeton après la fin refusé et tracé', async () => {
    const installed = await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    const grantId = installed.extension.grants[0]!.id;
    const seen: unknown[] = [];
    host.program = async (ctx) => {
      seen.push(await ctx.call('items.list', { projectId: p1 }));
      await app.call('extensions.revoke', { id: 'exemple.lecture', grantId, reason: 'essai de retrait' });
      seen.push(await ctx.call('items.list', { projectId: p1 }));
      return 'jamais rendu';
    };
    const { run, result } = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(run.outcome).toBe('stopped');
    expect(result).toBeNull();
    await host.programDone;
    expect(seen[0]).toMatchObject({ ok: true });
    expect(seen[1]).toMatchObject({ ok: false, error: { code: 'token' } });
    // Rejeu d'un appel avec le jeton de l'exécution terminée.
    const token = host.requests[0]!.token;
    expect(await host.lastBroker!({ token, seq: 1, capability: 'items.list', params: { projectId: p1 } })).toMatchObject({ ok: false, error: { code: 'token' } });
    const activity = await app.call('extensions.activity', { id: 'exemple.lecture' });
    expect(activity.calls.filter((c) => !c.allowed && c.code === 'token')).toHaveLength(2);
    // Nouvelle exécution sans accord : refus « permission ».
    host.program = async (ctx) => ctx.call('items.list', { projectId: p1 });
    expect((await app.call('extensions.run', { id: 'exemple.lecture' })).result).toMatchObject({ ok: false, error: { code: 'permission' } });
    const detail = await app.call('extensions.get', { id: 'exemple.lecture' });
    expect(detail.grants[0]).toMatchObject({ revokedAt: expect.any(String), revokeReason: 'essai de retrait' });
  });

  it('désactivation pendant l’exécution : arrêt ; extension désactivée non exécutable ; « Arrêter »', async () => {
    await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    host.program = async (ctx) => {
      await app.call('extensions.disable', { id: 'exemple.lecture', reason: 'essai' });
      return ctx.call('items.list', { projectId: p1 });
    };
    expect((await app.call('extensions.run', { id: 'exemple.lecture' })).run.outcome).toBe('stopped');
    expect(await host.programDone).toMatchObject({ ok: false, error: { code: 'token' } });
    await expect(app.call('extensions.run', { id: 'exemple.lecture' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('extensions.enable', { id: 'exemple.lecture' });
    host.program = async () => {
      expect(await app.call('extensions.stop', { id: 'exemple.lecture' })).toEqual({ stopped: 1 });
      return new Promise(() => undefined);
    };
    expect((await app.call('extensions.run', { id: 'exemple.lecture' })).run.outcome).toBe('stopped');
  });

  it('limite d’appels par exécution, refus compris : arrêt, application utilisable', async () => {
    const started = performance.now();
    await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    host.program = async (ctx) => {
      for (let n = 0; n <= DEFAULT_RUN_LIMITS.maxCalls; n++) {
        const r = await ctx.call('items.list', { projectId: p1 });
        if (!r.ok) return r;
      }
      return 'aucune limite';
    };
    let { run } = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(run.outcome).toBe('stopped');
    expect(run.calls).toBe(DEFAULT_RUN_LIMITS.maxCalls);
    // Des refus en série (fiche du projet hors d'une portée « type ») comptent aussi.
    host.program = async (ctx) => {
      for (let n = 0; n <= DEFAULT_RUN_LIMITS.maxCalls; n++) await ctx.call('projects.get', { projectId: p1 });
      return 'aucune limite';
    };
    ({ run } = await app.call('extensions.run', { id: 'exemple.lecture' }));
    expect(run.outcome).toBe('stopped');
    expect(run.refused).toBeGreaterThanOrEqual(DEFAULT_RUN_LIMITS.maxCalls);
    expect(run.calls).toBe(0);
    expect((await app.call('projects.list')).length).toBe(2);
    console.info(`RW-N-1, limite d’appels : ${Math.round(performance.now() - started)} ms (délai : ${LOAD_TEST_TIMEOUT_MS === undefined ? 'global' : `${LOAD_TEST_TIMEOUT_MS} ms`}, ${process.platform})`);
  }, LOAD_TEST_TIMEOUT_MS);

  it('politique de signature réappliquée à l’exécution ; changement de compte pendant l’exécution : arrêt', async () => {
    await installCode(buildCodeExtension(file('code.posext'), CODE), { grants: [grantP1Actions] });
    await app.call('extensions.setPolicy', { requireSignature: true, approvedPublishers: [] });
    await expect(app.call('extensions.run', { id: 'exemple.lecture' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('exige une extension signée') });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [{ fingerprint: 'a'.repeat(64), name: 'Autre éditeur' }] });
    await expect(app.call('extensions.run', { id: 'exemple.lecture' })).rejects.toMatchObject({ message: expect.stringContaining('éditeurs approuvés') });
    expect(host.requests).toEqual([]);
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
    const session = app.currentSession!;
    host.program = async (ctx) => {
      await ctx.call('items.list', { projectId: p1 });
      session.actor = { id: 'autre-compte', name: 'Autre compte' };
      const after = await ctx.call('items.list', { projectId: p1 });
      return after;
    };
    const { run } = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(run.outcome).toBe('stopped');
    expect(await host.programDone).toMatchObject({ ok: false, error: { code: 'account' } });
  });
});

describe('modèles de l’espace : un refus n’est pas une absence (contre-revue du moment A)', () => {
  it('refus FORBIDDEN de documents.listTemplates remonte au lieu d’afficher « modèle absent »', async () => {
    const path = buildExtension(file('decl.posext'));
    const i = await app.call('extensions.inspect', { path });
    await app.call('extensions.install', { path, checksum: i.checksum });
    forbidden.add('documents.listTemplates');
    await expect(app.call('extensions.get', { id: i.manifest!.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('mode équipe avec le contrôle d’accès réel (essai E1, R1-N-1)', () => {
  it('objet absent, hors de l’accord ou refusé au compte : même réponse ; aucun texte de K ni nom de projet ne sort', async () => {
    const env2 = testEnv();
    try {
      const a = env2.makeApp();
      await a.call('workspace.create', { directory: join(env2.workspacesDir, 'e'), name: 'E' });
      const q1 = (await a.call('projects.create', { name: 'Projet accordé', methodKey: 'builtin.simple' })).id;
      const q2 = (await a.call('projects.create', { name: 'Projet SECRET voisin', methodKey: 'builtin.simple' })).id;
      const act = (await a.call('items.create', { projectId: q1, typeKey: 'action', title: 'Action lisible' })).id;
      const dec1 = (await a.call('items.create', { projectId: q1, typeKey: 'decision', title: 'Décision' })).id;
      const dec2 = (await a.call('items.create', { projectId: q2, typeKey: 'decision', title: 'Décision voisine' })).id;
      const h = new FakeHost();
      registerExtensionHost(a, h);
      const path = buildCodeExtension(join(env2.root, 'c.posext'), 'return 1;');
      const i = await a.call('extensions.inspect', { path });
      await a.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId: q1 } }] });
      await a.call('access.enableTeam', { confirm: true });
      const bob = await a.call('access.createAccount', { name: 'Bob' });
      const role = await a.call('access.createRole', {
        name: 'Lecteur P1',
        permissions: [
          { grant: { kind: 'capability', method: 'extensions.run' }, scope: { kind: 'workspace' } },
          { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'project', projectId: q1 } },
          { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: q1 } },
          { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: q1 } },
        ],
      });
      await a.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'workspace' } });
      await a.call('access.selectAccount', { accountId: bob.id });
      h.program = async (ctx) => ({
        absent: await ctx.call('items.get', { id: 'objet-inexistant' }),
        hiddenSameProject: await ctx.call('items.get', { id: dec1 }),
        hiddenOtherProject: await ctx.call('items.get', { id: dec2 }),
        listOther: await ctx.call('items.list', { projectId: q2 }),
        granted: await ctx.call('items.get', { id: act }),
      });
      const { result } = await a.call('extensions.run', { id: 'exemple.lecture' });
      const r = result as Record<string, { ok: boolean; error?: { code: string; message: string } }>;
      expect(r.granted!.ok).toBe(true);
      expect(r.absent).toEqual(r.hiddenSameProject);
      expect(r.absent).toEqual(r.hiddenOtherProject);
      expect(r.absent!.error!.code).toBe('unavailable');
      const all = JSON.stringify(result);
      expect(all).not.toContain('SECRET');
      expect(all).not.toContain('decision');
      expect(all).not.toContain('accordée seulement');
      // Aucune interrogation de K pour un objet ou un projet étranger à l'accord : aucun refus d'accès journalisé par K.
      // (Bob n'a pas le droit de lire l'historique : lecture directe de la table des événements, en test.)
      const denied = a.currentSession!.db.all<{ data: string }>("SELECT data FROM events WHERE action = 'access.denied'");
      expect(denied.filter((d) => d.data.includes('SECRET') || d.data.includes(q2) || d.data.includes('objet-inexistant'))).toEqual([]);
    } finally {
      env2.cleanup();
    }
  });
});

describe('accords, désinstallation et mises à jour (R-29, R1-N-2) ; même version (R1-N-3) ; exécutions interrompues (R1-N-4)', () => {
  beforeEach(() => registerExtensionHost(app, host));
  const workspace: { permission: string; scope: AccessScope } = { permission: 'data.read', scope: { kind: 'workspace' } };

  it('désinstaller retire et trace tous les accords ; une réinstallation (autre paquet non signé) n’en retrouve aucun (essai E3)', async () => {
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), { grants: [workspace] });
    const after = await app.call('extensions.uninstall', { id: 'exemple.lecture', reason: 'essai' });
    expect(after.grants.every((g) => g.revokedAt !== null && g.revokeReason === 'extension désinstallée')).toBe(true);
    const i = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), 'return 2;', { version: '2.0.0' }) });
    expect(i.permissionRequests[0]!.granted).toBe(false);
    expect(i.existingGrants).toEqual([]);
    await app.call('extensions.install', { path: i.path, checksum: i.checksum, acceptUnsigned: true, grants: [] });
    host.program = async (ctx) => ctx.call('items.get', { id: decisionP2 });
    expect((await app.call('extensions.run', { id: 'exemple.lecture' })).result).toMatchObject({ ok: false, error: { code: 'permission' } });
    const history = await app.call('history.list', { limit: 100 });
    expect(history.some((h) => h.action === 'extensions.permission_revoked' && JSON.stringify(h.data).includes('désinstallée'))).toBe(true);
  });

  it('mise à jour NON signée : accords repris seulement sur reconfirmation explicite, les autres retirés et tracés', async () => {
    const v1 = await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), {
      grants: [workspace, { permission: 'data.read', scope: { kind: 'project', projectId: p1 } }],
    });
    const keep = v1.extension.grants.find((g) => g.scope?.kind === 'project')!.id;
    const i = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0' }) });
    expect(i.grantsNeedReconfirmation).toBe(true);
    expect(i.existingGrants.map((g) => g.scopeText).sort()).toEqual(['le projet « Projet accordé »', 'tout l’espace']);
    await expect(app.call('extensions.install', { path: i.path, checksum: i.checksum, acceptUnsigned: true, keepGrants: ['inconnu'] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const r = await app.call('extensions.install', { path: i.path, checksum: i.checksum, acceptUnsigned: true, keepGrants: [keep] });
    const active = r.extension.grants.filter((g) => g.revokedAt === null);
    expect(active.map((g) => g.id)).toEqual([keep]);
    expect(r.extension.grants.find((g) => g.scope?.kind === 'workspace')!.revokeReason).toContain('non reconfirmé');
  });

  it('non signée puis PREMIÈRE signature (clé neuve) : aucune identité commune, reconfirmation exigée (R2-N-1, essai V4)', async () => {
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), { grants: [workspace] });
    const i = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), 'return 2;', { version: '2.0.0', sign: { key: publisherKey(), publisher: 'Éditeur inconnu' } }) });
    expect(i.signature.status).toBe('valid');
    expect(i.grantsNeedReconfirmation).toBe(true);
    expect(i.permissionRequests[0]!.granted).toBe(false);
    const r = await app.call('extensions.install', { path: i.path, checksum: i.checksum, grants: [] });
    expect(r.extension.grants.every((g) => g.revokedAt !== null)).toBe(true);
    expect(r.extension.grants[0]!.revokeReason).toContain('sans identité commune');
    host.program = async (ctx) => ctx.call('items.get', { id: decisionP2 });
    expect((await app.call('extensions.run', { id: 'exemple.lecture' })).result).toMatchObject({ ok: false, error: { code: 'permission' } });
  });

  it('non signée (accord) → déclarative signée K → code signé K : accords retirés au passage sans code, reconfirmation (R3-N-1, W1)', async () => {
    const key = publisherKey();
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), { grants: [workspace] });
    const v2 = await app.call('extensions.inspect', { path: buildExtension(file('v2.posext'), { id: 'exemple.lecture', name: 'Lecture', version: '2.0.0', sign: { key } }) });
    expect(v2.findings.find((f) => f.code === 'grants_dropped')!.severity).toBe('warning');
    const r2 = await app.call('extensions.install', { path: v2.path, checksum: v2.checksum });
    expect(r2.extension.grants.every((g) => g.revokedAt !== null && g.revokeReason === 'version sans code : accords retirés')).toBe(true);
    const v3 = await app.call('extensions.inspect', { path: buildCodeExtension(file('v3.posext'), 'return 3;', { version: '3.0.0', sign: { key } }) });
    expect(v3.existingGrants).toEqual([]);
    expect(v3.permissionRequests[0]!.granted).toBe(false);
    await app.call('extensions.install', { path: v3.path, checksum: v3.checksum, grants: [] });
    host.program = async (ctx) => ctx.call('items.get', { id: decisionP2 });
    expect((await app.call('extensions.run', { id: 'exemple.lecture' })).result).toMatchObject({ ok: false, error: { code: 'permission' } });
  });

  /** Intercepte un appel d'API de l'installation pour agir « pendant » celle-ci (fenêtre entre analyse et transaction). */
  function during(method: string, action: () => Promise<void>): () => void {
    const orig = app.call.bind(app);
    let done = false;
    (app as unknown as { call: typeof app.call }).call = (async (m: string, p: unknown) => {
      const out = await (orig as (x: string, y: unknown) => Promise<unknown>)(m, p);
      if (m === method && !done) {
        done = true;
        (app as unknown as { call: typeof app.call }).call = orig;
        await action();
        (app as unknown as { call: typeof app.call }).call = (async (x: string, y: unknown) => (orig as (a: string, b: unknown) => Promise<unknown>)(x, y)) as typeof app.call;
      }
      return out;
    }) as typeof app.call;
    return () => ((app as unknown as { call: typeof app.call }).call = orig);
  }

  it('accord donné PENDANT l’installation d’une version sans code : retiré aussi (R4-N-1, X12)', async () => {
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), { grants: [workspace] });
    const v2 = await app.call('extensions.inspect', { path: buildExtension(file('v2.posext'), { id: 'exemple.lecture', name: 'Lecture', version: '2.0.0' }) });
    expect(v2.grantsNeedReconfirmation).toBe(false);
    const restore = during('studio.importPack', async () => {
      await app.call('extensions.grant', { id: 'exemple.lecture', grant: { permission: 'data.read', scope: { kind: 'project', projectId: p1 } } });
    });
    const r = await app.call('extensions.install', { path: v2.path, checksum: v2.checksum });
    restore();
    expect(r.extension.grants).toHaveLength(2);
    expect(r.extension.grants.every((g) => g.revokedAt !== null)).toBe(true);
  });

  it('accord donné PENDANT une mise à jour non signée à reconduire : retiré sauf reconduction (R4-N-1, X13)', async () => {
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), { grants: [workspace] });
    const v2 = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0' }) });
    const restore = during('projects.get', async () => {
      await app.call('extensions.grant', { id: 'exemple.lecture', grant: { permission: 'data.read', scope: { kind: 'type', typeKey: 'action' } } });
    });
    const r = await app.call('extensions.install', {
      path: v2.path,
      checksum: v2.checksum,
      acceptUnsigned: true,
      keepGrants: [],
      grants: [{ permission: 'data.read', scope: { kind: 'project', projectId: p1 } }],
    });
    restore();
    const active = r.extension.grants.filter((g) => g.revokedAt === null);
    // Seul reste l'accord donné explicitement par cette installation.
    expect(active.map((g) => g.scopeText)).toEqual(['le projet « Projet accordé »']);
  });

  it('paquet sans code : keepGrants refusé (R4-N-2), grantsNeedReconfirmation faux, exécution en cours arrêtée (R4-N-3)', async () => {
    const v1 = await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), { grants: [workspace] });
    const v2 = await app.call('extensions.inspect', { path: buildExtension(file('v2.posext'), { id: 'exemple.lecture', name: 'Lecture', version: '2.0.0' }) });
    expect(v2.grantsNeedReconfirmation).toBe(false);
    await expect(app.call('extensions.install', { path: v2.path, checksum: v2.checksum, keepGrants: [v1.extension.grants[0]!.id] })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('aucun accord ne peut être reconduit'),
    });
    host.program = async () => {
      await app.call('extensions.install', { path: v2.path, checksum: v2.checksum });
      return new Promise(() => undefined);
    };
    const { run } = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(run).toMatchObject({ outcome: 'stopped', message: expect.stringContaining('version sans code') });
  });

  it('réinstallation du paquet IDENTIQUE (non signé) : accords gardés sans reconfirmation (R2-N-3)', async () => {
    const path = buildCodeExtension(file('v1.posext'), 'return 1;');
    await installCode(path, { grants: [workspace] });
    const i = await app.call('extensions.inspect', { path });
    expect(i.mode).toBe('reinstall');
    expect(i.grantsNeedReconfirmation).toBe(false);
    const r = await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true });
    expect(r.extension.grants.filter((g) => g.revokedAt === null)).toHaveLength(1);
  });

  it('accords non reconduits pendant une exécution : exécution arrêtée (R2-N-2)', async () => {
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;'), { grants: [workspace] });
    const i = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0' }) });
    host.program = async () => {
      await app.call('extensions.install', { path: i.path, checksum: i.checksum, acceptUnsigned: true });
      return new Promise(() => undefined);
    };
    const { run } = await app.call('extensions.run', { id: 'exemple.lecture' });
    expect(run).toMatchObject({ outcome: 'stopped', message: expect.stringContaining('non reconduits') });
  });

  it('après désinstallation : ni « permission nouvelle » ni « déjà installée » trompeurs (R2-N-4)', async () => {
    await installCode(buildCodeExtension(file('v1.posext'), 'return "A";'), { grants: [workspace] });
    await app.call('extensions.uninstall', { id: 'exemple.lecture' });
    const up = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), 'return 2;', { version: '2.0.0' }) });
    expect(up.findings.map((f) => f.code)).not.toContain('permission_new');
    const same = await app.call('extensions.inspect', { path: buildCodeExtension(file('v1b.posext'), 'return "B";') });
    expect(same.findings.find((f) => f.code === 'version_content_changed')!.message).toContain('désinstallée depuis');
  });

  it('mise à jour signée par la même clé : accords gardés, rien de nouveau', async () => {
    const key = publisherKey();
    await installCode(buildCodeExtension(file('v1.posext'), 'return 1;', { sign: { key } }), { grants: [workspace] });
    const i = await app.call('extensions.inspect', { path: buildCodeExtension(file('v2.posext'), 'return 2;', { version: '1.1.0', sign: { key } }) });
    expect(i.grantsNeedReconfirmation).toBe(false);
    const r = await app.call('extensions.install', { path: i.path, checksum: i.checksum });
    expect(r.extension.grants.filter((g) => g.revokedAt === null)).toHaveLength(1);
  });

  it('même version, contenu différent : refus nommé, l’ancien code reste en service (essai E6)', async () => {
    await installCode(buildCodeExtension(file('a.posext'), 'return "ANCIEN";'), { grants: [] });
    const b = await app.call('extensions.inspect', { path: buildCodeExtension(file('b.posext'), 'return "NOUVEAU";') });
    expect(b.installable).toBe(false);
    expect(b.findings.find((f) => f.code === 'version_content_changed')!.message).toContain('changez le numéro de version');
    await expect(app.call('extensions.install', { path: b.path, checksum: b.checksum, acceptUnsigned: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Même paquet réinstallé : accepté (réinstallation identique).
    const same = await app.call('extensions.inspect', { path: buildCodeExtension(file('a2.posext'), 'return "ANCIEN";') });
    expect(same.findings.map((f) => f.code)).not.toContain('version_content_changed');
  });

  it('paquets de test au même contenu construits à 3 s d’écart (horloge simulée) : même empreinte (stabilité de E6)', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-28T16:00:01.500Z') });
    try {
      const a = buildCodeExtension(file('t1.posext'), 'return "ANCIEN";');
      vi.setSystemTime(new Date('2026-09-28T16:00:04.500Z'));
      const b = buildCodeExtension(file('t2.posext'), 'return "ANCIEN";');
      expect(readFileSync(b).equals(readFileSync(a))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('exécution restée « en cours » à la fermeture de l’espace : close et tracée à la réouverture (essai E2)', async () => {
    await installCode(buildCodeExtension(file('c.posext'), 'return 1;'), { grants: [workspace] });
    const dir = join(env.workspacesDir, 'espace');
    host.program = async () => {
      await app.call('workspace.close');
      return new Promise(() => undefined);
    };
    await app.call('extensions.run', { id: 'exemple.lecture' }).catch(() => undefined);
    await app.call('workspace.open', { directory: dir });
    const activity = await app.call('extensions.activity', { id: 'exemple.lecture' });
    expect(activity.runs[0]).toMatchObject({ outcome: 'stopped', endedAt: expect.any(String), message: expect.stringContaining('espace fermé') });
  });

  it('portée « objet » : tout refus de liste est la réponse unique, le projet de l’objet ne se déduit pas (R2-N-7)', async () => {
    await installCode(buildCodeExtension(file('c.posext'), CODE), { grants: [{ permission: 'data.read', scope: { kind: 'object', objectId: decisionP2 } }] });
    host.program = async (ctx) => ({
      other: await ctx.call('items.list', { projectId: p1 }),
      absent: await ctx.call('items.list', { projectId: 'projet-inexistant' }),
      own: await ctx.call('items.list', { projectId: p2 }),
    });
    const r = (await app.call('extensions.run', { id: 'exemple.lecture' })).result as Record<string, { ok: boolean; data?: { id: string }[]; error?: unknown }>;
    expect(r.other).toEqual(r.absent);
    expect(r.other).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(r.own!.data!.map((i) => i.id)).toEqual([decisionP2]);
  });

  it.each(['{illisible', '{}', '[]', 'null', '{"kind":"project"}', '{"kind":"type","typeKey":" action "}'])('accord illisible %s : visible, inerte et révocable sans altérer sa portée', async (scope) => {
    const r = await installCode(buildCodeExtension(file('c.posext'), CODE), { grants: [workspace] });
    const id = r.extension.grants[0]!.id;
    const db = app.currentSession!.db;
    db.run('UPDATE extension_grants SET scope = ? WHERE id = ?', scope, id);
    const detail = await app.call('extensions.get', { id: 'exemple.lecture' });
    expect(detail.grants[0]).toMatchObject({ scope: null, scopeText: expect.stringContaining('portée illisible') });
    host.program = async (ctx) => ctx.call('items.list', { projectId: p1 });
    expect((await app.call('extensions.run', { id: 'exemple.lecture' })).result).toMatchObject({ ok: false, error: { code: 'permission' } });
    expect(db.get<{ scope: string }>('SELECT scope FROM extension_grants WHERE id = ?', id)!.scope).toBe(scope);
    await app.call('extensions.revoke', { id: 'exemple.lecture', grantId: id });
    expect(db.get<{ scope: string; revoked_at: string | null }>('SELECT scope, revoked_at FROM extension_grants WHERE id = ?', id)).toMatchObject({ scope, revoked_at: expect.any(String) });
  });
});
