/**
 * Tranche T3a de la fiche `sync-documents` (v13) : dépôt du contenu partagé par un **écrivain limité**.
 *
 * - Au point, le `PUT /v1/contents` est accepté si `accountWritesInProject` : toute permission d'écriture dont la portée
 *   peut couvrir le projet (espace, projet, type ou objet, sans projet ou de ce projet), avec ou sans règle — la règle
 *   n'est pas évaluée (sur-approximation voulue : le dépôt ne connaît pas l'objet de l'opération).
 * - Au poste, `403 no_write_access` au `PUT` est un refus **de dépôt**, jamais un jeton refusé : les autres dépôts du
 *   cycle continuent, le bilan dit le vrai motif ; l'opération qui porte le contenu refusé **reste retenue** (jamais une
 *   opération acceptée sans son contenu, `core/contracts/capture.ts`, `FILE_REF_PARAM`).
 * - `GET` et `HEAD` d'un contenu inchangés (lecteur en retard, L4.7b D1).
 *
 * Chaîne réelle « poste → point → poste » (applications backend réelles, `PointAuthority` + serveur HTTP en boucle
 * locale), sauf (6) : requête au point simulée (`HEAD 404` puis `PUT 403`), seul moyen d'exercer la lecture du `403`
 * au `PUT` — un jeton vraiment refusé l'est par le serveur sur toutes les routes, dès le `HEAD`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { accessService } from '../../src/backend/modules/access';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ManagedFiles, type ContentCycle, type ContentResponse } from '../../src/backend/modules/sync/contents';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { decide, profileGrants, resolveTarget } from '../../src/core/access';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { authorizationSinces } from '../../src/core/contracts/api/recordingShares';
import { FILE_REF_PARAM, type FileRef } from '../../src/core/contracts/capture';
import { POS_ERROR_HEADER } from '../../src/core/sync';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const JETON = /jeton refusé/;
const NON_DEPOSE = /1 fichier joint non déposé : le compte « Lou » n’écrit pas dans ce projet au point ; les écritures qui les portent restent à envoyer/;
const ATTENTE_PARTAGE = /en attente du dépôt du contenu partagé/;
const INTROUVABLES = /introuvables?/;

let env: TestEnv;
let now: Date | null = null;
const servers: Server[] = [];
const authorities: PointAuthority[] = [];
afterEach(async () => {
  now = null;
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

/** Contextes de modules réels gardés au branchement (magasin `files` de l'espace, pour l'essai (6)). */
const contexts = new Map<string, ModuleContext>();
function app(name: string): BackendApp {
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    clock: () => now ?? new Date(),
    modules,
  });
}

type Perm = AccessPermission;
/** Écriture du groupe des réunions, portée « type de la réunion » (type `reunion` de `builtin.simple`). */
const MEETINGS_TYPE: Perm = { grant: { kind: 'group', group: 'meetings', nature: 'write' }, scope: { kind: 'type', typeKey: 'reunion' } };
/** `meetings.addAttachment` sous la règle « date remplie » (sonde du relecteur de la v12). */
const ATTACH_DATED: Perm = { grant: { kind: 'capability', method: 'meetings.addAttachment' }, scope: { kind: 'workspace' }, rule: { op: 'filled', field: 'date_reunion' } };
/** Même permission sous la règle « lieu rempli » (essai (8) : le lieu, facultatif, peut être effacé ; la date, obligatoire, non). */
const ATTACH_PLACED: Perm = { grant: { kind: 'capability', method: 'meetings.addAttachment' }, scope: { kind: 'workspace' }, rule: { op: 'filled', field: 'lieu' } };

/**
 * Chaîne réelle : poste A (Camille administratrice), point ouvert sur l'archive de l'espace de A, serveur HTTP ;
 * Lou lit Alpha (et Bêta si demandé) et reçoit `write` en écriture sur Alpha ; `betaWrite` en écriture sur Bêta.
 * `second` (T3a-f) : un second compte du poste B, qui lit Alpha et y reçoit ses propres écritures (présent dans
 * l'archive du point, donc sur B après la jonction ; aucun jeton à lui).
 * A inscrite au point, poste B joint sous le jeton de Lou.
 */
async function chain(opts: { write: Perm[]; betaWrite?: Perm[]; second?: { name: string; write: Perm[] } }) {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  const wsA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = opts.betaWrite ? await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' }) : null;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
  const ecriture = await a.call('access.createRole', { name: 'Écriture limitée', permissions: opts.write });
  const writeAlpha = await a.call('access.assign', { accountId: lou.id, roleId: ecriture.id, scope: { kind: 'project', projectId: alpha.id } });
  if (beta) {
    await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: beta.id } });
    const ecritureBeta = await a.call('access.createRole', { name: 'Écriture Beta', permissions: opts.betaWrite! });
    await a.call('access.assign', { accountId: lou.id, roleId: ecritureBeta.id, scope: { kind: 'project', projectId: beta.id } });
  }
  let second: { id: string } | null = null;
  if (opts.second) {
    second = await a.call('access.createAccount', { name: opts.second.name });
    await a.call('access.assign', { accountId: second.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
    const ecritureSecond = await a.call('access.createRole', { name: `Écriture ${opts.second.name}`, permissions: opts.second.write });
    await a.call('access.assign', { accountId: second.id, roleId: ecritureSecond.id, scope: { kind: 'project', projectId: alpha.id } });
  }

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Lou');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });

  const auth = (accountId: string, accountName: string) => ({ accountId, accountName, active: true });
  return { root, a, p, b, alpha, beta, camille, lou, second, writeAlpha, authority, auth };
}

/** Réunion planifiée sur A (datée, lieu donné), synchronisée jusqu'à B. */
async function meetingOnB(c: Awaited<ReturnType<typeof chain>>, projectId: string, title = 'Copil') {
  const { meeting } = await c.a.call('meetings.schedule', { projectId, title, date: '2026-10-12', fields: { lieu: 'Salle 1' } });
  expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await c.b.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(c.b.requireSession().db.get('SELECT 1 AS x FROM meeting_details WHERE meeting_id = ?', meeting.id)).toBeTruthy();
  return meeting as { id: string };
}

/** Pièce jointe posée sur `x` : fichier source écrit, `addAttachment` en forme `sourcePath` (contenu au magasin). */
async function attach(x: BackendApp, meetingId: string, root: string, name: string, bytes: string) {
  const src = join(root, name);
  writeFileSync(src, bytes);
  const sha = createHash('sha256').update(bytes).digest('hex');
  const att = await x.call('meetings.addAttachment', { meetingId, sourcePath: src });
  return { att: att as { id: string }, sha };
}

const opState = (x: BackendApp, method: string) => x.requireSession().db.all<{ state: string; error: string | null }>('SELECT state, error FROM sync_ops WHERE method = ? ORDER BY local_seq', method);
const attachmentRows = (x: BackendApp) => x.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_attachments')!.n;
type Sync = { ok: boolean; message: string; sent: number };

describe('T3a — dépôt du contenu par un écrivain limité (sync-documents v13)', () => {
  it('(1) écrivain des seules réunions (portée « type de la réunion ») : dépôt 200, opération appliquée, ligne et contenu sur A', async () => {
    const c = await chain({ write: [MEETINGS_TYPE] });
    const meeting = await meetingOnB(c, c.alpha.id);
    const { att, sha } = await attach(c.b, meeting.id, c.root, 'annexe-1.txt', 'PIECE-T3A-1');
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    console.info(`(1) bilan B : « ${syncB.message} »`);
    // Tête : `403 no_write_access` (décision `items.create` sur le projet), opération retenue, bilan « jeton refusé ».
    expect(syncB.message).not.toMatch(JETON);
    expect(syncB.message).toMatch(/1 fichier joint déposé au point/);
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['applied']);
    expect(c.p.requireSession().db.get('SELECT 1 AS x FROM meeting_attachments WHERE id = ?', att.id)).toBeTruthy();
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'HEAD', sha, c.alpha.id, null)).status).toBe(200);
    // Autre poste : ligne et contenu, empreinte égale.
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(c.a.requireSession().db.get<{ sha256: string }>('SELECT sha256 FROM meeting_attachments WHERE id = ?', att.id)).toEqual({ sha256: sha });
    const rowA = c.a.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM meeting_attachments WHERE id = ?', att.id)!;
    const onA = createHash('sha256').update(readFileSync(join(c.a.requireSession().info.directory, ...rowA.relative_path.split('/')))).digest('hex');
    expect(onA).toBe(sha);
  });

  it('(2) écrivain sous règle (cas de la sonde) : réunion datée — dépôt 200, opération appliquée, A reçoit la pièce, HEAD 200 au point', async () => {
    const c = await chain({ write: [ATTACH_DATED] });
    const meeting = await meetingOnB(c, c.alpha.id);
    const { att, sha } = await attach(c.b, meeting.id, c.root, 'annexe-2.txt', 'PIECE-T3A-2');
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    console.info(`(2) bilan B : « ${syncB.message} »`);
    expect(syncB.message).not.toMatch(JETON);
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['applied']);
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'HEAD', sha, c.alpha.id, null)).status).toBe(200);
    const syncA = (await c.a.call('sync.syncNow')) as Sync;
    expect(syncA.message).not.toMatch(INTROUVABLES);
    expect(c.a.requireSession().db.get<{ sha256: string }>('SELECT sha256 FROM meeting_attachments WHERE id = ?', att.id)).toEqual({ sha256: sha });
  });

  it('(3) invariant « opération acceptable ⇒ dépôt accepté » : table de configurations sur Alpha (+ (9) : sans écriture, dépôt refusé)', async () => {
    env = testEnv();
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
    const svc = accessService(a.requireSession());
    // S3a-1b : calcul des profils avec les types des deux projets (même méthode), comme le service.
    const types = (await a.call('methods.get', { key: alpha.methodKey, version: alpha.methodVersion })).definition.objectTypes.map((t) => ({ key: t.key, traits: t.traits }));
    const projects = [{ id: alpha.id, types }, { id: beta.id, types }];
    const rule = ACCESS_RULES.get('meetings.addAttachment')!;
    /** Décision du point pour `meetings.addAttachment` sur la réunion (décision sur l'objet, règle évaluée). */
    const accepts = (accountId: string) => {
      const account = svc.accounts().find((x) => x.id === accountId)!;
      const target = resolveTarget(rule.target, { meetingId: meeting.id }, svc.lookup);
      return decide({ rule, target, account, state: { accounts: svc.accounts(), roles: svc.roles(), assignments: svc.assignments(), profileGrants: profileGrants(svc.accounts(), svc.roles(), svc.assignments(), projects) }, projectName: () => 'Alpha' }).allowed;
    };
    // `on` : projet de l'attribution (Alpha par défaut).
    const configs: { name: string; perms: Perm[] | 'admin'; on?: 'beta'; accepts: boolean; deposits: boolean }[] = [
      { name: 'aucune écriture', perms: [], accepts: false, deposits: false },
      { name: 'écriture de portée « type de la réunion »', perms: [MEETINGS_TYPE], accepts: true, deposits: true },
      { name: 'écriture de portée d’un autre type (action)', perms: [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } }], accepts: false, deposits: true },
      { name: 'permission à règle remplie (réunion datée)', perms: [ATTACH_DATED], accepts: true, deposits: true },
      { name: 'permission à règle non remplie (lieu vide)', perms: [ATTACH_PLACED], accepts: false, deposits: true },
      { name: 'portée objet sur la réunion', perms: [{ grant: { kind: 'group', group: 'meetings' }, scope: { kind: 'object', objectId: meeting.id } }], accepts: true, deposits: true },
      { name: 'administrateur de l’espace', perms: 'admin', accepts: true, deposits: true },
      // Portée « ce projet » : une écriture attribuée sur un autre projet n'ouvre pas le dépôt sur Alpha.
      { name: 'écriture assignée sur Beta seulement', perms: [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }], on: 'beta', accepts: false, deposits: false },
    ];
    const seen: string[] = [];
    for (const cfg of configs) {
      let accountId = lou.id;
      let asg: { id: string } | null = null;
      if (cfg.perms === 'admin') accountId = camille.id;
      else if (cfg.perms.length) {
        const role = await a.call('access.createRole', { name: `Essai ${seen.length}`, permissions: cfg.perms });
        asg = await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: cfg.on === 'beta' ? beta.id : alpha.id } });
      }
      const accepted = accepts(accountId);
      const deposits = svc.accountWritesInProject(accountId, alpha.id);
      seen.push(`${cfg.name} : opération ${accepted ? 'acceptée' : 'refusée'}, dépôt ${deposits ? 'accepté' : 'refusé'}`);
      expect(accepted, cfg.name).toBe(cfg.accepts);
      // L'invariant : si la décision du point accepte l'opération, le dépôt l'accepte aussi.
      if (accepted) expect(deposits, `${cfg.name} : invariant`).toBe(true);
      expect(deposits, cfg.name).toBe(cfg.deposits);
      if (asg) await a.call('access.unassign', { id: asg.id });
    }
    console.info(`(3) ${seen.join(' ; ')}`);
    // Compte désactivé (écriture du type de la réunion encore attribuée) ou inconnu : jamais de dépôt.
    const role = await a.call('access.createRole', { name: 'Essai désactivé', permissions: [MEETINGS_TYPE] });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    expect(svc.accountWritesInProject(lou.id, alpha.id), 'témoin : compte actif').toBe(true);
    await a.call('access.updateAccount', { id: lou.id, rev: svc.accounts().find((x) => x.id === lou.id)!.rev, active: false });
    expect(svc.accountWritesInProject(lou.id, alpha.id), 'compte désactivé').toBe(false);
    expect(svc.accountWritesInProject('compte-inconnu', alpha.id)).toBe(false);
  });

  it('(4) dépôt refusé, opération retenue : droit retiré au point après un ajout hors ligne — rien au point ni sur A, bilan au vrai motif', async () => {
    const c = await chain({ write: [MEETINGS_TYPE] });
    const meeting = await meetingOnB(c, c.alpha.id);
    // B, hors ligne : pièce jointe ajoutée (droit d'écriture encore présent ici) ; puis Camille retire l'écriture de Lou.
    const { sha } = await attach(c.b, meeting.id, c.root, 'annexe-4.txt', 'PIECE-T3A-4');
    await c.a.call('access.unassign', { id: c.writeAlpha.id });
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });

    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    console.info(`(4) bilan B : « ${syncB.message} »`);
    // Tête : « jeton refusé pour les contenus partagés : copies masquées ». Mutation (b) de la v12 : l'opération part.
    expect(syncB.message).not.toMatch(JETON);
    expect(syncB.message).toMatch(NON_DEPOSE);
    // L'écriture retenue n'est pas comptée « en attente du dépôt du contenu partagé » (motif trompeur à côté du nouveau).
    expect(syncB.message).not.toMatch(ATTENTE_PARTAGE);
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['pending']);
    expect(attachmentRows(c.p)).toBe(0);
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'HEAD', sha, c.alpha.id, null)).status).toBe(404);
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(attachmentRows(c.a)).toBe(0);
    // Chaque cycle qui reçoit ce refus le dit ; l'écriture reste à envoyer.
    const again = (await c.b.call('sync.syncNow')) as Sync;
    expect(again.message).toMatch(NON_DEPOSE);
    expect(again.message).not.toMatch(JETON);
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['pending']);
  });

  it('(5) un refus de dépôt n’arrête pas les autres : contenu d’Alpha refusé examiné d’abord, contenu de Beta déposé (200) au même cycle', async () => {
    const c = await chain({ write: [MEETINGS_TYPE], betaWrite: [MEETINGS_TYPE] });
    const mAlpha = await meetingOnB(c, c.alpha.id, 'Copil Alpha');
    const mBeta = await meetingOnB(c, c.beta!.id, 'Copil Beta');
    // Ordre fixé : la pièce d'Alpha est ajoutée d'abord (ligne et opération examinées d'abord).
    const { sha: shaAlpha } = await attach(c.b, mAlpha.id, c.root, 'annexe-5a.txt', 'PIECE-T3A-5-ALPHA');
    const { sha: shaBeta } = await attach(c.b, mBeta.id, c.root, 'annexe-5b.txt', 'PIECE-T3A-5-BETA');
    await c.a.call('access.unassign', { id: c.writeAlpha.id });
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });

    const seen: string[] = [];
    const original = c.authority.content.bind(c.authority);
    const spy = vi.spyOn(c.authority, 'content').mockImplementation((account, method, sha256, projectId, body) => {
      const tag = sha256 === shaAlpha ? 'alpha' : sha256 === shaBeta ? 'beta' : 'autre';
      return original(account, method, sha256, projectId, body).then((r) => (seen.push(`${method} ${tag} ${r.status}`), r));
    });
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    spy.mockRestore();
    console.info(`(5) requêtes : ${seen.join(', ')} ; bilan B : « ${syncB.message} »`);
    // Montage : le contenu refusé d'Alpha est examiné avant celui de Beta (sinon l'essai ne distingue rien).
    expect(seen.indexOf('PUT alpha 403')).toBeGreaterThanOrEqual(0);
    expect(seen.indexOf('PUT alpha 403')).toBeLessThan(seen.findIndex((s) => s.startsWith('HEAD beta')));
    // Tête : après le `403` d'Alpha, `tokenRefused` arrête les `HEAD` : Beta n'est jamais examiné.
    expect(seen).toContain('PUT beta 200');
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'HEAD', shaBeta, c.beta!.id, null)).status).toBe(200);
    expect(syncB.message).not.toMatch(JETON);
    expect(syncB.message).toMatch(NON_DEPOSE);
    // Ordre gardé : l'écriture de Beta, qui suit celle d'Alpha, attend avec elle (dite « suivantes comprises »).
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['pending', 'pending']);
    expect(syncB.message).toMatch(/2 écritures retenues, suivantes comprises/);
  });

  it('(6) requête simulée : HEAD 404 puis PUT 403 « forbidden » → jeton refusé (HEAD suivants arrêtés) ; « no_write_access » → refus de dépôt, les autres continuent', async () => {
    env = testEnv();
    const x = app('Camille');
    await x.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await x.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await x.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const files = contexts.get('meetings')!.files;
    const refs: FileRef[] = [];
    for (const name of ['un', 'deux']) {
      const src = join(env.root, `${name}.txt`);
      writeFileSync(src, `CONTENU-${name}`);
      refs.push(await files.stage(src));
    }
    const mine = refs.map((ref) => ({ params: JSON.stringify({ fileRef: ref, projectId: alpha.id }) }));
    const res = (status: number, code?: string): ContentResponse => ({ status, headers: new Headers(code ? { [POS_ERROR_HEADER]: code } : {}), body: new Uint8Array() });
    // `ContentCycle` littéral sans `filesDenied` : le champ est facultatif (bilans écrits avant T3a).
    const cycle = (): ContentCycle => ({ notDeposited: new Set(), retryAfterPush: false, deposited: 0, depositRefused: new Set(), received: 0, removed: 0, tokenRefused: false, filesDeposited: 0, filesReceived: 0, filesMaterialized: 0, filesPending: new Set(), filesMissing: new Set() });
    const run = async (putCode: string) => {
      const calls: string[] = [];
      const m = new ManagedFiles(x.requireSession(), BACKEND_MODULES, (method, sha256) => {
        calls.push(`${method} ${sha256 === refs[0]!.sha256 ? 'un' : 'deux'}`);
        return Promise.resolve(method === 'HEAD' ? res(404, 'unknown_content') : res(403, putCode));
      }, files);
      const c = cycle();
      await m.deposit(c, { holder: 'camille', mine });
      return { calls, c };
    };
    // Jeton vraiment refusé : lu comme aujourd'hui — arrêt des `HEAD` du cycle, contenus en attente, aucun refus de dépôt.
    const token = await run('forbidden');
    expect(token.calls).toEqual(['HEAD un', 'PUT un']);
    expect(token.c.tokenRefused).toBe(true);
    expect(token.c.filesDenied?.size ?? 0).toBe(0);
    expect([...token.c.filesPending].sort()).toEqual(refs.map((r) => r.sha256).sort());
    // Refus de dépôt : les autres dépôts continuent ; chaque contenu refusé est en attente (écriture retenue) et dit.
    const denied = await run('no_write_access');
    expect(denied.calls).toEqual(['HEAD un', 'PUT un', 'HEAD deux', 'PUT deux']);
    expect(denied.c.tokenRefused).toBe(false);
    expect([...denied.c.filesDenied!].sort()).toEqual(refs.map((r) => r.sha256).sort());
    expect([...denied.c.filesPending].sort()).toEqual(refs.map((r) => r.sha256).sort());
    expect(new ManagedFiles(x.requireSession(), BACKEND_MODULES, () => Promise.reject(new Error('aucune requête')), files).blocksSend(JSON.parse(mine[0]!.params), denied.c)).toBe(true);
  });

  it('(7) lecteur en retard (L4.7b D1) : pièce ajoutée puis retirée avant l’envoi — A reçoit le contenu au rejeu de l’ajout, sans « introuvable »', async () => {
    const c = await chain({ write: [MEETINGS_TYPE, { grant: { kind: 'capability', method: 'meetings.removeAttachment' }, scope: { kind: 'workspace' } }] });
    const meeting = await meetingOnB(c, c.alpha.id);
    const { att, sha } = await attach(c.b, meeting.id, c.root, 'annexe-7.txt', 'PIECE-T3A-7');
    await c.b.call('meetings.removeAttachment', { id: att.id });
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    console.info(`(7) bilan B : « ${syncB.message} »`);
    // Tête : dépôt refusé, les deux écritures retenues.
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['applied']);
    expect(opState(c.b, 'meetings.removeAttachment').map((o) => o.state)).toEqual(['applied']);
    // Lecture inchangée : le contenu déposé, que plus aucune ligne ne désigne, reste servi (HEAD et GET).
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'HEAD', sha, c.alpha.id, null)).status).toBe(200);
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'GET', sha, c.alpha.id, null)).status).toBe(200);
    const fetched: number[] = [];
    const original = c.authority.content.bind(c.authority);
    const spy = vi.spyOn(c.authority, 'content').mockImplementation((account, method, sha256, projectId, body) =>
      original(account, method, sha256, projectId, body).then((r) => (method === 'GET' && sha256 === sha && fetched.push(r.status), r)),
    );
    const syncA = (await c.a.call('sync.syncNow')) as Sync;
    spy.mockRestore();
    console.info(`(7) bilan A : « ${syncA.message} »`);
    expect(syncA).toMatchObject({ ok: true });
    expect(syncA.message).not.toMatch(INTROUVABLES);
    expect(fetched).toEqual([200]);
    expect(attachmentRows(c.a)).toBe(0);
  });

  it('(8) permission à règle non remplie au point (lieu effacé par A avant) : dépôt 200, opération refusée avec le motif, aucune ligne', async () => {
    const c = await chain({ write: [ATTACH_PLACED] });
    const meeting = await meetingOnB(c, c.alpha.id);
    // Montage : la réunion a un lieu sur B (règle remplie : l'ajout passe sur le poste) ; A l'efface et synchronise
    // avant que B ne tire — au point, la règle n'est plus remplie.
    const item = await c.a.call('items.get', { id: meeting.id });
    await c.a.call('items.update', { id: meeting.id, rev: item.rev, fields: { lieu: null } });
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const { sha } = await attach(c.b, meeting.id, c.root, 'annexe-8.txt', 'PIECE-T3A-8');
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    console.info(`(8) bilan B : « ${syncB.message} »`);
    // Sur-approximation : le dépôt est accepté (règle non évaluée) ; la décision de l'opération, elle, la refuse.
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'HEAD', sha, c.alpha.id, null)).status).toBe(200);
    const ops = opState(c.b, 'meetings.addAttachment');
    expect(ops.map((o) => o.state)).toEqual(['refused']);
    expect(ops[0]!.error ?? '').toMatch(/règle du rôle « Écriture limitée » non remplie/);
    expect(syncB.message).toMatch(/1 refusée par le point/);
    expect(attachmentRows(c.p)).toBe(0);
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(attachmentRows(c.a)).toBe(0);
  });

  it('(9) compte sans aucune écriture dans le projet : PUT 403 no_write_access, comme à la tête', async () => {
    const c = await chain({ write: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    const bytes = new TextEncoder().encode('PIECE-T3A-9');
    const sha = createHash('sha256').update(bytes).digest('hex');
    const r = await c.authority.content(c.auth(c.lou.id, 'Lou'), 'PUT', sha, c.alpha.id, bytes);
    expect(r.status).toBe(403);
    expect(r.headers?.[POS_ERROR_HEADER] ?? JSON.stringify(r)).toMatch(/no_write_access/);
    // Témoin : Camille (administratrice) dépose.
    expect((await c.authority.content(c.auth(c.camille.id, 'Camille'), 'PUT', sha, c.alpha.id, bytes)).status).toBe(200);
  });

  it('(10) structure : aucune méthode toujours permise ne porte une référence de fichier (sinon le dépôt devrait être ouvert à tout compte)', () => {
    const topKeys = (schema: unknown): string[] => {
      let s: unknown = schema;
      for (let i = 0; i < 5 && s && !(s as { shape?: unknown }).shape; i++) {
        const x = s as { unwrap?: () => unknown; def?: { innerType?: unknown; in?: unknown } };
        s = x.unwrap?.() ?? x.def?.innerType ?? x.def?.in;
      }
      const opts = (schema as { options?: unknown[] }).options;
      if (!(s as { shape?: unknown } | undefined)?.shape && Array.isArray(opts)) return opts.flatMap(topKeys);
      return Object.keys(((s as { shape?: Record<string, unknown> } | undefined)?.shape) ?? {});
    };
    const bearing = Object.keys(API_PARAM_SCHEMAS).filter((m) => topKeys(API_PARAM_SCHEMAS[m]).some((k) => FILE_REF_PARAM.test(k)));
    // Témoin : la recherche voit la méthode connue qui porte une référence.
    expect(bearing).toContain('meetings.addAttachment');
    const always = bearing.filter((m) => ACCESS_RULES.get(m)?.status === 'always');
    expect(always).toEqual([]);
  });

  it('(11) refus de dépôt sans écriture en attente qui le porte (pièce déjà acceptée, contenu perdu au point) : bilan sans « restent à envoyer », compte nommé', async () => {
    const c = await chain({ write: [MEETINGS_TYPE] });
    const meeting = await meetingOnB(c, c.alpha.id);
    const { sha } = await attach(c.b, meeting.id, c.root, 'annexe-11.txt', 'PIECE-T3A-11');
    expect(await c.b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['applied']);
    // Lou perd l'écriture ; le point « perd » le contenu (HEAD simulé 404 : réponse réelle du point pour une empreinte
    // qu'il n'a pas). B garde la ligne et le contenu : le dépôt est essayé, refusé `403 no_write_access`.
    await c.a.call('access.unassign', { id: c.writeAlpha.id });
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const seen: string[] = [];
    const original = c.authority.content.bind(c.authority);
    const spy = vi.spyOn(c.authority, 'content').mockImplementation((account, method, sha256, projectId, body) => {
      const lost = method === 'HEAD' && sha256 === sha;
      return original(account, method, lost ? '0'.repeat(64) : sha256, projectId, body).then((r) => (sha256 === sha && seen.push(`${method} ${r.status}`), r));
    });
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    spy.mockRestore();
    console.info(`(11) requêtes : ${seen.join(', ')} ; bilan B : « ${syncB.message} »`);
    expect(seen).toEqual(['HEAD 404', 'PUT 403']);
    expect(c.b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n).toBe(0);
    expect(syncB.message).not.toMatch(JETON);
    expect(syncB.message).toMatch(/1 fichier joint non déposé : le compte « Lou » n’écrit pas dans ce projet au point ; aucune écriture en attente ne les porte/);
    expect(syncB.message).not.toMatch(/restent à envoyer/);
  });

  it('(12) refus de dépôt à la première passe, dépôt accepté à la seconde (premier dépôt de X présenté sous un compte sans écriture) : rien dit « non déposé »', async () => {
    const c = await chain({ write: [MEETINGS_TYPE] });
    const meeting = await meetingOnB(c, c.alpha.id);
    // Ordre : Z (déposée, envoyée à la première passe), X (dépôt refusé à la première passe), Y (projet « inconnu »
    // à la première passe : seconde passe demandée).
    const z = await attach(c.b, meeting.id, c.root, 'annexe-12z.txt', 'PIECE-T3A-12-Z');
    const x = await attach(c.b, meeting.id, c.root, 'annexe-12x.txt', 'PIECE-T3A-12-X');
    const y = await attach(c.b, meeting.id, c.root, 'annexe-12y.txt', 'PIECE-T3A-12-Y');
    const seen: string[] = [];
    const puts = new Map<string, number>();
    const original = c.authority.content.bind(c.authority);
    const spy = vi.spyOn(c.authority, 'content').mockImplementation((account, method, sha256, projectId, body) => {
      const tag = sha256 === x.sha ? 'x' : sha256 === y.sha ? 'y' : sha256 === z.sha ? 'z' : 'autre';
      const n = method === 'PUT' ? (puts.get(tag) ?? 0) + 1 : 0;
      if (method === 'PUT') puts.set(tag, n);
      // Première passe, réponses réelles du point : X sous un compte sans écriture (`403 no_write_access`), Y sous un
      // projet qu'il ne connaît pas (`404 unknown_project`).
      const call =
        n === 1 && tag === 'x'
          ? original({ ...account, accountId: 'compte-sans-ecriture' }, method, sha256, projectId, body)
          : n === 1 && tag === 'y'
            ? original(account, method, sha256, 'projet-inconnu-du-point', body)
            : original(account, method, sha256, projectId, body);
      return call.then((r) => (method === 'PUT' && seen.push(`PUT ${tag} ${r.status}`), r));
    });
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    spy.mockRestore();
    console.info(`(12) requêtes : ${seen.join(', ')} ; bilan B : « ${syncB.message} »`);
    // Montage : refus à la première passe, dépôts acceptés à la seconde.
    expect(seen).toEqual(expect.arrayContaining(['PUT x 403', 'PUT y 404', 'PUT x 200', 'PUT y 200']));
    expect(seen.indexOf('PUT x 403')).toBeLessThan(seen.indexOf('PUT x 200'));
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['applied', 'applied', 'applied']);
    expect(syncB.message).not.toMatch(/non déposé/);
  });
});

/* ------------------------------------------------------------- T3a-f : bilan sur un poste à plusieurs comptes */

describe('T3a-f — dépôt refusé sur un poste à deux comptes (sync-documents v17, montage du relecteur de T3a)', () => {
  it('(13) Lou (lecture seule) titulaire du jeton, Max (écriture) joint un fichier sur B : bilan « restent à envoyer », compte « Lou », écriture de Max en attente', async () => {
    const c = await chain({ write: [], second: { name: 'Max', write: [MEETINGS_TYPE] } });
    const meeting = await meetingOnB(c, c.alpha.id);
    // Sur B, Max est choisi et joint un fichier ; B synchronise ensuite sous le jeton de Lou (lecture seule).
    await c.b.call('access.selectAccount', { accountId: c.second!.id });
    const { sha } = await attach(c.b, meeting.id, c.root, 'annexe-13.txt', 'PIECE-T3AF-13');
    await c.b.call('access.selectAccount', { accountId: c.lou.id });
    const seen: string[] = [];
    const original = c.authority.content.bind(c.authority);
    const spy = vi.spyOn(c.authority, 'content').mockImplementation((account, method, sha256, projectId, body) =>
      original(account, method, sha256, projectId, body).then((r) => (sha256 === sha && seen.push(`${method} ${account.accountName} ${r.status}`), r)),
    );
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    spy.mockRestore();
    const ops = c.b.requireSession().db.all<{ state: string; account_name: string | null }>("SELECT state, account_name FROM sync_ops WHERE method = 'meetings.addAttachment'");
    console.info(`(13) requêtes : ${seen.join(', ')} ; opérations : ${JSON.stringify(ops)} ; bilan B : « ${syncB.message} »`);
    // Montage : dépôt refusé sous le jeton de Lou ; l'écriture de Max reste en attente ; rien au point.
    expect(seen).toEqual(['HEAD Lou 404', 'PUT Lou 403']);
    expect(ops).toEqual([{ state: 'pending', account_name: 'Max' }]);
    expect(attachmentRows(c.p)).toBe(0);
    expect(syncB.message).not.toMatch(JETON);
    // Attendu : première forme (une écriture en attente du poste porte le contenu refusé), compte nommé : Lou, titulaire
    // dont le dépôt est refusé — jamais Max, compte de l'écriture trouvée.
    expect(syncB.message).toMatch(NON_DEPOSE);
    expect(syncB.message).not.toMatch(/aucune écriture en attente ne les porte/);
    expect(syncB.message).not.toMatch(/« Max »/);
  });

  it('(14) contenu perdu au point, écriture en attente de Max qui ne le porte pas : seconde forme, sans « restent à envoyer » (sonde S2 de la relecture de T3a-f)', async () => {
    // Max : écriture de nature `write` sur tout l'espace (attribuée sur Alpha) — la portée « type de la réunion »
    // refuserait `meetings.schedule`.
    const c = await chain({ write: [MEETINGS_TYPE], second: { name: 'Max', write: [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] } });
    const meeting = await meetingOnB(c, c.alpha.id);
    const { sha } = await attach(c.b, meeting.id, c.root, 'annexe-14.txt', 'PIECE-T3AF-14');
    expect(await c.b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(opState(c.b, 'meetings.addAttachment').map((o) => o.state)).toEqual(['applied']);
    // Max écrit sur B une écriture sans fichier, laissée en attente ; Lou perd l'écriture ; le point « perd » le contenu
    // (montage de (11)).
    await c.b.call('access.selectAccount', { accountId: c.second!.id });
    await c.b.call('meetings.schedule', { projectId: c.alpha.id, title: 'Point Max', date: '2026-10-13', fields: { lieu: 'Salle 2' } });
    await c.b.call('access.selectAccount', { accountId: c.lou.id });
    await c.a.call('access.unassign', { id: c.writeAlpha.id });
    expect(await c.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const seen: string[] = [];
    const original = c.authority.content.bind(c.authority);
    const spy = vi.spyOn(c.authority, 'content').mockImplementation((account, method, sha256, projectId, body) => {
      const lost = method === 'HEAD' && sha256 === sha;
      return original(account, method, lost ? '0'.repeat(64) : sha256, projectId, body).then((r) => (sha256 === sha && seen.push(`${method} ${r.status}`), r));
    });
    const syncB = (await c.b.call('sync.syncNow')) as Sync;
    spy.mockRestore();
    const pending = c.b.requireSession().db.all<{ method: string; account_name: string | null }>(`SELECT method, account_name FROM sync_ops WHERE state = 'pending'`);
    console.info(`(14) requêtes : ${seen.join(', ')} ; en attente : ${JSON.stringify(pending)} ; bilan B : « ${syncB.message} »`);
    expect(seen).toEqual(['HEAD 404', 'PUT 403']);
    expect(pending).toEqual([{ method: 'meetings.schedule', account_name: 'Max' }]);
    expect(syncB.message).not.toMatch(JETON);
    // Une écriture en attente d'un autre compte qui ne porte pas le contenu refusé ne change pas la forme : le contenu
    // est perdu au point, rien ne le porte.
    expect(syncB.message).toMatch(/1 fichier joint non déposé : le compte « Lou » n’écrit pas dans ce projet au point ; aucune écriture en attente ne les porte/);
    expect(syncB.message).not.toMatch(/restent à envoyer/);
  });
});

/* -------------------------------------------- Contenus partagés des enregistrements (mineur 2 de la relecture v13) */

const KEY = 'sk-cle-SIMULEE-T3A-0042';
const TEXT = 'TEXTE-T3A-du-comite-0042 Lou présente le budget.';
let assistant: SimulatedAssistantServer;
beforeAll(async () => {
  assistant = await startSimulatedAssistantServer({ key: KEY, transcript: TEXT, reply: () => JSON.stringify({ actions: [] }) });
});
afterAll(() => assistant.close());

describe('T3a — partage d’une transcription par un éditeur qui a recordingShares.publish sans items.create', () => {
  it('contenu déposé au point (200, plus 403 no_write_access) ; partage accepté et servi à une lectrice (A lit le texte)', async () => {
    env = testEnv();
    const root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-09-14' })).meeting.id;
    // Lou : lit tout ; groupes « enregistrements » et « fournisseurs » ; aucune écriture du noyau (pas d'`items.create`).
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const role = await a.call('access.createRole', {
      name: 'Éditrice des enregistrements',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'group', group: 'recordings' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'group', group: 'providers' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    const authority = new PointAuthority(p, join(root, 'point'));
    authorities.push(authority);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    server.keepAliveTimeout = 120_000;
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('Lou');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });

    // B (Lou) : avis, accord, autorisation « à venir », moteur, enregistrement transcrit, partage.
    await b.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
    await b.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const current = await b.call('recordingShares.authorization');
    await b.call('recordingShares.setAuthorization', { future: true, past: false, ...authorizationSinces(current, { future: true, past: false }, new Date().toISOString()) });
    let cfg = await b.call('providers.create', { providerId: 'transcription-external', baseUrl: assistant.base.openai, model: 'modele-simule-a' });
    cfg = await b.call('providers.setKey', { id: cfg.id, key: KEY });
    await b.call('providers.test', { id: cfg.id });
    cfg = await b.call('providers.get', { id: cfg.id });
    await b.call('providers.enable', { id: cfg.id, rev: cfg.rev, consent: true });
    now = new Date(Date.now() + 1000);
    mkdirSync(join(root, 'sources'), { recursive: true });
    const audio = join(root, 'sources', 'comite.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    const rec = await b.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const pvSend = await b.call('recordings.previewSend', { recordingId: rec.id, configId: cfg.id });
    await b.call('recordings.transcribe', { recordingId: rec.id, configId: cfg.id, fingerprint: pvSend.fingerprint, consent: true });
    const pv = await b.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' });
    expect(pv.allowed, `aperçu : ${pv.refusal}`).toBe(true);
    const share = await b.call('recordingShares.publish', {
      recordingId: rec.id,
      projectId: pv.projectId,
      kind: 'transcript' as const,
      version: pv.version!,
      sizeBytes: pv.sizeBytes!,
      contentSha256: pv.contentSha256!,
      coveringScope: pv.coveringScope!,
      authorizationRef: pv.authorizationRef!,
      authorAccountId: lou.id,
      retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
    });
    const syncB = (await b.call('sync.syncNow')) as Sync;
    console.info(`(enregistrements) bilan B : « ${syncB.message} »`);
    // Tête : `403 no_write_access` (décision `items.create`), dépôt refusé, partage accepté sans contenu.
    expect(syncB.message).toMatch(/1 contenu partagé déposé au point/);
    expect(syncB.message).not.toMatch(/dépôts? de contenu partagé refusés?/);
    expect(b.requireSession().db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.publish'")!.state).toBe('applied');
    expect((await authority.content(c(camille.id, 'Camille'), 'HEAD', pv.contentSha256!, projectId, null)).status).toBe(200);
    // Partage servi : A (Camille, lectrice du projet) reçoit sa copie et lit le texte.
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect((await a.call('recordingShares.content', { shareId: share.id })).text).toBe(TEXT);
  });
});

function c(accountId: string, accountName: string) {
  return { accountId, accountName, active: true };
}
