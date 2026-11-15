/**
 * DOC-0 — six sondes de la conception `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (§2.3, §5.1), UC-42, UC-27, UC-25,
 * UC-23, UC-13. La conception a **déduit** ces comportements d'une lecture du code ; chaque sonde les **exécute** sur
 * l'application réelle (deux applications backend, un point réel `PointAuthority` + serveur HTTP en boucle locale, même
 * montage que `imports-replication-deux-postes.test.ts`) et consigne le résultat réel. Aucune logique métier n'est
 * ajoutée : ces essais **décrivaient l'état d'avant** ; DOC-1a (2026-10-27) a **retourné** les sondes 1 à 4 (le
 * comportement corrigé est celui que les assertions affirment maintenant) ; les sondes 5 et 6 décrivent toujours l'état
 * réel (voir `docs/revue/SONDES_DOC0_2026-10-27.md`).
 *
 * Sondes : (1) un document créé sur A après l'inscription n'atteint jamais B ; (2) `generate` sur un document à copie
 * modifiée ouvre deux transactions ; (3) la copie de travail de A part dans l'état servi ; (4) `receive` pose le fichier
 * hors du Dossier des documents ; (5) un doublon de version au rejeu du point : refus ou erreur interne ? ; (6) un poste
 * qui ne connaît pas la méthode reçoit l'opération : arrêt, saut ou divergence ?
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { toErrorData } from '../../src/backend/util/errors';
import { resolveDocumentPath } from '../../src/backend/modules/documents/folder';
import { ZipReader } from '../../src/backend/util/zip';
import type { Binding } from '../../src/core/contracts/api/documents';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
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

/** Contextes des modules, gardés pour le port de capture (crochet des transactions) de `sync`. */
const contexts = new Map<string, ModuleContext>();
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
const rows = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);

interface Montage {
  a: BackendApp;
  b: BackendApp;
  projectId: string;
  templateId: string;
  pre: { documentId: string; workingPath: string } | null;
  dirA: string;
  dirB: string;
}

/**
 * Point + poste A (inscrit) + poste B (joint) sur le même projet. Un modèle publié existe **avant** l'inscription (il
 * est donc dans l'état initial). `before` : gestes faits sur A **avant** l'inscription (donc dans l'état initial).
 */
async function montage(opts: { before?: (a: BackendApp, ctx: { projectId: string; templateId: string }) => Promise<void>; modulesB?: readonly BackendModule[]; modules?: readonly BackendModule[] } = {}): Promise<Montage> {
  env = testEnv();
  const modules = opts.modules ?? BACKEND_MODULES;
  const dirA = join(env.root, 'espaces', 'A');
  const dirB = join(env.root, 'espaces', 'B');
  const a = app('Camille', modules);
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const templateId = t.id;
  await opts.before?.(a, { projectId, templateId });
  let pre: Montage['pre'] = null;
  const existing = rows<{ document_id: string; working_path: string }>(a, 'SELECT document_id, working_path FROM document_details');
  if (existing[0]) pre = { documentId: existing[0].document_id, workingPath: existing[0].working_path };
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', modules);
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
  const b = app('Camille-2', opts.modulesB ?? modules);
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, projectId, templateId, pre, dirA, dirB };
}

/* =============================================================================================== Sonde 1 */

describe('sonde 1 (retournée par DOC-1a) — un document créé sur A après l’inscription atteint B (constat C1, §2.1)', () => {
  it('le document généré sur A est journalisé sous documents.recordCreation (envoyé, plus « local/undeclared ») et arrive sur B avec ses versions', async () => {
    const { a, b, projectId, templateId } = await montage();
    const g = await a.call('documents.generate', { projectId, templateId, title: 'Rapport A' });
    const documentId = g.document.item.id;
    // Témoin : un geste répliqué (objet du noyau) arrive sur B par le même canal, dans les mêmes cycles.
    const witness = await a.call('items.create', { projectId, typeKey: 'action', title: 'Témoin', fields: {} });
    const journal = await a.call('sync.journal');
    const entries = journal.entries.map((e) => ({ method: e.method, state: e.state, reason: (e as { reason?: string | null }).reason ?? null }));
    await sync(a, b);
    await sync(a, b);
    await sync(a, b);
    // Retourné : l'opération part sous son nom « enregistrer » (« à envoyer », plus « locale / non déclarée »).
    expect(entries).toEqual(
      expect.arrayContaining([
        { method: 'documents.recordCreation', state: 'pending', reason: null },
        { method: 'items.create', state: 'pending', reason: null },
      ]),
    );
    expect(entries.some((e) => e.method === 'documents.generate')).toBe(false);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', witness.id)).toHaveLength(1);
    expect(rows(a, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(1);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(1);
    expect(rows(b, 'SELECT document_id FROM document_details WHERE document_id = ?', documentId)).toHaveLength(1);
    expect(rows(b, 'SELECT id FROM document_versions WHERE document_id = ?', documentId)).toHaveLength(1);
  });
});

/* =============================================================================================== Sonde 2 */

describe('sonde 2 (retournée par DOC-1a) — generate sur un document à copie modifiée écrit en une seule transaction (constat C3, §2.3)', () => {
  it('relevé de la copie et nouvelle version : une transaction, une opération documents.recordVersion', async () => {
    env = testEnv();
    contexts.clear();
    const a = app('Solo');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'S'), name: 'Solo' });
    await a.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
    const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g1 = await a.call('documents.generate', { projectId, templateId: t.id, title: 'Doc' });
    const documentId = g1.document.item.id;

    const txs: CaptureTransaction[] = [];
    const ends: CaptureCallEnd[] = [];
    contexts.get('sync')!.capture.setHook({ onTransaction: (x) => txs.push(x), onCallEnd: (e) => ends.push(e) });

    // Témoin : copie intacte → une seule transaction (la nouvelle version).
    await a.call('documents.generate', { projectId, templateId: t.id, documentId });
    const intact = txs.filter((x) => x.method === 'documents.recordVersion').length;
    txs.length = 0;
    ends.length = 0;

    // Copie modifiée hors application, non enregistrée.
    editDocx(g1.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Modifié hors application') : x));
    await a.call('documents.generate', { projectId, templateId: t.id, documentId });
    const modified = txs.filter((x) => x.method === 'documents.recordVersion');
    const versions = rows<{ version: number; source: string }>(a, 'SELECT version, source FROM document_versions WHERE document_id = ? ORDER BY version', documentId);

    // Retourné : une transaction dans les deux cas (copie intacte, copie modifiée), journalisée sous le nom « enregistrer ».
    expect(intact).toBe(1);
    expect(modified).toHaveLength(1);
    expect(modified.map((x) => x.txIndex)).toEqual([0]);
    expect(ends.filter((e) => e.method === 'documents.recordVersion')).toEqual([expect.objectContaining({ ok: true, transactions: 1 })]);
    expect(versions.map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:generated', '3:external', '4:generated']);
  });
});

/* =============================================================================================== Sonde 3 */

describe('sonde 3 (retournée par DOC-1a) — la copie de travail de A ne part plus dans l’état servi (constat C8, §2.3)', () => {
  it('un brouillon non enregistré de A, présent à l’inscription, n’est pas sur le disque de B ; ses versions y sont', async () => {
    const { b, pre, dirB } = await montage({
      before: async (a, c) => {
        const g = await a.call('documents.generate', { projectId: c.projectId, templateId: c.templateId, title: 'Doc à copie modifiée' });
        // Copie de travail modifiée et **non enregistrée** (aucun `syncExternal`, aucune version).
        editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'BROUILLON CONFIDENTIEL DE A') : x));
      },
    });
    expect(pre).not.toBeNull();
    // `working_path` est relatif à l'espace : même chemin relatif sur B.
    const onB = join(dirB, ...pre!.workingPath.split('/'));
    // Retourné : seules les versions (`servedSubdir`) voyagent ; le brouillon de A reste sur A.
    expect(existsSync(onB)).toBe(false);
    const version = rows<{ relative_path: string }>(b, 'SELECT relative_path FROM document_versions')[0]!;
    expect(existsSync(join(dirB, ...version.relative_path.split('/')))).toBe(true);
    expect(rows(b, 'SELECT id FROM document_versions')).toHaveLength(1);
  });
});

/* =============================================================================================== Sonde 5 */

describe('sonde 5 — un INSERT en doublon de version au rejeu du point (constat C10, §2.3)', () => {
  it('la contrainte réelle de `document_versions` est rendue `CONFLICT` « Cette valeur est déjà utilisée. » (jamais INTERNAL), sans le nom du document ni de la version', async () => {
    env = testEnv();
    const a = app('Solo');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'S'), name: 'Solo' });
    await a.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
    const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await a.call('documents.generate', { projectId, templateId: t.id, title: 'Doc' });
    const db = a.requireSession().db;
    // Doublon de numéro (même document, même version, autre identifiant et autre chemin) : ce que ferait un rejeu naïf.
    let raw: Error | null = null;
    try {
      db.run(
        `INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, content_text, created_at, created_by)
         VALUES ('autre-id', ?, 1, 'generated', 'x.docx', 'files/documents/autre/v1-x.docx', 1, ?, '', ?, 'Lou')`,
        g.document.item.id,
        'a'.repeat(64),
        '2026-10-27T10:00:00.000Z',
      );
    } catch (e) {
      raw = e as Error;
    }
    expect(raw).not.toBeNull();
    expect(raw!.message).toContain('UNIQUE constraint failed: document_versions.document_id, document_versions.version');
    expect(toErrorData(raw)).toMatchObject({ code: 'CONFLICT', message: 'Cette valeur est déjà utilisée.' });
  });

  it('au point : une opération rejouée en doublon est refusée `CONFLICT` (refus définitif tracé), l’opération suivante passe', async () => {
    const { a, b, projectId } = await montage();
    const first = await a.call('items.create', { projectId, typeKey: 'action', title: 'Premier', fields: {} });
    await sync(a, b);
    // Le même identifiant imposé est réémis sous une autre opération : le rejeu du point échoue sur la clé primaire.
    a.requireSession().db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
       SELECT 'op-doublon', method, params, created_ids, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at
       FROM sync_ops WHERE method = 'items.create' ORDER BY local_seq LIMIT 1`,
    );
    const second = await a.call('items.create', { projectId, typeKey: 'action', title: 'Suivant', fields: {} });
    const result = await a.call('sync.syncNow');
    await sync(a, b);
    const journal = await a.call('sync.journal');
    const dup = journal.entries.find((e) => (e as { id?: string }).id === 'op-doublon');
    // Résultat réel consigné : refus définitif `CONFLICT` (pas d'erreur interne, pas de reprise sans fin) ; le lot continue.
    expect(result).toMatchObject({ ok: true, sent: 1, refused: 1, receivedFailed: 0 });
    expect(dup).toMatchObject({ state: 'refused', error: { code: 'CONFLICT', message: 'Cette valeur est déjà utilisée.' }, resendable: false });
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', first.id)).toHaveLength(1);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', second.id)).toHaveLength(1);
  });
});

/* =============================================================================================== Sonde 6 */

/** Modules d'un poste **plus ancien** : le module `checklists` ne connaît pas `checklist.add` (méthode ajoutée depuis). */
function olderModules(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.id === 'checklists'
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            const handlers = { ...m.createHandlers!(ctx) };
            delete handlers['checklist.add'];
            return handlers;
          },
        }
      : m,
  );
}

describe('sonde 6 — un poste qui ne connaît pas la méthode reçoit l’opération (R-ANCIEN, §3.9)', () => {
  it('l’opération inconnue est sautée et tracée « reçue non appliquée » : ni arrêt, ni reprise, ni divergence signalée', async () => {
    const { a, b, projectId } = await montage({ modulesB: olderModules() });
    const item = await a.call('items.create', { projectId, typeKey: 'action', title: 'Action', fields: {} });
    await sync(a, b);
    await a.call('checklist.add', { itemId: item.id, text: 'Case reçue par un poste plus ancien' });
    const later = await a.call('items.create', { projectId, typeKey: 'action', title: 'Après la case', fields: {} });
    const out: unknown[] = [];
    for (let i = 0; i < 3; i++) {
      out.push(await a.call('sync.syncNow'), await b.call('sync.syncNow'));
    }
    const journalB = await b.call('sync.journal');
    // Résultat réel consigné — **contredit l'attente de la conception** (arrêt explicite) : le poste ancien SAUTE l'opération.
    // Cycle où elle arrive : « 1 reçue non appliquée ici » ; les cycles suivants ne la mentionnent plus ; le point est
    // rattrapé (`lastSeq` avance) ; l'opération suivante s'applique ; la ligne n'arrive jamais ; aucune divergence signalée.
    expect(out[1]).toMatchObject({ ok: true, received: 1, receivedFailed: 1, message: expect.stringContaining('1 reçue non appliquée ici') });
    expect(out.slice(2).every((r) => (r as { receivedFailed: number }).receivedFailed === 0)).toBe(true);
    expect(rows(a, 'SELECT id FROM checklist_items')).toHaveLength(1);
    expect(rows(b, 'SELECT id FROM checklist_items')).toHaveLength(0);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', later.id)).toHaveLength(1);
    expect(rows<{ method: string; outcome: string; error: string | null }>(b, 'SELECT method, outcome, error FROM sync_received ORDER BY point_seq').map((r) => `${r.method}:${r.outcome}`)).toEqual(['items.create:applied', 'checklist.add:failed', 'items.create:applied']);
    expect(journalB.received.failed).toEqual([expect.objectContaining({ method: 'checklist.add', error: { code: 'UNSUPPORTED', message: 'Opération inconnue : checklist.add.' } })]);
    expect(journalB.divergences).toEqual([]);
  });
});

/* =============================================================================================== Sonde 4 */

const PROBE_REL = 'files/documents/probe-doc/versions/v1-note.txt';
const PROBE_BYTES = Buffer.from('CONTENU DE LA VERSION v1');
const PROBE_SHA = createHash('sha256').update(PROBE_BYTES).digest('hex');

/**
 * Module d'essai : une table répliquée dont les lignes désignent des fichiers **sous `files/documents/`** (comme le
 * feraient les `document_versions` déclarées `managedFiles`). Aucun gestionnaire : les lignes sont posées dans l'état
 * initial de l'espace.
 */
const PROBE_MODULE: BackendModule = {
  id: 'probedocs',
  migrations: [
    {
      id: 'probedocs.0001_init',
      description: 'Sonde DOC-0 : fichiers gérés rangés sous files/documents',
      up(db) {
        db.exec('CREATE TABLE probe_doc_files (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, relative_path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);');
      },
    },
  ],
  // `locate` (DOC-1a) : le module dit où est le fichier sur ce poste (Dossier des documents réglé, sinon l'espace).
  replication: {
    replicatedTables: ['probe_doc_files'],
    managedFiles: [{ table: 'probe_doc_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: (session, relativePath) => resolveDocumentPath(session.db, session.info.directory, relativePath) }],
  },
  tableScopes: { probe_doc_files: { kind: 'project', project: { column: 'project_id' } } },
};

describe('sonde 4 (retournée par DOC-1a) — receive honore le Dossier des documents (constat C5, §2.3)', () => {
  it('le fichier absent est posé dans le Dossier réglé (jamais dans l’espace) ; un fichier présent est vérifié par empreinte, jamais recopié ni écrasé', async () => {
    const { a, b, dirB } = await montage({
      modules: [...BACKEND_MODULES, PROBE_MODULE],
      before: async (x, c) => {
        mkdirSync(join(dirOf(x), ...PROBE_REL.split('/').slice(0, -1)), { recursive: true });
        writeFileSync(join(dirOf(x), ...PROBE_REL.split('/')), PROBE_BYTES);
        x.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f1', c.projectId, PROBE_REL, PROBE_SHA, PROBE_BYTES.length);
      },
    });
    const shared = join(env.root, 'partage-B');
    mkdirSync(shared, { recursive: true });
    const localB = join(dirB, ...PROBE_REL.split('/'));
    const sharedB = join(shared, ...PROBE_REL.slice('files/documents/'.length).split('/'));
    // État de départ : le fichier n'arrive pas à la jonction ; le premier cycle le pose dans l'espace de B.
    expect(existsSync(localB)).toBe(false);
    await sync(a, b);
    expect(readFileSync(localB)).toEqual(PROBE_BYTES);
    // B règle un Dossier des documents : le fichier y est copié (réglage P4B), l'espace de B est tenu pour ancien.
    expect(await b.call('documents.setFolder', { folderPath: shared })).toMatchObject({ status: 'reachable', missing: 0 });
    expect(readFileSync(sharedB)).toEqual(PROBE_BYTES);

    // Cas 1 : le fichier manque partout sur B. Retourné : la réception le pose dans le DOSSIER réglé, jamais dans l'espace.
    rmSync(localB, { force: true });
    rmSync(sharedB, { force: true });
    await sync(a, b);
    await sync(a, b);
    expect(readFileSync(sharedB)).toEqual(PROBE_BYTES);
    expect(existsSync(localB)).toBe(false);

    // Cas 2 : le fichier est déjà dans le Dossier des documents. Retourné : aucune seconde copie locale n'est recréée.
    await sync(a, b);
    expect(readFileSync(sharedB)).toEqual(PROBE_BYTES);
    expect(existsSync(localB)).toBe(false);

    // Cas 3 : un autre contenu au même emplacement du Dossier. Jamais écrasé ; toujours aucune copie locale.
    // Le fichier posé par la réception est en lecture seule (contrat) ; la personne lève la protection avant de le
    // remplacer. Sous Windows, 0o444 est l'attribut READONLY, qui s'impose aussi à l'administrateur (root l'ignore sous Linux).
    expect(statSync(sharedB).mode & 0o222).toBe(0);
    chmodSync(sharedB, 0o644);
    writeFileSync(sharedB, Buffer.from('AUTRE CONTENU'));
    await sync(a, b);
    await sync(a, b);
    expect(readFileSync(sharedB)).toEqual(Buffer.from('AUTRE CONTENU'));
    expect(existsSync(localB)).toBe(false);
  });
});

/** Dossier de l'espace d'une application (aucune API publique : l'espace ouvert expose son dossier). */
function dirOf(x: BackendApp): string {
  return x.requireSession().info.directory;
}
