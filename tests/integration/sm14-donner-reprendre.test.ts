/**
 * SM-14 — donner puis reprendre une décision de point (UC-42 ; critère (3) du plan), migration `core.0015` (§3.3, Q-FORMAT) et deux
 * postes (rejeu). Modèles : `sm13-fichier-projet`, `sm11-espace-avant-studio`, `sm11-deux-postes`. Postes simulés, jamais deux PC.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { NOM_ARCHIVE } from '../fixtures/espace-reference/construire';
import { poste, recognizes, setForgeSigner, testEnv, type TestEnv } from './f1a-montage';
import { call, signKit, takeFile, type SignKit } from './f1b-montage';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DOSSIER = join(__dirname, '..', 'fixtures', 'espace-reference');
const CHECK = { kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 1, message: 'Au moins un livrable.' };

function methode(key: string): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode à points';
  d.formatVersion = 2;
  d.phases[0].points = [
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [CHECK] },
    { id: 'pt_oblig', label: 'Revue obligatoire', level: 'required', derogable: true, checks: [CHECK] },
  ];
  return d as MethodDefinition;
}

describe('SM-14 (3) — donner puis reprendre un projet qui a des décisions de point', () => {
  let kit: SignKit;
  beforeAll(async () => {
    kit = await signKit();
    await call(kit.paul.app, 'projectfile.createSigner', {});
    setForgeSigner(kit.paul.vault.inner);
  }, 240_000);
  afterAll(() => kit?.env.cleanup());

  it('le fichier est accepté ; `point_key` est gardé ; l’état des points est le même chez la personne qui reprend ; elle peut finir l’étape', async () => {
    const def = methode('user.sm14_donne');
    await call(kit.paul.app, 'methods.importDefinition', { definition: def });
    const id = (await call(kit.paul.app, 'projects.create', { name: 'Projet à points', code: 'SM14', methodKey: def.key })).id as string;
    const rev = async (app: BackendApp, pid: string) => (await call(app, 'projects.get', { id: pid })).project.rev as number;
    await call(kit.paul.app, 'phases.decide', { projectId: id, rev: await rev(kit.paul.app, id), phaseKey: 'cadrage', pointKey: 'pt_info', kind: 'approved' });
    await call(kit.paul.app, 'phases.decide', { projectId: id, rev: await rev(kit.paul.app, id), phaseKey: 'cadrage', pointKey: 'pt_oblig', kind: 'derogation', comment: 'Urgence' });
    const chezPaul = (await call(kit.paul.app, 'phases.overview', { projectId: id })) as Json;

    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: id, plain: true });
    const path = join(kit.reserved, dep.fileName);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' }).catch(() => undefined);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.blockers ?? []).toEqual([]);
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(id);

    const lignes = kit.marie.app.requireSession().db.all<Json>('SELECT phase_key, point_key, kind FROM milestone_decisions WHERE project_id = ? ORDER BY rowid', id);
    expect(lignes).toEqual([
      { phase_key: 'cadrage', point_key: 'pt_info', kind: 'approved' },
      { phase_key: 'cadrage', point_key: 'pt_oblig', kind: 'derogation' },
    ]);
    const chezMarie = (await call(kit.marie.app, 'phases.overview', { projectId: id })) as Json;
    const forme = (o: Json) => o.points.map((p: Json) => [p.key, p.level, p.state, p.decidedBy]);
    expect(forme(chezMarie)).toEqual(forme(chezPaul));
    expect(forme(chezMarie)).toEqual([['pt_info', 'info', 'approved', expect.any(String)], ['pt_oblig', 'required', 'derogated', expect.any(String)]]);
    expect(chezMarie.missingPoints).toEqual([]);
    const fin = await call(kit.marie.app, 'phases.decide', { projectId: id, rev: await rev(kit.marie.app, id), phaseKey: 'cadrage', kind: 'derogation', comment: 'Sortie' });
    expect(fin.current).toBe('realisation');
  }, 180_000);
});

describe('SM-14 — migration core.0015 : colonne facultative, à sens unique, rien de réécrit', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = testEnv();
  });
  afterEach(() => env.cleanup());

  it('l’espace « avant Studio » mis à jour : la colonne existe, nulle pour toute décision d’avant ; les déclencheurs d’immuabilité restent', async () => {
    const app = env.makeApp();
    const dir = join(env.root, 'restaure');
    await app.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await app.call('workspace.open', { directory: dir });
    const db = app.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id === 'core.0015_decision_point_key')).toBe(true);
    expect(db.all<{ name: string }>('PRAGMA table_info(milestone_decisions)').map((c) => c.name)).toContain('point_key');
    for (const r of db.all<{ point_key: string | null }>('SELECT point_key FROM milestone_decisions')) expect(r.point_key).toBeNull();
    const declencheurs = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'milestone_decisions' ORDER BY name").map((t) => t.name);
    expect(declencheurs).toEqual(['milestone_decisions_no_delete', 'milestone_decisions_no_update']);
  });

  it('un poste sans cette migration refuse le fichier du projet d’un poste à jour : « version plus récente », jamais « hostile »', async () => {
    const neuf = (await poste(env, 'Neuf')).app;
    await neuf.call('methods.importDefinition', { definition: methode('user.sm14_refus') });
    const projet = await neuf.call('projects.create', { name: 'Projet à points', methodKey: 'user.sm14_refus' });
    const fichier = join(env.root, 'echanges', 'projet.posprojet');
    (await import('node:fs')).mkdirSync(join(env.root, 'echanges'), { recursive: true });
    await neuf.call('projectfile.build', { projectId: projet.id, filePath: fichier, plain: true });
    const sansCette = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: m.migrations.filter((x) => !/^core\.0015_/.test(x.id)) } : m));
    const ancien = env.makeApp({ settingsDir: join(env.root, 'reglages-ancien'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ancien', modules: sansCette });
    const dir = join(env.root, 'ancien');
    await ancien.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await ancien.call('workspace.open', { directory: dir });
    expect(ancien.requireSession().db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id.startsWith('core.0015_'))).toBe(false);
    await recognizes(ancien, fichier).catch(() => undefined);
    const err = await call(ancien, 'projectfile.inspect', { filePath: fichier })
      .then(() => null, (e) => e as Json);
    expect(err, 'le fichier doit être refusé').not.toBeNull();
    expect(err).toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'file-newer' } });
  });
});

describe('SM-14 — deux postes : la décision d’un point rejouée donne les mêmes lignes partout', () => {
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
  const app = (name: string): BackendApp =>
    env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: BACKEND_MODULES });
  const sync = async (x: BackendApp) => expect((await x.call('sync.syncNow')).ok).toBe(true);
  const rows = (x: BackendApp) => x.requireSession().db.all<Json>('SELECT id, project_id, phase_key, point_key, kind, comment, decided_by FROM milestone_decisions ORDER BY id');

  it('décision sur A, décision sur B, convergence : mêmes lignes (`point_key` comprise, hors l’heure de rejeu) sur A, au point et sur B', async () => {
    env = (await import('./f1a-montage')).testEnv();
    const root = env.root;
    const a = app('A');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const nina = await a.call('access.createAccount', { name: 'Nina' });
    const rw = await a.call('access.createRole', {
      name: 'Lecture et écriture',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: nina.id, roleId: rw.id, scope: { kind: 'workspace' } });
    const def = methode('user.sm14_deux');
    await a.call('methods.importDefinition', { definition: def });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const n = app('N');
    await n.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'N') });
    await n.call('access.selectAccount', { accountId: nina.id });

    const id = (await a.call('projects.create', { name: 'Projet à points', methodKey: def.key })).id;
    const rev = async (x: BackendApp) => (await x.call('projects.get', { id })).project.rev;
    for (const x of [a, n, a, n]) await sync(x);
    await a.call('phases.decide', { projectId: id, rev: await rev(a), phaseKey: 'cadrage', pointKey: 'pt_info', kind: 'approved' } as never);
    for (const x of [a, n, a, n]) await sync(x);
    await n.call('phases.decide', { projectId: id, rev: await rev(n), phaseKey: 'cadrage', pointKey: 'pt_oblig', kind: 'derogation', comment: 'Urgence' } as never);
    for (const x of [n, a, n, a]) await sync(x);
    const chezA = rows(a);
    expect(chezA.map((r) => [r.point_key, r.kind])).toEqual([['pt_info', 'approved'], ['pt_oblig', 'derogation']].sort());
    expect(rows(p)).toEqual(chezA);
    expect(rows(n)).toEqual(chezA);
    const etat = async (x: BackendApp) => ((await x.call('phases.overview', { projectId: id })) as Json).points.map((q: Json) => [q.key, q.state]);
    expect(await etat(n)).toEqual(await etat(a));
    expect(await etat(a)).toEqual([['pt_info', 'approved'], ['pt_oblig', 'derogated']]);
  }, 300_000);
});
