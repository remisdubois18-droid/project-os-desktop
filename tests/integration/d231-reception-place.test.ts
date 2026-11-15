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
 * Deux contextes comme les essais D-229 : drapeau de la plate-forme, et Windows simulé (`NO_FOLLOW_OPEN.flag = 0`, plate-forme
 * injectée 'win32'). Les réglages passent par `RECEPTION_PLACE` (jamais une variable d'environnement). Même montage que
 * `collab-doc-sondes.test.ts` (deux postes et un point réel).
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-'));
  try {
    writeFileSync(join(dir, 'cible'), 'x');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code ?? 'refus';
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const apps: BackendApp[] = [];

afterEach(async () => {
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
    managedFiles: [{ table: 'probe_doc_files', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: (session, relativePath) => resolveDocumentPath(session.db, session.info.directory, relativePath) }],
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
async function rootOfB(m: Montage, kind: Root): Promise<{ root: string; file: string }> {
  const sub = rel.split('/');
  if (kind === 'espace') return { root: m.dirB, file: join(m.dirB, ...sub) };
  const shared = join(env.root, 'partage-B');
  mkdirSync(shared, { recursive: true });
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

    it.skipIf(linkRefusal !== null)(`dossier du document remplacé par un lien vers un dossier hors de l’espace : rien d’écrit dans le dossier visé, posé une fois remis${IGNORE}`, async () => {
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

    it.skipIf(linkRefusal !== null)(`dossier remplacé par un lien alors que le chemin réel ne se relève pas : refusé par le relevé du lien lui-même${IGNORE}`, async () => {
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

    it.skipIf(linkRefusal !== null)(`dossier des versions remplacé par un lien vers un dossier hors de l’espace : même refus${IGNORE}`, async () => {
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
      const out = await sync(m.b);
      expect(out[0]!.message).toMatch(/d’un autre contenu/);
      expect(lstatSync(file).isSymbolicLink()).toBe(true);
      const after = statSync(secret);
      // Dossier de l'espace : d'autres contrôles de l'espace (intégrité des fichiers de documents) lisent le fichier du chemin
      // déclaré, hors de la réception ; la preuve de non-lecture est alors le signalement (contenu identique, jamais « présent »).
      if (kind === 'dossier') expect(after.atimeMs).toBe(before.atimeMs);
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
