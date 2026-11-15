/**
 * D231-RECEPTION-PLACE (UC-42, UC-26 ; décision du propriétaire du 2026-11-15, D-226 point 8, option (a) ; D-231) — revue I3 de
 * D229-COPIES-SANS-LIEN : la version reçue (document ou modèle, fichier géré à `locate`) n'est jamais posée à travers un lien
 * ni une jonction, et rien n'est lu à travers un lien.
 * - (1) dossier du chemin (ou de ses versions) remplacé par un lien vers un dossier hors de l'espace avant la réception : rien
 *   n'est écrit dans le dossier visé, le fichier est posé à la passe suivante une fois le dossier remis ;
 * - (2) jonction simulée (chemin réel injecté qui rend un autre chemin, plate-forme 'win32') : même refus ; casse différente
 *   sous 'win32' ou forme NFD sous 'darwin' : posé (jamais un faux refus) ; chemin réel qui ne se relève pas : posé ;
 * - (3) fichier déjà présent remplacé par un lien (même sans cible) : jamais lu, signalé comme différent, jamais suivi ;
 * - (4) cas sain : posé, en lecture seule, même empreinte — avec un « Dossier des documents » réglé (racine hors de l'espace)
 *   et sans réglage (dossier de l'espace) ;
 * - (5) Windows réel seulement : jonction vers un chemin de volume (`mountvol` + `mklink /J`).
 * Relance 1 (revue adverse) :
 * - (6) fichier déjà présent dont un DOSSIER du chemin est un lien : jamais lu (ni par la réception, ni par la « reprise de
 *   l'existant » du dépôt de `contents.ts`), refus silencieux ; preuve : date d'accès du fichier visé et espion sur `fs` ;
 * - (7) « Dossier des documents » réglé qui est lui-même un lien ou une jonction, chemin réel qui réécrit le début de chaque
 *   chemin (nom court 8.3, lecteur associé) : posé, jamais un faux refus ; dossier créé par la pose puis relu ; chemin hors
 *   de la racine : rien d'écrit ;
 * - (8) lecture seule : jamais un `chmod` par chemin sur la version, remise par descripteur si elle a disparu (attribut commun
 *   aux liens physiques, retiré par libuv sous Windows sur un volume sans suppression POSIX).
 * Relance 2 (seconde revue adverse) :
 * - (9) lien posé pendant la vérification de la version publiée, ou du fichier déjà présent : ouverture unique sans suivi,
 *   identité (dev, ino) recoupée avec le relevé `lstat` ; cible jamais lue, ni protégée (mode et date d'accès inchangés) ;
 * - (10) dépôt d'un contenu inconnu du point, lien ou dossier refusé au chemin : la ligne reste « en attente » (l'opération qui la
 *   porte est retenue), jamais « introuvable » ;
 * - (11) lecture seule : remise par descripteur d'une version de même contenu restée inscriptible, et reprise d'un échec de la remise ;
 * - (12) coût : un dossier du chemin n'est relevé qu'une fois par appel de la réception, jamais gardé d'un cycle à l'autre.
 * Relance 3 (troisième revue adverse) :
 * - (13) dossier remplacé entre deux lignes d'un même appel (lien, ou autre dossier d'une autre identité) : le `lstat` de chaque
 *   niveau est refait à chaque marche ; rien n'est écrit, lu, protégé ni rangé au magasin à travers lui, à la pose, à la lecture
 *   et au dépôt ; verdict de refus gardé pour la seconde version d'un même dossier ;
 * - (14) tampon de la vérification mémorisée avec identité et date de changement d'état : autre fichier ordinaire de même
 *   taille et date, lien physique vers un fichier hors de la racine : relus, jamais pris pour la version ni protégés ;
 * - (15) version déjà vérifiée et en lecture seule : aucune ouverture ; ouverture refusée pour une autre raison qu'un lien
 *   (EBUSY) : rien n'est signalé, vérifiée au cycle suivant ;
 * - (16) lecture seule posée par le descripteur seulement : remise échouée sur la version elle-même, ou volume qui refuse chmod :
 *   la version est posée, reprise à un cycle suivant (les deux jouées sur l'inode de la version, jamais sur un autre fichier) ;
 * - (17) dépôt, reprise de l'existant : fichier ouvert sans suivi, copié dans un temporaire privé, rangé depuis lui ; lien posé au
 *   premier accès : cible ni lue ni rangée.
 * Deux contextes comme les essais D-229 : drapeau de la plate-forme, et Windows simulé (`NO_FOLLOW_OPEN.flag = 0`, plate-forme
 * injectée 'win32'). Les réglages passent par `RECEPTION_PLACE` (jamais une variable d'environnement). Même montage que
 * `collab-doc-sondes.test.ts` (deux postes et un point réel).
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import type { Server } from 'node:http';
import { createRequire } from 'node:module';
import nodeModule from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { resolveDocumentPath } from '../../src/backend/modules/documents/folder';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RECEPTION_PLACE } from '../../src/backend/modules/sync/contents';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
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
/** Deux sondes : lien de fichier (essais du fichier présent ; refusé sous Windows sans droits) et jonction de dossier (essais des dossiers ; possible sans droits). */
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

/**
 * Espion sur `fs` (les modules du produit importent les fonctions nommées de `node:fs` : on les remplace sur le module puis
 * `syncBuiltinESMExports`). Chaque appel est consigné avec son premier argument ; `around` peut agir avant l'appel réel.
 */
const realFs = createRequire(import.meta.url)('node:fs') as Record<string, (...a: unknown[]) => unknown>;
const unspy: Array<() => void> = [];
const realChmod = chmodSync;
const realUnlink = unlinkSync;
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
/** Lectures de contenu : jamais le fichier visé par un lien, ni un chemin passant par le lien. */
const READS = ['statSync', 'openSync', 'createReadStream', 'readFileSync'] as const;
const touching = (calls: Array<{ fn: string; path: string }>, ...paths: string[]) => calls.filter((c) => paths.some((p) => c.path === p || c.path.startsWith(p + sep)));

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const apps: BackendApp[] = [];

afterEach(async () => {
  stopSpies();
  locateOutside = null;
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
  for (const a of apps.splice(0)) a.dispose();
  env?.cleanup();
});

const BYTES = Buffer.from('CONTENU DE LA VERSION REÇUE');
const SHA = createHash('sha256').update(BYTES).digest('hex');
let rel = 'files/documents/probe-doc/versions/v1-note.txt';
/** Essai du chemin hors de la racine : `locate` rend un chemin hors du « Dossier des documents » et de l'espace. */
let locateOutside: string | null = null;

/** Module d'essai : une table répliquée dont les lignes désignent des fichiers sous `files/documents/` (comme `document_versions`). */
const PROBE_MODULE: BackendModule = {
  id: 'probedocs',
  migrations: [
    {
      id: 'probedocs.0001_init',
      description: 'Essai D231-RECEPTION-PLACE : fichiers gérés rangés sous files/documents',
      up(db) {
        db.exec('CREATE TABLE probe_doc_files (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, relative_path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);');
      },
    },
  ],
  replication: {
    replicatedTables: ['probe_doc_files'],
    managedFiles: [{ table: 'probe_doc_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: (session, relativePath) => (locateOutside !== null ? join(locateOutside, 'v1-note.txt') : resolveDocumentPath(session.db, session.info.directory, relativePath)) }],
  },
  tableScopes: { probe_doc_files: { kind: 'project', project: { column: 'project_id' } } },
};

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
function app(name: string): BackendApp {
  const a = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: withContexts([...BACKEND_MODULES, PROBE_MODULE]) });
  apps.push(a);
  return a;
}
const sync = async (...xs: BackendApp[]) => {
  const out: Array<{ message?: string }> = [];
  for (const x of xs) out.push(await x.call('sync.syncNow'));
  return out;
};

interface Montage {
  a: BackendApp;
  b: BackendApp;
  dirB: string;
  outside: string;
}
/** Point + poste A (inscrit, qui porte la version) + poste B (joint). Le chemin de la version est `rel`. */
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
  mkdirSync(join(dirA, ...rel.split('/').slice(0, -1)), { recursive: true });
  writeFileSync(join(dirA, ...rel.split('/')), BYTES);
  a.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f1', projectId, rel, SHA, BYTES.length);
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
  return { a, b, dirB, outside };
}

/** Racine de B : son espace, ou un « Dossier des documents » réglé hors de l'espace (la version est alors sous `racine/<reste du chemin>`). */
type Root = 'espace' | 'dossier';
async function rootOfB(m: Montage, kind: Root, linked = false): Promise<{ root: string; file: string }> {
  const sub = rel.split('/');
  if (kind === 'espace') return { root: m.dirB, file: join(m.dirB, ...sub) };
  // `linked` : le « Dossier des documents » réglé est lui-même un lien (jonction) vers un vrai dossier (R1 de la revue).
  const shared = join(env.root, 'partage-B');
  if (linked) {
    const real = join(env.root, 'partage-reel');
    mkdirSync(real, { recursive: true });
    dirLink(real, shared);
  } else mkdirSync(shared, { recursive: true });
  // La version est d'abord posée dans l'espace de B (premier cycle), puis copiée au dossier réglé (P4B) ; les deux sont retirées.
  await sync(m.a, m.b);
  expect(await m.b.call('documents.setFolder', { folderPath: shared })).toMatchObject({ status: 'reachable' });
  const file = join(shared, ...sub.slice(2));
  expect(readFileSync(file)).toEqual(BYTES);
  unlinkSync(file);
  unlinkSync(join(m.dirB, ...sub));
  return { root: shared, file };
}
const dirLink = (target: string, link: string) => symlinkSync(target, link, 'junction');
/** Contenu de la version retiré du magasin de B (la ligne est là, le contenu manque : « reprise de l'existant » du dépôt). */
function dropFromStore(m: Montage, sha256: string): void {
  const stored = join(m.dirB, 'files', '.contents', sha256);
  chmodSync(stored, 0o644);
  unlinkSync(stored);
}
const storeOf = (m: Montage): string[] => readdirSync(join(m.dirB, 'files', '.contents')).sort();
/** Fichier hors de l'espace, de date d'accès ancienne : une lecture la ferait changer (jamais l'unique preuve : voir l'espion). */
function secretFile(path: string, bytes: Buffer): { before: Stats } {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  utimesSync(path, new Date('2001-01-01T00:00:00Z'), new Date('2001-01-01T00:00:00Z'));
  return { before: statSync(path) };
}
const treeOf = (dir: string): string[] => readdirSync(dir, { recursive: true }).map(String).sort();

/** Seconde version (relance 3) : contenu propre, jamais reçu par B avant le cycle ; date ancienne d'une cible hors de la racine. */
const V2 = Buffer.from('SECONDE VERSION, CONTENU PROPRE');
const V2SHA = createHash('sha256').update(V2).digest('hex');
const OLD = new Date('2001-01-01T00:00:00Z');
/** Seconde ligne `v2-note` : déposée au point par A, insérée chez B sans son contenu (B la reçoit par `GET`, au même appel que la première). */
async function secondRow(m: Montage): Promise<void> {
  const rel2 = rel.replace('v1-note', 'v2-note');
  const dbA = m.a.requireSession().db;
  const pid = dbA.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
  writeFileSync(join(env.root, 'espaces', 'A', ...rel2.split('/')), V2);
  dbA.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, V2SHA, V2.length);
  await sync(m.a);
  m.b.requireSession().db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, V2SHA, V2.length);
}
/**
 * Course simulée entre deux lignes d'un même appel : au début du `GET` de la seconde ligne (premier temporaire privé), la
 * première version est déjà posée ; un membre remplace alors le dossier des versions par un lien vers « ailleurs ».
 */
function swapWhenSecondRowIsReceived(m: Montage, file: string): () => boolean {
  const versions = dirname(file);
  let swapped = false;
  spyFs(['mkdtempSync'], (_n, args) => {
    if (!swapped && String(args[0]).includes('pos-') && existsSync(file)) {
      swapped = true;
      renameSync(versions, join(env.root, 'versions-mises-de-cote'));
      dirLink(m.outside, versions);
    }
  });
  return () => swapped;
}

describe.each(CONTEXTS)('D231-RECEPTION-PLACE — %s', (_label, flag, platform) => {
  beforeEach(() => {
    rel = 'files/documents/probe-doc/versions/v1-note.txt';
    NO_FOLLOW_OPEN.flag = flag;
    RECEPTION_PLACE.platform = platform;
  });

  describe.each([['dossier de l’espace', 'espace'], ['« Dossier des documents » réglé hors de l’espace', 'dossier']] as const)('racine : %s', (_r, kind) => {
    /** Dossier du document (premier niveau sous `probe-doc`) et dossier des versions, sous la racine. */
    const levels = (root: string) => {
      const segs = (kind === 'espace' ? rel : rel.split('/').slice(2).join('/')).split('/');
      const at = kind === 'espace' ? 3 : 1;
      return [join(root, ...segs.slice(0, at)), join(root, ...segs.slice(0, at + 1))] as const;
    };

    it('cas sain : posé en lecture seule, même empreinte, dossiers créés', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      expect(existsSync(file)).toBe(false);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(SHA);
      expect(statSync(file).mode & 0o222).toBe(0);
      expect(lstatSync(file).isSymbolicLink()).toBe(false);
    });

    it.skipIf(dirLinkRefusal !== null)(`dossier du document remplacé par un lien vers un dossier hors de l’espace : rien d’écrit dans le dossier visé, posé une fois remis${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir] = levels(root);
      if (existsSync(docDir)) removeTreeSync(docDir);
      mkdirSync(join(docDir, '..'), { recursive: true });
      dirLink(m.outside, docDir);
      await sync(m.b);
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      expect(lstatSync(docDir).isSymbolicLink()).toBe(true);
      unlinkSync(docDir);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it.skipIf(dirLinkRefusal !== null)(`dossier remplacé par un lien alors que le chemin réel ne se relève pas : refusé par le relevé du lien lui-même${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir] = levels(root);
      if (existsSync(docDir)) removeTreeSync(docDir);
      mkdirSync(join(docDir, '..'), { recursive: true });
      dirLink(m.outside, docDir);
      RECEPTION_PLACE.realpath = () => {
        throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      };
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      unlinkSync(docDir);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it.skipIf(dirLinkRefusal !== null)(`dossier des versions remplacé par un lien vers un dossier hors de l’espace : même refus${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir, versions] = levels(root);
      mkdirSync(docDir, { recursive: true });
      if (existsSync(versions)) removeTreeSync(versions);
      dirLink(m.outside, versions);
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      unlinkSync(versions);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('jonction simulée (chemin réel injecté qui rend un autre chemin, plate-forme win32) : même refus, posé une fois remis', async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir] = levels(root);
      mkdirSync(docDir, { recursive: true });
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (p === docDir ? join(m.outside, 'volume') : realpathSync.native(p));
      await sync(m.b);
      expect(existsSync(file)).toBe(false);
      expect(treeOf(m.outside)).toEqual([]);
      RECEPTION_PLACE.realpath = undefined;
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('casse différente sous win32 : posé, jamais un faux refus', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => realpathSync.native(p).toUpperCase();
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('chemin réel qui ne se relève pas : posé, jamais un faux refus', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      RECEPTION_PLACE.realpath = () => {
        throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      };
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it.skipIf(linkRefusal !== null)(`fichier déjà présent remplacé par un lien vers un fichier hors de l’espace : jamais lu, signalé comme différent${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      mkdirSync(join(file, '..'), { recursive: true });
      // Le fichier visé a le BON contenu : lu à travers le lien, la version aurait paru présente (jamais signalée).
      const secret = join(m.outside, 'secret.txt');
      writeFileSync(secret, BYTES);
      utimesSync(secret, new Date('2001-01-01T00:00:00Z'), new Date('2001-01-01T00:00:00Z'));
      const before = statSync(secret);
      symlinkSync(secret, file);
      const calls = spyFs(READS);
      const out = await sync(m.b);
      stopSpies();
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
      const after = statSync(secret);
      // Preuve de non-lecture : ni la réception, ni la « reprise de l'existant » du dépôt (`ManagedFiles.deposit`, qui rangeait le
      // contenu visé au magasin) n'ouvrent la cible, dans les deux racines ; le contenu étant identique, lu il aurait paru présent.
      expect(after.atimeMs).toBe(before.atimeMs);
      expect(touching(calls, file, secret)).toEqual([]);
      expect(after.mode & 0o777).toBe(before.mode & 0o777);
      expect(readFileSync(secret)).toEqual(BYTES);
    });

    it.skipIf(linkRefusal !== null)(`fichier déjà présent remplacé par un lien sans cible : signalé comme différent, jamais suivi ni écrit${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      mkdirSync(join(file, '..'), { recursive: true });
      const target = join(m.outside, 'absent.txt');
      symlinkSync(target, file);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
      expect(existsSync(target)).toBe(false);
    });

    for (const [label, bytes] of [['même contenu', BYTES], ['autre contenu', Buffer.from('AUTRE CONTENU, JAMAIS LU')]] as const) {
      it.skipIf(dirLinkRefusal !== null)(`(relance 1) fichier déjà présent dont un dossier du chemin est un lien (${label}) : jamais lu, refus silencieux, posé une fois remis${IGNORE_DIR}`, async () => {
        const m = await montage();
        const { root, file } = await rootOfB(m, kind);
        await sync(m.a);
        const [docDir] = levels(root);
        // « ailleurs » contient déjà la version (versions/v1-note.txt) : lue à travers le lien, elle paraîtrait présente.
        const target = join(m.outside, 'versions', 'v1-note.txt');
        const { before } = secretFile(target, bytes);
        if (existsSync(docDir)) removeTreeSync(docDir);
        mkdirSync(join(docDir, '..'), { recursive: true });
        dirLink(m.outside, docDir);
        const calls = spyFs(READS);
        const out = await sync(m.b);
        stopSpies();
        expect(statSync(target).atimeMs).toBe(before.atimeMs);
        expect(touching(calls, docDir, m.outside)).toEqual([]);
        expect(out[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
        expect(treeOf(m.outside)).toEqual(['versions', join('versions', 'v1-note.txt')]);
        expect(readFileSync(target)).toEqual(bytes);
        unlinkSync(docDir);
        await sync(m.b);
        expect(readFileSync(file)).toEqual(BYTES);
        expect(statSync(file).mode & 0o222).toBe(0);
      });
    }

    it.skipIf(linkRefusal !== null)(`(relance 1, dépôt) fichier remplacé par un lien alors que le contenu manque au magasin : jamais lu ni rangé au magasin${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      dropFromStore(m, SHA);
      unlinkSync(file);
      const secretBytes = Buffer.from('CONTENU HORS DE L’ESPACE, JAMAIS RANGÉ');
      const secret = join(m.outside, 'secret.txt');
      const { before } = secretFile(secret, secretBytes);
      symlinkSync(secret, file);
      const calls = spyFs(READS);
      await sync(m.b);
      stopSpies();
      expect(statSync(secret).atimeMs).toBe(before.atimeMs);
      expect(touching(calls, file, secret)).toEqual([]);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secretBytes).digest('hex'));
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 1, dépôt) dossier du chemin remplacé par un lien alors que le contenu manque au magasin : jamais lu ni rangé au magasin${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      dropFromStore(m, SHA);
      const [docDir] = levels(root);
      const secretBytes = Buffer.from('CONTENU HORS DE L’ESPACE, JAMAIS RANGÉ');
      const secret = join(m.outside, 'versions', 'v1-note.txt');
      const { before } = secretFile(secret, secretBytes);
      unlinkSync(file);
      removeTreeSync(docDir);
      dirLink(m.outside, docDir);
      const calls = spyFs(READS);
      await sync(m.b);
      stopSpies();
      expect(statSync(secret).atimeMs).toBe(before.atimeMs);
      expect(touching(calls, docDir, m.outside)).toEqual([]);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secretBytes).digest('hex'));
    });

    it('(relance 1) lecture seule : jamais un chmod par chemin sur la version, posée en lecture seule', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const calls = spyFs(['chmodSync']);
      await sync(m.b);
      stopSpies();
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
      expect(calls.filter((c) => c.path === file)).toEqual([]);
    });

    it('(relance 1) lecture seule perdue à la publication (libuv sous Windows : attribut commun aux liens physiques) : remise par descripteur', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      // Simulation de libuv : avant de supprimer le temporaire, il retire la lecture seule de l'inode commun aux deux liens.
      const calls = spyFs(['unlinkSync'], (_n, args) => {
        if (String(args[0]).endsWith('.project-os-tmp')) realChmod(String(args[0]), 0o644);
      });
      await sync(m.b);
      stopSpies();
      expect(calls.some((c) => c.path.endsWith('.project-os-tmp'))).toBe(true);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
    });

    it.skipIf(linkRefusal !== null)(`(relance 1) lien posé à la place de la version entre sa publication et son relevé : jamais lu ni touché${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const secret = join(m.outside, 'secret.txt');
      const { before } = secretFile(secret, Buffer.from('CONTENU HORS DE L’ESPACE, JAMAIS LU'));
      // Course simulée : au retrait du temporaire (juste après la publication), un membre remplace la version par un lien.
      let swapped = false;
      const calls = spyFs(['unlinkSync', ...READS], (name, args) => {
        if (name === 'unlinkSync' && !swapped && String(args[0]).endsWith('.project-os-tmp')) {
          swapped = true;
          realUnlink(file);
          symlinkSync(secret, file);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
      expect(statSync(secret).atimeMs).toBe(before.atimeMs);
      expect(touching(calls.filter((c) => READS.includes(c.fn as (typeof READS)[number])), file, secret)).toEqual([]);
    });

    it('(relance 1) dossier du chemin créé par la pose puis relu : jonction simulée sur un dossier absent avant la pose, rien posé', async () => {
      const m = await montage();
      const { root, file } = await rootOfB(m, kind);
      await sync(m.a);
      const [docDir, versions] = levels(root);
      mkdirSync(docDir, { recursive: true });
      if (existsSync(versions)) removeTreeSync(versions);
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (p === versions ? join(m.outside, 'volume') : realpathSync.native(p));
      await sync(m.b);
      expect(existsSync(file)).toBe(false);
      expect(treeOf(m.outside)).toEqual([]);
      RECEPTION_PLACE.realpath = undefined;
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('(relance 1) chemin réel qui réécrit le début de chaque chemin (nom court 8.3, lecteur associé, /var devenu /private/var) : posé, jamais un faux refus', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const base = realpathSync.native(env.root);
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => realpathSync.native(p).replace(base, join(base, 'NOM-LONG'));
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(statSync(file).mode & 0o222).toBe(0);
    });

    it('(relance 1) chemin hors de la racine (le « Dossier des documents » a changé entre la ligne et la pose) : rien d’écrit', async () => {
      const m = await montage();
      await rootOfB(m, kind);
      await sync(m.a);
      const hors = join(env.root, 'hors-racine');
      locateOutside = hors;
      await sync(m.b);
      expect(existsSync(hors)).toBe(false);
      expect(treeOf(env.root)).not.toContain('hors-racine');
    });

    /** Date fixe (secondes entières) posée sur la version et sur la cible du lien : seule l'identité de l'inode les distingue. */
    const STAMP = new Date('2001-01-01T00:00:00Z');
    const ADMITS_WRITE = (path: string) => (statSync(path).mode & 0o222) !== 0;
    for (const [label, twin] of [['cible d’un autre inode, même taille et même date', false], ['cible : un autre nom du même inode (lien physique)', true]] as const) {
      // Le lien physique n'est refusé que par l'ouverture sans suivi (`O_NOFOLLOW`) : le contexte « Windows simulé » ne le voit pas (limite écrite en D-229).
      it.skipIf(linkRefusal !== null || (twin && flag === 0))(`(relance 2) lien posé pendant la vérification de la version publiée (${label}) : jamais lu, jamais protégé à travers le lien${IGNORE}`, async () => {
        const m = await montage();
        const { file } = await rootOfB(m, kind);
        await sync(m.a);
        const target = join(m.outside, twin ? 'jumeau.txt' : 'secret.txt');
        if (!twin) {
          writeFileSync(target, BYTES);
          chmodSync(target, 0o644);
          utimesSync(target, STAMP, STAMP);
        }
        const before = twin ? null : statSync(target);
        let swapped = false;
        // Simulation de libuv (version laissée inscriptible, de date connue), puis course : au premier accès à la version, un membre la remplace par un lien.
        spyFs(['unlinkSync', 'statSync', 'openSync'], (name, args) => {
          const p = String(args[0]);
          if (name === 'unlinkSync' && p.endsWith('.project-os-tmp')) {
            realChmod(p, 0o644);
            utimesSync(p, STAMP, STAMP);
            if (twin) linkSync(p, target);
          } else if (name !== 'unlinkSync' && p === file && !swapped) {
            swapped = true;
            realUnlink(file);
            symlinkSync(target, file);
          }
        });
        await sync(m.b);
        stopSpies();
        expect(swapped).toBe(true);
        expect(lstatSync(file).isSymbolicLink()).toBe(true);
        expect(ADMITS_WRITE(target)).toBe(true);
        if (before) expect(statSync(target).atimeMs).toBe(before.atimeMs);
      });

      it.skipIf(linkRefusal !== null || (twin && flag === 0))(`(relance 2) fichier présent remplacé par un lien pendant sa vérification (${label}) : jamais lu ni protégé, signalé comme différent${IGNORE}`, async () => {
        const m = await montage();
        const { file } = await rootOfB(m, kind);
        await sync(m.a);
        await sync(m.b);
        expect(readFileSync(file)).toEqual(BYTES);
        const target = join(m.outside, twin ? 'jumeau.txt' : 'secret.txt');
        // Version restée inscriptible et de date connue : la remise de la lecture seule serait tentée, à travers le lien.
        chmodSync(file, 0o644);
        utimesSync(file, STAMP, STAMP);
        if (twin) linkSync(file, target);
        else {
          writeFileSync(target, BYTES);
          chmodSync(target, 0o644);
          utimesSync(target, STAMP, STAMP);
        }
        const before = twin ? null : statSync(target);
        let swapped = false;
        spyFs(['statSync', 'openSync'], (_name, args) => {
          if (String(args[0]) === file && !swapped) {
            swapped = true;
            realUnlink(file);
            symlinkSync(target, file);
          }
        });
        const out = await sync(m.b);
        stopSpies();
        expect(swapped).toBe(true);
        expect(out[0]!.message).toMatch(/d’un autre contenu/);
        expect(lstatSync(file).isSymbolicLink()).toBe(true);
        expect(ADMITS_WRITE(target)).toBe(true);
        if (before) expect(statSync(target).atimeMs).toBe(before.atimeMs);
      });
    }

    for (const shape of ['fichier', 'dossier'] as const) {
      it.skipIf(shape === 'fichier' ? linkRefusal !== null : dirLinkRefusal !== null)(`(relance 2, dépôt) contenu inconnu du point, ${shape} remplacé par un lien à son chemin : la ligne reste en attente, jamais « introuvable »${shape === 'fichier' ? IGNORE : IGNORE_DIR}`, async () => {
        const m = await montage();
        const { root } = await rootOfB(m, kind);
        await sync(m.a);
        await sync(m.b);
        // Une ligne dont le contenu manque au point et au magasin de B (comme la sonde ADV-A6 de la revue).
        const other = Buffer.from('CONTENU INCONNU DU POINT');
        const otherSha = createHash('sha256').update(other).digest('hex');
        const rel2 = shape === 'fichier' ? 'files/documents/probe-doc/versions/v2-note.txt' : 'files/documents/probe-doc2/versions/v2-note.txt';
        const db = m.b.requireSession().db;
        const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
        db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, otherSha, other.length);
        const file2 = kind === 'espace' ? join(m.dirB, ...rel2.split('/')) : join(root, ...rel2.split('/').slice(2));
        if (shape === 'fichier') symlinkSync(join(m.outside, 'absent.txt'), file2);
        else dirLink(m.outside, dirname(dirname(file2)));
        // Une opération de B qui porte la référence : « en attente » la retient, « introuvable » l'enverrait sans le fichier.
        await m.b.call('items.create', { projectId: pid, typeKey: 'action', title: 'Porte la référence', fields: {} });
        const op = db.get<{ id: string; params: string }>(`SELECT id, params FROM sync_ops WHERE method = 'items.create' AND state = 'pending'`)!;
        db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(op.params), fileRef: { sha256: otherSha, size: other.length, fileName: 'v2-note.txt' } }), op.id);
        const out = await sync(m.b);
        expect(out[0]!.message ?? '').not.toMatch(/introuvable/);
        expect(db.get<{ state: string }>('SELECT state FROM sync_ops WHERE id = ?', op.id)!.state).toBe('pending');
        expect(treeOf(m.outside)).toEqual([]);
      });
    }

    it('(relance 2) version de même contenu restée inscriptible : remise en lecture seule par descripteur, jamais par chemin', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      // Un second cycle mémorise la vérification : la remise doit se faire aussi sur un fichier déjà vérifié (date et taille inchangées).
      await sync(m.b);
      chmodSync(file, 0o644);
      expect(ADMITS_WRITE(file)).toBe(true);
      const calls = spyFs(['chmodSync', 'fchmodSync']);
      await sync(m.b);
      stopSpies();
      expect(ADMITS_WRITE(file)).toBe(false);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(calls.some((c) => c.fn === 'fchmodSync')).toBe(true);
      expect(calls.filter((c) => c.fn === 'chmodSync' && c.path === file)).toEqual([]);
    });

    it('(relance 2) lecture seule remise dès la pose, par le descripteur de la vérification : avant toute seconde lecture du fichier', async () => {
      const m = await montage();
      await rootOfB(m, kind);
      await sync(m.a);
      // Empreintes lues depuis un descripteur, comptées à partir de la publication de la version `v1-note` jusqu'à la première remise de la lecture seule.
      let armed = false;
      let hashed = 0;
      let hashedAtFirstFchmod = -1;
      spyFs(['unlinkSync', 'createReadStream', 'fchmodSync'], (name, args) => {
        if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp')) {
          realChmod(String(args[0]), 0o644);
          if (String(args[0]).includes('v1-note')) armed = true;
        }
        if (armed && name === 'createReadStream' && (args[1] as { fd?: number } | undefined)?.fd !== undefined) hashed += 1;
        if (armed && name === 'fchmodSync' && hashedAtFirstFchmod < 0) hashedAtFirstFchmod = hashed;
      });
      await sync(m.b);
      stopSpies();
      // La seule empreinte lue est celle de la pose : la remise se fait à la pose, non à la vérification d'un cycle suivant.
      expect(hashedAtFirstFchmod).toBe(1);
    });

    it('(relance 2) marche des dossiers : relevée une fois par appel pour tous les fichiers d’un même dossier, jamais gardée d’un cycle à l’autre', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      let n = 0;
      RECEPTION_PLACE.realpath = (p) => {
        n += 1;
        return realpathSync.native(p);
      };
      await sync(m.b);
      const one = n;
      // Une seconde version, au même dossier : posée au premier cycle, présente au suivant.
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      await sync(m.b);
      expect(existsSync(join(dirname(file), 'v2-note.txt'))).toBe(true);
      n = 0;
      await sync(m.b);
      expect(one).toBeGreaterThan(0);
      expect(n).toBe(one);
    });

    for (const raced of [false, true]) {
      it.skipIf(raced && linkRefusal !== null)(`(relance 2) contenu posé différent de la référence (magasin altéré) : ${raced ? 'lien posé pendant la vérification, jamais retiré ni suivi' : 'version retirée'}${raced ? IGNORE : ''}`, async () => {
        const m = await montage();
        const { file } = await rootOfB(m, kind);
        await sync(m.a);
        await sync(m.b);
        expect(readFileSync(file)).toEqual(BYTES);
        unlinkSync(file);
        const stored = join(m.dirB, 'files', '.contents', SHA);
        chmodSync(stored, 0o644);
        writeFileSync(stored, Buffer.alloc(BYTES.length, 0x41));
        const secret = join(m.outside, 'secret.txt');
        if (raced) secretFile(secret, BYTES);
        let swapped = false;
        let versionIno: bigint | null = null;
        spyFs(['unlinkSync', 'createReadStream'], (name, args) => {
          // Inode de la version posée, relevé au retrait de son temporaire (même inode que la version publiée).
          if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp') && String(args[0]).includes('v1-note')) versionIno = lstatSync(String(args[0]), { bigint: true }).ino;
          // Le contenu posé est lu depuis le descripteur ouvert sur la version (et non depuis un autre descripteur) : un membre remplace alors la version par un lien.
          const fd = name === 'createReadStream' ? (args[1] as { fd?: number } | undefined)?.fd : undefined;
          if (raced && !swapped && fd !== undefined && versionIno !== null && fstatSync(fd, { bigint: true }).ino === versionIno) {
            swapped = true;
            realUnlink(file);
            symlinkSync(secret, file);
          }
        });
        await sync(m.b);
        stopSpies();
        if (raced) {
          expect(swapped).toBe(true);
          expect(lstatSync(file).isSymbolicLink()).toBe(true);
          expect(readFileSync(secret)).toEqual(BYTES);
        } else expect(existsSync(file)).toBe(false);
      });
    }

    // ===== Relance 3 (troisième revue adverse) =====

    it.skipIf(dirLinkRefusal !== null)(`(relance 3) dossier des versions remplacé par un lien entre deux lignes d’un même appel (pose) : rien n’est écrit hors de la racine${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const swapped = swapWhenSecondRowIsReceived(m, file);
      await sync(m.b);
      stopSpies();
      expect(swapped()).toBe(true);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 3) dossier remplacé par un lien entre deux lignes d’un même appel, fichier de même contenu déjà là hors de la racine : jamais lu ni protégé${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const target = join(m.outside, 'v2-note.txt');
      writeFileSync(target, V2);
      chmodSync(target, 0o644);
      utimesSync(target, OLD, OLD);
      const before = statSync(target);
      const swapped = swapWhenSecondRowIsReceived(m, file);
      await sync(m.b);
      stopSpies();
      expect(swapped()).toBe(true);
      const after = statSync(target);
      expect(after.mode & 0o777).toBe(before.mode & 0o777);
      expect(after.atimeMs).toBe(before.atimeMs);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 3, dépôt) dossier remplacé par un lien après la reprise de la première ligne du même appel : la seconde n’est ni lue hors de la racine ni rangée au magasin${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      const versions = dirname(file);
      const docDir = dirname(versions);
      // Deux lignes dont le contenu manque au magasin de B, fichiers présents au chemin : reprise de l'existant.
      dropFromStore(m, SHA);
      const rel2 = rel.replace('v1-note', 'v2-note');
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel2, V2SHA, V2.length);
      writeFileSync(join(versions, 'v2-note.txt'), V2);
      const secret = Buffer.from('SECRET HORS RACINE, MEME TAILLE ?');
      const { before } = secretFile(join(m.outside, 'v2-note.txt'), secret);
      let row1Opened = false;
      let swapped = false;
      spyFs(['openSync', 'lstatSync'], (name, args) => {
        const p = String(args[0]);
        if (name === 'openSync' && p === file) row1Opened = true;
        else if (name === 'lstatSync' && row1Opened && !swapped && (p === docDir || p.startsWith(docDir + sep))) {
          swapped = true;
          renameSync(versions, join(env.root, 'versions-mises-de-cote'));
          dirLink(m.outside, versions);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secret).digest('hex'));
      expect(statSync(join(m.outside, 'v2-note.txt')).atimeMs).toBe(before.atimeMs);
    });

    it.skipIf(dirLinkRefusal !== null)(`(relance 3) deux versions sous un dossier remplacé par un lien dans un même appel : aucune n’est écrite hors de la racine${IGNORE_DIR}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const versions = dirname(file);
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      mkdirSync(dirname(versions), { recursive: true });
      if (existsSync(versions)) removeTreeSync(versions);
      dirLink(m.outside, versions);
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it('(relance 3) deux versions sous un dossier refusé (jonction simulée) dans un même appel : le verdict de refus gardé vaut pour la seconde, aucune n’est posée', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      const versions = dirname(file);
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      mkdirSync(versions, { recursive: true });
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (p === versions ? join(m.outside, 'volume') : realpathSync.native(p));
      await sync(m.b);
      expect(readdirSync(versions)).toEqual([]);
      expect(treeOf(m.outside)).toEqual([]);
      RECEPTION_PLACE.realpath = undefined;
      await sync(m.b);
      expect(readdirSync(versions).sort()).toEqual(['v1-note.txt', 'v2-note.txt']);
    });

    it('(relance 3) dossier des versions remplacé entre deux lignes par un autre dossier (même chemin, autre identité) : revu, la seconde version n’y est pas posée', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await secondRow(m);
      const versions = dirname(file);
      // Le dossier remis à la place est, lui, hors de sa place (jonction simulée par le chemin réel injecté) : seule son identité le distingue de l'ancien.
      let replaced = false;
      RECEPTION_PLACE.platform = 'win32';
      RECEPTION_PLACE.realpath = (p) => (replaced && p === versions ? join(m.outside, 'volume') : realpathSync.native(p));
      spyFs(['mkdtempSync'], (_n, args) => {
        if (!replaced && String(args[0]).includes('pos-') && existsSync(file)) {
          replaced = true;
          renameSync(versions, join(env.root, 'versions-mises-de-cote'));
          mkdirSync(versions);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(replaced).toBe(true);
      expect(readdirSync(versions)).toEqual([]);
      expect(treeOf(m.outside)).toEqual([]);
    });

    it.skipIf(linkRefusal !== null)(`(relance 3, dépôt) lien posé au premier accès du fichier par chemin, contenu absent du magasin : la cible n’est ni lue ni rangée${IGNORE}`, async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      dropFromStore(m, SHA);
      const secret = Buffer.from('SECRET HORS RACINE');
      const target = join(m.outside, 'secret.txt');
      const { before } = secretFile(target, secret);
      let swapped = false;
      spyFs(['openSync'], (_n, args) => {
        if (!swapped && String(args[0]) === file) {
          swapped = true;
          realUnlink(file);
          symlinkSync(target, file);
        }
      });
      await sync(m.b);
      stopSpies();
      expect(swapped).toBe(true);
      expect(storeOf(m)).not.toContain(createHash('sha256').update(secret).digest('hex'));
      expect(statSync(target).atimeMs).toBe(before.atimeMs);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
    });

    it('(relance 3, dépôt) reprise de l’existant : le contenu du fichier est rangé au magasin depuis un temporaire privé, puis le temporaire est retiré', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      dropFromStore(m, SHA);
      const staged: string[] = [];
      const store = join(m.dirB, 'files', '.contents');
      // Le magasin ne relit jamais le chemin partagé : ce qu'il range est un temporaire du dossier privé du magasin.
      spyFs(['openSync'], (_n, args) => {
        if (String(args[0]).startsWith(join(store, '.pos-tmp-recv-'))) staged.push(String(args[0]));
      });
      await sync(m.b);
      stopSpies();
      expect(storeOf(m)).toContain(SHA);
      expect(staged.length).toBeGreaterThan(0);
      expect(storeOf(m).filter((n) => n.startsWith('.pos-tmp-'))).toEqual([]);
      expect(readFileSync(file)).toEqual(BYTES);
    });

    it('(relance 3) version vérifiée remplacée par un autre fichier ordinaire de même taille et de même date de modification : relue, signalée comme d’un autre contenu', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      realUnlink(file);
      writeFileSync(file, Buffer.alloc(BYTES.length, 0x5a));
      chmodSync(file, 0o444);
      utimesSync(file, STAMP, STAMP);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(readFileSync(file)).toEqual(Buffer.alloc(BYTES.length, 0x5a));
    });

    it('(relance 3) version vérifiée remplacée par un lien physique vers un fichier hors de la racine (même taille, même date) : jamais prise pour la version, cible jamais mise en lecture seule', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      utimesSync(file, STAMP, STAMP);
      await sync(m.b);
      await sync(m.b);
      const target = join(m.outside, 'autre.txt');
      writeFileSync(target, Buffer.alloc(BYTES.length, 0x5a));
      chmodSync(target, 0o644);
      utimesSync(target, STAMP, STAMP);
      realUnlink(file);
      linkSync(target, file);
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(statSync(target).mode & 0o777).toBe(0o644);
    });

    it('(relance 3) version déjà vérifiée et en lecture seule : un cycle ne l’ouvre pas, ne la relit pas et ne touche pas à ses droits', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      await sync(m.b);
      await sync(m.b);
      const calls = spyFs(['openSync', 'createReadStream', 'fchmodSync', 'chmodSync']);
      await sync(m.b);
      stopSpies();
      expect(calls.filter((c) => c.fn === 'openSync' && c.path === file)).toEqual([]);
      expect(calls.filter((c) => c.fn === 'createReadStream' && c.path === '')).toEqual([]);
      expect(calls.filter((c) => c.fn === 'fchmodSync' || (c.fn === 'chmodSync' && c.path === file))).toEqual([]);
    });

    it('(relance 3) ouverture refusée pour une autre raison qu’un lien (verrou de partage, EBUSY) : rien n’est signalé, vérifiée au cycle suivant', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      await sync(m.b);
      // Version restée inscriptible : elle est ouverte à ce cycle (la vérification mémorisée d'un fichier en lecture seule ne l'ouvre pas).
      chmodSync(file, 0o644);
      let refused = 0;
      spyFs(['openSync'], (_n, args) => {
        if (String(args[0]) === file) {
          refused += 1;
          throw Object.assign(new Error(`EBUSY: resource busy or locked, open '${file}'`), { code: 'EBUSY' });
        }
      });
      const busy = await sync(m.b);
      stopSpies();
      expect(refused).toBeGreaterThan(0);
      expect(busy[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
      expect(ADMITS_WRITE(file)).toBe(true);
      const next = await sync(m.b);
      expect(next[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
      expect(ADMITS_WRITE(file)).toBe(false);
    });

    it('(relance 3) remise de la lecture seule échouée à la pose sur la version elle-même : version posée inscriptible, en lecture seule au cycle suivant', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      let versionIno: bigint | null = null;
      let armed = true;
      let refused = 0;
      spyFs(['unlinkSync', 'fchmodSync'], (name, args) => {
        // libuv sous Windows retire la lecture seule de l'inode commun (relevé ici : celui de la version) ; seule la remise sur cet inode échoue.
        if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp') && String(args[0]).includes('v1-note')) {
          versionIno = lstatSync(String(args[0]), { bigint: true }).ino;
          realChmod(String(args[0]), 0o644);
        }
        if (name === 'fchmodSync' && armed && versionIno !== null && fstatSync(args[0] as number, { bigint: true }).ino === versionIno) {
          refused += 1;
          throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
        }
      });
      await sync(m.b);
      expect(refused).toBeGreaterThan(0);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(ADMITS_WRITE(file)).toBe(true);
      // Refus encore là au cycle suivant : la version reste posée, inscriptible, ni signalée ni cause de l'abandon des lignes suivantes du même appel.
      const db = m.b.requireSession().db;
      const pid = db.all<{ project_id: string }>('SELECT project_id FROM probe_doc_files')[0]!.project_id;
      const file2 = join(dirname(file), 'v2-note.txt');
      db.run('INSERT INTO probe_doc_files (id, project_id, relative_path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f2', pid, rel.replace('v1-note', 'v2-note'), SHA, BYTES.length);
      const again = await sync(m.b);
      expect(again[0]!.message ?? '').not.toMatch(/d’un autre contenu/);
      expect(ADMITS_WRITE(file)).toBe(true);
      expect(readFileSync(file2)).toEqual(BYTES);
      armed = false;
      await sync(m.b);
      stopSpies();
      expect(ADMITS_WRITE(file)).toBe(false);
    });

    it('(relance 3) volume qui refuse chmod (par chemin) et fchmod (sur la version) : la version est posée (inscriptible), vérifiée, puis en lecture seule une fois le refus levé', async () => {
      const m = await montage();
      const { file } = await rootOfB(m, kind);
      await sync(m.a);
      let armed = true;
      let versionIno: bigint | null = null;
      // Le magasin range ses propres contenus par `fchmod` : seule la remise sur la version (inode relevé au retrait de son temporaire) est refusée par descripteur.
      spyFs(['unlinkSync', 'chmodSync', 'fchmodSync'], (name, args) => {
        if (name === 'unlinkSync' && String(args[0]).endsWith('.project-os-tmp') && String(args[0]).includes('v1-note')) versionIno = lstatSync(String(args[0]), { bigint: true }).ino;
        if (!armed) return;
        if (name === 'chmodSync' || (name === 'fchmodSync' && versionIno !== null && fstatSync(args[0] as number, { bigint: true }).ino === versionIno)) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      });
      await sync(m.b);
      expect(readFileSync(file)).toEqual(BYTES);
      expect(ADMITS_WRITE(file)).toBe(true);
      armed = false;
      await sync(m.b);
      stopSpies();
      expect(readFileSync(file)).toEqual(BYTES);
      expect(ADMITS_WRITE(file)).toBe(false);
    });
  });

  it.skipIf(dirLinkRefusal !== null)(`(relance 1) « Dossier des documents » réglé qui est lui-même un lien vers un vrai dossier : posé, jamais un faux refus${IGNORE_DIR}`, async () => {
    const m = await montage();
    const { root, file } = await rootOfB(m, 'dossier', true);
    expect(lstatSync(root).isSymbolicLink()).toBe(true);
    await sync(m.a);
    expect(existsSync(file)).toBe(false);
    await sync(m.b);
    expect(readFileSync(file)).toEqual(BYTES);
    expect(statSync(file).mode & 0o222).toBe(0);
    expect(readFileSync(join(env.root, 'partage-reel', ...rel.split('/').slice(2)))).toEqual(BYTES);
  });

  it('forme NFD sous darwin : posé, jamais un faux refus d’un dossier accentué', async () => {
    rel = 'files/documents/résumé-é/versions/v1-note.txt';
    const m = await montage();
    const { file } = await rootOfB(m, 'espace');
    await sync(m.a);
    RECEPTION_PLACE.platform = 'darwin';
    RECEPTION_PLACE.realpath = (p) => realpathSync.native(p).normalize('NFD');
    await sync(m.b);
    expect(readFileSync(file)).toEqual(BYTES);
  });
});

describe('D231-RECEPTION-PLACE — Windows réel', () => {
  // Jonction vers un chemin de volume (« \\?\Volume{…}\… », que `lstat` de Node ne voit pas comme un lien). Sans chemin de
  // volume ou sans jonction possible sur ce poste : ignoré avec son motif (sonde), jamais réussi à vide. Non éprouvé hors Windows.
  it.runIf(process.platform === 'win32')('jonction vers un chemin de volume à la place du dossier du document : rien d’écrit dans le dossier visé', async (ctx) => {
    const { spawnSync } = await import('node:child_process');
    const m = await montage();
    const { root, file } = await rootOfB(m, 'espace');
    await sync(m.a);
    const docDir = join(root, 'files', 'documents', 'probe-doc');
    const lettre = m.outside.slice(0, 3);
    const vol = spawnSync('mountvol', [lettre, '/L'], { encoding: 'utf8' }).stdout?.trim() ?? '';
    if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(vol)) ctx.skip(`chemin de volume de ${lettre} introuvable (mountvol : « ${vol.slice(0, 80)} »)`);
    if (existsSync(docDir)) removeTreeSync(docDir);
    mkdirSync(join(docDir, '..'), { recursive: true });
    const mk = spawnSync('cmd', ['/d', '/c', 'mklink', '/J', docDir, vol + m.outside.slice(3)], { encoding: 'utf8' });
    if (mk.status !== 0) ctx.skip(`jonction vers un chemin de volume impossible sur ce poste (mklink : ${`${mk.stdout}${mk.stderr}`.trim().slice(0, 120)})`);
    try {
      await sync(m.b);
      expect(treeOf(m.outside)).toEqual([]);
      expect(existsSync(file)).toBe(false);
    } finally {
      // `rmdir` retire la jonction elle-même, jamais le contenu de sa cible.
      spawnSync('cmd', ['/d', '/c', 'rmdir', docDir], { encoding: 'utf8' });
    }
  });
});
