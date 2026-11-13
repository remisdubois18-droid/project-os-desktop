/**
 * Tranche T1 de la fiche de conception `sync-documents` (sécurité, R-48 option b : « un poste ne reçoit que les
 * projets que lit son compte ») — fichiers des objets hors portée et dossiers de fichiers propres au poste.
 *
 * Constat reproduit (fiche §0, §1.3 Q2) : un compte qui ne lit que le projet Alpha recevait, dans son état initial
 * réduit, les **fichiers** des documents du projet Beta (`files/documents/<id>/`, copie de travail et
 * `versions/v1-…`) et le fichier source de ses imports (`files/imports/<lot>/`) : la réduction retirait les lignes,
 * pas les fichiers (seuls les fichiers désignés par une table `managedFiles` suivaient). Constat voisin (§2.15) : les
 * copies d'échange des connecteurs (`files/connectors/<connexion>/`, tables propres au poste) partaient de l'état
 * initial vers tous les postes.
 *
 * Second tour (relecture du chantier) : (1) une copie d'échange de Bob sur un projet **perdu** (connexion de tableur
 * sur Beta) était reportée au réalignement alors que la ligne de sa connexion ne l'était pas — le propriétaire d'une
 * entrée de `files/connectors/` n'était pas résolu (le `file_path` d'une connexion est un chemin externe) ;
 * (2) l'orphelin d'une pièce jointe de réunion retirée dont l'effacement a échoué (fichier verrouillé, cas plausible
 * sous Windows) restait servi hors portée sous `files/meetings/<réunion>/` : les réunions déclarent désormais leur
 * dossier de fichiers d'objets.
 *
 * Chaîne réelle (forme de `sync-fichiers-introuvables.test.ts`) : deux applications backend réelles, un point réel
 * (`PointAuthority` + serveur HTTP en boucle locale). Trois parcours :
 * - état initial réduit : rien de Beta dans l'état servi par le point ni sur le disque du poste de Bob (audit
 *   « rien hors portée » sur tout `files/`), aucune copie d'échange du poste A ;
 * - perte de portée : réalignement, dossiers de Beta retirés, ceux d'Alpha gardés, copies d'échange de Bob gardées ;
 * - gain de portée : réalignement, fichiers de Beta présents et lisibles.
 * Écrits et exécutés d'abord sur le code non corrigé (rouge consigné au rapport du chantier
 * `sync-fichiers-hors-portee`), puis verts après correction.
 */
import fs, { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import type { AddressInfo } from 'node:net';
import { join, relative, resolve, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SECRET_BETA = 'CONTENU CONFIDENTIEL BETA';
const IMPORT_BETA = 'IMPORT CONFIDENTIEL BETA';
const ECHANGE_A = 'ECHANGE DU POSTE A';
const ECHANGE_BETA_B = 'ECHANGE BETA DU POSTE B';
const PIECE_BETA = 'PIECE JOINTE RETIREE BETA';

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

function app(name: string, modules?: BackendModule[]): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    ...(modules ? { modules } : {}),
  });
}

/**
 * Modules d'un point **plus ancien** que les postes : ni dossiers de fichiers d'objets, ni dossier `connectors` propre
 * au poste (déclarations de ce chantier retirées) — pour éprouver la défense du poste (jonction, réalignement).
 */
function olderPointModules(): BackendModule[] {
  return BACKEND_MODULES.map((m) => {
    const { objectFileDirs: _ignored, ...rest } = m;
    // REP-IMP-4 : un point d'avant ne connaît ni le dossier propre au poste des imports ni la colonne `stored_path` propre au poste.
    if (m.id === 'imports' && m.replication) {
      const { stationFileDirs: _dirs, stationColumns: _cols, ...older } = m.replication;
      return { ...rest, replication: older };
    }
    if (m.id !== 'connectors' || !m.replication) return rest;
    return { ...rest, replication: { ...m.replication, stationFileDirs: (m.replication.stationFileDirs ?? []).filter((d) => d !== 'connectors') } };
  });
}

/** Import CSV réel (`imports.preview` puis `imports.execute`) : lot et fichier source sous `files/imports/<lot>/`. */
async function importCsv(x: BackendApp, root: string, projectId: string, name: string, title: string): Promise<string> {
  const csv = join(root, `${name}.csv`);
  writeFileSync(csv, `Intitulé;Statut\r\n${title};À faire\r\n`);
  const preview = await x.call('imports.preview', { target: { projectId }, sourcePath: csv, typeKey: 'action' });
  const batch = (await x.call('imports.execute', { target: { projectId }, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint })) as { id: string };
  return batch.id;
}

/**
 * Connexion de tableur réelle avec une copie d'échange : un premier export écrit le fichier, un second (titre
 * modifié) copie la version précédente sous `files/connectors/<connexion>/` (`connectors/service.ts`).
 */
async function connectorWithCopy(x: BackendApp, root: string, projectId: string, label: string, marker: string): Promise<string> {
  const dir = join(root, `echange-${label}`);
  mkdirSync(dir, { recursive: true });
  const item = await x.call('items.create', { projectId, typeKey: 'action', title: `${marker} — v1`, fields: {} });
  const c = await x.call('connectors.create', {
    projectId,
    kind: 'spreadsheet',
    label,
    filePath: join(dir, 'suivi.csv'),
    spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] },
  });
  const an1 = await x.call('connectors.analyse', { id: c.id });
  await x.call('connectors.apply', { id: c.id, fingerprint: an1.fingerprint });
  await x.call('items.update', { id: item.id, rev: item.rev, title: `${marker} — v2` });
  const an2 = await x.call('connectors.analyse', { id: c.id });
  await x.call('connectors.apply', { id: c.id, fingerprint: an2.fingerprint });
  return c.id;
}

/**
 * Pièce jointe de réunion retirée dont l'effacement du fichier **échoue** (fichier verrouillé par une autre
 * application, comme sous Windows : `EBUSY`) : `meetings.removeAttachment` retire la ligne et laisse le fichier sur
 * le disque (`meetings/service.ts`, `removeAttachment`). L'échec est imité dans le processus de l'essai, pour ce seul
 * chemin et le temps de l'appel (les exports nommés de `node:fs` du produit suivent, `syncBuiltinESMExports`, comme
 * `sync-flux-memoire.test.ts`) : le chemin de code réel est parcouru. Rend le chemin relatif de l'orphelin.
 */
async function orphanAttachment(x: BackendApp, root: string, meetingId: string, marker: string): Promise<string> {
  const source = join(root, 'piece-retiree.txt');
  writeFileSync(source, marker);
  const att = await x.call('meetings.addAttachment', { meetingId, sourcePath: source });
  const locked = resolve(att.absolutePath);
  const original = fs.unlinkSync;
  let refused = 0;
  fs.unlinkSync = ((path: fs.PathLike) => {
    if (resolve(String(path)) === locked) {
      refused += 1;
      throw Object.assign(new Error(`EBUSY: resource busy or locked, unlink '${String(path)}'`), { code: 'EBUSY' });
    }
    return original(path);
  }) as typeof fs.unlinkSync;
  syncBuiltinESMExports();
  try {
    await x.call('meetings.removeAttachment', { id: att.id });
  } finally {
    fs.unlinkSync = original;
    syncBuiltinESMExports();
  }
  // L'imitation a porté : l'effacement a été tenté puis refusé ; ligne retirée, fichier resté sur le disque.
  expect(refused).toBe(1);
  expect(x.requireSession().db.get('SELECT 1 AS x FROM meeting_attachments WHERE id = ?', att.id)).toBeUndefined();
  expect(readFileSync(locked, 'utf8')).toBe(marker);
  return att.relativePath;
}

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
 * Audit « rien hors portée » sur tout `files/` d'un espace (fermé ou ouvert, base lue telle quelle) : chaque fichier
 * doit être désigné par une ligne présente **et** lue par le compte (`readable`), ou appartenir à un dossier de portée
 * espace connu. Tout autre fichier est une violation (dossier inattendu, objet absent ou hors portée), de même qu'un
 * fichier dont le contenu porte un marqueur confidentiel d'un projet non lu.
 */
function auditFiles(directory: string, db: { get<T>(sql: string, ...p: unknown[]): T | undefined }, readable: ReadonlySet<string>, forbidden: readonly string[]): string[] {
  const violations: string[] = [];
  const has = (sql: string, ...p: unknown[]) => db.get<{ project_id?: string | null }>(sql, ...p);
  for (const rel of filesOf(directory)) {
    const seg = rel.split('/');
    const top = seg[1];
    const id = seg[2] ?? '';
    let ok = false;
    if (top === '.contents') {
      // Contenu désigné par une pièce jointe, ou (DOC-1a) par une version de document d'un projet lu, ou (DOC-2) par une version de modèle.
      const version = has('SELECT project_id FROM document_versions WHERE sha256 = ?', id);
      // Depuis DOC-2, le fichier d'une version de modèle (portée espace, sans projet) est aussi un contenu légitime.
      ok = !!has('SELECT 1 AS x FROM meeting_attachments WHERE sha256 = ?', id) || (!!version && readable.has(String(version.project_id))) ||
        !!has('SELECT 1 AS x FROM document_template_versions WHERE sha256 = ?', id);
    }
    else if (top === 'documents' && id === 'modeles') ok = !!has('SELECT 1 AS x FROM document_templates WHERE id = ?', seg[3] ?? '');
    else if (top === 'documents') {
      const r = has('SELECT project_id FROM document_details WHERE document_id = ?', id);
      ok = !!r && readable.has(String(r.project_id));
    } else if (top === 'imports') {
      const r = has('SELECT project_id FROM import_batches WHERE id = ?', id);
      ok = !!r && readable.has(String(r.project_id));
    } else if (top === 'meetings') {
      const r = has('SELECT project_id FROM meeting_details WHERE meeting_id = ?', id);
      ok = !!r && readable.has(String(r.project_id));
    } else if (top === 'extensions') ok = true;
    if (!ok) violations.push(rel);
    const text = readFileSync(join(directory, rel)).toString('latin1');
    for (const marker of forbidden) if (text.includes(marker)) violations.push(`${rel} (contient « ${marker} »)`);
  }
  return violations;
}

/**
 * Chaîne réelle : poste A (Camille), méthode documentaire, projets Alpha et Beta, un modèle de document (portée
 * espace), un document et un import par projet, une connexion de tableur avec copie d'échange sur A (propre au poste),
 * une réunion de Beta dont une pièce jointe retirée a laissé son fichier (effacement refusé) ;
 * Bob a l'écriture sur Alpha (et sur Beta si `bobReadsBeta`) ; point ouvert sur l'archive de A ; A inscrite ; poste de
 * Bob joint sous son jeton.
 */
async function chain(opts: { bobReadsBeta: boolean; olderPoint?: boolean }) {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  const wsA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: NOTE_METHOD_KEY })).id;
  const template = (await a.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' })) as { id: string };
  const srcA = join(root, 'alpha.txt');
  writeFileSync(srcA, 'contenu alpha v1');
  const srcB = join(root, 'beta-secret.txt');
  writeFileSync(srcB, SECRET_BETA);
  const docAlpha = ((await a.call('documents.importFile', { projectId: alpha, typeKey: 'note', sourcePath: srcA, title: 'Note Alpha' })) as { item: { id: string } }).item.id;
  const docBeta = ((await a.call('documents.importFile', { projectId: beta, typeKey: 'note', sourcePath: srcB, title: 'Note Beta' })) as { item: { id: string } }).item.id;
  const batchAlpha = await importCsv(a, root, alpha, 'import-alpha', 'Import Alpha');
  const batchBeta = await importCsv(a, root, beta, 'import-beta', IMPORT_BETA);
  const connA = await connectorWithCopy(a, root, alpha, 'A', ECHANGE_A);
  const meetingBeta = (await a.call('meetings.schedule', { projectId: beta, title: 'Comité Beta', date: '2026-10-02' })).meeting.id;
  const orphanBeta = await orphanAttachment(a, root, meetingBeta, PIECE_BETA);
  // Préconditions sur A : les dossiers existent bien sur le poste d'origine.
  for (const d of [`documents/${docAlpha}`, `documents/${docBeta}`, `documents/modeles/${template.id}`, `imports/${batchAlpha}`, `imports/${batchBeta}`, `connectors/${connA}`, `meetings/${meetingBeta}`]) {
    expect(existsSync(join(wsA, 'files', ...d.split('/'))), d).toBe(true);
  }

  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const ecriture = await a.call('access.createRole', {
    name: 'Écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: bob.id, roleId: ecriture.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = opts.bobReadsBeta ? await a.call('access.assign', { accountId: bob.id, roleId: ecriture.id, scope: { kind: 'project', projectId: beta } }) : null;
  // Lou ne lit qu'Alpha (second poste qui rejoint, parcours du point plus ancien).
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  await a.call('access.assign', { accountId: lou.id, roleId: ecriture.id, scope: { kind: 'project', projectId: alpha } });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', opts.olderPoint ? olderPointModules() : undefined);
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
  const tokBob = (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token;
  const b = app('Bob');
  const wsB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: tokBob, directory: wsB });
  await b.call('access.selectAccount', { accountId: bob.id });
  return { root, a, wsA, p, pointDir, url, b, wsB, alpha, beta, template: template.id, docAlpha, docBeta, batchAlpha, batchBeta, connA, meetingBeta, orphanBeta, camille, bob, lou, ecriture, assignBeta };
}

/** Fichiers sous `files/` de l'état servi par le point au compte donné (réduit), restauré tel quel. */
async function servedFiles(root: string, accountId: string, accountName: string): Promise<string[]> {
  const served = await authority!.snapshot({ accountId, accountName, active: true }, { reduced: true });
  const dir = join(mkdtempSync(join(root, 'servi-')), 'espace');
  try {
    await app(`Inspection-${accountName}`).call('backup.restore', { path: served.file, directory: dir });
  } finally {
    unlinkSync(served.file);
  }
  return filesOf(dir);
}

describe('T1 sync-documents — fichiers des objets hors portée (R-48 b)', () => {
  it('état initial réduit : rien de Beta ni d’une copie d’échange de A, ni dans l’état servi par le point ni chez Bob', async () => {
    const s = await chain({ bobReadsBeta: false });
    const alphaOnly = new Set([s.alpha]);

    // 1. État servi par le point au compte de Bob (réduit), restauré tel quel, sans aucun retrait du poste.
    const served = await authority!.snapshot({ accountId: s.bob.id, accountName: 'Bob', active: true }, { reduced: true });
    expect(served.reduced).toBe(true);
    const inspect = app('Inspection');
    const servedDir = join(mkdtempSync(join(s.root, 'servi-')), 'espace');
    try {
      await inspect.call('backup.restore', { path: served.file, directory: servedDir });
    } finally {
      unlinkSync(served.file);
    }
    const servedDb = new SqliteDb(join(servedDir, 'workspace.sqlite'), { readOnly: true });
    try {
      // Lignes : déjà retirées avant ce chantier (contrôle de non-régression).
      expect(servedDb.get('SELECT 1 AS x FROM document_details WHERE document_id = ?', s.docBeta)).toBeUndefined();
      expect(servedDb.get('SELECT 1 AS x FROM import_batches WHERE id = ?', s.batchBeta)).toBeUndefined();
      // Fichiers : rien de Beta, aucune copie d'échange du poste A ; Alpha et le modèle (espace) présents.
      const servedFiles = filesOf(servedDir);
      console.info(`État servi à Bob : ${servedFiles.length} fichier(s) sous files/ : ${servedFiles.join(', ')}`);
      expect(servedFiles.filter((f) => f.startsWith(`files/documents/${s.docBeta}/`))).toEqual([]);
      expect(servedFiles.filter((f) => f.startsWith(`files/imports/${s.batchBeta}/`))).toEqual([]);
      expect(servedFiles.filter((f) => f.startsWith('files/connectors/'))).toEqual([]);
      // Orphelin de la pièce jointe retirée de la réunion de Beta (second tour) : jamais servi à un non-lecteur.
      expect(servedFiles.filter((f) => f.startsWith(`files/meetings/${s.meetingBeta}/`))).toEqual([]);
      expect(auditFiles(servedDir, servedDb, alphaOnly, [SECRET_BETA, IMPORT_BETA, ECHANGE_A, PIECE_BETA])).toEqual([]);
      expect(servedFiles.some((f) => f.startsWith(`files/documents/${s.docAlpha}/versions/v1-`))).toBe(true);
      expect(servedFiles.some((f) => f.startsWith(`files/documents/modeles/${s.template}/`))).toBe(true);
      // REP-IMP-4 : le fichier source d'un lot ne quitte jamais le poste importateur, même celui d'un projet lu (dossier propre au poste).
      expect(servedFiles.filter((f) => f.startsWith('files/imports/'))).toEqual([]);
      expect(servedDb.all<{ stored_path: string | null }>('SELECT stored_path FROM import_batches WHERE id = ?', s.batchAlpha)).toEqual([{ stored_path: null }]);
    } finally {
      servedDb.close();
    }

    // 2. Disque du poste de Bob après la jonction : même audit sur tout `files/`.
    const dbB = s.b.requireSession().db;
    const bobFiles = filesOf(s.wsB);
    console.info(`Poste de Bob : ${bobFiles.length} fichier(s) sous files/ : ${bobFiles.join(', ')}`);
    expect(existsSync(join(s.wsB, 'files', 'documents', s.docBeta))).toBe(false);
    expect(existsSync(join(s.wsB, 'files', 'imports', s.batchBeta))).toBe(false);
    expect(existsSync(join(s.wsB, 'files', 'connectors'))).toBe(false);
    expect(existsSync(join(s.wsB, 'files', 'meetings', s.meetingBeta))).toBe(false);
    expect(auditFiles(s.wsB, dbB, alphaOnly, [SECRET_BETA, IMPORT_BETA, ECHANGE_A, PIECE_BETA])).toEqual([]);
    // Alpha reste complet et utilisable : copie de travail et version 1 sur le disque, document lisible.
    const docA = (await s.b.call('documents.get', { documentId: s.docAlpha })) as { workingPath: string | null; versions: { relativePath: string }[] };
    expect(docA.versions).toHaveLength(1);
    expect(existsSync(join(s.wsB, ...docA.versions[0]!.relativePath.split('/')))).toBe(true);
    expect(readFileSync(join(s.wsB, ...docA.versions[0]!.relativePath.split('/')), 'utf8')).toBe('contenu alpha v1');
    expect(existsSync(join(s.wsB, 'files', 'documents', 'modeles', s.template))).toBe(true);
    expect(existsSync(join(s.wsB, 'files', 'imports'))).toBe(false);

    // 3. Le point lui-même a gardé les fichiers de Beta (l'état réduit n'existe que pour l'état servi), mais pas
    //    les copies d'échange de A (données propres au poste, retirées au premier démarrage).
    expect(existsSync(join(s.pointDir, 'espace', 'files', 'documents', s.docBeta))).toBe(true);
    expect(existsSync(join(s.pointDir, 'espace', ...s.orphanBeta.split('/')))).toBe(true);
    expect(existsSync(join(s.pointDir, 'espace', 'files', 'connectors'))).toBe(false);
    // Poste d'origine intact.
    expect(existsSync(join(s.wsA, 'files', 'documents', s.docBeta))).toBe(true);
    expect(existsSync(join(s.wsA, 'files', 'connectors', s.connA))).toBe(true);
  });

  it('perte de portée : réalignement — dossiers de Beta retirés (copies d’échange de Bob sur Beta comprises), Alpha et copies d’échange de Bob sur Alpha gardés', async () => {
    const s = await chain({ bobReadsBeta: true });
    const dbB = () => s.b.requireSession().db;
    // Bob lit Beta à la jonction : ses fichiers sont là (précondition), l'orphelin de la réunion de Beta compris.
    expect(existsSync(join(s.wsB, 'files', 'documents', s.docBeta))).toBe(true);
    expect(existsSync(join(s.wsB, 'files', 'imports', s.batchBeta)), 'REP-IMP-4 : le fichier source ne voyage jamais').toBe(false);
    expect(existsSync(join(s.wsB, ...s.orphanBeta.split('/')))).toBe(true);
    // Copie d'échange propre au poste de Bob, sur Alpha (gardée par le réalignement).
    const connB = await connectorWithCopy(s.b, s.root, s.alpha, 'B', 'ECHANGE DU POSTE B');
    expect(existsSync(join(s.wsB, 'files', 'connectors', connB))).toBe(true);
    // Copie d'échange propre au poste de Bob, sur Beta (second tour, relecture du chantier) : retirée avec sa connexion.
    const connBetaB = await connectorWithCopy(s.b, s.root, s.beta, 'BB', ECHANGE_BETA_B);
    expect(filesOf(s.wsB).filter((f) => f.startsWith(`files/connectors/${connBetaB}/`)).length).toBeGreaterThan(0);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });

    await s.a.call('access.unassign', { id: s.assignBeta!.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    console.info(`Réalignement de Bob : ${res.message}`);
    expect(res).toMatchObject({ ok: true, realigned: true });
    expect(dbB().get('SELECT 1 AS x FROM projects WHERE id = ?', s.beta)).toBeUndefined();

    expect(existsSync(join(s.wsB, 'files', 'documents', s.docBeta))).toBe(false);
    expect(existsSync(join(s.wsB, 'files', 'imports', s.batchBeta))).toBe(false);
    expect(existsSync(join(s.wsB, 'files', 'connectors', s.connA))).toBe(false);
    expect(existsSync(join(s.wsB, 'files', 'meetings', s.meetingBeta))).toBe(false);
    // Connexion de Bob sur Beta : ni sa ligne ni ses copies d'échange (marqueur de Beta) ne sont reportées.
    expect(dbB().get('SELECT 1 AS x FROM connector_connections WHERE id = ?', connBetaB)).toBeUndefined();
    expect(existsSync(join(s.wsB, 'files', 'connectors', connBetaB))).toBe(false);
    expect(res.message).toMatch(/\d+ dossier(?:s|\(s\))?\/fichier(?:s|\(s\))? de projet perdu non reporté(?:s|\(s\))?/);
    // Audit « rien hors portée » (les copies d'échange de Bob sur Alpha sont ses données propres : hors audit — elles
    // reprennent les titres d'Alpha, dont celui de l'action créée par la connexion de A).
    const violations = auditFiles(s.wsB, dbB(), new Set([s.alpha]), [SECRET_BETA, IMPORT_BETA, ECHANGE_A, ECHANGE_BETA_B, PIECE_BETA]).filter((v) => !v.startsWith(`files/connectors/${connB}/`));
    expect(violations).toEqual([]);
    // Aucun fichier du poste de Bob, ses copies d'échange sur Alpha comprises, ne porte le marqueur de sa connexion sur Beta.
    expect(filesOf(s.wsB).filter((f) => readFileSync(join(s.wsB, f)).toString('latin1').includes(ECHANGE_BETA_B))).toEqual([]);
    // Alpha gardé ; copies d'échange de Bob gardées (dossier propre au poste, reporté).
    expect(existsSync(join(s.wsB, 'files', 'documents', s.docAlpha))).toBe(true);
    expect(existsSync(join(s.wsB, 'files', 'imports', s.batchAlpha)), 'REP-IMP-4 : le fichier source ne voyage jamais').toBe(false);
    expect(existsSync(join(s.wsB, 'files', 'documents', 'modeles', s.template))).toBe(true);
    expect(readdirSync(join(s.wsB, 'files', 'connectors', connB)).length).toBeGreaterThan(0);
  });

  it('gain de portée : réalignement — fichiers de Beta présents et lisibles chez Bob', async () => {
    const s = await chain({ bobReadsBeta: false });
    const dbB = () => s.b.requireSession().db;
    expect(existsSync(join(s.wsB, 'files', 'documents', s.docBeta))).toBe(false);

    await s.a.call('access.assign', { accountId: s.bob.id, roleId: s.ecriture.id, scope: { kind: 'project', projectId: s.beta } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    console.info(`Réalignement de Bob : ${res.message}`);
    expect(res).toMatchObject({ ok: true, realigned: true });

    const docB = (await s.b.call('documents.get', { documentId: s.docBeta })) as { versions: { relativePath: string }[] };
    expect(docB.versions).toHaveLength(1);
    expect(readFileSync(join(s.wsB, ...docB.versions[0]!.relativePath.split('/')), 'utf8')).toBe(SECRET_BETA);
    expect(existsSync(join(s.wsB, 'files', 'imports', s.batchBeta)), 'REP-IMP-4 : le fichier source ne voyage jamais').toBe(false);
    expect(auditFiles(s.wsB, dbB(), new Set([s.alpha, s.beta]), [ECHANGE_A])).toEqual([]);
    expect(existsSync(join(s.wsB, 'files', 'connectors'))).toBe(false);
    // Projet lu : le dossier de la réunion de Beta suit sa ligne (l'orphelin d'un projet lu n'est pas hors portée).
    expect(existsSync(join(s.wsB, 'files', 'meetings', s.meetingBeta))).toBe(true);
  });

  it('point plus ancien (sans ces déclarations) : la jonction et le réalignement du poste retirent eux-mêmes ce qui ne doit pas lui parvenir', async () => {
    const s = await chain({ bobReadsBeta: true, olderPoint: true });
    // Précondition : ce point sert encore à Lou (Alpha seul) les fichiers de Beta et les copies d'échange de A.
    const served = await servedFiles(s.root, s.lou.id, 'Lou');
    expect(served.some((f) => f.startsWith(`files/documents/${s.docBeta}/`))).toBe(true);
    expect(served.some((f) => f.startsWith(`files/imports/${s.batchBeta}/`))).toBe(true);
    expect(served.some((f) => f.startsWith(`files/connectors/${s.connA}/`))).toBe(true);
    expect(served).toContain(s.orphanBeta);

    // Jonction de Lou : le poste retire lui-même, avant l'ouverture, ce que le point n'aurait pas dû servir.
    const tokLou = (await s.a.call('sync.issueAccountToken', { accountId: s.lou.id, bootstrapToken: BOOT })).token;
    const l = app('Lou');
    const wsL = join(s.root, 'espaces', 'L');
    await l.call('sync.join', { url: s.url, profile: 'poste', token: tokLou, directory: wsL });
    await l.call('access.selectAccount', { accountId: s.lou.id });
    expect(auditFiles(wsL, l.requireSession().db, new Set([s.alpha]), [SECRET_BETA, IMPORT_BETA, ECHANGE_A, PIECE_BETA])).toEqual([]);
    expect(existsSync(join(wsL, 'files', 'meetings', s.meetingBeta))).toBe(false);
    expect(existsSync(join(wsL, 'files', 'documents', s.docAlpha))).toBe(true);
    expect(existsSync(join(wsL, 'files', 'documents', 'modeles', s.template))).toBe(true);
    expect(existsSync(join(wsL, 'files', 'imports')), 'REP-IMP-4 : le poste retire lui-même le fichier source servi par un point d\u2019avant').toBe(false);
    expect(l.requireSession().db.all('SELECT stored_path FROM import_batches WHERE stored_path IS NOT NULL')).toEqual([]);
  });

  // REP-IMP-5 : le réalignement remet `stored_path` à NULL dans la copie préparée (`nullStationColumns`) ; face à un point
  // d'avant qui sert la colonne renseignée, l'espace se rouvre (était `it.fails`, demande 1 de REP-IMP-4).
  it('point plus ancien : le réalignement du poste ne laisse pas un fichier source servi par le point désigné par la base', async () => {
    const s = await chain({ bobReadsBeta: true, olderPoint: true });
    // Réalignement de Bob après la perte de Beta : la copie servie (fichiers de Beta, copies de A) est nettoyée par le
    // poste avant le report ; ses propres copies d'échange sont reportées ; le bilan le dit.
    const connB = await connectorWithCopy(s.b, s.root, s.alpha, 'B', 'ECHANGE DU POSTE B');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    await s.a.call('access.unassign', { id: s.assignBeta!.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res).toMatchObject({ ok: true, realigned: true });
    expect(res.message).toMatch(/\d+ dossier(?:s|\(s\))?\/fichier(?:s|\(s\))? hors de votre portée ou propre(?:s|\(s\))? à un autre poste retiré(?:s|\(s\))? de l’état reçu du point/);
    const violations = auditFiles(s.wsB, s.b.requireSession().db, new Set([s.alpha]), [SECRET_BETA, IMPORT_BETA, ECHANGE_A, PIECE_BETA]).filter((v) => !v.startsWith(`files/connectors/${connB}/`));
    expect(violations).toEqual([]);
    expect(existsSync(join(s.wsB, 'files', 'connectors', s.connA))).toBe(false);
    expect(readdirSync(join(s.wsB, 'files', 'connectors', connB)).length).toBeGreaterThan(0);
    expect(existsSync(join(s.wsB, 'files', 'documents', s.docAlpha))).toBe(true);
  });

  // REP-IMP-5 : le chemin du fichier source des lots du poste est reporté depuis la copie d'origine ; jamais envoyé au point.
  it('point à jour : le réalignement garde au poste le chemin du fichier source de ses propres lots, sans l\u2019envoyer au point', async () => {
    const s = await chain({ bobReadsBeta: true });
    const dbB = () => s.b.requireSession().db;
    const batchB = await importCsv(s.b, s.root, s.alpha, 'import-bob', 'Import de Bob');
    const before = dbB().get<{ stored_path: string | null }>('SELECT stored_path FROM import_batches WHERE id = ?', batchB)!.stored_path;
    expect(before).toBeTruthy();
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    await s.a.call('access.unassign', { id: s.assignBeta!.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const res = (await s.b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(res).toMatchObject({ ok: true, realigned: true });
    // Après le réalignement : le lot de Bob désigne toujours son fichier, présent sur le disque.
    expect(dbB().get('SELECT stored_path FROM import_batches WHERE id = ?', batchB)).toEqual({ stored_path: before });
    expect(existsSync(join(s.wsB, ...before!.split('/')))).toBe(true);
    // Le point et A n'ont jamais ce chemin.
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(s.a.requireSession().db.get('SELECT stored_path FROM import_batches WHERE id = ?', batchB)).toEqual({ stored_path: null });
    expect((await servedFiles(s.root, s.bob.id, 'Bob')).filter((f) => f.startsWith(`files/imports/${batchB}/`))).toEqual([]);
    expect(s.p.requireSession().db.all('SELECT id FROM import_batches WHERE id = ? AND stored_path IS NOT NULL', batchB)).toEqual([]);
  });
});
