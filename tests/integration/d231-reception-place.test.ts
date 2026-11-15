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
 * Deux contextes comme les essais D-229 : drapeau de la plate-forme, et Windows simulé (`NO_FOLLOW_OPEN.flag = 0`, plate-forme
 * injectée 'win32'). Les réglages passent par `RECEPTION_PLACE` (jamais une variable d'environnement). Même montage que
 * `collab-doc-sondes.test.ts` (deux postes et un point réel).
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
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
