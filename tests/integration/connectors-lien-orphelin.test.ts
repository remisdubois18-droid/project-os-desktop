/**
 * Tranche CF-E1a (fiche `connecteurs-familles` v11, §2.11 et §3.2) — rapprochement sûr d'un fichier d'échange relié
 * depuis deux postes d'une équipe, avec un point réel (serveur de synchronisation local) :
 * - H1 et Y4, Z et Z5, C : après un réalignement, une ligne au lien orphelin n'est rapprochée d'aucun autre objet ni
 *   recréée ; rien n'est écrit pour sa clé ; sortie écrite (retirer la ligne) ;
 * - P6, Q7 : une ligne écrite par l'autre poste dont la référence désigne ici un autre objet ne le réécrit pas, ni par
 *   défaut, ni par politique ; jamais « Première synchronisation » ;
 * - M6 : « Relier la ligne à cet objet » relie la ligne, qui est ensuite reliée par son lien ;
 * - U7, U7b : référence inconnue ici, de la forme des références Project OS : « à revoir » ; une création que bloque cette
 *   ligne n'est pas présentée comme appliquée (la politique compte les lignes signalées ou en erreur) ;
 * - PP6 : témoin de la première synchronisation (règle de l'import, à la confirmation).
 * Après chaque application, aucune clé du fichier n'est portée par deux lignes si elle ne l'était pas avant.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { ConnectorAnalysis, ConnectorSyncRow, SyncChoices } from '../../src/core/contracts/api/connectors';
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

/**
 * Équipe : Camille (poste A, administratrice), Bob (poste B) au rôle « Collaboration » (lecture et écriture) sur Alpha
 * et, si `beta`, sur Beta (retiré ensuite pour provoquer un réalignement de B) ; `connectors` : rôle « Connecteurs »
 * (groupe connectors) sur l'espace, pour que Bob garde l'accès à sa connexion après le réalignement (sondes « espace »).
 */
async function team(opts: { beta?: boolean; connectors?: boolean } = {}) {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  const beta = opts.beta ? (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: 'builtin.simple' })).id : null;
  const before = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Avant équipe', fields: {} });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const ws = { kind: 'workspace' } as const;
  const collab = await a.call('access.createRole', { name: 'Collaboration', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: ws }, { grant: { kind: 'nature', nature: 'write' }, scope: ws }] });
  await a.call('access.assign', { accountId: bob.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = beta ? await a.call('access.assign', { accountId: bob.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } }) : null;
  if (opts.connectors) {
    const conn = await a.call('access.createRole', { name: 'Connecteurs', permissions: [{ grant: { kind: 'group', group: 'connectors' }, scope: ws }] });
    await a.call('access.assign', { accountId: bob.id, roleId: conn.id, scope: ws });
  }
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
  const file = join(root, 'echange', 'suivi-partage.csv');
  const write = (rows: string[][]) => writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ...rows], ';'));
  write([[before.ref, 'Avant équipe']]);
  const titleOn = (w: BackendApp, id: string) => w.requireSession().db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', id);
  const actionsOn = (w: BackendApp, id: string) => w.requireSession().db.all<{ action: string }>('SELECT action FROM events WHERE entity_id = ? ORDER BY seq', id).map((e) => e.action);
  const idAtPoint = (title: string) => p.requireSession().db.get<{ id: string }>('SELECT id FROM items WHERE title = ?', title)?.id ?? '';
  const realign = async () => {
    await a.call('access.unassign', { id: assignBeta!.id });
    await a.call('sync.syncNow');
    const res = (await b.call('sync.syncNow')) as { realigned?: boolean };
    expect(res.realigned).toBe(true);
  };
  return { a, b, p, alpha, before, file, write, titleOn, actionsOn, idAtPoint, realign };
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
const repeated = (keys: string[]) => [...new Set(keys.filter((k, i) => keys.indexOf(k) !== i))];
const at = (an: { rows: ConnectorSyncRow[] }, line: number) => an.rows.find((r) => r.line === line)!;
/** Un tour : analyse, choix « create » sur chaque ligne qui le propose (comme une personne qui confirme), application. */
async function round(w: BackendApp, id: string, file: string, extra: SyncChoices['rows'] = {}, createAll = true): Promise<ConnectorAnalysis> {
  const pre = await w.call('connectors.analyse', { id });
  const choices = { rows: { ...(createAll ? Object.fromEntries(pre.rows.filter((r) => r.kind === 'new_in_file' && r.allowed.includes('create') && r.status !== 'signal').map((r) => [r.id, 'create' as const])) : {}), ...extra } };
  const before = repeated(keysOf(file));
  const an = await w.call('connectors.analyse', { id, choices });
  await w.call('connectors.apply', { id, fingerprint: an.fingerprint, choices });
  expect(repeated(keysOf(file)).filter((k) => !before.includes(k))).toEqual([]);
  return an;
}

describe('après un réalignement : lien orphelin', () => {
  it('H1 et Y4 : ligne au lien orphelin et objet reçu de même référence → ni rapproché ni ajouté ; ligne retirée → objet proposé à l’ajout', async () => {
    const t = await team({ beta: true, connectors: true });
    const c = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi', filePath: t.file, spreadsheet: SHEET });
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Créé par le connecteur sur B']]);
    await round(t.b, c.id, t.file, { 'line:3': 'create' });
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Créé sur A (X)', fields: {} });
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await t.realign();
    const x = t.idAtPoint('Créé sur A (X)');
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2']);
    for (let k = 0; k < 2; k++) {
      const an = await round(t.b, c.id, t.file);
      expect(at(an, 3)).toMatchObject({ kind: 'new_in_file', status: 'signal', itemId: null, allowed: ['keep'] });
      expect(an.rows.find((r) => r.itemId === x)).toMatchObject({ kind: 'new_in_project', status: 'signal', allowed: ['keep'] });
    }
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    expect(t.actionsOn(t.b, x)).toEqual(['created']);
    // Y4 : la personne retire la ligne du fichier ; l'objet reçu est proposé à l'ajout (règle ordinaire).
    t.write([[t.before.ref, 'Avant équipe']]);
    const y4 = await t.b.call('connectors.analyse', { id: c.id });
    expect(y4.rows.find((r) => r.itemId === x)).toMatchObject({ kind: 'new_in_project', status: 'create', decision: 'add', allowed: ['add', 'skip'] });
  }, 60_000);

  it('Z et Z5 : ligne orpheline A-2 et ligne de l’objet reçu dont la référence est devenue A-2 → aucune réécriture ; ligne orpheline retirée → réécrite en A-2, puis stable', async () => {
    const t = await team({ beta: true, connectors: true });
    const c = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi', filePath: t.file, spreadsheet: SHEET });
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Créé par le connecteur sur B']]);
    await round(t.b, c.id, t.file, { 'line:3': 'create' });
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Créé sur A (X)', fields: {} });
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    // B synchronise avant le réalignement : l'objet de Camille est ajouté au fichier sous A-3 (référence de B).
    await round(t.b, c.id, t.file);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    await t.realign();
    const x = t.idAtPoint('Créé sur A (X)');
    for (let k = 0; k < 3; k++) {
      const an = await round(t.b, c.id, t.file);
      expect(at(an, 3)).toMatchObject({ status: 'signal', itemId: null });
      expect(at(an, 4)).toMatchObject({ itemId: x, status: 'signal', allowed: ['keep'] });
      expect(at(an, 4).warnings.join(' ')).toContain('A-2 figure déjà à la ligne 3 du fichier : rien n’est écrit pour cette ligne');
    }
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
    // Z5 : la personne retire la ligne orpheline ; la ligne de l'objet reçu est réécrite en A-2, puis stable.
    t.write([[t.before.ref, 'Avant équipe'], ['A-3', 'Créé sur A (X)']]);
    await round(t.b, c.id, t.file);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2']);
    const z6 = await round(t.b, c.id, t.file);
    expect(at(z6, 3)).toMatchObject({ kind: 'linked', status: 'unchanged', itemId: x });
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
  }, 60_000);

  it('C : lignes orphelines et ligne nouvelle dont la référence prévue est portée par une orpheline → création annulée, motif qui nomme la ligne, aucun doublon', async () => {
    const t = await team({ beta: true, connectors: true });
    const c = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi', filePath: t.file, spreadsheet: SHEET });
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Bob 1'], ['', 'Bob 2']]);
    await round(t.b, c.id, t.file);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Créé sur A (X)', fields: {} });
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await t.realign();
    t.write([[t.before.ref, 'Avant équipe'], ['A-2', 'Bob 1'], ['A-3', 'Bob 2'], ['', 'Ligne ajoutée par Bob']]);
    for (let k = 0; k < 3; k++) {
      const an = await round(t.b, c.id, t.file);
      expect([3, 4].map((l) => at(an, l).status)).toEqual(['signal', 'signal']);
      expect(at(an, 5)).toMatchObject({ status: 'error', itemId: null });
      expect(at(an, 5).errors.join(' ')).toContain('La référence A-3 que recevrait l’objet créé figure déjà à la ligne 4 du fichier : rien n’est créé pour cette ligne. Retirez ou corrigez la ligne 4');
    }
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2', 'A-3']);
    const x = t.idAtPoint('Créé sur A (X)');
    expect(t.titleOn(t.b, x)).toEqual({ ref: 'A-2', title: 'Créé sur A (X)' });
  }, 60_000);
});

describe('sans réalignement : référence écrite par l’autre poste', () => {
  it('P6 : la référence A-2 écrite par A désigne sur B un autre objet → « à revoir », l’objet de Bob intact', async () => {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id, t.file);
    await round(t.b, cB.id, t.file);
    await t.b.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet ordinaire de Bob', fields: {} });
    await t.b.call('sync.syncNow');
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Ligne ajoutée par Camille sur A']]);
    await round(t.a, cA.id, t.file);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-2']);
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    const p3 = await round(t.b, cB.id, t.file);
    const bobs = t.idAtPoint('Objet ordinaire de Bob');
    expect(at(p3, 3)).toMatchObject({ kind: 'matched', status: 'signal', decision: 'keep', allowed: ['keep', 'link'], itemId: bobs });
    expect(at(p3, 3).warnings.some((w) => w.startsWith('Première synchronisation'))).toBe(false);
    expect(t.titleOn(t.b, bobs)!.title).toBe('Objet ordinaire de Bob');
    expect(t.actionsOn(t.b, bobs)).toEqual(['created']);
  }, 60_000);

  it('Q7 : même cas, appliqué par la politique sur A → rien n’est écrit ; la raison compte la ligne, que `run.analysis` porte en « signalée »', async () => {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id, t.file);
    await round(t.b, cB.id, t.file);
    const cur = await t.a.call('connectors.get', { id: cA.id });
    await t.a.call('connectors.setPolicy', { id: cA.id, rev: cur.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet ordinaire de Camille', fields: {} });
    await t.a.call('sync.syncNow');
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Ligne ajoutée par Bob sur B']]);
    await round(t.b, cB.id, t.file);
    // Camille n'a pas encore reçu l'objet de Bob : la ligne 3 (A-2 écrite par B) désigne sur A son propre objet.
    const fileBefore = readFileSync(t.file);
    const run = await t.a.call('connectors.run', { id: cA.id });
    const cam = t.idAtPoint('Objet ordinaire de Camille');
    expect(t.titleOn(t.a, cam)!.title).toBe('Objet ordinaire de Camille');
    const r3 = at(run.analysis, 3);
    expect(r3).toMatchObject({ status: 'signal', itemId: cam });
    expect(r3.warnings.some((w) => w.startsWith('Première synchronisation'))).toBe(false);
    expect(run.applied).toBe(false);
    expect(run.reasons).toEqual(['Rien n’est écrit : 1 ligne(s) signalée(s) ou en erreur attendent votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.']);
    expect(readFileSync(t.file).equals(fileBefore)).toBe(true);
    expect(t.actionsOn(t.a, cam)).toEqual(['created']);
  }, 60_000);

  it('M6 : « Relier la ligne à cet objet » relie la ligne ; ensuite elle est reliée par son lien, sans écriture', async () => {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id, t.file);
    await round(t.b, cB.id, t.file);
    const shared = await t.a.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet partagé', fields: {} });
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await round(t.a, cA.id, t.file);
    const m2 = await round(t.b, cB.id, t.file);
    const r3 = at(m2, 3);
    expect(r3).toMatchObject({ kind: 'matched', status: 'signal', allowed: ['keep', 'link'], itemId: shared.id });
    const m3 = await round(t.b, cB.id, t.file, { [r3.id]: 'link' });
    expect(at(m3, 3)).toMatchObject({ kind: 'matched', decision: 'link' });
    expect(at(m3, 3).warnings[0]).toMatch(/^La ligne 3 est reliée par votre choix à l’objet « Objet partagé » \(A-2\) \(créé par Camille\)/);
    const m4 = await round(t.b, cB.id, t.file);
    expect(at(m4, 3)).toMatchObject({ kind: 'linked', status: 'unchanged', itemId: shared.id });
    expect(t.titleOn(t.b, shared.id)!.title).toBe('Objet partagé');
  }, 60_000);
});

describe('référence inconnue ici, de la forme des références Project OS', () => {
  /** U7 : le connecteur de Bob écrit dans le fichier la référence d'un objet local à B (A-3), inconnue sur A. */
  async function u7() {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id, t.file);
    await round(t.b, cB.id, t.file);
    const cur = await t.a.call('connectors.get', { id: cA.id });
    await t.a.call('connectors.setPolicy', { id: cA.id, rev: cur.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    await t.b.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet ordinaire de Bob', fields: {} });
    await t.b.call('sync.syncNow');
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Ligne de Bob']]);
    await round(t.b, cB.id, t.file);
    expect(keysOf(t.file)).toEqual(['A-1', 'A-3', 'A-2']);
    const fileBefore = readFileSync(t.file);
    const run = await t.a.call('connectors.run', { id: cA.id });
    return { ...t, cA, cB, run, fileBefore };
  }

  it('U7 : la politique de A ne crée rien ; B ne réécrit rien ; après réception, la ligne de l’objet ordinaire est proposée au rapprochement', async () => {
    const t = await u7();
    expect(t.run.applied).toBe(false);
    expect(t.run.reasons).toEqual(['Rien n’est écrit : 2 ligne(s) signalée(s) ou en erreur attendent votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.']);
    expect([3, 4].map((l) => [at(t.run.analysis, l).kind, at(t.run.analysis, l).status, at(t.run.analysis, l).allowed.join('|')])).toEqual([
      ['new_in_file', 'signal', 'keep|create'],
      ['new_in_file', 'signal', 'keep|create'],
    ]);
    expect(readFileSync(t.file).equals(t.fileBefore)).toBe(true);
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    await round(t.b, t.cB.id, t.file);
    const ordinaire = t.idAtPoint('Objet ordinaire de Bob');
    expect(t.titleOn(t.b, ordinaire)).toEqual({ ref: 'A-2', title: 'Objet ordinaire de Bob' });
    expect(t.actionsOn(t.b, ordinaire)).toEqual(['created']);
    expect(t.a.requireSession().db.all("SELECT ref FROM items WHERE title = 'Objet ordinaire de Bob'").length).toBe(1);
    expect(t.a.requireSession().db.all("SELECT ref FROM items WHERE title = 'Ligne de Bob'").length).toBe(0);
    const run2 = await t.a.call('connectors.run', { id: t.cA.id });
    expect(run2.applied).toBe(false);
    expect([at(run2.analysis, 4).kind, at(run2.analysis, 4).status, at(run2.analysis, 4).allowed.join('|')]).toEqual(['matched', 'signal', 'keep|link']);
  }, 60_000);

  it('U7b : ligne nouvelle de Camille dont la création est annulée par la ligne de Bob (R5) → la politique n’annonce pas d’application ; la raison compte la ligne en erreur', async () => {
    const t = await u7();
    await t.a.call('sync.syncNow');
    // Précondition (fiche, v10) : la ligne 3 (A-3, objet local à B) est « à revoir » sur A.
    const pre = await t.a.call('connectors.analyse', { id: t.cA.id });
    expect([at(pre, 3).kind, at(pre, 3).status]).toEqual(['new_in_file', 'signal']);
    const cur = readFileSync(t.file, 'utf8').replace(/^﻿/, '');
    writeFileSync(t.file, '﻿' + cur + ';Ligne de Camille\r\n');
    const fileBefore = readFileSync(t.file);
    const itemsBefore = t.a.requireSession().db.all('SELECT id, ref, title, rev FROM items ORDER BY id');
    const run = await t.a.call('connectors.run', { id: t.cA.id });
    expect(run.applied).toBe(false);
    expect(run.sync).toBeNull();
    expect(run.reasons).toEqual(['Rien n’est écrit : 3 ligne(s) signalée(s) ou en erreur attendent votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.']);
    expect(run.reasons.join(' ')).not.toMatch(/ligne \d/);
    const l5 = at(run.analysis, 5);
    expect(l5).toMatchObject({ status: 'error', itemId: null });
    expect(l5.errors).toEqual([
      'La référence A-3 que recevrait l’objet créé figure déjà à la ligne 3 du fichier, qui attend votre choix : rien n’est créé pour cette ligne. Décidez d’abord de la ligne 3 (voir son message), ou retirez-la, ou corrigez sa référence, puis relancez l’analyse.',
    ]);
    expect(readFileSync(t.file).equals(fileBefore)).toBe(true);
    expect(t.a.requireSession().db.all('SELECT id, ref, title, rev FROM items ORDER BY id')).toEqual(itemsBefore);
  }, 60_000);

  it('PP6 (témoin) : première synchronisation de B sur un fichier déjà écrit par A → rapprochement montré (objet et auteur), à confirmer', async () => {
    const t = await team();
    const cA = await t.a.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi A', filePath: t.file, spreadsheet: SHEET });
    await round(t.a, cA.id, t.file);
    await t.b.call('items.create', { projectId: t.alpha, typeKey: 'action', title: 'Objet ordinaire de Bob', fields: {} });
    await t.b.call('sync.syncNow');
    t.write([[t.before.ref, 'Avant équipe'], ['', 'Ligne ajoutée par Camille sur A']]);
    await round(t.a, cA.id, t.file);
    await t.a.call('sync.syncNow');
    await t.b.call('sync.syncNow');
    const cB = await t.b.call('connectors.create', { projectId: t.alpha, kind: 'spreadsheet', label: 'Suivi B', filePath: t.file, spreadsheet: SHEET });
    const pre = await t.b.call('connectors.analyse', { id: cB.id });
    expect(pre.first).toBe(true);
    expect(at(pre, 3)).toMatchObject({ kind: 'matched', itemId: t.idAtPoint('Objet ordinaire de Bob') });
    expect(at(pre, 3).warnings[0]).toMatch(/^Première synchronisation : ligne rapprochée de A-2/);
  }, 60_000);
});
