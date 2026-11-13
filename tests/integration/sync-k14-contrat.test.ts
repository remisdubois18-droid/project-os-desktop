/**
 * Lot K-14, commit de contrat seul (CONTRACTS.md §9.3 point 1) sur un point réel : `SyncNode.tokenAccountId` (K14V-2),
 * `SyncStatus.pointIdKnown` (C7 (d)), `access.projectReaderCount` (calcul local) et `sync.contentDeliveries` (`HEAD` du
 * couple (empreinte, projet) ; nombre de remises `null` tant que le point ne le dit pas).
 */
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority, type AuthorityAccount } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { bindSecret, readBoundSecret } from '../../src/core/providers/secret-binding';
import { originOf } from '../../src/core/providers/endpoint';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  env.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

describe('K-14 : contrat seul, sur un point réel', () => {
  it('titulaire du jeton, identité du point connue, lecteurs d’un projet, remises d’un contenu', async () => {
    env = testEnv();
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
    expect(await a.call('access.projectReaderCount', { projectId: alpha })).toEqual({ count: 0 });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
    // Lecteurs : Camille (administrateur) et Lou sur Alpha ; Camille seule sur Beta.
    expect(await a.call('access.projectReaderCount', { projectId: alpha })).toEqual({ count: 2 });
    expect(await a.call('access.projectReaderCount', { projectId: beta })).toEqual({ count: 1 });
    await expect(a.call('access.projectReaderCount', { projectId: 'inconnu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Compte désactivé : plus compté ; réactivé : compté de nouveau.
    const louAcc = (await a.call('access.accounts')).find((x) => x.id === lou.id)!;
    const off = await a.call('access.updateAccount', { id: lou.id, rev: louAcc.rev, active: false });
    expect(await a.call('access.projectReaderCount', { projectId: alpha })).toEqual({ count: 1 });
    await a.call('access.updateAccount', { id: lou.id, rev: off.rev, active: true });
    expect(await a.call('access.projectReaderCount', { projectId: alpha })).toEqual({ count: 2 });

    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(env.root, 'point')) });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    expect((await a.call('sync.node')).tokenAccountId).toBeNull();
    expect((await a.call('sync.status')).pointIdKnown).toBe(false);
    const token = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
    await a.call('sync.setToken', { token });
    await a.call('sync.register');
    expect(await a.call('sync.node')).toMatchObject({ state: 'registered', tokenAccountId: camille.id });
    expect((await a.call('sync.status')).pointIdKnown).toBe(true);

    // MC31-K14C-2 : le titulaire du jeton n'est pas le compte choisi (Lou choisie sur le poste de Camille).
    await a.call('access.selectAccount', { accountId: lou.id });
    expect((await a.call('sync.node')).tokenAccountId).toBe(camille.id);
    await a.call('access.selectAccount', { accountId: camille.id });
    // MC31-K14C-1 : nouveau jeton d'un autre compte, sans réinscription : titulaire inconnu (`null`) ; après la
    // confirmation par le point (inscription), nouveau titulaire ; de retour au jeton de Camille : `null`, puis Camille.
    const louToken = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
    await a.call('sync.setToken', { token: louToken });
    expect((await a.call('sync.node')).tokenAccountId).toBeNull();
    // Seul le titulaire du jeton inscrit ce poste : Lou choisie, puis inscription confirmée par le point.
    await a.call('access.selectAccount', { accountId: lou.id });
    await a.call('sync.register', { confirm: true });
    expect((await a.call('sync.node')).tokenAccountId).toBe(lou.id);
    await a.call('access.selectAccount', { accountId: camille.id });
    await a.call('sync.setToken', { token });
    expect((await a.call('sync.node')).tokenAccountId).toBeNull();
    await a.call('sync.clearToken');
    expect((await a.call('sync.node')).tokenAccountId).toBeNull();
    await a.call('sync.setToken', { token });
    await a.call('sync.register', { confirm: true });
    expect((await a.call('sync.node')).tokenAccountId).toBe(camille.id);
    // Libellé de l'état (AUD-7, D-3) : conflits (C4) et fichiers joints par empreinte (C5, FIN-A F2) livrés ; seul l'audio des
    // enregistrements reste propre au poste tant qu'il n'est pas partagé.
    const label = (await a.call('sync.status')).statusLabel;
    expect(label).toBe('testé sur serveur simulé : projets, réunions, droits de l’équipe, conflits et pièces jointes ; l’audio et la transcription d’un enregistrement restent sur le poste tant qu’ils ne sont pas partagés');
    // W4-2 (equipe-6) : ni référence de lot ni jargon à l’écran.
    expect(label).not.toMatch(/\(C\d|noyau|empreinte/);
    expect(label).not.toContain('non synchronisés');
    expect(label).not.toContain('(C4, C5)');

    // Contenu déposé au point pour Alpha : présent ; jamais déposé, ou autre projet : absent.
    const bytes = Buffer.from('{"format":"essai"}', 'utf8');
    const sha = createHash('sha256').update(bytes).digest('hex');
    const put = await fetch(`${url}/v1/contents/${sha}?projectId=${alpha}`, { method: 'PUT', headers: { authorization: `Bearer ${token}` }, body: bytes });
    expect(put.status).toBe(200);
    // Déposant : nombre de remises dit par le point (`x-pos-deliveries`, code générique K-14), aucune remise encore.
    expect(await a.call('sync.contentDeliveries', { sha256: sha, projectId: alpha })).toEqual({ present: true, deliveries: 0 });
    expect(await a.call('sync.contentDeliveries', { sha256: sha, projectId: beta })).toEqual({ present: false, deliveries: null });
    expect(await a.call('sync.contentDeliveries', { sha256: 'f'.repeat(64), projectId: alpha })).toEqual({ present: false, deliveries: null });
    // MC31-K14C-4 : jeton refusé par le point → refus `FORBIDDEN` avec un message propre, jamais « absent ».
    await a.call('sync.revokeAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    await expect(a.call('sync.contentDeliveries', { sha256: sha, projectId: alpha })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/Le point refuse le jeton de ce poste/) });
  });

  it('MC32-K-1, MC32-K-4 : titulaire gardé avec le nœud dans le coffre ; confirmé par l’inscription ou, sans nouveau nœud, par la synchronisation (MC32-K-3) ; restauration dans le même dossier', async () => {
    env = testEnv();
    const a = app('Camille');
    const dir = join(env.root, 'espaces', 'A');
    await a.call('workspace.create', { directory: dir, name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const archive0 = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive0 });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive0);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(env.root, 'point')) });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    const camilleToken = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
    const louToken = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
    await a.call('sync.setToken', { token: camilleToken });
    await a.call('sync.register');
    const holder = async () => (await a.call('sync.node')).tokenAccountId;
    expect(await holder()).toBe(camille.id);
    // Y1 : jeton effacé juste après une inscription confirmée → `null`.
    await a.call('sync.clearToken');
    expect(await holder()).toBeNull();
    // Y3 : nouveau jeton (le même, ressaisi) : `test` ne confirme pas ; `syncNow` confirme **sans nouveau nœud** quand le
    // point rend le compte de l'inscription (MC32-K-3).
    await a.call('sync.setToken', { token: camilleToken });
    expect(await holder()).toBeNull();
    expect((await a.call('sync.test')).ok).toBe(true);
    expect(await holder()).toBeNull();
    const nodeBefore = (await a.call('sync.node')).node;
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await a.call('sync.node')).toMatchObject({ node: nodeBefore, tokenAccountId: camille.id });
    // Jeton d'un autre compte sur ce nœud : jamais confirmé par une synchronisation (réinscription nécessaire).
    await a.call('sync.setToken', { token: louToken });
    await a.call('sync.syncNow');
    expect(await holder()).toBeNull();
    await a.call('sync.setToken', { token: camilleToken });
    await a.call('sync.syncNow');
    expect(await a.call('sync.node')).toMatchObject({ node: nodeBefore, tokenAccountId: camille.id });
    // Rotation réelle (nouveau jeton du même compte, l'ancien révoqué) : confirmé sur le même nœud, empreinte du nouveau
    // jeton gardée (le titulaire reste confirmé après la synchronisation).
    const rotated = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
    await a.call('sync.setToken', { token: rotated });
    expect(await holder()).toBeNull();
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await a.call('sync.node')).toMatchObject({ node: nodeBefore, tokenAccountId: camille.id });
    // MC36-KS-3 : jeton du coffre changé pendant la réception (le compte rendu par le point vaut pour l'ancien jeton) :
    // la suspension posée par le nouveau jeton est gardée, aucune confirmation avec l'empreinte de l'ancien.
    const svc = a.requireSession().service<{ confirmHolder(accountId: string, token: string): void }>('sync', () => {
      throw new Error('service sync absent');
    });
    await a.call('sync.setToken', { token: louToken });
    svc.confirmHolder(camille.id, rotated);
    expect(await holder()).toBeNull();
    // Suspension gardée et secret du nœud inchangé (aucune empreinte de l'ancien jeton écrite).
    expect(a.requireSession().db.get("SELECT 1 AS x FROM sync_state WHERE key = 'token_holder_unconfirmed'")).toBeTruthy();
    await a.call('sync.setToken', { token: rotated });
    svc.confirmHolder(camille.id, rotated);
    expect(await holder()).toBe(camille.id);
    await a.call('sync.register', { confirm: true });
    expect(await holder()).toBe(camille.id);
    const archive = join(env.root, 'sauvegarde-camille.zip');
    await a.call('backup.create', { destination: archive });
    const restoreSameDir = async () => {
      await a.call('workspace.close');
      rmSync(dir, { recursive: true, force: true });
      await a.call('backup.restore', { path: archive, directory: dir });
      if (!a.currentSession) await a.call('workspace.open', { directory: dir });
    };
    // Essai E5 : inscription sous Lou, puis restauration de l'archive (titulaire Camille) dans le même dossier : le coffre
    // garde le jeton et le nœud de Lou ; le titulaire rendu est celui du coffre (Lou), jamais Camille.
    await a.call('sync.setToken', { token: louToken });
    await a.call('access.selectAccount', { accountId: lou.id });
    await a.call('sync.register', { confirm: true });
    expect(await holder()).toBe(lou.id);
    await restoreSameDir();
    expect(await holder()).toBe(lou.id);
    // Variante : nouveau jeton sans réinscription, puis restauration (la suspension de l'archive est absente) : le jeton
    // du coffre n'est pas celui de l'inscription gardée avec le nœud → `null`.
    await a.call('access.selectAccount', { accountId: lou.id });
    await a.call('sync.setToken', { token: camilleToken });
    expect(await holder()).toBeNull();
    await restoreSameDir();
    expect(await holder()).toBeNull();
  });

  it('MC33-K-2 : nœud inscrit avant le titulaire gardé dans le coffre (ancien format `{ node, since }`) : inscrit, même nœud, titulaire `null`', async () => {
    env = testEnv();
    const vault = new MemorySecretStore();
    const a = env.makeApp({ settingsDir: join(env.root, 'reglages-A'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', secrets: vault });
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(env.root, 'point')) });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const node = (await a.call('sync.node')).node!;
    // Secret du nœud récrit à l'ancien format (version antérieure à MC32-K-1), puis espace rouvert (cache vidé).
    const key = vault.keys('sync/node-')[0]!;
    const old = readBoundSecret(vault.get(key), originOf(url));
    const parsed = JSON.parse(old.secret!) as { node: string; since: string };
    vault.set(key, bindSecret(JSON.stringify({ node: parsed.node, since: parsed.since }), originOf(url)!));
    const dir = a.currentSession!.info.directory;
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dir });
    await a.call('access.selectAccount', { accountId: camille.id });
    expect(await a.call('sync.node')).toMatchObject({ state: 'registered', node, tokenAccountId: null, legacyNode: true });
    await a.call('items.create', { projectId: (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id, typeKey: 'action', title: 'Après la mise à jour' });
    // MC37-KF-1 : le point est interrogé, le titulaire écrit avec le nœud ; les deux opérations partent (comme en 0.8.0).
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0, sent: 2 });
    expect(await a.call('sync.node')).toMatchObject({ state: 'registered', node, tokenAccountId: camille.id });
    expect((await a.call('sync.node')).legacyNode).toBeUndefined();
  });

  it('MC38-K37-6 : nœud ancien sans `token_account` : rien envoyé, un seul sondage du point par ouverture', async () => {
    env = testEnv();
    const vault = new MemorySecretStore();
    const a = env.makeApp({ settingsDir: join(env.root, 'reglages-A'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', secrets: vault });
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    const authority = new PointAuthority(p, join(env.root, 'point'));
    let probes = 0;
    const pull = authority.pull.bind(authority);
    authority.pull = (account: AuthorityAccount, after: number, opts?: { v2?: boolean; node?: string }) => {
      if (after === Number.MAX_SAFE_INTEGER) probes += 1;
      return pull(account, after, opts);
    };
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    // Secret du nœud récrit à l'ancien format et `token_account` absent (essai X6c de la revue) : confirmation impossible.
    const key = vault.keys('sync/node-')[0]!;
    const old = readBoundSecret(vault.get(key), originOf(url));
    const parsed = JSON.parse(old.secret!) as { node: string; since: string };
    vault.set(key, bindSecret(JSON.stringify({ node: parsed.node, since: parsed.since }), originOf(url)!));
    a.requireSession().db.run(`DELETE FROM sync_state WHERE key = 'token_account'`);
    const dir = a.currentSession!.info.directory;
    const reopen = async () => {
      await a.call('workspace.close');
      await a.call('workspace.open', { directory: dir });
      await a.call('access.selectAccount', { accountId: camille.id });
    };
    await reopen();
    await a.call('items.create', { projectId: (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id, typeKey: 'action', title: 'Après la mise à jour' });
    const before = probes;
    for (let i = 0; i < 3; i++) expect(await a.call('sync.syncNow')).toMatchObject({ sent: 0 });
    expect(probes - before).toBe(1);
    expect((await a.call('sync.node')).legacyNode).toBe(true);
    await reopen();
    await a.call('sync.syncNow');
    expect(probes - before).toBe(2);
  });
});
