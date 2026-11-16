/**
 * D233-RECEPTION-SIGNAL (UC-42, UC-26 ; décision du propriétaire du 2026-11-15, D-226 point 13, option (a) : « un signal à
 * l’écran, sans jamais refuser l’opération reçue ») : une version reçue (document ou modèle, fichier géré à `locate`) qui n’est
 * pas posée à sa place, ou que ce poste n’a pas pu vérifier, est comptée au bilan du dernier cycle (`sync.status().files`,
 * `notPlaced` et `unverified`) et dite au message du cycle. Rien n’est refusé : la ligne reçue reste, le cycle continue, la pose
 * est retentée à la passe suivante.
 * (1) dossier du chemin remplacé par un lien avant la première réception, compte relu après réouverture de l’espace, retiré au
 * cycle suivant ; (1 b) version déjà posée dont le dossier devient un lien : toutes les lignes refusées sont comptées, jamais les
 * seules nouvelles ; (2) jonction simulée ; (3) pose qui échoue sans lien ; (4) fichier présent non vérifiable (`EBUSY`) ;
 * (4 b) version posée dont l’ouverture juste après la copie est refusée ; (5) fichier présent remplacé par un lien : « d’un autre
 * contenu », jamais les nouveaux champs ; (6) version de modèle ; (7) deux versions sous un même dossier refusé ; (8) cas sain.
 * Relance 1 : (9) course de deux postes qui partagent le même dossier (la version est posée par l’autre poste pendant la copie : rien
 * n’est compté « non posée » ; autre contenu : « d’un autre contenu ») ; (3 c) un fichier géré sans `locate` n’est jamais compté ;
 * (3 b) et (4 c) comptes par chemin ; (10) version née sur ce poste : texte sans « reçue ».
 * Correctifs d’ORCH : second relevé de la pose qui échoue pendant la course, (9 c) ouverture refusée (`EBUSY`) : « non vérifiée » ;
 * (9 d) erreur levée par le second relevé lui-même : « non posée », aucune exception ne sort du cycle ; (9 e) lien posé au chemin :
 * « d’un autre contenu », comme au chemin ordinaire, jamais « non posée ».
 * Deux contextes comme les essais D231 : drapeau de la plate-forme, et Windows simulé. Les réglages passent par `RECEPTION_PLACE`
 * (jamais une variable d’environnement). Montage recopié de `d231-reception-place.test.ts` (jamais importé).
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { createRequire } from 'node:module';
import nodeModule from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { resolveDocumentPath } from '../../src/backend/modules/documents/folder';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RECEPTION_PLACE } from '../../src/backend/modules/sync/contents';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync } from '../../src/backend/util/files';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const REAL_FLAG = NO_FOLLOW_OPEN.flag;
const CONTEXTS = [['drapeau de la plate-forme', REAL_FLAG, undefined], ['Windows simulé (sans O_NOFOLLOW, plate-forme win32)', 0, 'win32']] as const;

/** Sondes : lien de fichier (essai du fichier présent) et jonction de dossier (essais des dossiers) ; refusés sans droits sous Windows. */
function probeLink(kind: 'fichier' | 'dossier'): string | null {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-'));
  try {
    if (kind === 'fichier') {
      writeFileSync(join(dir, 'cible'), 'x');
      symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    } else {
      mkdirSync(join(dir, 'cible'));
      symlinkSync(join(dir, 'cible'), join(dir, 'lien'), 'junction');
    }
    return null;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code ?? 'refus';
  } finally {
    removeTreeSync(dir);
  }
}
const linkRefusal = probeLink('fichier');
const dirLinkRefusal = probeLink('dossier');
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';
const IGNORE_DIR = dirLinkRefusal ? ` — ignoré : ce poste refuse de créer une jonction de dossier (${dirLinkRefusal})` : '';
const dirLink = (target: string, link: string) => symlinkSync(target, link, 'junction');

/** Espion sur `fs` : les modules du produit importent les fonctions nommées de `node:fs`, remplacées sur le module puis `syncBuiltinESMExports`. */
const realFs = createRequire(import.meta.url)('node:fs') as Record<string, (...a: unknown[]) => unknown>;
const unspy: Array<() => void> = [];
function spyFs(names: readonly string[], around?: (name: string, args: unknown[]) => void): Array<{ fn: string; path: string }> {
  const calls: Array<{ fn: string; path: string }> = [];
  for (const name of names) {
    const original = realFs[name]!;
    realFs[name] = (...args: unknown[]) => {
      calls.push({ fn: name, path: String(args[0]) });
      around?.(name, args);
      return original.apply(realFs, args);
    };
    unspy.push(() => {
      realFs[name] = original;
    });
  }
  nodeModule.syncBuiltinESMExports();
  return calls;
}
function stopSpies(): void {
  for (const f of unspy.splice(0).reverse()) f();
  nodeModule.syncBuiltinESMExports();
}
const ebusy = (path: string) => Object.assign(new Error(`EBUSY: resource busy or locked, open '${path}'`), { code: 'EBUSY' });

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const apps: BackendApp[] = [];
/** Coffre de jetons gardé par nom : une nouvelle instance du poste retrouve ses jetons (comme `klibre-deux-postes.test.ts`). */
const stores = new Map<string, MemorySecretStore>();

afterEach(async () => {
  stopSpies();
  RECEPTION_PLACE.realpath = undefined;
  RECEPTION_PLACE.platform = undefined;
  NO_FOLLOW_OPEN.flag = REAL_FLAG;
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  stores.clear();
  for (const a of apps.splice(0)) a.dispose();
  env?.cleanup();
});

const BYTES = Buffer.from('CONTENU DE LA VERSION REÇUE');
const SHA = createHash('sha256').update(BYTES).digest('hex');
const REL = 'files/documents/probe-doc/versions/v1-note.txt';
const V2 = Buffer.from('SECONDE VERSION, CONTENU PROPRE');
const V2SHA = createHash('sha256').update(V2).digest('hex');

/** Module d'essai : une table répliquée dont les lignes désignent des fichiers sous `files/documents/` (comme `document_versions`). */
const PROBE_MODULE: BackendModule = {
  id: 'probedocs',
  migrations: [
    {
      id: 'probedocs.0001_init',
      description: 'Essai D233-RECEPTION-SIGNAL : fichiers gérés rangés sous files/documents',
      up(db) {
        db.exec('CREATE TABLE probe_doc_files (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, relative_path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);');
      },
    },
  ],
  replication: {
    replicatedTables: ['probe_doc_files'],
    managedFiles: [{ table: 'probe_doc_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: (session, relativePath) => resolveDocumentPath(session.db, session.info.directory, relativePath) }],
  },
  tableScopes: { probe_doc_files: { kind: 'project', project: { column: 'project_id' } } },
};

/** Module d'essai sans `locate` : fichier géré rangé sous `files/plain/` (matérialisé par le magasin, hors périmètre du signal). */
const PLAIN_MODULE: BackendModule = {
  id: 'probeplain',
  migrations: [
    {
      id: 'probeplain.0001_init',
      description: 'Essai D233-RECEPTION-SIGNAL : fichier géré sans locate',
      up(db) {
        db.exec('CREATE TABLE probe_plain_files (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, relative_path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);');
      },
    },
  ],
  replication: {
    replicatedTables: ['probe_plain_files'],
    managedFiles: [{ table: 'probe_plain_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
  },
  tableScopes: { probe_plain_files: { kind: 'project', project: { column: 'project_id' } } },
};

function app(name: string): BackendApp {
  if (!stores.has(name)) stores.set(name, new MemorySecretStore());
  const a = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: stores.get(name)!, modules: [...BACKEND_MODULES, PROBE_MODULE, PLAIN_MODULE] });
  apps.push(a);
  return a;
}
const sync = async (...xs: BackendApp[]) => {
  const out: Array<{ message?: string }> = [];
  for (const x of xs) out.push(await x.call('sync.syncNow'));
  return out;
};
/** Bilan des fichiers du dernier cycle, tel que l'écran le lit. */
const filesOf = async (x: BackendApp) => (await x.call('sync.status')).files!;

interface Montage {
  a: BackendApp;
  b: BackendApp;
  dirB: string;
  outside: string;
  camilleId: string;
  projectId: string;
}
/** Point + poste A (inscrit, qui porte la version et un modèle publié) + poste B (joint). Le chemin de la version est `REL`. */
async function montage(): Promise<Montage> {
  env = testEnv();
  const dirA = join(env.root, 'espaces', 'A');
  const dirB = join(env.root, 'espaces', 'B');
  const a = app('Camille');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  mkdirSync(join(dirA, ...REL.split('/').slice(0, -1)), { recursive: true });
  writeFileSync(join(dirA, ...REL.split('/')), BYTES);
  a.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f1', projectId, REL, SHA, BYTES.length);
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
  const b = app('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  const outside = join(env.root, 'ailleurs');
  mkdirSync(outside);
  return { a, b, dirB, outside, camilleId: camille.id, projectId };
}

const fileB = (m: Montage) => join(m.dirB, ...REL.split('/'));
const docDirB = (m: Montage) => join(m.dirB, 'files', 'documents', 'probe-doc');
/** Le dossier du document sur B devient un lien vers « ailleurs » (jamais présent avant la première réception, ou mis de côté). */
function linkDocDir(m: Montage): void {
  const dir = docDirB(m);
  if (existsSync(dir)) renameSync(dir, join(env.root, `mis-de-cote-${readdirSync(env.root).length}`));
  mkdirSync(dirname(dir), { recursive: true });
  dirLink(m.outside, dir);
}
const treeOf = (dir: string): string[] => readdirSync(dir, { recursive: true }).map(String).sort();
const rowsOfB = (m: Montage) => m.b.requireSession().db.all<{ id: string }>('SELECT id FROM probe_doc_files ORDER BY id');
/** Seconde ligne `v2-note` : déposée au point par A, insérée chez B sans son contenu (B la reçoit par `GET`). */
async function secondRow(m: Montage): Promise<void> {
  const rel2 = REL.replace('v1-note', 'v2-note');
  const dbA = m.a.requireSession().db;
  mkdirSync(dirname(join(env.root, 'espaces', 'A', ...rel2.split('/'))), { recursive: true });
  writeFileSync(join(env.root, 'espaces', 'A', ...rel2.split('/')), V2);
  dbA.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', m.projectId, rel2, V2SHA, V2.length);
  await sync(m.a);
  m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', m.projectId, rel2, V2SHA, V2.length);
}
const ADMITS_WRITE = (path: string) => (statSync(path).mode & 0o222) !== 0;
const FRAGMENT_NON_POSEE = /version non posée à sa place|versions non posées à leur place/;

describe.each(CONTEXTS)('D233-RECEPTION-SIGNAL — %s', (_label, flag, platform) => {
  beforeEach(() => {
    NO_FOLLOW_OPEN.flag = flag;
    RECEPTION_PLACE.platform = platform;
  });

  it.skipIf(dirLinkRefusal !== null)(`(1) dossier du document remplacé par un lien avant la première réception : un signal, rien d’écrit ni de refusé, compte relu après réouverture, retiré au cycle suivant${IGNORE_DIR}`, async () => {
    const m = await montage();
    await sync(m.a);
    linkDocDir(m);
    const out = await sync(m.b);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.unverified).toBeUndefined();
    expect(out[0]!.message).toMatch(FRAGMENT_NON_POSEE);
    expect(out[0]!.message).toMatch(/1 version non posée à sa place : modification gardée, détail dans Fichiers/);
    expect(out[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
    // L'opération reçue n'est pas refusée : la ligne est là, le dossier visé reste vide.
    expect(rowsOfB(m).map((r) => r.id)).toEqual(['f1']);
    expect(treeOf(m.outside)).toEqual([]);
    // Réouverture de l'espace de B (nouvelle instance, mêmes réglages et même coffre) : le compte est relu sans nouveau cycle.
    m.b.dispose();
    const b2 = app('Camille-2');
    await b2.call('workspace.open', { directory: m.dirB });
    await b2.call('access.selectAccount', { accountId: m.camilleId });
    expect((await filesOf(b2)).notPlaced).toBe(1);
    // Lien retiré : au cycle suivant, le compte disparaît et la version est posée, en lecture seule.
    unlinkSync(docDirB(m));
    await sync(b2);
    const after = await filesOf(b2);
    expect(after.notPlaced).toBeUndefined();
    expect(after.unverified).toBeUndefined();
    expect(readFileSync(fileB(m))).toEqual(BYTES);
    expect(ADMITS_WRITE(fileB(m))).toBe(false);
  });

  it.skipIf(dirLinkRefusal !== null)(`(1 b) version déjà posée dont le dossier devient un lien : comptée sans rien de nouveau, puis avec la nouvelle version : toutes les lignes refusées${IGNORE_DIR}`, async () => {
    const m = await montage();
    await sync(m.a);
    await sync(m.b);
    expect(readFileSync(fileB(m))).toEqual(BYTES);
    expect((await filesOf(m.b)).notPlaced).toBeUndefined();
    linkDocDir(m);
    const first = await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBe(1);
    expect(first[0]!.message).toMatch(FRAGMENT_NON_POSEE);
    await secondRow(m);
    const second = await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBe(2);
    expect(second[0]!.message).toMatch(/2 versions non posées à leur place : modifications gardées, détail dans Fichiers/);
    expect(treeOf(m.outside)).toEqual([]);
  });

  it('(2) jonction simulée (chemin réel injecté qui rend un autre chemin, plate-forme win32) : une version non posée', async () => {
    const m = await montage();
    await sync(m.a);
    const docDir = docDirB(m);
    mkdirSync(docDir, { recursive: true });
    RECEPTION_PLACE.platform = 'win32';
    RECEPTION_PLACE.realpath = (p) => (p === docDir ? join(m.outside, 'volume') : realpathSync.native(p));
    await sync(m.b);
    expect(existsSync(fileB(m))).toBe(false);
    expect((await filesOf(m.b)).notPlaced).toBe(1);
    expect(treeOf(m.outside)).toEqual([]);
    RECEPTION_PLACE.realpath = undefined;
    await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBeUndefined();
    expect(readFileSync(fileB(m))).toEqual(BYTES);
  });

  it('(3) pose qui échoue sans lien (création d’un dossier refusée, espion de fs) : une version non posée, posée une fois l’échec levé', async () => {
    const m = await montage();
    await sync(m.a);
    let refused = 0;
    spyFs(['mkdirSync'], (_n, args) => {
      if (String(args[0]).endsWith('probe-doc')) {
        refused += 1;
        throw Object.assign(new Error(`EACCES: permission denied, mkdir '${String(args[0])}'`), { code: 'EACCES' });
      }
    });
    const out = await sync(m.b);
    stopSpies();
    expect(refused).toBeGreaterThan(0);
    expect(existsSync(fileB(m))).toBe(false);
    expect((await filesOf(m.b)).notPlaced).toBe(1);
    expect((await filesOf(m.b)).unverified).toBeUndefined();
    expect(out[0]!.message).toMatch(FRAGMENT_NON_POSEE);
    await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBeUndefined();
    expect(readFileSync(fileB(m))).toEqual(BYTES);
  });


  it('(3 b) deux versions de même empreinte sous un dossier refusé (création refusée, espion de fs) : comptées par chemin, deux versions non posées', async () => {
    const m = await montage();
    await sync(m.a);
    m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', m.projectId, REL.replace('v1-note', 'v2-note'), SHA, BYTES.length);
    let refused = 0;
    spyFs(['mkdirSync'], (_n, args) => {
      if (String(args[0]).endsWith('probe-doc')) {
        refused += 1;
        throw Object.assign(new Error(`EACCES: permission denied, mkdir '${String(args[0])}'`), { code: 'EACCES' });
      }
    });
    const out = await sync(m.b);
    stopSpies();
    expect(refused).toBeGreaterThan(0);
    expect((await filesOf(m.b)).notPlaced).toBe(2);
    expect(out[0]!.message).toMatch(/2 versions non posées à leur place : modifications gardées, détail dans Fichiers/);
    await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBeUndefined();
  });

  it('(3 c) fichier géré sans `locate` dont la pose échoue (espion sur la création du dossier) : ni « non posée » ni « non vérifiée » (hors périmètre du signal)', async () => {
    const m = await montage();
    const rel = 'files/plain/probe/note.txt';
    mkdirSync(join(env.root, 'espaces', 'A', 'files', 'plain', 'probe'), { recursive: true });
    writeFileSync(join(env.root, 'espaces', 'A', ...rel.split('/')), BYTES);
    m.a.requireSession().db.run('INSERT INTO probe_plain_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'p1', m.projectId, rel, SHA, BYTES.length);
    await sync(m.a);
    // Ligne insérée chez B sans son contenu (comme `secondRow`) : B la reçoit par `GET`, puis tente de la matérialiser.
    m.b.requireSession().db.run('INSERT INTO probe_plain_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'p1', m.projectId, rel, SHA, BYTES.length);
    let refused = 0;
    spyFs(['mkdirSync'], (_n, args) => {
      if (String(args[0]).endsWith('probe')) {
        refused += 1;
        throw Object.assign(new Error(`EACCES: permission denied, mkdir '${String(args[0])}'`), { code: 'EACCES' });
      }
    });
    const out = await sync(m.b);
    stopSpies();
    expect(refused).toBeGreaterThan(0);
    expect(existsSync(join(m.dirB, ...rel.split('/')))).toBe(false);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBeUndefined();
    expect(files.unverified).toBeUndefined();
    expect(out[0]!.message ?? '').not.toMatch(/non posée|non vérifiée/);
  });

  it('(4) fichier présent non vérifiable (EBUSY à l’ouverture) : une version non vérifiée, jamais non posée ni « d’un autre contenu » ; rien au cycle suivant', async () => {
    const m = await montage();
    await sync(m.a);
    await sync(m.b);
    // Version restée inscriptible : elle est ouverte à ce cycle (la vérification mémorisée d'un fichier en lecture seule ne l'ouvre pas).
    chmodSync(fileB(m), 0o644);
    const file = fileB(m);
    let refused = 0;
    spyFs(['openSync'], (_n, args) => {
      if (String(args[0]) === file) {
        refused += 1;
        throw ebusy(file);
      }
    });
    const busy = await sync(m.b);
    stopSpies();
    expect(refused).toBeGreaterThan(0);
    const files = await filesOf(m.b);
    expect(files.unverified).toBe(1);
    expect(files.notPlaced).toBeUndefined();
    expect(files.altered).toBe(0);
    expect(busy[0]!.message).toMatch(/1 version non vérifiée à sa place : rien n’a été écrasé, détail dans Fichiers/);
    expect(busy[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
    expect(busy[0]!.message ?? '').not.toMatch(FRAGMENT_NON_POSEE);
    await sync(m.b);
    const next = await filesOf(m.b);
    expect(next.unverified).toBeUndefined();
    expect(next.notPlaced).toBeUndefined();
  });


  it('(4 c) deux fichiers présents de même contenu, EBUSY à l’ouverture : comptés par chemin, deux versions non vérifiées', async () => {
    const m = await montage();
    await sync(m.a);
    const rel2 = REL.replace('v1-note', 'v2-note');
    m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', m.projectId, rel2, SHA, BYTES.length);
    await sync(m.b);
    const file2 = join(m.dirB, ...rel2.split('/'));
    expect(readFileSync(file2)).toEqual(BYTES);
    const files = [fileB(m), file2];
    for (const f of files) chmodSync(f, 0o644);
    let refused = 0;
    spyFs(['openSync'], (_n, args) => {
      if (files.includes(String(args[0]))) {
        refused += 1;
        throw ebusy(String(args[0]));
      }
    });
    const busy = await sync(m.b);
    stopSpies();
    expect(refused).toBeGreaterThanOrEqual(2);
    const got = await filesOf(m.b);
    expect(got.unverified).toBe(2);
    expect(got.notPlaced).toBeUndefined();
    expect(busy[0]!.message).toMatch(/2 versions non vérifiées à leur place : rien n’a été écrasé, détail dans Fichiers/);
  });

  it('(4 b) version posée dont l’ouverture juste après la copie est refusée (EBUSY) : une version non vérifiée, jamais non posée ; vérifiée au cycle suivant', async () => {
    const m = await montage();
    await sync(m.a);
    const file = fileB(m);
    let refused = 0;
    spyFs(['openSync'], (_n, args) => {
      if (String(args[0]) === file) {
        refused += 1;
        throw ebusy(file);
      }
    });
    const busy = await sync(m.b);
    stopSpies();
    expect(refused).toBeGreaterThan(0);
    const files = await filesOf(m.b);
    expect(files.unverified).toBe(1);
    expect(files.notPlaced).toBeUndefined();
    expect(busy[0]!.message ?? '').not.toMatch(FRAGMENT_NON_POSEE);
    expect(readFileSync(file)).toEqual(BYTES);
    await sync(m.b);
    const next = await filesOf(m.b);
    expect(next.unverified).toBeUndefined();
    expect(next.notPlaced).toBeUndefined();
    expect(ADMITS_WRITE(file)).toBe(false);
  });

  it.skipIf(linkRefusal !== null)(`(5) fichier présent remplacé par un lien : « d’un autre contenu » seulement, aucun des deux nouveaux champs${IGNORE}`, async () => {
    const m = await montage();
    await sync(m.a);
    mkdirSync(dirname(fileB(m)), { recursive: true });
    const secret = join(m.outside, 'secret.txt');
    writeFileSync(secret, BYTES);
    symlinkSync(secret, fileB(m));
    const out = await sync(m.b);
    expect(out[0]!.message).toMatch(/d’un autre contenu/);
    expect(lstatSync(fileB(m)).isSymbolicLink()).toBe(true);
    const files = await filesOf(m.b);
    expect(files.altered).toBe(1);
    expect(files.notPlaced).toBeUndefined();
    expect(files.unverified).toBeUndefined();
    expect(out[0]!.message ?? '').not.toMatch(FRAGMENT_NON_POSEE);
  });

  it.skipIf(dirLinkRefusal !== null)(`(6) version de modèle dont le dossier est refusé : comptée${IGNORE_DIR}`, async () => {
    const m = await montage();
    await sync(m.a);
    const templates = m.b.requireSession().db.all<{ relative_path: string }>('SELECT relative_path FROM document_template_versions');
    expect(templates.length).toBeGreaterThan(0);
    const dirs = new Set(templates.map((t) => t.relative_path.split('/').slice(0, 4).join('/')));
    expect([...dirs]).toHaveLength(1);
    const dir = join(m.dirB, ...[...dirs][0]!.split('/'));
    expect([...dirs][0]).toMatch(/^files\/documents\/modeles\/[^/]+$/);
    if (existsSync(dir)) removeTreeSync(dir);
    mkdirSync(dirname(dir), { recursive: true });
    dirLink(m.outside, dir);
    await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBe(templates.length);
    expect(treeOf(m.outside)).toEqual([]);
    // La version du document, elle, est posée : le cycle continue pour les autres versions.
    expect(readFileSync(fileB(m))).toEqual(BYTES);
    unlinkSync(dir);
    await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBeUndefined();
  });

  it('(7) deux versions sous un même dossier refusé (verdict gardé le temps de l’appel) : deux versions non posées', async () => {
    const m = await montage();
    await sync(m.a);
    const versions = dirname(fileB(m));
    m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', m.projectId, REL.replace('v1-note', 'v2-note'), SHA, BYTES.length);
    mkdirSync(versions, { recursive: true });
    RECEPTION_PLACE.platform = 'win32';
    RECEPTION_PLACE.realpath = (p) => (p === versions ? join(m.outside, 'volume') : realpathSync.native(p));
    await sync(m.b);
    expect(readdirSync(versions)).toEqual([]);
    expect((await filesOf(m.b)).notPlaced).toBe(2);
    RECEPTION_PLACE.realpath = undefined;
    await sync(m.b);
    expect((await filesOf(m.b)).notPlaced).toBeUndefined();
    expect(readdirSync(versions).sort()).toEqual(['v1-note.txt', 'v2-note.txt']);
  });

  /**
   * Autre poste simulé : juste avant la copie de `copyFileAtomic` (création du dossier de la version), il pose lui-même à ce chemin
   * `pose` (des octets, ou ce que fait la fonction : un lien…). `ensuite` (cas 9 c et 9 d) pose avant le cycle des espions qui
   * n’agissent qu’une fois la pose faite (`posee()`) : ils visent le second relevé de la pose qui échoue.
   */
  async function courseAvecAutrePoste(pose: Buffer | ((file: string, m: Montage) => void), ensuite?: (file: string, posee: () => boolean) => void): Promise<{ m: Montage; out: Array<{ message?: string }>; injected: number }> {
    const m = await montage();
    await sync(m.a);
    const file = fileB(m);
    let injected = 0;
    let busy = false;
    spyFs(['mkdirSync'], (_n, args) => {
      if (busy || injected > 0 || !String(args[0]).endsWith('versions')) return;
      busy = true;
      try {
        realFs.mkdirSync!(dirname(file), { recursive: true });
        if (Buffer.isBuffer(pose)) writeFileSync(file, pose);
        else pose(file, m);
        injected += 1;
      } finally {
        busy = false;
      }
    });
    ensuite?.(file, () => injected > 0);
    const out = await sync(m.b);
    stopSpies();
    return { m, out, injected };
  }

  /**
   * Refuse (`EIO`) le `rang`-ième `fstat` du premier descripteur ouvert sur `file` une fois la pose faite : une erreur levée par le
   * second relevé lui-même (`presentHasContent`, au relevé de la taille). `openNoFollowSync` fait déjà un `fstat` sans le drapeau.
   */
  function refuseFstat(file: string, posee: () => boolean, rang: number): () => boolean {
    const open = realFs.openSync!;
    const fstat = realFs.fstatSync!;
    let fd = -1;
    let seen = 0;
    realFs.openSync = (...args: unknown[]) => {
      const got = open.apply(realFs, args) as number;
      if (fd === -1 && posee() && String(args[0]) === file) fd = got;
      return got;
    };
    realFs.fstatSync = (...args: unknown[]) => {
      if (fd !== -1 && args[0] === fd && ++seen === rang) throw Object.assign(new Error('EIO: i/o error, fstat'), { code: 'EIO' });
      return fstat.apply(realFs, args);
    };
    unspy.push(() => {
      realFs.openSync = open;
      realFs.fstatSync = fstat;
    });
    nodeModule.syncBuiltinESMExports();
    return () => seen >= rang;
  }

  it('(9) course de deux postes sur le même dossier : l’autre poste pose la même version pendant la copie : rien n’est compté « non posée », ni « non vérifiée »', async () => {
    const { m, out, injected } = await courseAvecAutrePoste(BYTES);
    expect(injected).toBe(1);
    expect(readFileSync(fileB(m))).toEqual(BYTES);
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBeUndefined();
    expect(files.unverified).toBeUndefined();
    expect(files.altered).toBe(0);
    expect(out[0]!.message ?? '').not.toMatch(/non posée|non vérifiée|d’un autre contenu/);
    await sync(m.b);
    expect(Object.keys(await filesOf(m.b))).not.toContain('notPlaced');
  });

  it('(9 b) course de deux postes : l’autre poste pose un AUTRE contenu pendant la copie : « d’un autre contenu », jamais « non posée »', async () => {
    const other = Buffer.from('CONTENU D’UN AUTRE POSTE');
    const { m, out, injected } = await courseAvecAutrePoste(other);
    expect(injected).toBe(1);
    expect(readFileSync(fileB(m))).toEqual(other);
    const files = await filesOf(m.b);
    expect(files.altered).toBe(1);
    expect(files.notPlaced).toBeUndefined();
    expect(files.unverified).toBeUndefined();
    expect(out[0]!.message).toMatch(/d’un autre contenu/);
    expect(out[0]!.message ?? '').not.toMatch(FRAGMENT_NON_POSEE);
  });

  it('(9 c) course de deux postes : l’autre poste pose la même version, puis son ouverture est refusée (EBUSY) au second relevé : une version non vérifiée, jamais « non posée » ni « d’un autre contenu »', async () => {
    let refused = 0;
    const { m, out, injected } = await courseAvecAutrePoste(BYTES, (file, posee) => {
      spyFs(['openSync'], (_n, args) => {
        if (posee() && String(args[0]) === file) {
          refused += 1;
          throw ebusy(file);
        }
      });
    });
    expect(injected).toBe(1);
    expect(refused).toBeGreaterThan(0);
    const files = await filesOf(m.b);
    expect(files.unverified).toBe(1);
    expect(files.notPlaced).toBeUndefined();
    expect(files.altered).toBe(0);
    expect(out[0]!.message).toMatch(/1 version non vérifiée à sa place : rien n’a été écrasé, détail dans Fichiers/);
    expect(out[0]!.message ?? '').not.toMatch(FRAGMENT_NON_POSEE);
    expect(out[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
    expect(readFileSync(fileB(m))).toEqual(BYTES);
    await sync(m.b);
    const next = await filesOf(m.b);
    expect(next.unverified).toBeUndefined();
    expect(next.notPlaced).toBeUndefined();
  });

  it('(9 d) course de deux postes, puis une erreur levée par le second relevé lui-même (fstat refusé) : une version non posée, aucune exception ne sort du cycle', async () => {
    let refusedAt: () => boolean = () => false;
    const { m, out, injected } = await courseAvecAutrePoste(BYTES, (file, posee) => {
      refusedAt = refuseFstat(file, posee, flag !== 0 ? 2 : 3);
    });
    expect(injected).toBe(1);
    expect(refusedAt()).toBe(true);
    expect(out[0]).toMatchObject({ ok: true });
    const files = await filesOf(m.b);
    expect(files.notPlaced).toBe(1);
    expect(files.unverified).toBeUndefined();
    expect(files.altered).toBe(0);
    expect(out[0]!.message).toMatch(/1 version non posée à sa place : modification gardée, détail dans Fichiers/);
    // La version de l'autre poste reste telle quelle ; au cycle suivant, relevée par le chemin ordinaire : rien n'est compté.
    expect(readFileSync(fileB(m))).toEqual(BYTES);
    await sync(m.b);
    const next = await filesOf(m.b);
    expect(next.notPlaced).toBeUndefined();
    expect(next.unverified).toBeUndefined();
  });

  it.skipIf(linkRefusal !== null)(`(9 e) course de deux postes : un lien est posé au chemin pendant la copie (vers un fichier de même contenu hors de la racine) : « d’un autre contenu » comme au chemin ordinaire, jamais « non posée » ; rien lu ni touché à travers le lien${IGNORE}`, async () => {
    let target = '';
    const { m, out, injected } = await courseAvecAutrePoste((file, mm) => {
      target = join(mm.outside, 'cible.txt');
      writeFileSync(target, BYTES);
      chmodSync(target, 0o644);
      symlinkSync(target, file);
    });
    expect(injected).toBe(1);
    expect(lstatSync(fileB(m)).isSymbolicLink()).toBe(true);
    const files = await filesOf(m.b);
    expect(files.altered).toBe(1);
    expect(files.notPlaced).toBeUndefined();
    expect(files.unverified).toBeUndefined();
    expect(out[0]!.message).toMatch(/d’un autre contenu/);
    expect(out[0]!.message ?? '').not.toMatch(FRAGMENT_NON_POSEE);
    expect(ADMITS_WRITE(target)).toBe(true);
    // Cycle suivant : le même lien, relevé cette fois par le chemin ordinaire, est compté de la même façon.
    await sync(m.b);
    const next = await filesOf(m.b);
    expect({ altered: next.altered, notPlaced: next.notPlaced, unverified: next.unverified }).toEqual({ altered: files.altered, notPlaced: files.notPlaced, unverified: files.unverified });
    expect(ADMITS_WRITE(target)).toBe(true);
    expect(readFileSync(target)).toEqual(BYTES);
  });

  it.skipIf(dirLinkRefusal !== null)(`(10) version née sur ce poste, dossier du document remplacé par un lien : une version non posée, message sans « reçue »${IGNORE_DIR}`, async () => {
    const m = await montage();
    await sync(m.a);
    const dirA = join(env.root, 'espaces', 'A', 'files', 'documents', 'probe-doc');
    renameSync(dirA, join(env.root, 'mis-de-cote-auteur'));
    dirLink(m.outside, dirA);
    const out = await sync(m.a);
    expect((await filesOf(m.a)).notPlaced).toBe(1);
    expect(out[0]!.message).toMatch(/1 version non posée à sa place : modification gardée, détail dans Fichiers/);
    expect(out[0]!.message ?? '').not.toMatch(/version reçue|modification reçue/);
    expect(treeOf(m.outside)).toEqual([]);
  });

  it('(8) cas sain : une version de document et une version de modèle posées, puis un second cycle sur des fichiers déjà présents et vérifiés : aucun des deux champs', async () => {
    const m = await montage();
    await sync(m.a);
    const templates = m.b.requireSession().db.all<{ relative_path: string }>('SELECT relative_path FROM document_template_versions');
    expect(templates.length).toBeGreaterThan(0);
    // Le modèle est retiré de B (s'il y était déjà posé) : il est reçu et posé à ce premier cycle, comme la version du document.
    for (const t of templates) {
      const path = join(m.dirB, ...t.relative_path.split('/'));
      if (existsSync(path)) {
        chmodSync(path, 0o644);
        unlinkSync(path);
      }
    }
    const first = await sync(m.b);
    const one = await filesOf(m.b);
    expect(one.materialized).toBeGreaterThanOrEqual(2);
    expect(one.notPlaced).toBeUndefined();
    expect(one.unverified).toBeUndefined();
    expect(first[0]!.message ?? '').not.toMatch(/non posée|non vérifiée|non vérifiées/);
    expect(readFileSync(fileB(m))).toEqual(BYTES);
    for (const t of templates) expect(existsSync(join(m.dirB, ...t.relative_path.split('/')))).toBe(true);
    await sync(m.b);
    const two = await filesOf(m.b);
    expect(two.notPlaced).toBeUndefined();
    expect(two.unverified).toBeUndefined();
    expect(two.altered).toBe(0);
    await sync(m.b);
    expect(Object.keys(await filesOf(m.b))).not.toContain('notPlaced');
  });
});
