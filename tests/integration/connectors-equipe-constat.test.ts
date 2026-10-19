/**
 * Témoin de l'état actuel des connecteurs en espace d'équipe (fiche `connecteurs-familles` v11, tranche CF-E0 ;
 * annexes A, C et H de la fiche ; D-CF-6 = B du 18 octobre 2026 : « d'ici là, limite affichée et rapprochement sûr »).
 *
 * Cet essai **constate** ce que le bandeau de CF-E0 dit à l'écran ; il ne corrige rien. Chaque attente décrit le
 * comportement de la tête, avec un point réel et un second poste qui rejoint :
 * - E1 à E3 (annexe A) : les écritures d'un connecteur restent sur le poste (journal « local, déclaré ») ; l'objet créé
 *   n'arrive ni au point ni sur l'autre poste ; sa modification est refusée par le point ; un objet partagé modifié par
 *   le connecteur diverge.
 * - X (annexe H1) : un même objet porte une référence différente selon le poste.
 * - R1 à R4 (annexe C) : au réalignement, l'objet créé par le connecteur disparaît, le lien reste (orphelin), le titre
 *   partagé revient à la valeur du point, l'historique des connecteurs est retiré, la trace et la copie précédente
 *   restent ; puis le compte limité au projet analyse encore sa propre connexion (R4, **inversé par CF-E1b** : crochet
 *   `resolveAccessTarget` du module, `connectors/access.ts` ; la ligne orpheline y est « à revoir »).
 * - M1 à M3 (annexe H3) : comptes de messagerie et propositions restent sur le poste et disparaissent au réalignement.
 *
 * Le reste (E1 à E3, X, R1 à R3, M1 à M3) est inversé par CF8 (écritures des connecteurs répliquées par le point).
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv | null = null;
let server: Server | null = null;
let authority: PointAuthority | null = null;
let mail: SimulatedMail | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  mail?.close();
  mail = null;
  env?.cleanup();
  env = null;
});

type Journal = { entries: { method: string; state: string; reason: string | null; error?: { code: string; message: string } | null }[] };

/**
 * Équipe à deux postes et un point réel : A (Camille, propriétaire) et B (Bob, rôle lecture et écriture **plus le groupe
 * `connectors`**, attribué sur Alpha et sur Beta). L'objet « Avant équipe » d'Alpha est créé avant le passage en équipe.
 */
async function team() {
  env = testEnv();
  const root = env.root;
  const make = (name: string): BackendApp =>
    env!.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
  const a = make('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: 'builtin.simple' })).id;
  const before = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Avant équipe', fields: {} });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const collab = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'connectors' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: bob.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: bob.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = make('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = make('PosteB');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: bob.id });
  /** Retire Beta à Bob : la portée servie à B change, B se réaligne au cycle suivant. */
  const realignB = async () => {
    await a.call('access.unassign', { id: assignBeta.id });
    await a.call('sync.syncNow');
    return (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
  };
  return { root, a, b, p, alpha, before, realignB };
}

/** Connexion de tableur (fichier maître du titre) : une ligne reliée par sa référence, une ligne nouvelle à créer. */
async function connectAndApply(x: BackendApp, root: string, projectId: string, beforeRef: string, newTitle: string, firstTitle = 'Avant équipe (modifié dans le fichier)') {
  mkdirSync(join(root, 'echange'), { recursive: true });
  const file = join(root, 'echange', 'suivi.csv');
  writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], [beforeRef, firstTitle], ['', newTitle]], ';'));
  const c = await x.call('connectors.create', {
    projectId,
    kind: 'spreadsheet',
    label: 'Suivi',
    filePath: file,
    spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
  });
  const an = await x.call('connectors.analyse', { id: c.id });
  const choices = { rows: Object.fromEntries(an.rows.filter((r) => r.kind === 'new_in_file').map((r) => [r.id, 'create' as const])) };
  const an2 = await x.call('connectors.analyse', { id: c.id, choices });
  const applied = await x.call('connectors.apply', { id: c.id, fingerprint: an2.fingerprint, choices });
  return { c, file, applied };
}

const journalOf = async (x: BackendApp, prefix: string) =>
  ((await x.call('sync.journal', { limit: 50 })) as Journal).entries.filter((e) => e.method.startsWith(prefix)).map((e) => [e.method, e.state, e.reason]);

describe('témoin CF-E0 : écritures des connecteurs en espace d’équipe (état actuel, inversé par CF8 et CF-E1b)', () => {
  it('E1 à E3 : écritures locales, objet créé absent du point et de B, modification refusée par le point, objet partagé divergent', async () => {
    const { root, a, b, p, alpha, before } = await team();
    const { applied } = await connectAndApply(a, root, alpha, before.ref, 'Créé par le connecteur');
    expect(applied.outcome).toBe('applied');
    expect(applied.counts).toMatchObject({ toProject: 2, toFile: 1 });
    const created = a.requireSession().db.get<{ id: string; rev: number }>("SELECT id, rev FROM items WHERE title = 'Créé par le connecteur'")!;
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    // E1 : opérations des connecteurs « locales, déclarées » ; l'objet créé reste sur A.
    expect(await journalOf(a, 'connectors.')).toEqual([
      ['connectors.apply', 'local', 'declared'],
      ['connectors.create', 'local', 'local-path'],
    ]);
    expect(!!p.requireSession().db.get('SELECT id FROM items WHERE id = ?', created.id)).toBe(false);
    expect(!!b.requireSession().db.get('SELECT id FROM items WHERE id = ?', created.id)).toBe(false);
    // E3 : l'objet partagé modifié par le connecteur diverge : A a la valeur du fichier, le point et B l'ancienne.
    const titleAt = (x: BackendApp) => x.requireSession().db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', before.id)?.title;
    expect([titleAt(a), titleAt(p), titleAt(b)]).toEqual(['Avant équipe (modifié dans le fichier)', 'Avant équipe', 'Avant équipe']);
    // E2 : une modification captée de l'objet créé par le connecteur est refusée par le point (objet inconnu de lui).
    await a.call('items.update', { id: created.id, rev: created.rev, title: 'Créé par le connecteur (renommé)' });
    const s3 = (await a.call('sync.syncNow')) as { message: string };
    expect(s3.message).toContain('1 refusée(s) par le point');
    const updates = ((await a.call('sync.journal', { limit: 50 })) as Journal).entries.filter((e) => e.method === 'items.update');
    expect(updates.map((e) => [e.state, e.error?.code])).toEqual([['refused', 'NOT_FOUND']]);
  });

  it('X : un objet porte une référence différente selon le poste', async () => {
    const { root, a, b, p, alpha, before } = await team();
    await connectAndApply(b, root, alpha, before.ref, 'Créé par le connecteur sur B', 'Avant équipe');
    const refs = (x: BackendApp) => x.requireSession().db.all<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE project_id = ? ORDER BY ref', alpha).map((r) => [r.ref, r.title]);
    expect(refs(b)).toEqual([
      ['A-1', 'Avant équipe'],
      ['A-2', 'Créé par le connecteur sur B'],
    ]);
    await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Créé sur A', fields: {} });
    await a.call('sync.syncNow');
    expect(refs(p)).toEqual([
      ['A-1', 'Avant équipe'],
      ['A-2', 'Créé sur A'],
    ]);
    const s = (await b.call('sync.syncNow')) as { ok: boolean };
    expect(s.ok).toBe(true);
    // Même objet : « A-2 » sur A et au point, « A-3 » sur B (A-2 déjà pris sur B par l'objet local du connecteur).
    expect(refs(b)).toEqual([
      ['A-1', 'Avant équipe'],
      ['A-2', 'Créé par le connecteur sur B'],
      ['A-3', 'Créé sur A'],
    ]);
    expect(refs(a)).toEqual([
      ['A-1', 'Avant équipe'],
      ['A-2', 'Créé sur A'],
    ]);
  });

  it('R1 à R4 : réalignement de B (objet et historique retirés, lien orphelin, trace et copie gardées) ; analyse permise au compte limité (CF-E1b)', async () => {
    const { root, a, b, p, alpha, before, realignB } = await team();
    const { c, applied } = await connectAndApply(b, root, alpha, before.ref, 'Créé par le connecteur sur B');
    expect(applied.outcome).toBe('applied');
    const db = () => b.requireSession().db;
    const created = db().get<{ id: string; ref: string }>("SELECT id, ref FROM items WHERE title = 'Créé par le connecteur sur B'")!;
    const connectorEvents = () => db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind IN ('connector','connector_sync')")!.n;
    const copies = () => {
      const dir = join(b.requireSession().info.directory, 'files', 'connectors', c.id);
      return existsSync(dir) ? readdirSync(dir).length : 0;
    };
    expect(connectorEvents()).toBe(2);
    expect(copies()).toBe(1);
    // R1 : rien n'est envoyé au point.
    const s0 = (await b.call('sync.syncNow')) as { message: string };
    expect(s0.message).toContain('0 opération(s) envoyée(s)');
    expect(!!p.requireSession().db.get('SELECT id FROM items WHERE id = ?', created.id)).toBe(false);
    // R2 : B se réaligne.
    const res = await realignB();
    expect(res).toMatchObject({ ok: true, realigned: true });
    // R3 : objet du connecteur retiré, titre partagé revenu à la valeur du point, lien orphelin, historique des
    // connecteurs retiré ; trace et copie précédente gardées.
    expect(db().get('SELECT id FROM items WHERE id = ?', created.id)).toBeUndefined();
    expect(db().get<{ title: string }>('SELECT title FROM items WHERE id = ?', before.id)?.title).toBe('Avant équipe');
    const links = db().all<{ item_id: string; row_key: string }>('SELECT item_id, row_key FROM connector_links WHERE connection_id = ? ORDER BY row_key', c.id);
    expect(links.map((l) => [l.row_key, !!db().get('SELECT 1 FROM items WHERE id = ?', l.item_id)])).toEqual([
      ['A-1', true],
      ['A-2', false],
    ]);
    expect(connectorEvents()).toBe(0);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_syncs WHERE connection_id = ?', c.id)!.n).toBe(1);
    expect(copies()).toBe(1);
    // R4 (inversé par CF-E1b) : l'historique ne donne plus le projet de la connexion ; le crochet `resolveAccessTarget`
    // du module rend celui de la ligne de connexion du poste. Le compte limité au projet analyse sa propre connexion,
    // et la ligne au lien orphelin y est « à revoir » (ni rapprochée ni recréée).
    const an = await b.call('connectors.analyse', { id: c.id });
    expect(an.rows.find((r) => r.line === 3)).toMatchObject({ kind: 'new_in_file', status: 'signal', itemId: null, allowed: ['keep'] });
  });

  it('M1 à M3 : compte de messagerie et proposition restent sur B, puis disparaissent au réalignement', async () => {
    mail = await startSimulatedMail();
    mail.inbox.splice(0, mail.inbox.length, {
      uid: 11,
      headers: 'From: Alice <alice@exemple.test>\r\nSubject: Relance du prestataire\r\nDate: Mon, 28 Sep 2026 09:00:00 +0200\r\nMessage-ID: <a1@exemple.test>\r\nContent-Type: text/plain; charset=utf-8',
      body: 'Merci.\r\n',
    });
    const { b, p, alpha, realignB } = await team();
    let acc = await b.call('connectors.mailCreate', { projectId: alpha, label: 'Boîte', imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' } });
    acc = await b.call('connectors.mailSetSecret', { id: acc.id, secret: mail.password });
    const r = await b.call('connectors.mailPropose', { id: acc.id, key: '7/11', targetTypeKey: 'action' });
    await b.call('sync.syncNow');
    // M1 : opérations de messagerie « locales ».
    expect(await journalOf(b, 'connectors.mail')).toEqual([
      ['connectors.mailPropose', 'local', 'declared'],
      ['connectors.mailSetSecret', 'local', 'secret'],
      ['connectors.mailCreate', 'local', 'declared'],
    ]);
    // M2 : ni le compte ni la proposition au point ; la proposition est sur B.
    expect(!!p.requireSession().db.get('SELECT 1 FROM proposals WHERE id = ?', r.proposalId)).toBe(false);
    expect(!!p.requireSession().db.get('SELECT 1 FROM connector_mail_accounts WHERE id = ?', acc.id)).toBe(false);
    expect(!!b.requireSession().db.get('SELECT 1 FROM proposals WHERE id = ?', r.proposalId)).toBe(true);
    // M3 : le réalignement de B les retire.
    const res = await realignB();
    expect(res.realigned).toBe(true);
    expect(!!b.requireSession().db.get('SELECT 1 FROM proposals WHERE id = ?', r.proposalId)).toBe(false);
    expect(!!b.requireSession().db.get('SELECT 1 FROM connector_mail_accounts WHERE id = ?', acc.id)).toBe(false);
  });
});
