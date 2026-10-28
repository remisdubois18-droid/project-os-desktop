/**
 * DOC-1a — réplication des documents, de leurs versions et de leurs fichiers entre deux postes (UC-42, UC-27, UC-25),
 * conception `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` §3 et sondes `docs/revue/SONDES_DOC0_2026-10-27.md`.
 * Montage réel : un point (`PointAuthority` + serveur HTTP en boucle locale), un poste A inscrit, un poste B joint, comme
 * `collab-doc-sondes.test.ts`. Statut maximal de la preuve : « intégré (Linux), deux postes simulés ».
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import type { BackendModule, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { editDocx, noteBody, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const apps: BackendApp[] = [];

afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  for (const a of apps.splice(0)) a.dispose();
  env?.cleanup();
});

const contexts = new Map<string, ModuleContext>();
/** Contexte du module `sync` du poste A (le crochet de capture lui appartient). */
let captureA: ModuleContext;
function withContexts(modules: readonly BackendModule[]): BackendModule[] {
  return modules.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  const a = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: withContexts(modules),
  });
  apps.push(a);
  return a;
}

const sync = async (...xs: BackendApp[]) => {
  for (const x of xs) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};
/** Trois cycles croisés : ce qui part de l'un arrive chez l'autre, contenus compris. */
const settle = async (a: BackendApp, b: BackendApp) => {
  await sync(a, b);
  await sync(a, b);
  await sync(a, b);
};
const rows = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const dirOf = (x: BackendApp) => x.requireSession().info.directory;
/** Autre version du même type de fichier (octets différents). */
const variant = (name: string, label: string) => writeDocx(join(env.root, name), noteBody(), label);
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

interface Montage {
  a: BackendApp;
  b: BackendApp;
  p: BackendApp;
  projectId: string;
  templateId: string;
  dirA: string;
  dirB: string;
  camilleId: string;
}

async function montage(opts: { before?: (a: BackendApp, ctx: { projectId: string; templateId: string }) => Promise<void>; modulesB?: readonly BackendModule[] } = {}): Promise<Montage> {
  env = testEnv();
  contexts.clear();
  const dirA = join(env.root, 'espaces', 'A');
  const dirB = join(env.root, 'espaces', 'B');
  const a = app('Camille');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  captureA = contexts.get('sync')!;
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const templateId = t.id;
  await opts.before?.(a, { projectId, templateId });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  await a.call('sync.register');
  const b = app('Camille-2', opts.modulesB ?? BACKEND_MODULES);
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, p, projectId, templateId, dirA, dirB, camilleId: camille.id };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
/** Trois espaces identiques : empreintes de chaque table répliquée de A et B comparées à celles du point. */
function identical(p: BackendApp, ...xs: BackendApp[]): void {
  const ref = fingerprints(p);
  for (const x of xs) expect(differingTables(fingerprints(x), ref)).toEqual([]);
}

interface VRow { id: string; version: number; source: string; relative_path: string; sha256: string; size: number; project_id: string | null; created_by: string; created_at: string }
const versionsOf = (x: BackendApp, documentId: string) =>
  rows<VRow>(x, 'SELECT id, version, source, relative_path, sha256, size, project_id, created_by, created_at FROM document_versions WHERE document_id = ? ORDER BY version', documentId);
const bytesOf = (x: BackendApp, relativePath: string) => readFileSync(join(dirOf(x), ...relativePath.split('/')));

async function generated(a: BackendApp, projectId: string, templateId: string, title = 'Rapport A') {
  const g = await a.call('documents.generate', { projectId, templateId, title });
  return { documentId: g.document.item.id, workingPath: g.document.workingPath!, g };
}

/* ================================================================================ Nouveau document, versions */

describe('DOC-1a — document créé sur A, visible sur B (UC-42, UC-25)', () => {
  it('generate : lignes, version et fichier identiques à l’octet près ; trois espaces identiques ; aucune trace de chemin ni d’octets dans les opérations', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const va = versionsOf(a, documentId), vb = versionsOf(b, documentId);
    expect(vb).toEqual(va);
    expect(vb).toHaveLength(1);
    expect(vb[0]!.project_id).toBe(projectId);
    expect(bytesOf(b, vb[0]!.relative_path)).toEqual(bytesOf(a, va[0]!.relative_path));
    expect(sha(bytesOf(b, vb[0]!.relative_path))).toBe(va[0]!.sha256);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(1);
    expect(rows(b, 'SELECT document_id, working_path FROM document_details WHERE document_id = ?', documentId)).toEqual(rows(a, 'SELECT document_id, working_path FROM document_details WHERE document_id = ?', documentId));
    identical(p, a, b);
    // Journal de A : l'opération part sous son nom « enregistrer », sans chemin ni octets.
    const ops = rows<{ method: string; params: string; state: string }>(a, `SELECT method, params, state FROM sync_ops WHERE method LIKE 'documents.%'`);
    expect(ops.map((o) => o.method)).toEqual(['documents.recordCreation']);
    expect(ops[0]!.state).toBe('applied');
    const text = ops[0]!.params;
    expect(text).not.toContain(dirOf(a));
    expect(text).not.toContain('files/documents');
    expect(text).not.toContain('relativePath');
    expect(text).not.toContain('sourcePath');
    expect(JSON.parse(text).fileRefs).toHaveLength(1);
  });

  it('importFile : document importé sur A, même fichier sur B', async () => {
    const { a, b, p, projectId } = await montage();
    const source = writeDocx(join(env.root, 'Import.docx'));
    const d = await a.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Importé' });
    await settle(a, b);
    const vb = versionsOf(b, d.item.id);
    expect(vb.map((v) => `${v.version}:${v.source}`)).toEqual(['1:imported']);
    expect(bytesOf(b, vb[0]!.relative_path)).toEqual(readFileSync(source));
    identical(p, a, b);
  });

  it('importVersion : nouvelle version sur A, sur B avec le même fichier', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const source = variant('V2.docx', 'Deuxième');
    const detail = await a.call('documents.importVersion', { documentId, sourcePath: source, note: 'Reprise' });
    expect(detail.versions.map((v) => v.version)).toEqual([1, 2]);
    await settle(a, b);
    const vb = versionsOf(b, documentId);
    expect(vb.map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:imported']);
    expect(bytesOf(b, vb[1]!.relative_path)).toEqual(readFileSync(source));
    identical(p, a, b);
  });

  it('relevé d’une modification hors application : la version « external » arrive sur B', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId, workingPath } = await generated(a, projectId, templateId);
    await settle(a, b);
    editDocx(workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Modifié hors application') : x));
    const res = await a.call('documents.syncExternal', { documentId });
    expect(res).toEqual([expect.objectContaining({ version: 2 })]);
    await settle(a, b);
    const vb = versionsOf(b, documentId);
    expect(vb.map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:external']);
    expect(bytesOf(b, vb[1]!.relative_path)).toEqual(bytesOf(a, versionsOf(a, documentId)[1]!.relative_path));
    identical(p, a, b);
  });

  it('archivage : l’archivage arrive sur B ; un archivage avec copie modifiée envoie le relevé et l’archivage dans une seule opération', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId, workingPath } = await generated(a, projectId, templateId);
    await settle(a, b);
    editDocx(workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Avant archivage') : x));
    await a.call('documents.setArchived', { documentId, archived: true });
    await settle(a, b);
    expect(rows<{ archived_at: string | null }>(b, 'SELECT archived_at FROM document_details WHERE document_id = ?', documentId)[0]!.archived_at).not.toBeNull();
    expect(versionsOf(b, documentId).map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:external']);
    const ops = rows<{ method: string }>(a, `SELECT method FROM sync_ops WHERE method LIKE 'documents.%' ORDER BY local_seq`).map((o) => o.method);
    expect(ops).toEqual(['documents.recordCreation', 'documents.recordVersion']);
    identical(p, a, b);
  });

  it('sonde 2 retournée : generate sur un document à copie modifiée écrit en UNE transaction (relevé et nouvelle version)', async () => {
    const { a, projectId, templateId } = await montage();
    const { documentId, workingPath } = await generated(a, projectId, templateId);
    const txs: CaptureTransaction[] = [];
    captureA.capture.setHook({ onTransaction: (x) => txs.push(x), onCallEnd: () => undefined });
    editDocx(workingPath, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Modifié') : x));
    await a.call('documents.generate', { projectId, templateId, documentId });
    const mine = txs.filter((x) => x.method === 'documents.recordVersion');
    expect(mine).toHaveLength(1);
    expect(txs.filter((x) => x.method === 'documents.generate' || x.method === 'documents.syncExternal')).toHaveLength(0);
    expect(versionsOf(a, documentId).map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:external', '3:generated']);
  });
});

describe('DOC-1a — texte de recherche et validations au rejeu (§3.3, C9)', () => {
  it('texte de plus de 1 Mio : il ne voyage pas (text: null), B le recalcule depuis le fichier reçu ; lignes identiques', async () => {
    const { a, b, p, projectId } = await montage();
    // Paragraphes de 90 000 caractères : plus de 1 Mio de texte lisible, moins de 128 Mio de fichier.
    const long = `<w:p><w:r><w:t>${'abcdefghi '.repeat(9000)}</w:t></w:r></w:p>`;
    const source = writeDocx(join(env.root, 'Long.docx'), long.repeat(14) + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>');
    const d = await a.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Très long' });
    const textA = rows<{ content_text: string }>(a, 'SELECT content_text FROM document_versions WHERE document_id = ?', d.item.id)[0]!.content_text;
    expect(textA.length).toBeGreaterThan(1_048_576);
    await settle(a, b);
    const params = JSON.parse(rows<{ params: string }>(a, `SELECT params FROM sync_ops WHERE method = 'documents.recordCreation'`)[0]!.params) as { versions: { text: string | null }[] };
    expect(params.versions[0]!.text).toBeNull();
    expect(rows<{ content_text: string }>(b, 'SELECT content_text FROM document_versions WHERE document_id = ?', d.item.id)[0]!.content_text).toBe(textA);
    // A et B sont identiques. Limite écrite (conception §3.3) : le point n'a pas le fichier dans son espace (ses contenus sont
    // dans son magasin propre) et ne peut donc pas recalculer ce texte plafonné : sa ligne n'a que ce texte de différent.
    expect(differingTables(fingerprints(b), fingerprints(a))).toEqual([]);
    expect(rows<{ content_text: string }>(p, 'SELECT content_text FROM document_versions WHERE document_id = ?', d.item.id)[0]!.content_text).toBe('');
  }, 120_000);

  it('rejeu : un nom de fichier qui ne correspond pas à la copie de travail, ou un autre projet, est refusé (chemin jamais reçu)', async () => {
    const { a, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    const service = new DocumentService(a.requireSession());
    const base = { projectId, documentId, baseVersionId: versionsOf(a, documentId)[0]!.id, fileRefs: [{ sha256: 'a'.repeat(64), size: 1, fileName: 'x.docx' }] };
    const version = (fileName: string, number = 2) => ({ versionId: '01234567-89ab-7def-8123-456789abcdef', number, source: 'imported' as const, fileName, contentIndex: 0 });
    expect(() => service.recordVersion({ ...base, versions: [version('v2-autre-nom.docx')] })).toThrowError(/Nom de fichier de version invalide/);
    expect(() => service.recordVersion({ ...base, versions: [version('..')], projectId })).toThrowError(/Nom de fichier de version invalide/);
    expect(() => service.recordVersion({ ...base, projectId: 'p'.repeat(26), versions: [version('v2-x.docx')] })).toThrowError(/n’appartient pas au projet/);
    expect(versionsOf(a, documentId)).toHaveLength(1);
  });
});

describe('DOC-1a — réouverture des espaces (contrôle d’intégrité des fichiers de versions)', () => {
  it('le poste B se rouvre : le fichier reçu est posé avant la fin du cycle', async () => {
    const { a, b, projectId, templateId, dirB } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await b.call('workspace.close');
    await b.call('workspace.open', { directory: dirB });
    expect(versionsOf(b, documentId)).toHaveLength(1);
  });

  // Canari : BLOQUANT pour la mise en service (demande 1 de `docs/chantiers/DOC-1A-DOCUMENTS.md`, hors fichiers attribués).
  // L'espace du point ne tient pas les fichiers des versions créées après l'inscription (ses contenus sont dans son magasin
  // propre) alors que le contrôle d'intégrité de l'espace (`workspace/integrity.ts`, `requiredFiles`) les exige à l'ouverture,
  // à la sauvegarde et pour servir l'état réduit (jonction d'un nouveau poste, réalignement). `it.fails` : rouge tant que le
  // point refuse de se rouvrir ; à retourner en `it` quand le point tient les fichiers ou que le contrôle les tolère.
  it('le point se rouvre après la réplication d’un document créé depuis l’inscription', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const pointDir = dirOf(p);
    await p.call('workspace.close');
    await p.call('workspace.open', { directory: pointDir });
    expect(rows(p, 'SELECT id FROM document_versions WHERE document_id = ?', documentId)).toHaveLength(1);
  });
});

/* ================================================================================ Copie de travail */

describe('DOC-1a — la copie de travail reste propre au poste, avec sa base (C4, C8)', () => {
  it('sonde 3 retournée : la copie de travail modifiée de A ne part plus dans l’état servi (seules les versions)', async () => {
    const { b, dirB } = await (async () => {
      let workingPath = '';
      const m = await montage({
        before: async (a, c) => {
          const g = await a.call('documents.generate', { projectId: c.projectId, templateId: c.templateId, title: 'Doc à copie modifiée' });
          workingPath = g.document.workingPath!;
          editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'BROUILLON CONFIDENTIEL DE A') : x));
        },
      });
      expect(workingPath).not.toBe('');
      return { ...m, b: m.b, dirB: m.dirB };
    })();
    const detail = rows<{ document_id: string; working_path: string }>(b, 'SELECT document_id, working_path FROM document_details')[0]!;
    expect(existsSync(join(dirB, ...detail.working_path.split('/')))).toBe(false);
    const vb = versionsOf(b, detail.document_id);
    expect(vb).toHaveLength(1);
    expect(existsSync(join(dirB, ...vb[0]!.relative_path.split('/')))).toBe(true);
  });

  it('B ouvre, A ajoute v2 : la copie intacte de B n’est pas enregistrée comme une fausse v3', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const opened = await b.call('documents.pathToOpen', { documentId });
    expect(existsSync(opened.path)).toBe(true);
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2.docx', 'Version 2'), note: 'v2 de A' });
    await settle(a, b);
    expect(await b.call('documents.syncExternal', { documentId })).toEqual([]);
    expect(versionsOf(b, documentId).map((v) => v.version)).toEqual([1, 2]);
    expect(rows(b, `SELECT method FROM sync_ops WHERE method LIKE 'documents.%'`)).toHaveLength(0);
  });

  it('la copie modifiée de B est gardée quand v2 arrive ; son relevé crée v3 de B (base v1) sans écraser v2', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const opened = await b.call('documents.pathToOpen', { documentId });
    editDocx(opened.path, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Travail de B non enregistré') : x));
    const before = readFileSync(opened.path);
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2.docx', 'Version 2'), note: 'v2 de A' });
    await settle(a, b);
    expect(readFileSync(opened.path)).toEqual(before);
    const detail = await b.call('documents.get', { documentId });
    expect(detail.workingCopy).toBe('modified');
    expect(await b.call('documents.syncExternal', { documentId })).toEqual([expect.objectContaining({ version: 3 })]);
    const vb = versionsOf(b, documentId);
    expect(vb.map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:imported', '3:external']);
    expect(sha(bytesOf(b, vb[1]!.relative_path))).toBe(vb[1]!.sha256);
  });

  it('copie absente : recréée depuis la dernière version reçue', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const opened = await b.call('documents.pathToOpen', { documentId });
    expect(sha(readFileSync(opened.path))).toBe(versionsOf(a, documentId)[0]!.sha256);
    expect(rows(b, 'SELECT base_version_id FROM document_working_copies WHERE document_id = ?', documentId)).toEqual([{ base_version_id: versionsOf(a, documentId)[0]!.id }]);
  });

  it('la table de base est propre au poste : jamais envoyée ni reçue', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    expect(rows(a, 'SELECT document_id FROM document_working_copies')).toHaveLength(1);
    expect(rows(b, 'SELECT document_id FROM document_working_copies')).toHaveLength(0);
    expect(documentId).toBeTruthy();
  });
});

/* ================================================================================ Fichiers : Dossier partagé, taille, absence */

describe('DOC-1a — octets : Dossier des documents partagé, taille, contenu absent (§3.3)', () => {
  it('sonde 4 retournée : avec un Dossier des documents réglé sur B, le fichier présent est vérifié par empreinte, jamais recopié dans l’espace ni écrasé', async () => {
    const { a, b, projectId, templateId, dirB } = await montage();
    const shared = join(env.root, 'partage-B');
    mkdirSync(shared, { recursive: true });
    expect(await b.call('documents.setFolder', { folderPath: shared })).toMatchObject({ status: 'reachable' });
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const vb = versionsOf(b, documentId)[0]!;
    const inShared = join(shared, ...vb.relative_path.slice('files/documents/'.length).split('/'));
    expect(readFileSync(inShared)).toEqual(bytesOf(a, versionsOf(a, documentId)[0]!.relative_path));
    expect(existsSync(join(dirB, ...vb.relative_path.split('/')))).toBe(false);
    // Fichier déjà présent dans le Dossier partagé : aucune seconde copie locale.
    const second = await generated(a, projectId, templateId, 'Second');
    const v2 = versionsOf(a, second.documentId)[0]!;
    const target = join(shared, ...v2.relative_path.slice('files/documents/'.length).split('/'));
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, bytesOf(a, v2.relative_path));
    await settle(a, b);
    expect(existsSync(join(dirB, ...v2.relative_path.split('/')))).toBe(false);
    // Fichier du Dossier partagé d'un autre contenu : jamais écrasé, signalé.
    const third = await generated(a, projectId, templateId, 'Troisième');
    const v3 = versionsOf(a, third.documentId)[0]!;
    const other = join(shared, ...v3.relative_path.slice('files/documents/'.length).split('/'));
    mkdirSync(join(other, '..'), { recursive: true });
    writeFileSync(other, Buffer.from('AUTRE CONTENU'));
    await settle(a, b);
    expect(readFileSync(other)).toEqual(Buffer.from('AUTRE CONTENU'));
    expect(existsSync(join(dirB, ...v3.relative_path.split('/')))).toBe(false);
  });

  it('un fichier de 128 Mio + 1 octet part sans contenu (withoutContent) : la ligne arrive, le fichier non', async () => {
    const { a, b, projectId } = await montage();
    const big = join(env.root, 'Gros.docx');
    writeDocx(big);
    truncateSync(big, 128 * 1024 * 1024 + 1);
    expect(statSync(big).size).toBe(128 * 1024 * 1024 + 1);
    const d = await a.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: big, title: 'Très gros' });
    await settle(a, b);
    const op = rows<{ params: string }>(a, `SELECT params FROM sync_ops WHERE method = 'documents.recordCreation'`)[0]!;
    const params = JSON.parse(op.params) as { fileRefs: unknown[]; versions: { withoutContent?: { reason: string; size: number } }[] };
    expect(params.fileRefs).toHaveLength(0);
    expect(params.versions[0]!.withoutContent).toMatchObject({ reason: 'too-large', size: 128 * 1024 * 1024 + 1 });
    const vb = versionsOf(b, d.item.id);
    expect(vb).toHaveLength(1);
    expect(existsSync(join(dirOf(b), ...vb[0]!.relative_path.split('/')))).toBe(false);
    // L'écran de B le dit : version non transmise (fichier trop volumineux), restée chez son auteur.
    await expect(b.call('documents.pathToOpen', { documentId: d.item.id, versionId: vb[0]!.id })).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.stringContaining('trop volumineux') });
  }, 120_000);

  it('contenu indisponible au point : le rejeu attend (« réessayer »), jamais une ligne sans son fichier ; le contenu revenu, la version arrive', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    const v = versionsOf(a, documentId)[0]!;
    await sync(a); // dépôt puis envoi
    const store = (authority as unknown as { contents: { get: (...x: unknown[]) => unknown } }).contents;
    const original = store.get;
    store.get = () => {
      throw new Error('magasin indisponible');
    };
    try {
      const r = await b.call('sync.syncNow');
      expect(r).toMatchObject({ ok: true });
      expect((r as { message: string }).message).toContain('en attente de leur fichier');
      expect(rows(b, 'SELECT id FROM document_versions WHERE document_id = ?', documentId)).toHaveLength(0);
      expect(rows(b, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(0);
    } finally {
      store.get = original;
    }
    await settle(a, b);
    expect(versionsOf(b, documentId)).toHaveLength(1);
    expect(sha(bytesOf(b, versionsOf(b, documentId)[0]!.relative_path))).toBe(v.sha256);
  });

  it('contenu perdu par le point : la ligne arrive sans le fichier (dit), l’auteur redépose, le fichier est posé ensuite', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    const v = versionsOf(a, documentId)[0]!;
    await sync(a);
    (authority as unknown as { contents: { remove(sha256: string, projectId: string): void } }).contents.remove(v.sha256, projectId);
    const r = await b.call('sync.syncNow');
    expect((r as { message: string }).message).toContain('introuvable(s) au point');
    const vb = versionsOf(b, documentId);
    expect(vb).toHaveLength(1);
    expect(existsSync(join(dirOf(b), ...vb[0]!.relative_path.split('/')))).toBe(false);
    await settle(a, b);
    expect(sha(bytesOf(b, vb[0]!.relative_path))).toBe(v.sha256);
  });
});

/* ================================================================================ Version concurrente */

describe('DOC-1a — version concurrente refusée avec reprise (D-51, §3.5)', () => {
  it('deux postes ajoutent « v2 » : le second est refusé avec le nom de l’auteur et le numéro, son fichier est conservé', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2A.docx', 'Version de A'), note: 'de A' });
    const mineB = variant('V2B.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mineB, note: 'de B' });
    await sync(a);
    const r = await b.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, refused: 1 });
    const journal = await b.call('sync.journal');
    const refused = journal.entries.find((e) => e.method === 'documents.recordVersion' && e.state === 'refused');
    expect(refused).toMatchObject({ error: { code: 'CONFLICT', message: 'Camille a ajouté la version 2 avant vous ; votre fichier est conservé.' } });
    // Le point garde la version de A ; rien n'est écrasé.
    await settle(a, b);
    expect(versionsOf(a, documentId).map((v) => `${v.version}:${v.created_by}`)).toEqual(['1:Camille', '2:Camille']);
    // B converge sur l'état du point : sa version cédée n'est plus une version, son fichier est gardé, sa copie de travail
    // porte son contenu (modifiée par rapport à sa base) et s'enregistre comme version suivante, sans nouveau dépôt.
    const vb = versionsOf(b, documentId);
    expect(vb).toEqual(versionsOf(a, documentId));
    expect((await b.call('sync.journal')).received.failed).toEqual([]);
    const kept = readdirSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered'));
    expect(kept).toHaveLength(1);
    const detail = await b.call('documents.get', { documentId });
    expect(detail.workingCopy).toBe('modified');
    expect(sha(readFileSync(detail.workingPath!))).toBe(sha(readFileSync(mineB)));
    expect(await b.call('documents.syncExternal', { documentId })).toEqual([expect.objectContaining({ version: 3 })]);
    await settle(a, b);
    expect(versionsOf(a, documentId).map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:imported', '3:external']);
    identical(p, a, b);
  });

  it('document archivé au rejeu : refus CONFLICT explicite', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('documents.setArchived', { documentId, archived: true });
    await sync(a);
    await b.call('documents.importVersion', { documentId, sourcePath: variant('V2B.docx', 'Version de B') });
    const r = await b.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, refused: 1 });
    const refused = (await b.call('sync.journal')).entries.find((e) => e.method === 'documents.recordVersion' && e.state === 'refused');
    expect(refused).toMatchObject({ error: { code: 'CONFLICT' } });
    expect((refused as { error: { message: string } }).error.message).toContain('archivé');
  });
});

/* ================================================================================ Appel direct, poste ancien */

describe('DOC-1a — méthodes de rejeu seul et poste ancien', () => {
  it('un appel direct à documents.recordVersion / recordCreation est refusé FORBIDDEN, sans parler de l’aperçu d’un import', async () => {
    const { a, projectId } = await montage();
    for (const method of ['documents.recordCreation', 'documents.recordVersion'] as const) {
      const res = await a.invoke(method, method === 'documents.recordVersion' ? { projectId, documentId: 'x'.repeat(26), baseVersionId: null, versions: [], fileRefs: [] } : {});
      expect(res.ok).toBe(false);
      if (!res.ok && res.error.code !== 'VALIDATION') {
        expect(res.error.code).toBe('FORBIDDEN');
        expect(res.error.message).not.toContain('confirmez l’aperçu de l’import');
      }
    }
  });

  it('R-ANCIEN (D-51) : un poste qui ne connaît pas documents.record* saute l’opération, mais l’écran de synchronisation le dit', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'documents'
        ? {
            ...m,
            createHandlers: (ctx: ModuleContext) => {
              const handlers = { ...m.createHandlers!(ctx) } as Record<string, unknown>;
              delete handlers['documents.recordCreation'];
              delete handlers['documents.recordVersion'];
              return handlers as ReturnType<NonNullable<BackendModule['createHandlers']>>;
            },
          }
        : m,
    );
    const { a, b, projectId, templateId } = await montage({ modulesB: older });
    const { documentId } = await generated(a, projectId, templateId);
    await sync(a);
    const r = await b.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, receivedFailed: 1 });
    expect((r as { message: string }).message).toContain('Ce poste doit être mis à jour : une opération sur les documents n’a pas pu être appliquée');
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(0);
    // Les cycles suivants ne la redisent pas (opération sautée, point rattrapé) : le message est celui du cycle où elle arrive.
    const again = await b.call('sync.syncNow');
    expect((again as { message: string }).message).not.toContain('doit être mis à jour');
  });
});

/* ================================================================================ Droits (§3.6) */

/** Rôle de lecture sur tout l'espace (attribué par projet). */
const READ_ALL: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }];

/**
 * A (Camille, administratrice) et un poste B sous le compte de Lou. `alphaRole` / `betaRole` : permissions de Lou sur Alpha
 * et Beta (absentes : aucune attribution). `partialOn` : A crée avant l'archive un document dans Alpha et Lou n'a la lecture
 * que de cet objet (accès partiel, D-SD-2 B).
 */
async function rightsChain(opts: { alpha?: AccessPermission[]; beta?: AccessPermission[]; partial?: boolean; readAlpha?: boolean }) {
  env = testEnv();
  contexts.clear();
  const dirA = join(env.root, 'espaces', 'A');
  const a = app('Camille');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const earlyDoc = opts.partial ? (await a.call('documents.generate', { projectId: alpha, templateId: t.id, title: 'Objet partagé seul' })).document.item.id : null;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: READ_ALL });
  if (opts.readAlpha !== false && !opts.partial) await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha } });
  if (opts.partial) {
    // Lecture de cet objet seulement (portée « objet ») : accès partiel au projet, copie partielle de l'objet.
    const oneObject = await a.call('access.createRole', { name: 'Lecture d’un objet', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: earlyDoc! } }] });
    await a.call('access.assign', { accountId: lou.id, roleId: oneObject.id, scope: { kind: 'project', projectId: alpha } });
  }
  if (opts.alpha) {
    const role = await a.call('access.createRole', { name: 'Écriture Alpha', permissions: opts.alpha });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
  }
  if (opts.beta) {
    const role = await a.call('access.createRole', { name: 'Droits Beta', permissions: opts.beta });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: beta } });
  }
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Lou');
  const dirB = join(env.root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: dirB });
  await b.call('access.selectAccount', { accountId: lou.id });
  return { a, b, p, alpha, beta, templateId: t.id, earlyDoc, dirB, dirA };
}

describe('DOC-1a — droits : lecture seule, projet non lu, accès partiel, écrivain limité (§3.6, D-SD-2 B)', () => {
  it('compte en lecture seule : reçoit lignes et fichier de son projet, n’émet rien, ne peut pas générer', async () => {
    const { a, b, alpha, templateId } = await rightsChain({});
    const { documentId } = await generated(a, alpha, templateId);
    await settle(a, b);
    const vb = versionsOf(b, documentId);
    expect(vb).toHaveLength(1);
    expect(sha(bytesOf(b, vb[0]!.relative_path))).toBe(vb[0]!.sha256);
    await expect(b.call('documents.generate', { projectId: alpha, templateId, title: 'Interdit' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(b.call('documents.importVersion', { documentId, sourcePath: variant('Interdit.docx', 'x') })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(rows(b, `SELECT method FROM sync_ops WHERE method LIKE 'documents.%'`)).toEqual([]);
    expect(versionsOf(a, documentId)).toHaveLength(1);
  });

  it('projet non lu : ni lignes, ni fichier de version sur le poste du compte, ni contenu servi par le point', async () => {
    const { a, b, p, beta, templateId, dirB } = await rightsChain({});
    const { documentId } = await generated(a, beta, templateId, 'Secret Beta');
    await settle(a, b);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(0);
    expect(rows(b, 'SELECT id FROM document_versions')).toHaveLength(0);
    expect(rows(p, 'SELECT id FROM document_versions WHERE document_id = ?', documentId)).toHaveLength(1);
    const v = versionsOf(a, documentId)[0]!;
    expect(existsSync(join(dirB, 'files', 'documents', documentId))).toBe(false);
    expect(existsSync(join(dirB, 'files', '.contents', v.sha256))).toBe(false);
    // Le point sert le contenu au seul lecteur du projet : « Lou » le demande pour Beta et reçoit un refus.
    const cfg = await b.call('sync.status');
    expect(cfg).toBeTruthy();
    await expect(b.call('sync.fetchContent', { sha256: v.sha256, size: v.size })).rejects.toMatchObject({ code: expect.stringMatching(/NOT_FOUND|FORBIDDEN|VALIDATION/) });
  });

  it('accès partiel (D-SD-2 B) : l’objet seul — ni les versions ni le fichier, même quand A en ajoute', async () => {
    const { a, b, earlyDoc, alpha, templateId, dirB } = await rightsChain({ partial: true });
    expect(earlyDoc).toBeTruthy();
    // Version ajoutée après l'inscription sur l'objet que Lou ne lit qu'en copie partielle.
    await a.call('documents.importVersion', { documentId: earlyDoc!, sourcePath: variant('V2.docx', 'Deuxième') });
    await generated(a, alpha, templateId, 'Autre document du projet');
    await settle(a, b);
    expect(rows(b, 'SELECT id FROM document_versions WHERE document_id = ?', earlyDoc!)).toHaveLength(0);
    expect(rows(b, 'SELECT id FROM document_versions')).toHaveLength(0);
    const vA = versionsOf(a, earlyDoc!);
    for (const v of vA) {
      expect(existsSync(join(dirB, ...v.relative_path.split('/')))).toBe(false);
      expect(existsSync(join(dirB, 'files', '.contents', v.sha256))).toBe(false);
    }
  });

  it('écrivain limité (une seule capacité d’écriture, portée par type) : sa version est déposée et répliquée', async () => {
    const { a, b, alpha, templateId } = await rightsChain({
      alpha: [{ grant: { kind: 'capability', method: 'documents.importVersion' }, scope: { kind: 'type', typeKey: 'note' } }],
    });
    const { documentId } = await generated(a, alpha, templateId);
    await settle(a, b);
    const mine = variant('Lou.docx', 'Version de Lou');
    await b.call('documents.importVersion', { documentId, sourcePath: mine, note: 'Lou' });
    const r = await b.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, refused: 0 });
    await settle(a, b);
    const va = versionsOf(a, documentId);
    expect(va.map((v) => `${v.version}:${v.created_by}`)).toEqual(['1:Camille', '2:Lou']);
    expect(bytesOf(a, va[1]!.relative_path)).toEqual(readFileSync(mine));
  });
});
