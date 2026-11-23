/**
 * Tranche CF-E1b (fiche `connecteurs-familles` v12, §3.2 et §3.5 ; relecture v12, annexe finale) — accès du compte à
 * sa connexion après un réalignement, avec un point réel (serveur de synchronisation local) et un second poste.
 *
 * Les connexions de tableur, leurs liens et leurs traces sont propres au poste ; l'historique qui les nomme est retiré
 * au réalignement. Le crochet `resolveAccessTarget` du module (`connectors/access.ts`) rend alors le projet de la ligne
 * de connexion du poste. Tous les cas sont joués au rôle « collab » seul (lecture et écriture **attribuées sur le
 * projet**, sans permission sur tout l'espace) :
 * - C étendue (Alpha et Beta) : analyse, liste et détail des synchronisations permis sur Alpha ; ligne orpheline
 *   « à revoir », aucune recréation ; Beta (projet perdu) : connexion, liens, trace, copies et historique absents, appel
 *   refusé ;
 * - H1, Z et C : objet de Camille intact (titre, référence, historique) ;
 * - P6 et U7 après réalignement : la référence écrite par l'autre poste ne réécrit pas l'objet de Bob ;
 * - Q7 après réalignement : la référence écrite par Bob (application sur B, par le crochet) ne fait pas réécrire
 *   l'objet de Camille par la politique de A ;
 * - cas négatif (relecture v12) : un compte « collab » d'Alpha appelle analyse, puis le détail d'une synchronisation,
 *   sur une connexion de Beta, projet que le poste garde (rôle « Projets » sans connecteurs) : refusé, la cible est
 *   bien Beta. Rouge contre un crochet qui rend un autre projet ;
 * - défense en profondeur (relecture de CF-E1b, tour 1) : le crochet ne lit `id` ou `connectionId` que pour les méthodes
 *   dont la règle d'accès porte sur cet identifiant ; pour `connectors.list`, `inspect`, `create` (règle sur `projectId`)
 *   et toute autre méthode, un identifiant ajouté ne choisit pas la cible (appel direct du crochet et de
 *   `resolveCallTarget`, les schémas stricts rejetant déjà le paramètre en trop).
 * Le témoin `connectors-equipe-constat.test.ts` (R4) affirme le même accès sur la connexion de B.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { CONNECTION_BY_CONNECTION_ID, CONNECTION_BY_ID, resolveConnectorsAccessTarget, SYNC_BY_ID } from '../../src/backend/modules/connectors/access';
import { resolveCallTarget, type TargetLookup } from '../../src/core/access/targets';
import type { ConnectorAnalysis, ConnectorSyncRow } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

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
function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}
const SHEET = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' as const }] };
/** Refus prudent (cible « espace ») : ce que rendait la tête sans crochet sur une connexion réalignée. */
// Fuites 2 et 4 (D-268, COORD-FUITES-D268, accordé par la coordination) : un refus sur une cible que le compte ne lit pas, ou qui
// n'existe plus, est neutre ; il ne nomme ni le projet de la cible ni la portée qui manque.
const NEUTRE = /élément introuvable, ou que le compte « Bob » ne lit pas/;
const ORPHAN = 'Ligne reliée à un objet qui n’est plus sur ce poste (retiré par un réalignement)';

/**
 * Équipe : Camille (poste A, administratrice), Bob (poste B) au rôle « collab » (natures lecture et écriture, sans
 * groupe ni portée sur l'espace) attribué sur Alpha, Beta et Gamma. `realign` retire Beta à Bob (projet perdu) ;
 * `keepBeta` remplace son rôle sur Beta par le rôle « Projets » (groupe `projects` seul : Beta reste lu, donc gardé par
 * le poste, mais aucun connecteur n'y est permis) et retire Gamma pour provoquer le réalignement.
 */
async function team() {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: 'builtin.simple' })).id;
  const gamma = (await a.call('projects.create', { name: 'Gamma', code: 'GAM', methodKey: 'builtin.simple' })).id;
  const before = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Avant équipe', fields: {} });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const ws = { kind: 'workspace' } as const;
  const collab = await a.call('access.createRole', { name: 'Collaboration', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: ws }, { grant: { kind: 'nature', nature: 'write' }, scope: ws }] });
  const onProject = (projectId: string, roleId = collab.id) => a.call('access.assign', { accountId: bob.id, roleId, scope: { kind: 'project', projectId } });
  await onProject(alpha);
  const assignBeta = await onProject(beta);
  const assignGamma = await onProject(gamma);
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('PosteB');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: bob.id });
  mkdirSync(join(root, 'echange'), { recursive: true });
  const fileOf = (name: string) => join(root, 'echange', name);
  const file = fileOf('suivi-partage.csv');
  const write = (rows: string[][], f = file) => writeFileSync(f, CSV_BOM + csvLines([['Référence', 'Titre'], ...rows], ';'));
  write([[before.ref, 'Avant équipe']]);
  const dbB = () => b.requireSession().db;
  const titleOn = (w: BackendApp, id: string) => w.requireSession().db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', id);
  const historyOn = (w: BackendApp, id: string) => w.requireSession().db.all<{ action: string; actor_name: string }>('SELECT action, actor_name FROM events WHERE entity_id = ? ORDER BY seq', id).map((e) => [e.action, e.actor_name]);
  const idAtPoint = (title: string) => p.requireSession().db.get<{ id: string }>('SELECT id FROM items WHERE title = ?', title)?.id ?? '';
  /** Événements d'historique de B qui nomment la connexion ou l'une de ses traces (ce qui donnerait son projet). */
  const connectorEvents = (connectionId: string) =>
    dbB().get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE entity_id = ? OR entity_id IN (SELECT id FROM connector_syncs WHERE connection_id = ?)', connectionId, connectionId)!.n;
  const cycle = async () => {
    await a.call('sync.syncNow');
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(res).toMatchObject({ ok: true, realigned: true });
  };
  /** Retire Beta à Bob : Beta est un projet perdu pour B, qui se réaligne. */
  const realign = async () => {
    await a.call('access.unassign', { id: assignBeta.id });
    await cycle();
  };
  /** Beta reste lu par Bob (rôle « Projets »), sans connecteurs ; Gamma lui est retiré : B se réaligne et garde Beta. */
  const keepBeta = async () => {
    const projetsSeuls = await a.call('access.createRole', { name: 'Projets', permissions: [{ grant: { kind: 'group', group: 'projects' }, scope: ws }] });
    await a.call('access.unassign', { id: assignBeta.id });
    await onProject(beta, projetsSeuls.id);
    await a.call('access.unassign', { id: assignGamma.id });
    await cycle();
  };
  return { a, b, p, alpha, beta, before, file, fileOf, write, dbB, titleOn, historyOn, idAtPoint, connectorEvents, realign, keepBeta };
}

/** Clés (colonne des références) du fichier, dans l'ordre. */
const keysOf = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l !== '')
    .map((l) => l.split(';')[0]!.trim().toUpperCase())
    .filter((k) => k !== '');
const at = (an: { rows: ConnectorSyncRow[] }, line: number) => an.rows.find((r) => r.line === line)!;
/** Un tour : analyse, choix « create » sur chaque ligne qui le propose hors lignes « à revoir », application. */
async function round(w: BackendApp, id: string): Promise<ConnectorAnalysis> {
  const pre = await w.call('connectors.analyse', { id });
  const choices = { rows: Object.fromEntries(pre.rows.filter((r) => r.kind === 'new_in_file' && r.allowed.includes('create') && r.status !== 'signal').map((r) => [r.id, 'create' as const])) };
  const an = await w.call('connectors.analyse', { id, choices });
  await w.call('connectors.apply', { id, fingerprint: an.fingerprint, choices });
  return an;
}

describe('CF-E1b : connexion propre au poste après un réalignement, compte limité au projet (rôle « collab »)', () => {
  it('C étendue (Alpha et Beta) : analyse et traces permises sur Alpha, ligne orpheline « à revoir », aucune recréation ; Beta perdu : tout absent, appel refusé', async () => {
    const t = await team();
    const cA = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi Alpha', filePath: t.file, spreadsheet: SHEET });
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Créé par le connecteur sur B']]);
    const first = await round(t.b, cA.id);
    expect(at(first, 3)).toMatchObject({ kind: 'new_in_file', decision: 'create' });
    const created = t.dbB().get<{ id: string }>("SELECT id FROM items WHERE title = 'Créé par le connecteur sur B'")!.id;
    const fileBeta = t.fileOf('suivi-beta.csv');
    t.write([['', 'Objet de Beta']], fileBeta);
    const cB = await t.b.call('connectors.create', { projectId: t.beta, kind: 'spreadsheet', label: 'Suivi Beta', filePath: fileBeta, spreadsheet: SHEET });
    await round(t.b, cB.id);
    const [syncAlpha] = await t.b.call('connectors.syncs', { connectionId: cA.id });
    const [syncBeta] = await t.b.call('connectors.syncs', { connectionId: cB.id });
    expect([syncAlpha?.projectId, syncBeta?.projectId]).toEqual([t.alpha, t.beta]);
    const copies = (id: string) => {
      const dir = join(t.b.requireSession().info.directory, 'files', 'connectors', id);
      return existsSync(dir) ? readdirSync(dir).length : 0;
    };
    expect([copies(cA.id), copies(cB.id)]).toEqual([1, 1]);

    await t.realign();
    // Précondition : l'historique ne donne plus le projet de la connexion d'Alpha (le crochet est consulté).
    expect(t.connectorEvents(cA.id)).toBe(0);
    expect(t.dbB().get('SELECT id FROM items WHERE id = ?', created)).toBeUndefined();

    // R4 inversé : la connexion, ses traces et le détail d'une trace sont lus par le compte limité au projet.
    const an = await t.b.call('connectors.analyse', { id: cA.id });
    expect(at(an, 3)).toMatchObject({ kind: 'new_in_file', status: 'signal', decision: 'keep', itemId: null, allowed: ['keep'] });
    expect(at(an, 3).warnings.join(' ')).toContain(ORPHAN);
    expect((await t.b.call('connectors.syncs', { connectionId: cA.id })).map((s) => s.id)).toEqual([syncAlpha!.id]);
    expect((await t.b.call('connectors.getSync', { id: syncAlpha!.id })).connectionId).toBe(cA.id);
    expect((await t.b.call('connectors.get', { id: cA.id })).id).toBe(cA.id);
    // Aucune recréation, deux tours de suite.
    const itemsBefore = t.dbB().all('SELECT id, ref, title, rev FROM items ORDER BY id');
    for (let k = 0; k < 2; k++) {
      const r = await round(t.b, cA.id);
      expect(at(r, 3)).toMatchObject({ status: 'signal', itemId: null });
    }
    expect(t.dbB().all('SELECT id, ref, title, rev FROM items ORDER BY id')).toEqual(itemsBefore);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2']);

    // Beta, projet perdu : connexion, liens, traces, copies et historique absents ; l'appel reste refusé.
    const db = t.dbB();
    expect(db.get('SELECT 1 FROM projects WHERE id = ?', t.beta)).toBeUndefined();
    expect(db.get('SELECT 1 FROM connector_connections WHERE id = ?', cB.id)).toBeUndefined();
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_links WHERE connection_id = ?', cB.id)!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_syncs WHERE connection_id = ?', cB.id)!.n).toBe(0);
    expect(copies(cB.id)).toBe(0);
    expect(db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_id IN (?, ?)", cB.id, syncBeta!.id)!.n).toBe(0);
    await expect(t.b.call('connectors.analyse', { id: cB.id })).rejects.toThrow(NEUTRE);
    await expect(t.b.call('connectors.getSync', { id: syncBeta!.id })).rejects.toThrow(NEUTRE);
  }, 60_000);

  it('H1 : ligne au lien orphelin et objet de Camille reçu sous la même référence → ni rapproché ni réécrit ; objet de Camille intact', async () => {
    const t = await team();
    const c = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi', filePath: t.file, spreadsheet: SHEET });
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Créé par le connecteur sur B']]);
    await round(t.b, c.id);
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Créé sur A (X)', fields: {} });
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await t.realign();
    const x = t.idAtPoint('Créé sur A (X)');
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    for (let k = 0; k < 2; k++) {
      const an = await round(t.b, c.id);
      expect(at(an, 3)).toMatchObject({ kind: 'new_in_file', status: 'signal', itemId: null, allowed: ['keep'] });
      expect(an.rows.find((r) => r.itemId === x)).toMatchObject({ kind: 'new_in_project', status: 'signal', allowed: ['keep'] });
    }
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2']);
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    expect(t.historyOn(t.b, x)).toEqual([['created', 'Camille']]);
  }, 60_000);

  it('Z : ligne orpheline A-2 et ligne de l’objet de Camille (A-3 devenu A-2) → aucun écrasement, historique de l’objet inchangé', async () => {
    const t = await team();
    const c = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi', filePath: t.file, spreadsheet: SHEET });
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Créé par le connecteur sur B']]);
    await round(t.b, c.id);
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Créé sur A (X)', fields: {} });
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    // B synchronise avant le réalignement : l'objet de Camille est ajouté au fichier sous A-3 (référence de B).
    await round(t.b, c.id);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    await t.realign();
    const x = t.idAtPoint('Créé sur A (X)');
    for (let k = 0; k < 3; k++) {
      const an = await round(t.b, c.id);
      expect(at(an, 3)).toMatchObject({ status: 'signal', itemId: null });
      expect(at(an, 4)).toMatchObject({ itemId: x, status: 'signal', allowed: ['keep'] });
    }
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    expect(t.titleOn(t.p, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    expect(t.historyOn(t.b, x)).toEqual([['created', 'Camille']]);
  }, 60_000);

  it('C : lignes orphelines et ligne nouvelle dont la référence prévue est portée par une orpheline → rien n’est créé ; objet de Camille intact', async () => {
    const t = await team();
    const c = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi', filePath: t.file, spreadsheet: SHEET });
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Bob 1'], ['', 'Bob 2']]);
    await round(t.b, c.id);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Créé sur A (X)', fields: {} });
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await t.realign();
    t.write([[t.before.ref, 'Avant équipe'], ['A-2', 'Bob 1'], ['A-3', 'Bob 2'], ['', 'Ligne ajoutée par Bob']]);
    const itemsBefore = t.dbB().all('SELECT id, ref, title, rev FROM items ORDER BY id');
    for (let k = 0; k < 3; k++) {
      const an = await round(t.b, c.id);
      expect([3, 4].map((l) => at(an, l).status)).toEqual(['signal', 'signal']);
      expect(at(an, 5)).toMatchObject({ status: 'error', itemId: null });
    }
    expect(t.dbB().all('SELECT id, ref, title, rev FROM items ORDER BY id')).toEqual(itemsBefore);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    const x = t.idAtPoint('Créé sur A (X)');
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    expect(t.historyOn(t.b, x)).toEqual([['created', 'Camille']]);
  }, 60_000);

  it('P6 après réalignement : la référence A-2 écrite par A désigne sur B l’objet ordinaire de Bob → « à revoir », objet intact', async () => {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id);
    await round(t.b, cB.id);
    await t.realign();
    expect(t.connectorEvents(cB.id)).toBe(0);
    await t.b.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet ordinaire de Bob', fields: {} });
    await t.b.call('sync.syncNow');
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Ligne ajoutée par Camille sur A']]);
    await round(t.a, cA.id);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2']);
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    const p3 = await round(t.b, cB.id);
    const bobs = t.idAtPoint('Objet ordinaire de Bob');
    expect(at(p3, 3)).toMatchObject({ kind: 'matched', status: 'signal', decision: 'keep', allowed: ['keep', 'link'], itemId: bobs });
    expect(at(p3, 3).warnings.some((w) => w.startsWith('Première synchronisation'))).toBe(false);
    expect(t.titleOn(t.b, bobs)).toEqual({ ref: 'A-2', title: 'Objet ordinaire de Bob' });
    expect(t.historyOn(t.b, bobs).map(([action]) => action)).toEqual(['created']);
  }, 60_000);

  it('U7 après réalignement : la politique de A ne crée rien pour la référence écrite par B ; B ne réécrit rien ; objet ordinaire de Bob intact', async () => {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id);
    await round(t.b, cB.id);
    await t.realign();
    const cur = await t.a.call('connectors.get', { id: cA.id });
    await t.a.call('connectors.setPolicy', { id: cA.id, rev: cur.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    await t.b.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet ordinaire de Bob', fields: {} });
    await t.b.call('sync.syncNow');
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Ligne de Bob']]);
    await round(t.b, cB.id);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-3', 'A-2']);
    const run = await t.a.call('connectors.run', { id: cA.id });
    expect(run.applied).toBe(false);
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await round(t.b, cB.id);
    const ordinaire = t.idAtPoint('Objet ordinaire de Bob');
    expect(t.titleOn(t.b, ordinaire)).toEqual({ ref: 'A-2', title: 'Objet ordinaire de Bob' });
    expect(t.historyOn(t.b, ordinaire).map(([action]) => action)).toEqual(['created']);
    expect(t.a.requireSession().db.all("SELECT ref FROM items WHERE title = 'Ligne de Bob'").length).toBe(0);
  }, 60_000);

  it('Q7 après réalignement : Bob écrit A-2 par sa connexion (crochet), la politique de A ne réécrit pas l’objet de Camille ; objet intact sur A et sur B', async () => {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id);
    await round(t.b, cB.id);
    await t.realign();
    // Précondition : l'historique ne donne plus le projet de la connexion de B (l'application de Bob passe par le crochet).
    expect(t.connectorEvents(cB.id)).toBe(0);
    const cur = await t.a.call('connectors.get', { id: cA.id });
    await t.a.call('connectors.setPolicy', { id: cA.id, rev: cur.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet ordinaire de Camille', fields: {} });
    await t.a.call('sync.syncNow');
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Ligne ajoutée par Bob sur B']]);
    await round(t.b, cB.id);
    // Bob a bien écrit sa référence (A-2, numérotation de B) dans le fichier partagé.
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2']);
    expect(t.dbB().get<{ ref: string }>("SELECT ref FROM items WHERE title = 'Ligne ajoutée par Bob sur B'")?.ref).toBe('A-2');
    const fileBefore = readFileSync(t.file);
    const run = await t.a.call('connectors.run', { id: cA.id });
    const cam = t.idAtPoint('Objet ordinaire de Camille');
    expect(t.titleOn(t.a, cam)).toEqual({ ref: 'A-2', title: 'Objet ordinaire de Camille' });
    expect(at(run.analysis!, 3)).toMatchObject({ status: 'signal', itemId: cam });
    expect(run.applied).toBe(false);
    expect(readFileSync(t.file).equals(fileBefore)).toBe(true);
    expect(t.historyOn(t.a, cam)).toEqual([['created', 'Camille']]);
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await round(t.b, cB.id);
    // Sur B, A-2 est déjà l'objet créé par le connecteur de Bob (écriture non répliquée avant CF8, limite D-CF-6) : la
    // référence locale de l'objet de Camille y diffère ; l'attente porte sur le titre et l'historique (critère « Terminé »).
    expect(t.titleOn(t.p, cam)).toEqual({ ref: 'A-2', title: 'Objet ordinaire de Camille' });
    expect(t.titleOn(t.b, cam)?.title).toBe('Objet ordinaire de Camille');
    expect(t.historyOn(t.b, cam)).toEqual([['created', 'Camille']]);
    expect(t.a.requireSession().db.all("SELECT id FROM items WHERE title = 'Ligne ajoutée par Bob sur B'").length).toBe(0);
  }, 60_000);

  it('cas négatif : un compte « collab » d’Alpha appelle analyse puis le détail d’une synchronisation sur une connexion de Beta, projet que le poste garde → refusé (cible Beta)', async () => {
    const t = await team();
    const cA = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi Alpha', filePath: t.file, spreadsheet: SHEET });
    await round(t.b, cA.id);
    const fileBeta = t.fileOf('suivi-beta.csv');
    t.write([['', 'Objet de Beta']], fileBeta);
    const cB = await t.b.call('connectors.create', { projectId: t.beta, kind: 'spreadsheet', label: 'Suivi Beta', filePath: fileBeta, spreadsheet: SHEET });
    await round(t.b, cB.id);
    const [syncAlpha] = await t.b.call('connectors.syncs', { connectionId: cA.id });
    const [syncBeta] = await t.b.call('connectors.syncs', { connectionId: cB.id });

    await t.keepBeta();
    // Préconditions : le poste garde Beta, sa connexion et sa trace ; l'historique ne donne plus leur projet.
    const db = t.dbB();
    expect(db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', t.beta)?.name).toBe('Beta');
    expect(db.get<{ project_id: string }>('SELECT project_id FROM connector_connections WHERE id = ?', cB.id)?.project_id).toBe(t.beta);
    expect(db.get<{ connection_id: string }>('SELECT connection_id FROM connector_syncs WHERE id = ?', syncBeta!.id)?.connection_id).toBe(cB.id);
    expect(t.connectorEvents(cB.id)).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE entity_id IN (?, ?)', cB.id, syncBeta!.id)!.n).toBe(0);

    // Témoin : la connexion d'Alpha reste permise au même compte (le refus ci-dessous n'est pas un refus de tout).
    expect((await t.b.call('connectors.analyse', { id: cA.id })).rows.length).toBeGreaterThan(0);
    expect((await t.b.call('connectors.getSync', { id: syncAlpha!.id })).connectionId).toBe(cA.id);

    // Beta : refusé par le refus neutre (fuites 2 et 4, D-268) : le projet « Beta », que Bob ne voit pas, n'est plus nommé.
    await expect(t.b.call('connectors.analyse', { id: cB.id })).rejects.toThrow(NEUTRE);
    await expect(t.b.call('connectors.getSync', { id: syncBeta!.id })).rejects.toThrow(NEUTRE);
    await expect(t.b.call('connectors.syncs', { connectionId: cB.id })).rejects.toThrow(NEUTRE);
    // Rien n'a été lu ni écrit pour Beta.
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_syncs WHERE connection_id = ?', cB.id)!.n).toBe(1);
  }, 60_000);
});

describe('CF-E1b : le crochet ne lit que l’identifiant de la règle de la méthode (défense en profondeur)', () => {
  /** Paramètre lu par le crochet selon la règle d'accès du catalogue, ou `null` si la règle ne porte sur aucun identifiant de connexion ou de trace. */
  const ruleParam = (method: string): string | null => {
    const target = ACCESS_RULES.get(method)!.target;
    return target.kind === 'entity' && (target.param === 'id' || target.param === 'connectionId') ? target.param : null;
  };
  const connectorMethods = [...ACCESS_RULES.keys()].filter((m) => m.startsWith('connectors.') && !m.startsWith('connectors.mail'));

  it('connectors.list, inspect, create, catalog : un id ou un connectionId ajouté ne choisit pas la cible (crochet et resolveCallTarget) ; les méthodes dont la règle porte sur l’identifiant gardent la cible de la connexion', async () => {
    env = testEnv();
    const w = app('Camille');
    await w.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Seul' });
    const alpha = (await w.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'suivi.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Ligne']], ';'));
    const c = await w.call('connectors.create', { projectId: alpha, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: SHEET });
    await round(w, c.id);
    const [sync] = await w.call('connectors.syncs', { connectionId: c.id });
    const session = w.requireSession();
    const hook = (method: string, params: unknown) => resolveConnectorsAccessTarget({ method, params }, session);
    const ghost = randomUUID();
    // Identifiants ajoutés : la connexion d'Alpha (et sa trace) sous tous les noms qu'un crochet pourrait lire.
    const injected = { projectId: ghost, id: c.id, connectionId: c.id, kind: 'spreadsheet', label: 'x', filePath: file, typeKey: 'action', spreadsheet: SHEET };

    // Préconditions : la liste couvre les méthodes visées par la relecture ; le crochet rend bien le projet d'une connexion
    // nommée par une méthode à identifiant (son branchement dans `index.ts` est prouvé par Q7 et les cas qui précèdent).
    for (const m of ['connectors.list', 'connectors.inspect', 'connectors.create', 'connectors.catalog']) expect(connectorMethods).toContain(m);
    expect(hook('connectors.analyse', { id: c.id })).toEqual({ projectId: alpha, objectId: c.id });

    for (const method of connectorMethods) {
      const param = ruleParam(method);
      if (param === null) {
        // Règle sur `projectId` ou sur l'espace : le crochet ne lit rien, quel que soit l'identifiant ajouté.
        expect({ method, target: hook(method, injected) }).toEqual({ method, target: undefined });
        expect({ method, target: hook(method, { ...injected, id: sync!.id }) }).toEqual({ method, target: undefined });
        // Par le contrôle d'accès : un projet inconnu reste une cible non résolue (refus prudent), jamais Alpha. Pour
        // `connectors.catalog` (règle sur l'espace), resolveTarget ne consulte jamais moduleTarget : seul l'appel direct
        // du crochet ci-dessus couvre cette méthode.
        const lookup: TargetLookup = {
          item: () => null,
          isProject: (id) => !!session.db.get('SELECT 1 FROM projects WHERE id = ?', id),
          projectOfEntity: () => null,
          moduleTarget: (m, params) => resolveConnectorsAccessTarget({ method: m, params }, session),
        };
        const target = resolveCallTarget(ACCESS_RULES.get(method)!.target, method, injected, lookup);
        expect({ method, projectId: target.projectId, objectId: target.objectId }).toEqual({ method, projectId: null, objectId: undefined });
      } else {
        // Règle sur l'identifiant : le crochet lit celui-là seul, et rend le projet de la connexion.
        const value = method === SYNC_BY_ID ? sync!.id : c.id;
        expect({ method, target: hook(method, { [param]: value }) }).toEqual({ method, target: { projectId: alpha, objectId: c.id } });
        const other = param === 'id' ? 'connectionId' : 'id';
        expect({ method, target: hook(method, { [other]: c.id, projectId: alpha }) }).toEqual({ method, target: undefined });
      }
    }
    // Les listes du crochet et les règles du catalogue concordent (une méthode ajoutée à l'un sans l'autre est signalée).
    const fromRules = connectorMethods.filter((m) => ruleParam(m) !== null).sort();
    expect([...CONNECTION_BY_ID, CONNECTION_BY_CONNECTION_ID, SYNC_BY_ID].sort()).toEqual(fromRules);
    expect(ruleParam(CONNECTION_BY_CONNECTION_ID)).toBe('connectionId');
    for (const m of [...CONNECTION_BY_ID, SYNC_BY_ID]) expect({ m, p: ruleParam(m) }).toEqual({ m, p: 'id' });
  }, 60_000);
});
