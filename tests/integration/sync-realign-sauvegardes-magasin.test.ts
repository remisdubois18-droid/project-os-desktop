/**
 * Chantier `realign-magasin-sauvegardes` — réalignement de la copie d'un poste sur la portée de son compte (R-48),
 * chaîne réelle : deux applications backend réelles, un point réel (`PointAuthority` + serveur HTTP en boucle locale),
 * modules réels (pièces jointes de réunion, magasin `files/.contents`, sauvegardes automatiques `files/backup/auto/`).
 *
 * Deux constats prouvés par sonde à la tête `c502f493` (relectures des fiches v3) :
 * 1. **Perte de données** (R-14 « aucune purge automatique », D-18 ; limite Q-16 « les sauvegardes et exports déjà faits
 *    gardent les données ») : `files/backup/auto/` (sauvegardes automatiques du poste, exclues de toute archive, donc
 *    jamais servies par le point) disparaissait à chaque réalignement — réalignement légitime (perte d'une attribution)
 *    comme réalignement d'un poste à copie (constat CS-1 a, corrigé ailleurs : l'essai ne présume pas qu'il ait lieu).
 * 2. **Sécurité** (tranche T1b de la fiche `sync-documents`) : le report du magasin reprenait tout contenu désigné par une
 *    ligne `managedFiles` de la copie d'origine, sans filtre de projet : après la perte de Beta, le contenu d'une pièce
 *    jointe de réunion de Beta restait sur le poste.
 *
 * Essais de la tranche T1b couverts ici : (1) pièce jointe vivante de Beta : contenu retiré après la perte et le
 * réalignement, et à la synchronisation suivante ; (2) même contenu joint à Alpha et à Beta : gardé ; (3) pièce jointe
 * ajoutée hors ligne sur Alpha, en attente : reportée puis envoyée ; (4) sur Beta, en attente : non reportée, comptée au
 * bilan, jamais envoyée ; (5) poste resté hors ligne : contenus présents jusqu'à sa reconnexion (Q-5) ; audit « rien hors
 * portée » sur tout `files/` du poste. Le module témoin (6) : `tests/unit/realign-magasin-sauvegardes.test.ts`.
 *
 * Tour 2 (relecture du tour 1) : projet créé après la jonction, arrivé par tirage puis perdu (rôle « espace » restreint) —
 * il n'est pas dans `served_scope` et passait pour un projet local jamais servi : sa pièce en attente était reportée, puis
 * restait au magasin sans ligne ni compte ; point qui servirait des sauvegardes automatiques (point ancien ou altéré) :
 * retirées de l'état reçu, celles du poste gardées ; pertes restantes dites au bilan (« jamais perdu sans le dire ») —
 * document importé sur ce poste en équipe (écriture « chemin local », jamais transmise), extension installée sur ce poste.
 * Écrits et exécutés d'abord sur le code non corrigé (rouges), puis verts après correction.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { AUTO_BACKUP_DIR } from '../../src/core/backup/format';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { buildExtension } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const VIVE_BETA = 'PIECE VIVANTE BETA';
const ATTENTE_BETA = 'PIECE EN ATTENTE BETA';
const ATTENTE_ALPHA = 'PIECE EN ATTENTE ALPHA';
const COMMUNE = 'PIECE COMMUNE ALPHA ET BETA';
const VIVE_DELTA = 'PIECE VIVANTE DELTA';
const ATTENTE_DELTA = 'PIECE EN ATTENTE DELTA';
const MARQUES_BETA = [VIVE_BETA, ATTENTE_BETA];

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
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
  });
}

/* ------------------------------------------------------------------ sauvegardes automatiques témoins */

const ARCHIVE_TEMOIN = 'avant-migration-2026-10-01T08-00-00-000Z.posbackup';
const TEMP_TEMOIN = '.posbackup-en-cours-temoin';
const DATE_TEMOIN = new Date('2026-10-01T08:00:00.000Z');

/**
 * Sauvegarde automatique témoin du poste (`files/backup/auto/`, emplacement de `backup.beforeMigrate`) et dossier
 * temporaire d'une sauvegarde interrompue (préfixe de `createArchive`, marqueur d'opération) ; date de l'archive dans le
 * passé, pour vérifier qu'elle est gardée.
 */
function plantAutoBackups(directory: string): void {
  const auto = join(directory, ...AUTO_BACKUP_DIR.split('/'));
  mkdirSync(join(auto, TEMP_TEMOIN), { recursive: true });
  writeFileSync(join(auto, ARCHIVE_TEMOIN), 'archive automatique du poste');
  writeFileSync(join(auto, TEMP_TEMOIN, '.operation-project-os.json'), JSON.stringify({ pid: 1, host: 'autre-poste', startedAt: new Date().toISOString(), kind: 'sauvegarde' }));
  writeFileSync(join(auto, TEMP_TEMOIN, 'workspace.sqlite'), 'instantané interrompu');
  utimesSync(join(auto, ARCHIVE_TEMOIN), DATE_TEMOIN, DATE_TEMOIN);
}

/** État des sauvegardes témoins : contenu et date de l'archive, présence du dossier temporaire (`null` : absents). */
function autoBackups(directory: string): { archive: string | null; mtime: string | null; temp: boolean } {
  const auto = join(directory, ...AUTO_BACKUP_DIR.split('/'));
  const archive = join(auto, ARCHIVE_TEMOIN);
  return {
    archive: existsSync(archive) ? readFileSync(archive, 'utf8') : null,
    mtime: existsSync(archive) ? statSync(archive).mtime.toISOString() : null,
    temp: existsSync(join(auto, TEMP_TEMOIN, 'workspace.sqlite')),
  };
}

const TEMOINS_INTACTS = { archive: 'archive automatique du poste', mtime: DATE_TEMOIN.toISOString(), temp: true };

/* ------------------------------------------------------------------ audit « rien hors portée » */

/** Fichiers sous `files/` d'un dossier d'espace, chemins relatifs à l'espace, séparateurs `/`. */
function filesOf(directory: string): string[] {
  const out: string[] = [];
  const walk = (abs: string) => {
    if (!existsSync(abs)) return;
    for (const name of readdirSync(abs)) {
      const p = join(abs, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(directory, p).split(sep).join('/'));
    }
  };
  walk(join(directory, 'files'));
  return out.sort();
}

/**
 * Audit « rien hors portée » sur tout `files/` du poste (base lue telle quelle) : un contenu du magasin doit être désigné
 * par une pièce jointe présente d'un projet lu (`readable`) ou par la référence d'une écriture de ce poste encore à
 * envoyer sur un projet lu ; un fichier de réunion doit appartenir à une réunion présente d'un projet lu ; aucun fichier ne
 * porte une marque confidentielle d'un projet non lu. Exceptions, écrites : `files/backup/auto/`, sauvegardes
 * automatiques **du poste** (jamais servies), gardées par R-14 et la limite Q-16 (« les sauvegardes déjà faites gardent
 * les données ») — leur contenu n'est pas lu ici ; `files/recovery/<entrée>/` (tranche T1c, D-SD-9 A), le **travail de ce
 * poste** jamais accepté par le point, gardé pour la personne : chaque fichier doit y appartenir à une entrée présente du
 * dossier, et aucun n'y porte une donnée du point d'un projet non lu (marque `VIVE_BETA`) ; la marque du travail en
 * attente de ce poste (`ATTENTE_BETA`) y est permise.
 */
function auditFiles(directory: string, db: { get<T>(sql: string, ...p: unknown[]): T | undefined; all<T>(sql: string, ...p: unknown[]): T[] }, readable: ReadonlySet<string>): string[] {
  const violations: string[] = [];
  const pendingRefs = new Set<string>();
  for (const op of db.all<{ params: string | null }>(`SELECT params FROM sync_ops WHERE state = 'pending'`)) {
    const p = op.params === null ? null : (JSON.parse(op.params) as { projectId?: unknown; fileRef?: { sha256?: unknown } });
    if (p && typeof p.projectId === 'string' && readable.has(p.projectId) && typeof p.fileRef?.sha256 === 'string') pendingRefs.add(p.fileRef.sha256);
  }
  for (const rel of filesOf(directory)) {
    if (rel === AUTO_BACKUP_DIR || rel.startsWith(`${AUTO_BACKUP_DIR}/`)) continue;
    const seg = rel.split('/');
    const top = seg[1];
    const id = seg[2] ?? '';
    let ok = false;
    if (top === 'recovery') {
      ok = !!db.get('SELECT 1 AS x FROM sync_recovery_items WHERE id = ? AND erased_at IS NULL', id);
      if (!ok) violations.push(rel);
      const own = readFileSync(join(directory, rel)).toString('latin1');
      if (own.includes(VIVE_BETA)) violations.push(`${rel} (contient « ${VIVE_BETA} »)`);
      continue;
    }
    if (top === '.contents') {
      const lines = db.all<{ project_id: string }>('SELECT project_id FROM meeting_attachments WHERE sha256 = ?', id);
      ok = lines.some((l) => readable.has(l.project_id)) || pendingRefs.has(id);
    } else if (top === 'meetings') {
      const r = db.get<{ project_id: string }>('SELECT project_id FROM meeting_details WHERE meeting_id = ?', id);
      ok = !!r && readable.has(r.project_id);
    }
    if (!ok) violations.push(rel);
    const text = readFileSync(join(directory, rel)).toString('latin1');
    for (const marker of MARQUES_BETA) if (text.includes(marker)) violations.push(`${rel} (contient « ${marker} »)`);
  }
  return violations;
}

/* ------------------------------------------------------------------ chaîne réelle */

/** Source d'une pièce jointe (fichier du poste) au contenu donné. */
function source(root: string, name: string, text: string): string {
  const p = join(root, name);
  writeFileSync(p, text);
  return p;
}

/**
 * Poste A (Camille) : projets Alpha et Beta, une réunion par projet ; pièces jointes : une vivante de Beta, une
 * d'Alpha, un même contenu joint aux deux réunions. Bob a l'écriture sur Alpha et sur Beta (attribution de Beta
 * retirable) — ou, `espace`, sur tout l'espace (attribution retirable) ; point ouvert sur l'archive de A ; A inscrite ;
 * poste B de Bob joint sous son jeton. `docs` : Alpha suit une méthode documentaire (import de documents).
 */
async function chain(opts: { espace?: boolean; docs?: boolean } = {}) {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  const wsA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
  if (opts.docs) await a.call('methods.importDefinition', { definition: documentsSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: opts.docs ? 'exemple.simple_documents' : 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const meetingAlpha = (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité Alpha', date: '2026-10-02' })).meeting.id;
  const meetingBeta = (await a.call('meetings.schedule', { projectId: beta, title: 'Comité Beta', date: '2026-10-02' })).meeting.id;
  const liveBeta = await a.call('meetings.addAttachment', { meetingId: meetingBeta, sourcePath: source(root, 'vive-beta.txt', VIVE_BETA) });
  const liveAlpha = await a.call('meetings.addAttachment', { meetingId: meetingAlpha, sourcePath: source(root, 'vive-alpha.txt', 'PIECE VIVANTE ALPHA') });
  const communeAlpha = await a.call('meetings.addAttachment', { meetingId: meetingAlpha, sourcePath: source(root, 'commune-a.txt', COMMUNE) });
  const communeBeta = await a.call('meetings.addAttachment', { meetingId: meetingBeta, sourcePath: source(root, 'commune-b.txt', COMMUNE) });
  expect(communeAlpha.sha256).toBe(communeBeta.sha256);

  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const ecriture = await a.call('access.createRole', {
    name: 'Écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  const assignEspace = opts.espace ? await a.call('access.assign', { accountId: bob.id, roleId: ecriture.id, scope: { kind: 'workspace' } }) : null;
  if (!opts.espace) await a.call('access.assign', { accountId: bob.id, roleId: ecriture.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = opts.espace ? null : await a.call('access.assign', { accountId: bob.id, roleId: ecriture.id, scope: { kind: 'project', projectId: beta } });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Bob');
  const wsB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token, directory: wsB });
  await b.call('access.selectAccount', { accountId: bob.id });
  return { root, a, wsA, b, wsB, alpha, beta, meetingAlpha, meetingBeta, liveBeta, liveAlpha, communeAlpha, assignBeta, assignEspace, ecriture, bob };
}

/** Dernière trace `sync.realigned` du poste (données du bilan). */
const lastRealigned = (db: { get<T>(sql: string, ...p: unknown[]): T | undefined }): Record<string, unknown> =>
  JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1`)!.data) as Record<string, unknown>;

/** Textes des contenus du magasin d'un espace (fichiers empreinte seulement). */
function storeTexts(directory: string): string[] {
  const dir = join(directory, 'files', '.contents');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => /^[0-9a-f]{64}$/.test(n))
    .map((n) => readFileSync(join(dir, n), 'utf8'));
}

const inStore = (directory: string, sha: string) => existsSync(join(directory, 'files', '.contents', sha));

describe('réalignement : sauvegardes automatiques du poste et magasin des contenus (T1b)', () => {
  it('perte de Beta : contenus de Beta retirés et comptés, contenu commun et pièce en attente d’Alpha gardés, sauvegardes du poste gardées', async () => {
    const s = await chain();
    const dbB = () => s.b.requireSession().db;
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    // Poste B à jour : la pièce vivante de Beta et son contenu y sont.
    expect(dbB().get('SELECT 1 AS x FROM meeting_attachments WHERE id = ?', s.liveBeta.id)).toBeTruthy();
    expect(inStore(s.wsB, s.liveBeta.sha256)).toBe(true);
    plantAutoBackups(s.wsB);

    // L'attribution de Bob sur Beta est retirée au point ; B ne s'est pas encore synchronisé.
    await s.a.call('access.unassign', { id: s.assignBeta!.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });

    // Travail de B pas encore accepté par le point : une pièce jointe sur Beta, puis une sur Alpha.
    const pendingBeta = await s.b.call('meetings.addAttachment', { meetingId: s.meetingBeta, sourcePath: source(s.root, 'attente-beta.txt', ATTENTE_BETA) });
    const pendingAlpha = await s.b.call('meetings.addAttachment', { meetingId: s.meetingAlpha, sourcePath: source(s.root, 'attente-alpha.txt', ATTENTE_ALPHA) });
    // (5) Q-5 : tant que le poste ne s'est pas reconnecté, il garde ses copies et son travail.
    for (const sha of [s.liveBeta.sha256, pendingBeta.sha256, pendingAlpha.sha256, s.communeAlpha.sha256]) expect(inStore(s.wsB, sha)).toBe(true);
    expect(autoBackups(s.wsB)).toEqual(TEMOINS_INTACTS);
    const manifest = readFileSync(join(s.wsB, 'project-os-workspace.json'), 'utf8');

    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res).toMatchObject({ ok: true, realigned: true });
    expect(dbB().all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
    // Audit des emplacements hors base : le manifeste de la copie servie est celui du même espace.
    expect(readFileSync(join(s.wsB, 'project-os-workspace.json'), 'utf8')).toBe(manifest);

    // Relevés souples : chaque constat est relevé, même quand un autre échoue (rouge consigné avant correction).
    // Constat 1 (R-14, Q-16) : sauvegardes automatiques du poste gardées, contenu et date ; temporaire gardé aussi.
    expect.soft(autoBackups(s.wsB), 'sauvegardes du poste').toEqual(TEMOINS_INTACTS);
    // Constat 2 (T1b) : (1) contenu de la pièce vivante de Beta retiré ; (4) contenu de la pièce en attente sur Beta non
    // reporté au magasin (T1c : gardé au dossier de récupération, ci-dessous) ; (2) contenu joint aussi à Alpha gardé ;
    // (3) contenu de la pièce en attente sur Alpha reporté.
    expect.soft(dbB().get('SELECT 1 AS x FROM meeting_attachments WHERE id = ?', s.liveBeta.id), 'ligne vivante de Beta').toBeUndefined();
    expect.soft(inStore(s.wsB, s.liveBeta.sha256), 'contenu vivant de Beta').toBe(false);
    expect.soft(inStore(s.wsB, pendingBeta.sha256), 'contenu en attente sur Beta').toBe(false);
    expect.soft(inStore(s.wsB, s.communeAlpha.sha256), 'contenu commun').toBe(true);
    expect.soft(inStore(s.wsB, pendingAlpha.sha256), 'contenu en attente sur Alpha').toBe(true);
    // Bilan : le contenu vivant de Beta compté retiré ; celui du travail de ce poste non accepté par le point gardé au
    // dossier de récupération (T1c, D-SD-9 A : plus compté retiré) ; le contenu en attente d'Alpha reporté depuis la copie
    // d'origine (absent de l'état servi : son écriture n'y est pas).
    const trace = JSON.parse(dbB().get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1`)!.data) as Record<string, unknown>;
    expect.soft(trace, 'trace sync.realigned').toMatchObject({ contentsCarried: 1, contentsDropped: 1, recoveredByKind: { contents: 1 }, autoBackupsCarried: 2 });
    expect.soft(res.message, 'bilan').toContain('1 contenu(s) du magasin');
    expect.soft(res.message, 'bilan').toContain('gardé(s) dans le dossier de récupération');
    expect.soft(dbB().all(`SELECT item_key FROM sync_recovery_items WHERE kind = 'contents'`), 'dossier de récupération').toEqual([{ item_key: pendingBeta.sha256 }]);
    expect.soft(auditFiles(s.wsB, dbB(), new Set([s.alpha])), 'audit rien hors portée').toEqual([]);

    // Synchronisation suivante : la pièce en attente d'Alpha part ; celle de Beta n'est jamais envoyée (gardée au journal
    // « hors de votre portée » par la garde d'envoi) ; rien de Beta ne revient ; sauvegardes toujours là.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const opOf = (sha: string) =>
      dbB()
        .all<{ state: string; reason: string | null; params: string }>(`SELECT state, reason, params FROM sync_ops WHERE method = 'meetings.addAttachment'`)
        .find((o) => (JSON.parse(o.params) as { fileRef?: { sha256?: string } }).fileRef?.sha256 === sha);
    expect(opOf(pendingAlpha.sha256)).toMatchObject({ state: 'applied' });
    expect(opOf(pendingBeta.sha256)).toMatchObject({ state: 'local', reason: 'out-of-scope' });
    expect(inStore(s.wsB, s.liveBeta.sha256)).toBe(false);
    expect(inStore(s.wsB, pendingBeta.sha256)).toBe(false);
    expect(auditFiles(s.wsB, dbB(), new Set([s.alpha]))).toEqual([]);
    expect(autoBackups(s.wsB)).toEqual(TEMOINS_INTACTS);

    // A reçoit la pièce d'Alpha faite hors ligne sur B, contenu compris.
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const got = s.a.requireSession().db.get<{ sha256: string; relative_path: string }>('SELECT sha256, relative_path FROM meeting_attachments WHERE sha256 = ?', pendingAlpha.sha256);
    expect(got).toBeTruthy();
    expect(readFileSync(join(s.wsA, ...got!.relative_path.split('/')), 'utf8')).toBe(ATTENTE_ALPHA);
  });

  it('projet créé après la jonction, arrivé par tirage puis perdu (rôle « espace » restreint) : ses contenus ne sont pas reportés et sont comptés', async () => {
    // Défaut majeur du tour 1 : Delta n'est pas dans `served_scope` (écrite à la jonction) et aucune écriture de ce poste ne
    // l'a créé — il était tenu pour un projet local jamais servi, et la pièce en attente de B sur Delta était reportée,
    // puis restait au magasin sans ligne qui la désigne ni compte au bilan.
    const s = await chain({ espace: true });
    const dbB = () => s.b.requireSession().db;
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const delta = (await s.a.call('projects.create', { name: 'Delta', methodKey: 'builtin.simple' })).id;
    const meetingDelta = (await s.a.call('meetings.schedule', { projectId: delta, title: 'Comité Delta', date: '2026-10-03' })).meeting.id;
    const liveDelta = await s.a.call('meetings.addAttachment', { meetingId: meetingDelta, sourcePath: source(s.root, 'vive-delta.txt', VIVE_DELTA) });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    // B a tiré Delta et sa pièce, sans réalignement : `served_scope` ne le nomme pas.
    expect(dbB().get('SELECT 1 AS x FROM projects WHERE id = ?', delta)).toBeTruthy();
    expect(inStore(s.wsB, liveDelta.sha256)).toBe(true);
    expect((JSON.parse(dbB().get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`)!.value) as { projects: string[] }).projects).not.toContain(delta);
    plantAutoBackups(s.wsB);

    // Rôle de Bob restreint à Alpha : Beta et Delta perdus. B, hors ligne, joint une pièce à Delta, à Beta et à Alpha.
    await s.a.call('access.unassign', { id: s.assignEspace!.id });
    await s.a.call('access.assign', { accountId: s.bob.id, roleId: s.ecriture.id, scope: { kind: 'project', projectId: s.alpha } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const pendingDelta = await s.b.call('meetings.addAttachment', { meetingId: meetingDelta, sourcePath: source(s.root, 'attente-delta.txt', ATTENTE_DELTA) });
    const pendingBeta = await s.b.call('meetings.addAttachment', { meetingId: s.meetingBeta, sourcePath: source(s.root, 'attente-beta.txt', ATTENTE_BETA) });
    const pendingAlpha = await s.b.call('meetings.addAttachment', { meetingId: s.meetingAlpha, sourcePath: source(s.root, 'attente-alpha.txt', ATTENTE_ALPHA) });

    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res).toMatchObject({ ok: true, realigned: true });
    expect(dbB().all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([s.alpha]);
    expect.soft(inStore(s.wsB, liveDelta.sha256), 'contenu vivant de Delta').toBe(false);
    expect.soft(inStore(s.wsB, pendingDelta.sha256), 'contenu en attente sur Delta').toBe(false);
    expect.soft(inStore(s.wsB, pendingBeta.sha256), 'contenu en attente sur Beta').toBe(false);
    expect.soft(inStore(s.wsB, s.liveBeta.sha256), 'contenu vivant de Beta').toBe(false);
    expect.soft(inStore(s.wsB, pendingAlpha.sha256), 'contenu en attente sur Alpha').toBe(true);
    // Bilan : vivants de Beta et de Delta comptés retirés ; en attente sur Beta et sur Delta (écritures non acceptées) gardés
    // au dossier de récupération (T1c, D-SD-9 A).
    expect.soft(lastRealigned(dbB()), 'trace sync.realigned').toMatchObject({ contentsCarried: 1, contentsDropped: 2, recoveredByKind: { contents: 2 }, autoBackupsCarried: 2 });
    expect.soft(res.message, 'bilan').toContain('2 contenu(s) du magasin');
    expect.soft(auditFiles(s.wsB, dbB(), new Set([s.alpha])), 'audit rien hors portée').toEqual([]);
    expect.soft(storeTexts(s.wsB).filter((t) => [VIVE_DELTA, ATTENTE_DELTA].includes(t)), 'magasin sans contenu de Delta').toEqual([]);

    // Synchronisation suivante : la pièce d'Alpha part, celles de Delta et de Beta restent au journal « hors de votre
    // portée », jamais envoyées ; aucun contenu de Delta ni de Beta au magasin, ni désigné ni orphelin.
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const opOf = (sha: string) =>
      dbB()
        .all<{ state: string; reason: string | null; params: string }>(`SELECT state, reason, params FROM sync_ops WHERE method = 'meetings.addAttachment'`)
        .find((o) => (JSON.parse(o.params) as { fileRef?: { sha256?: string } }).fileRef?.sha256 === sha);
    expect(opOf(pendingAlpha.sha256)).toMatchObject({ state: 'applied' });
    expect(opOf(pendingDelta.sha256)).toMatchObject({ state: 'local', reason: 'out-of-scope' });
    expect(opOf(pendingBeta.sha256)).toMatchObject({ state: 'local', reason: 'out-of-scope' });
    expect(storeTexts(s.wsB).filter((t) => [VIVE_DELTA, ATTENTE_DELTA, ...MARQUES_BETA].includes(t))).toEqual([]);
    expect(auditFiles(s.wsB, dbB(), new Set([s.alpha]))).toEqual([]);
    expect(autoBackups(s.wsB)).toEqual(TEMOINS_INTACTS);
  });

  it('point qui servirait des sauvegardes automatiques (point ancien ou altéré) : retirées de l’état reçu, celles du poste gardées', async () => {
    // Mutation M6 du tour 1 : sans ce retrait, le report de celles du poste (liens durs, copie à défaut) les mêlerait à
    // celles d'un autre poste, montrées ici comme les siennes. Aucune archive n'en porte : l'état servi est modifié à sa
    // restauration (appel `backup.restore` du réalignement, vers le dossier de préparation).
    const s = await chain();
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    plantAutoBackups(s.wsB);
    await s.a.call('access.unassign', { id: s.assignBeta!.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const call = s.b.call.bind(s.b) as (method: string, params?: unknown) => Promise<unknown>;
    let planted = 0;
    (s.b as unknown as { call: typeof call }).call = async (method, params) => {
      const out = await call(method, params);
      const dir = (params as { directory?: unknown } | undefined)?.directory;
      if (method === 'backup.restore' && typeof dir === 'string' && dir.endsWith('.preparation-pos')) {
        const auto = join(dir, ...AUTO_BACKUP_DIR.split('/'));
        mkdirSync(join(auto, '.posbackup-en-cours-etranger'), { recursive: true });
        writeFileSync(join(auto, 'etranger-2026-09-01T08-00-00-000Z.posbackup'), 'ARCHIVE D’UN AUTRE POSTE');
        writeFileSync(join(auto, '.posbackup-en-cours-etranger', 'workspace.sqlite'), 'ARCHIVE D’UN AUTRE POSTE');
        planted += 1;
      }
      return out;
    };
    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res).toMatchObject({ ok: true, realigned: true });
    expect(planted).toBe(1);
    const auto = join(s.wsB, ...AUTO_BACKUP_DIR.split('/'));
    expect(readdirSync(auto).sort()).toEqual([ARCHIVE_TEMOIN, TEMP_TEMOIN].sort());
    expect(autoBackups(s.wsB)).toEqual(TEMOINS_INTACTS);
    expect(lastRealigned(s.b.requireSession().db)).toMatchObject({ autoBackupsCarried: 2, servedFilesDropped: 1 });
  });

  it('document importé sur ce poste en équipe (jamais transmis) puis réalignement : sa perte est dite au bilan, l’écriture reste au journal', async () => {
    // Perte antérieure au correctif, hors de ce chantier (fiche `sync-documents`, T3) : l'import est une écriture « chemin
    // local », jamais transmise ni réappliquée ; la copie servie ne l'a pas. Elle n'est plus silencieuse.
    const s = await chain({ docs: true });
    const dbB = () => s.b.requireSession().db;
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const doc = await s.b.call('documents.importFile', { projectId: s.alpha, typeKey: 'document', sourcePath: source(s.root, 'doc-b.txt', 'DOCUMENT FAIT SUR B'), title: 'Document de B' });
    const op = dbB().get<{ state: string; reason: string | null; created_ids: string }>(`SELECT state, reason, created_ids FROM sync_ops WHERE method = 'documents.importFile'`);
    expect(op).toMatchObject({ state: 'local', reason: 'local-path' });
    expect(JSON.parse(op!.created_ids)).toContain(doc.item.id);
    await s.a.call('access.unassign', { id: s.assignBeta!.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res).toMatchObject({ ok: true, realigned: true });
    // Constat de la relecture (S2), inchangé : le document n'est plus dans la copie (choix hors de ce chantier, T3).
    expect(dbB().get('SELECT 1 AS x FROM items WHERE id = ?', doc.item.id)).toBeUndefined();
    // Dit au bilan et à la trace ; la ligne du journal reste.
    expect.soft(lastRealigned(dbB()), 'trace sync.realigned').toMatchObject({ localWritesLost: 1 });
    expect.soft(res.message, 'bilan').toContain('1 écriture(s) de ce poste jamais acceptée(s) par le point');
    expect(dbB().get(`SELECT state, reason FROM sync_ops WHERE method = 'documents.importFile'`)).toEqual({ state: 'local', reason: 'local-path' });
  });

  it('extension installée sur ce poste en équipe puis réalignement : la perte de son fichier est dite au bilan', async () => {
    // Perte antérieure au correctif, hors de ce chantier (module des extensions) : registre ni répliqué ni propre au
    // poste, `extensions.*` non captées ; le fichier gardé sous `files/extensions/` n'est servi par aucun point.
    const s = await chain();
    const admin = await s.a.call('access.createRole', {
      name: 'Administration',
      permissions: [
        { grant: { kind: 'nature', nature: 'admin' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    const assignAdmin = await s.a.call('access.assign', { accountId: s.bob.id, roleId: admin.id, scope: { kind: 'workspace' } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const pkg = buildExtension(join(s.root, 'extension.posext'), { version: '1.0.0' });
    const inspected = await s.b.call('extensions.inspect', { path: pkg });
    await s.b.call('extensions.install', { path: pkg, checksum: inspected.checksum });
    expect(existsSync(join(s.wsB, 'files', 'extensions'))).toBe(true);
    await s.a.call('access.unassign', { id: assignAdmin.id });
    await s.a.call('access.unassign', { id: s.assignBeta!.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res).toMatchObject({ ok: true, realigned: true });
    // Constat de la relecture (S4), inchangé : l'extension n'est plus dans la copie (choix du module des extensions).
    expect(existsSync(join(s.wsB, 'files', 'extensions'))).toBe(false);
    expect.soft(lastRealigned(s.b.requireSession().db), 'trace sync.realigned').toMatchObject({ unservedFilesLost: 1 });
    expect.soft(res.message, 'bilan').toContain('1 fichier(s) de ce poste');
  });

  it('poste à copie (lecteur d’un seul type) : sauvegardes automatiques gardées à chaque synchronisation, réalignée ou non', async () => {
    env = testEnv();
    const root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action lisible' });
    await a.call('items.create', { projectId: alpha, typeKey: 'decision', title: 'Décision non lisible' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const tia = await a.call('access.createAccount', { name: 'Tia' });
    const typeRead = await a.call('access.createRole', { name: 'Lire les actions', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }] });
    await a.call('access.assign', { accountId: tia.id, roleId: typeRead.id, scope: { kind: 'workspace' } });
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
    const b = app('Tia');
    const wsB = join(root, 'espaces', 'B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: tia.id, bootstrapToken: BOOT })).token, directory: wsB });
    await b.call('access.selectAccount', { accountId: tia.id });
    plantAutoBackups(wsB);
    // Constat CS-1 (a) à la tête : la première synchronisation réaligne ce poste (corrigé ailleurs). Que le cycle réaligne
    // ou non, les sauvegardes du poste restent.
    for (let cycle = 1; cycle <= 2; cycle++) {
      const r = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
      expect(r.ok, `cycle ${cycle}`).toBe(true);
      expect(autoBackups(wsB), `cycle ${cycle} (réaligné : ${String(r.realigned ?? false)})`).toEqual(TEMOINS_INTACTS);
    }
  });
});
