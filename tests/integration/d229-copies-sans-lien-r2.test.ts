/**
 * D229-COPIES-SANS-LIEN (UC-26, UC-42), relance 2 — décisions d'ORCH (1) à (9), tirées de la revue de la relance 1
 * (décision du propriétaire du 2026-11-15, point 8, option (a) : aucun lien suivi pour une copie de travail).
 * - (1) import d'un modèle anonymisé : un lien à la place du temporaire « .anon » est retiré lui-même ; le fichier visé
 *   n'est jamais écrit ni rendu inscriptible (avant : le lien restait, la copie anonymisée était écrite à travers lui) ;
 * - (2) imports : le dossier d'un lot est retiré par `removeTreeSync`, qui ne parcourt jamais un dossier d'un autre volume
 *   (montage de volume imité par les appareils, comme `files-remove-tree-montage.test.ts`) ;
 * - (3) dossier du document (ou son dossier « versions ») remplacé par un lien : l'ouverture est refusée, le lien n'est
 *   pas retiré (toutes les versions sont derrière lui) ;
 * - (4) dossiers où le relevé, la publication d'une version ou la réception écrivent (`versions/`, `recovered/`, dossier du
 *   document) relevés avant d'y écrire : un lien y est refusé, rien n'est écrit hors de l'espace ; relevé automatique :
 *   passé, y compris par un appel direct du service (8) ;
 * - (5) jonction que Node ne voit pas comme un lien (Windows, chemin de volume `\\?\Volume{…}\…`) : chemin réel comparé
 *   au chemin attendu ; essais par injection (`COPY_PLACE`, paramètre du service, jamais une variable d'environnement)
 *   et un essai Windows réel, seul joué sous Windows ;
 * - (6) double du texte sous la bonne extension : seulement pour un format qu'un lecteur connaît, dans sa capacité ;
 * - (8) copie remplacée par un lien, relevé automatique demandé directement au service : passée.
 * Windows simulé : `NO_FOLLOW_OPEN.flag = 0` (objet de réglage des essais de `bounded-file.ts`). Les liens de dossier sont
 * des jonctions (`'junction'` : lien symbolique sous Linux et macOS), qui ne demandent aucun droit sous Windows ; un essai
 * qui pose un lien symbolique de fichier s'ignore sans ce droit et le dit.
 */
import { chmodSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, symlinkSync, truncateSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import { COPY_PLACE } from '../../src/backend/modules/documents/service-support';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { READ_TOOL_MAX_BYTES } from '../../src/backend/modules/documents/package';
import { ImportService } from '../../src/backend/modules/imports/service';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync, TEMP_SUFFIX } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { onFakeDisk } from '../helpers/remplacer-fichier';

/**
 * Enrobages de `node:fs` : `plant` agit au premier relevé (`existsSync` ou `lstatSync`) d'un chemin qu'il admet, avant la
 * réponse du système ; `copies` relève les destinations de `linkSync` et `copyFileSync` ; `writes`, les chemins ouverts en
 * écriture par `openSync` (temporaires du relevé et des écritures atomiques) ; `mounts` : dossiers imités sur un autre
 * appareil (`lstat` et `stat` rendent un autre `dev`, comme un montage de volume vu par libuv).
 */
const hook = vi.hoisted(() => ({
  plant: null as null | { match: (path: string) => boolean; act: (path: string) => void },
  copies: [] as string[],
  writes: [] as string[],
  mounts: new Set<string>(),
}));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  const text = (path: unknown) => (Buffer.isBuffer(path) ? path.toString() : String(path));
  const planted = (path: unknown) => {
    const plant = hook.plant;
    if (plant && typeof path === 'string' && plant.match(path)) {
      hook.plant = null;
      plant.act(path);
    }
  };
  const otherDevice = <S extends object>(s: S): S => {
    const dev = (s as { dev: number | bigint }).dev;
    return Object.assign(Object.create(Object.getPrototypeOf(s) as object) as S, s, { dev: typeof dev === 'bigint' ? dev + 1000n : dev + 1000 });
  };
  const existsSync = ((path: Parameters<typeof actual.existsSync>[0]) => {
    planted(path);
    return actual.existsSync(path);
  }) as typeof actual.existsSync;
  const lstatSync = ((path: Parameters<typeof actual.lstatSync>[0], options?: Parameters<typeof actual.lstatSync>[1]) => {
    planted(path);
    const s = actual.lstatSync(path, options);
    return s && hook.mounts.has(text(path)) ? otherDevice(s) : s;
  }) as typeof actual.lstatSync;
  const statSync = ((path: Parameters<typeof actual.statSync>[0], options?: Parameters<typeof actual.statSync>[1]) => {
    const s = actual.statSync(path, options);
    return s && hook.mounts.has(text(path)) ? otherDevice(s) : s;
  }) as typeof actual.statSync;
  const linkSync: typeof actual.linkSync = (existing, created) => {
    hook.copies.push(text(created));
    actual.linkSync(existing, created);
  };
  const copyFileSync: typeof actual.copyFileSync = (source, destination, mode) => {
    hook.copies.push(text(destination));
    actual.copyFileSync(source, destination, mode);
  };
  const writing = actual.constants.O_WRONLY | actual.constants.O_RDWR | actual.constants.O_CREAT;
  const openSync = ((path: Parameters<typeof actual.openSync>[0], ...rest: unknown[]) => {
    const flags = rest[0];
    if (typeof path === 'string' && (typeof flags === 'string' ? /[wa+]/.test(flags) : typeof flags === 'number' && (flags & writing) !== 0)) hook.writes.push(path);
    return (actual.openSync as (...a: unknown[]) => number)(path, ...rest);
  }) as typeof actual.openSync;
  const faulty = { existsSync, lstatSync, statSync, linkSync, copyFileSync, openSync };
  return { ...actual, ...faulty, default: { ...actual, ...faulty } };
});

const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const PLATFORMS: [string, number][] = [
  [REAL_FLAG !== 0 ? 'avec O_NOFOLLOW (Linux, macOS)' : 'drapeau de ce poste (Windows : O_NOFOLLOW absent)', REAL_FLAG],
  ['Windows simulé (NO_FOLLOW_OPEN.flag = 0)', 0],
];
const REAL_PLACE = COPY_PLACE.realpath;

/** Refus de la décision (A) (relance 1), mot pour mot. */
const LINK_REFUSAL = 'La copie de travail n’a pas pu être lue (ELOOP) : un lien a pris sa place. Ouvrez le document pour recréer la copie depuis sa dernière version, puis réessayez. Aucune version n’a été créée.';
/** Ouverture refusée, dossier du document remplacé par un lien (décision (3) d'ORCH), mot pour mot. */
const FOLDER_OPEN_REFUSAL = 'Le dossier de ce document a été remplacé par un lien : Project OS ne le suit pas et n’y a rien changé. Remettez le dossier du document à sa place, puis réessayez.';
/** Écriture refusée, dossier du document remplacé par un lien (décision (4)). */
const FOLDER_WRITE_REFUSAL = 'Le dossier de ce document a été remplacé par un lien : Project OS ne le suit pas et n’y a rien écrit. Remettez le dossier du document à sa place, puis réessayez.';
/** Dossier `name` du document remplacé par un lien : écriture (décision (4)) ou ouverture (décision (3)). */
const subfolderRefusal = (name: string, opening = false) =>
  `Le dossier « ${name} » de ce document a été remplacé par un lien : Project OS ne le suit pas et n’y a rien ${opening ? 'changé' : 'écrit'}. Remettez ce dossier à sa place, puis réessayez.`;

/** Sonde : sous Windows, créer un lien symbolique de fichier demande un droit ; sans lui, EPERM. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

function service(): DocumentService {
  const session = (app as unknown as { session: WorkspaceSession }).session;
  return session.service('documents', (s) => new DocumentService(s));
}
async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  throw new Error('L’appel devait être refusé.');
}
async function importDocx(title: string): Promise<DocumentDetail> {
  return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title}.docx`)), title });
}
async function publishedTemplate() {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}
const versionsOf = (documentId: string) =>
  app.requireSession().db.all<{ version: number; source: string; content_text: string; note: string | null }>('SELECT version, source, content_text, note FROM document_versions WHERE document_id = ? ORDER BY version', documentId);
/** Contenu d'un dossier : chaque élément avec sa sorte, l'empreinte d'un fichier et son mode, puis le mode du dossier. */
function listing(dir: string): unknown[] {
  const entries = (readdirSync(dir, { recursive: true }) as string[]).sort().map((f) => {
    const st = lstatSync(join(dir, f));
    return [f, st.isFile() ? sha256(readFileSync(join(dir, f))) : st.isDirectory() ? 'dossier' : 'autre', st.mode & 0o777];
  });
  return [...entries, ['.', statSync(dir).mode & 0o777]];
}
/** Déplace `dir` vers `outside` (créé s'il est absent, puis rempli) et pose un lien de dossier (jonction sous Windows) à sa place. */
function linkDirectory(dir: string, outside: string): void {
  renameSync(dir, outside);
  symlinkSync(outside, dir, 'junction');
}

async function setup(): Promise<void> {
  hook.plant = null;
  hook.copies = [];
  hook.writes = [];
  hook.mounts.clear();
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  mkdirSync(join(env.root, 'ailleurs'));
}
function teardown(): void {
  hook.plant = null;
  hook.copies = [];
  hook.writes = [];
  hook.mounts.clear();
  NO_FOLLOW_OPEN.flag = REAL_FLAG;
  COPY_PLACE.realpath = REAL_PLACE;
  delete COPY_PLACE.platform;
  vi.restoreAllMocks();
  env.cleanup();
}

describe('(1) import d’un modèle anonymisé : lien à la place de la copie de travail privée', () => {
  beforeEach(setup);
  afterEach(teardown);

  /** Copie de travail de l'import anonymisé : dans un dossier privé du système, jamais sous « modeles/<id>/ » (D-232, transposé de « .anon »). */
  const WORK_COPY = /project-os-modele-[^\\/]+[\\/]copie\.[a-z]+$/;
  /** Dossier temporaire du système propre à l'essai : les dossiers « project-os-modele-* » restés s'y comptent sans compter ceux des autres suites. */
  async function inPrivateTmp<T>(task: (tmp: string, leftovers: () => string[]) => Promise<T>): Promise<T> {
    const tmp = join(env.root, 'tmp-systeme');
    mkdirSync(tmp);
    const names = ['TMPDIR', 'TEMP', 'TMP'] as const;
    const saved = names.map((n) => process.env[n]);
    for (const n of names) process.env[n] = tmp;
    try {
      return await task(tmp, () => readdirSync(tmp).filter((f) => f.startsWith('project-os-modele-')));
    } finally {
      names.forEach((n, i) => {
        if (saved[i] === undefined) delete process.env[n];
        else process.env[n] = saved[i];
      });
    }
  }
  /** Pose un lien à la place de la copie de travail : retirée d'abord si le code l'a déjà écrite (relevé après l'écriture). */
  function replaceByLink(path: string, target: string): void {
    try {
      unlinkSync(path);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    symlinkSync(target, path);
  }
  const modelsFolder = () => join(env.workspacesDir, 'ws', 'files', 'documents', 'modeles');
  /** Contenu de « modeles/ » : chaque dossier de modèle avec les noms qu'il contient. */
  const modelsListing = () => (existsSync(modelsFolder()) ? (readdirSync(modelsFolder(), { recursive: true }) as string[]) : []);
  const importIssue = () =>
    app
      .call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modèle.docx')), name: 'Modèle', methodKey: NOTE_METHOD_KEY, typeKey: 'note' })
      .then((t) => ({ t }), (e: unknown) => ({ e }));
  /**
   * Issue de l'import : la copie de travail privée remplacée par un lien est refusée (CONFLICT, aucun modèle inscrit, rien sous
   * « modeles/ » hors un dossier vide) ; si le code l'écrit de nouveau lui-même (écriture exclusive de `anonymizedCopy`,
   * D231-PAQUET-WX), le modèle est importé : son dossier ne contient que le fichier de la version, d'empreinte égale à celle de la ligne.
   */
  function expectIssue(issue: Awaited<ReturnType<typeof importIssue>>): void {
    expect(modelsListing().filter((f) => /\.anon|\.tmp/.test(f))).toEqual([]);
    if ('e' in issue) {
      expect(issue.e).toMatchObject({ code: 'CONFLICT' });
      expect(app.requireSession().db.all('SELECT id FROM document_templates')).toEqual([]);
      expect(modelsListing().filter((f) => f.includes('.'))).toEqual([]);
      return;
    }
    const names = readdirSync(join(modelsFolder(), issue.t.id));
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^v1-/);
    expect(sha256(readFileSync(join(modelsFolder(), issue.t.id, names[0]!)))).toBe(issue.t.versions[0]!.sha256);
  }

  it.skipIf(linkRefusal !== null)(`X3 (transposé, D-232) lien vers un fichier hors de l’espace à la place de la copie de travail : le fichier visé n’est ni écrit ni rendu inscriptible, rien sous modeles/<id>/ hors le fichier de la version, aucun dossier de travail resté${IGNORE}`, async () => {
    const target = writeDocx(join(env.root, 'ailleurs', 'Protégé.docx'), p('Fichier hors de l’espace'));
    chmodSync(target, 0o444);
    const before = [sha256(readFileSync(target)), statSync(target).mode & 0o777];
    await inPrivateTmp(async (_tmp, leftovers) => {
      let planted = '';
      hook.plant = {
        match: (path) => WORK_COPY.test(path),
        act: (path) => {
          planted = path;
          replaceByLink(path, target);
        },
      };
      const issue = await importIssue();
      expect(planted).not.toBe('');
      expect([sha256(readFileSync(target)), statSync(target).mode & 0o777]).toEqual(before);
      expectIssue(issue);
      expect(leftovers()).toEqual([]);
    });
  });

  it.skipIf(linkRefusal !== null)(`X3b (transposé, D-232) lien sans cible à la place de la copie de travail : aucun fichier n’est créé à sa cible, rien sous modeles/<id>/, aucun dossier de travail resté${IGNORE}`, async () => {
    const target = join(env.root, 'ailleurs', 'créé-par-le-lien.docx');
    await inPrivateTmp(async (_tmp, leftovers) => {
      let planted = '';
      hook.plant = {
        match: (path) => WORK_COPY.test(path),
        act: (path) => {
          planted = path;
          replaceByLink(path, target);
        },
      };
      const issue = await importIssue();
      expect(planted).not.toBe('');
      expect(existsSync(target)).toBe(false);
      expect(readdirSync(join(env.root, 'ailleurs'))).toEqual([]);
      expectIssue(issue);
      expect(leftovers()).toEqual([]);
    });
  });
});

describe.each(PLATFORMS)('(3) (4) (5) dossiers du document remplacés par un lien — %s', (_label, flag) => {
  beforeEach(async () => {
    await setup();
    NO_FOLLOW_OPEN.flag = flag;
  });
  afterEach(teardown);

  it('(4) « versions » remplacé par une jonction : relevé demandé, version importée, génération, archivage et ouverture refusés ; relevé automatique passé ; rien écrit ni changé dans le dossier visé', async () => {
    const t = await publishedTemplate();
    const doc = await importDocx('Compte rendu');
    const versions = join(dirname(doc.workingPath!), 'versions');
    const outside = join(env.root, 'versions-ailleurs');
    linkDirectory(versions, outside);
    writeDocx(doc.workingPath!, p('Modifiée dans l’éditeur'));
    const copySha = sha256(readFileSync(doc.workingPath!));
    const snapshot = listing(outside);
    hook.writes = [];
    const refused = { code: 'CONFLICT', message: subfolderRefusal('versions') };
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject(refused);
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e).toMatchObject({ code: 'CONFLICT', details: { refused: [{ code: 'CONFLICT', documentId: doc.item.id }], recorded: [] } });
    expect(e.message).toBe(`Un document n’a pas été relevé — ${doc.item.ref} « Compte rendu » : ${subfolderRefusal('versions')}`);
    // Retour dans l'application : passé, par le gestionnaire comme par un appel direct du service (8).
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect(service().syncExternal({ projectId, automatic: true })).toEqual([]);
    const source = writeDocx(join(env.root, 'Nouvelle version.docx'), p('Nouvelle version importée'));
    expect(await rejection(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source }))).toMatchObject(refused);
    expect(await rejection(app.call('documents.generate', { projectId, templateId: t.id, documentId: doc.item.id }))).toMatchObject(refused);
    expect(await rejection(app.call('documents.setArchived', { documentId: doc.item.id, archived: true }))).toMatchObject(refused);
    // (3) Ouverture : la dernière version n'est joignable qu'à travers le lien : refus, le lien reste, la copie aussi.
    expect(await rejection(app.call('documents.pathToOpen', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: subfolderRefusal('versions', true) });
    expect(lstatSync(versions).isSymbolicLink()).toBe(true);
    expect(sha256(readFileSync(doc.workingPath!))).toBe(copySha);
    expect(listing(outside)).toEqual(snapshot);
    // Aucun fichier ouvert en écriture à travers le lien, pas même un temporaire retiré ensuite.
    expect(hook.writes.filter((f) => f.startsWith(`${versions}${sep}`) || f.startsWith(`${outside}${sep}`))).toEqual([]);
    expect(versionsOf(doc.item.id).map((v) => [v.version, v.source])).toEqual([[1, 'imported']]);
    expect((await app.call('documents.get', { documentId: doc.item.id })).archived).toBe(false);
  });

  it('(4) copie intacte, « versions » remplacé par une jonction : « Relire » le dit aussi (relevé décidé avant de lire la copie)', async () => {
    const doc = await importDocx('Compte rendu');
    linkDirectory(join(dirname(doc.workingPath!), 'versions'), join(env.root, 'versions-ailleurs'));
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: subfolderRefusal('versions') });
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
  });

  it('(4) relevé OneNote (octets lus par le lecteur asynchrone), « versions » remplacé par une jonction : version refusée à l’écriture, rien écrit dans le dossier visé', () => {
    const value = 'premiers octets';
    const bytes = Buffer.from(value);
    const carnet = service().importFile({ projectId, typeKey: 'note', title: 'Carnet', sourcePath: join(env.root, 'Carnet.one') }, { bytes, sha256: sha256(bytes), sourceName: 'Carnet.one', text: `Page 1\n${value}`, note: 'Octets fictifs : stockage seulement.' });
    const versions = join(dirname(carnet.workingPath!), 'versions');
    const outside = join(env.root, 'versions-ailleurs');
    linkDirectory(versions, outside);
    writeFileSync(carnet.workingPath!, 'octets modifiés ONE');
    const snapshot = listing(outside);
    hook.writes = [];
    // Le gestionnaire lit la copie (lecteur asynchrone) puis écrit la version : l'écriture est le seul contrôle ici.
    const snap = service().oneExternalSnapshot(carnet.item.id)!;
    expect(snap).not.toBeNull();
    const read = { bytes: snap.source.bytes, sha256: snap.source.sha256, sourceName: snap.source.sourceName, text: 'Page 1\noctets modifiés ONE', note: 'Octets fictifs : stockage seulement.' };
    expect(thrown(() => service().syncPreparedOne(snap, read))).toMatchObject({ code: 'CONFLICT', message: subfolderRefusal('versions') });
    expect(listing(outside)).toEqual(snapshot);
    expect(hook.writes.filter((f) => f.startsWith(`${versions}${sep}`) || f.startsWith(`${outside}${sep}`))).toEqual([]);
    expect(versionsOf(carnet.item.id).map((v) => v.version)).toEqual([1]);
  });

  it('(4) première génération d’un document créé hors du module dont le dossier est déjà un lien : refusée, rien écrit dans le dossier visé (ni temporaire « .gen », ni dossier « versions »)', async () => {
    const t = await publishedTemplate();
    const item = await app.call('items.create', { projectId, typeKey: 'note', title: 'Créé depuis la liste' });
    const docDir = join(app.requireSession().info.directory, 'files', 'documents', item.id);
    const outside = join(env.root, 'dossier-ailleurs');
    mkdirSync(outside);
    mkdirSync(dirname(docDir), { recursive: true });
    symlinkSync(outside, docDir, 'junction');
    expect(await rejection(app.call('documents.generate', { projectId, templateId: t.id, documentId: item.id }))).toMatchObject({ code: 'CONFLICT', message: FOLDER_WRITE_REFUSAL });
    expect(readdirSync(outside)).toEqual([]);
    expect(lstatSync(docDir).isSymbolicLink()).toBe(true);
    expect(versionsOf(item.id)).toEqual([]);
  });

  // Revue des corrections d'ORCH (B1-a) : la réception ne refuse plus (le point fait foi : une opération reçue refusée n'est
  // jamais rejouée) ; avec un dossier remplacé par une jonction, la version cède sa place sans être gardée, et rien n'est
  // écrit ni retiré hors de l'espace.
  function displaceIn(doc: DocumentDetail, cleanup: string[]): unknown {
    const svc = service() as unknown as {
      docContext(id: string): { project: unknown; item: unknown; details: unknown };
      displaceLocalVersions(project: unknown, item: unknown, details: unknown, fromNumber: number, keepIds: ReadonlySet<string>, cleanup: string[]): void;
    };
    const c = svc.docContext(doc.item.id);
    const session = app.requireSession() as unknown as { tx<T>(fn: () => T): T };
    try {
      session.tx(() => svc.displaceLocalVersions(c.project, c.item, c.details, 1, new Set(), cleanup));
      return null;
    } catch (e) {
      return e;
    }
  }
  it('(4) réception : « recovered » remplacé par une jonction : rien n’y est écrit ; la version cède sa place sans être gardée', async () => {
    const doc = await importDocx('Compte rendu');
    const recovered = join(dirname(doc.workingPath!), 'recovered');
    const outside = join(env.root, 'recovered-ailleurs');
    mkdirSync(outside);
    symlinkSync(outside, recovered, 'junction');
    const cleanup: string[] = [];
    expect(displaceIn(doc, cleanup)).toBeNull();
    expect(readdirSync(outside)).toEqual([]);
    expect(cleanup).toEqual([doc.versions[0]!.absolutePath]);
    expect(versionsOf(doc.item.id)).toEqual([]);
  });
  it('(4) réception : « versions » remplacé par une jonction : rien n’y est lu ni retiré ; la version cède sa place sans être gardée', async () => {
    const doc = await importDocx('Compte rendu');
    const recovered = join(dirname(doc.workingPath!), 'recovered');
    const versionsOutside = join(env.root, 'versions-ailleurs');
    linkDirectory(join(dirname(doc.workingPath!), 'versions'), versionsOutside);
    const snapshot = listing(versionsOutside);
    const cleanup: string[] = [];
    expect(displaceIn(doc, cleanup)).toBeNull();
    expect(cleanup).toEqual([]);
    expect(existsSync(recovered)).toBe(false);
    expect(listing(versionsOutside)).toEqual(snapshot);
    expect(versionsOf(doc.item.id)).toEqual([]);
  });

  it('(5) dossier du document dont le chemin réel est ailleurs (jonction vers un chemin de volume, injectée) : refus (A) au relevé demandé, passé au relevé automatique, ouverture refusée sans rien retirer', async () => {
    const doc = await importDocx('Compte rendu');
    const docDir = dirname(doc.workingPath!);
    writeDocx(doc.workingPath!, p('Modifiée dans l’éditeur'));
    const copySha = sha256(readFileSync(doc.workingPath!));
    const seen: string[] = [];
    COPY_PLACE.realpath = (path) => {
      seen.push(path);
      return path === docDir ? '\\\\?\\Volume{0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0}\\ailleurs' : REAL_PLACE(path);
    };
    expect(lstatSync(docDir).isDirectory()).toBe(true);
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e.message).toBe(`Un document n’a pas été relevé — ${doc.item.ref} « Compte rendu » : ${LINK_REFUSAL}`);
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    expect(service().syncExternal({ projectId, automatic: true })).toEqual([]);
    const source = writeDocx(join(env.root, 'Nouvelle version.docx'), p('Nouvelle version importée'));
    expect(await rejection(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    expect(await rejection(app.call('documents.pathToOpen', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: FOLDER_OPEN_REFUSAL });
    expect((await app.call('documents.get', { documentId: doc.item.id })).workingCopy).toBe('missing');
    expect(seen).toContain(docDir);
    expect(lstatSync(docDir).isDirectory()).toBe(true);
    expect(sha256(readFileSync(doc.workingPath!))).toBe(copySha);
    expect(versionsOf(doc.item.id).map((v) => v.version)).toEqual([1]);
  });

  it('(5) dossier « versions » dont le chemin réel est ailleurs (injecté) : refus (4) au relevé demandé, rien écrit', async () => {
    const doc = await importDocx('Compte rendu');
    const versions = join(dirname(doc.workingPath!), 'versions');
    writeDocx(doc.workingPath!, p('Modifiée dans l’éditeur'));
    COPY_PLACE.realpath = (path) => (path === versions ? join(env.root, 'ailleurs') : REAL_PLACE(path));
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: subfolderRefusal('versions') });
    expect(readdirSync(versions).filter((f) => f.includes('.releve-') || f.endsWith(TEMP_SUFFIX))).toEqual([]);
    expect(versionsOf(doc.item.id).map((v) => v.version)).toEqual([1]);
  });

  it('(5) chemin réel qui ne diffère que par la casse : à sa place sous Windows et macOS, lien ailleurs ; chemin réel qui ne se relève pas : jamais un faux refus', async () => {
    const doc = await importDocx('Compte rendu');
    const docDir = dirname(doc.workingPath!);
    const upper = (path: string) => (path === docDir ? REAL_PLACE(path).toUpperCase() : REAL_PLACE(path));
    const relire = async (n: number) => {
      writeDocx(doc.workingPath!, p(`Modification ${n}`));
      return app.call('documents.syncExternal', { documentId: doc.item.id });
    };
    COPY_PLACE.realpath = upper;
    for (const platform of ['win32', 'darwin'] as const) {
      COPY_PLACE.platform = platform;
      expect(await relire(platform === 'win32' ? 1 : 2)).toHaveLength(1);
    }
    COPY_PLACE.platform = 'linux';
    // Sous Linux, la casse compte : un autre chemin réel est un autre dossier (sauf si le nom n'a aucune lettre).
    if (REAL_PLACE(docDir).toUpperCase() !== REAL_PLACE(docDir)) {
      expect(await rejection(relire(3))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    }
    delete COPY_PLACE.platform;
    COPY_PLACE.realpath = () => {
      throw Object.assign(new Error('EIO: i/o error, realpath'), { code: 'EIO' });
    };
    expect(await relire(4)).toHaveLength(1);
    expect((await app.call('documents.pathToOpen', { documentId: doc.item.id })).path).toBe(doc.workingPath);
  });

  it('(5) macOS : chemin réel rendu par le disque en forme décomposée (NFD, volume HFS+) : à sa place, jamais un faux refus ; ailleurs, la forme compte (D-231)', async () => {
    const doc = await importDocx('Compte rendu');
    const docDir = dirname(doc.workingPath!);
    // Nom de volume accentué : la forme composée (NFC) est celle des chemins de l'application, la forme décomposée celle
    // que HFS+ rend pour le dossier du document.
    const disk = '/Volumes/\u00c9quipe-Donn\u00e9es';
    COPY_PLACE.realpath = (path) => (path === docDir ? onFakeDisk(disk, path).normalize('NFD') : onFakeDisk(disk, path));
    const relire = async (n: number) => {
      writeDocx(doc.workingPath!, p(`Modification NFD ${n}`));
      return app.call('documents.syncExternal', { documentId: doc.item.id });
    };
    COPY_PLACE.platform = 'darwin';
    expect(await relire(1)).toHaveLength(1);
    expect((await app.call('documents.pathToOpen', { documentId: doc.item.id })).path).toBe(doc.workingPath);
    // Sous Linux et Windows, une autre forme est un autre nom : refusé.
    for (const platform of ['linux', 'win32'] as const) {
      COPY_PLACE.platform = platform;
      expect(await rejection(relire(platform === 'linux' ? 2 : 3))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
    }
  });

  // Windows réel seulement (seconde recette ciblée) : vraie jonction vers le chemin de volume du dossier visé
  // (« \\?\Volume{…}\… », que Node ne voit pas comme un lien). Sans chemin de volume ou sans jonction possible sur ce poste :
  // ignoré avec son motif, jamais réussi à vide. Modèle : dernier essai de `tests/unit/d229-dossier-reserve.test.ts`.
  it.runIf(process.platform === 'win32')('(5) Windows : jonction vers un chemin de volume à la place du dossier du document : relevé demandé et ouverture refusés, dossier visé intact', async (ctx) => {
    const { spawnSync } = await import('node:child_process');
    const doc = await importDocx('Compte rendu');
    const docDir = dirname(doc.workingPath!);
    const outside = join(env.root, `dossier-volume-${Math.random().toString(36).slice(2)}`);
    renameSync(docDir, outside);
    writeDocx(join(outside, basename(doc.workingPath!)), p('Copie hors de l’espace'));
    const lettre = outside.slice(0, 3);
    const vol = spawnSync('mountvol', [lettre, '/L'], { encoding: 'utf8' }).stdout?.trim() ?? '';
    if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(vol)) ctx.skip(`chemin de volume de ${lettre} introuvable (mountvol : « ${vol.slice(0, 80)} »)`);
    const mk = spawnSync('cmd', ['/d', '/c', 'mklink', '/J', docDir, vol + outside.slice(3)], { encoding: 'utf8' });
    if (mk.status !== 0) ctx.skip(`jonction vers un chemin de volume impossible sur ce poste (mklink : ${`${mk.stdout}${mk.stderr}`.trim().slice(0, 120)})`);
    try {
      const snapshot = listing(outside);
      expect(lstatSync(docDir).isDirectory()).toBe(true); // Node la suit : sans le contrôle de place, elle passerait
      expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: LINK_REFUSAL });
      expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
      expect(await rejection(app.call('documents.pathToOpen', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: FOLDER_OPEN_REFUSAL });
      expect(listing(outside)).toEqual(snapshot);
      expect(versionsOf(doc.item.id).map((v) => v.version)).toEqual([1]);
    } finally {
      // `rmdir` retire la jonction elle-même, jamais le contenu de sa cible.
      spawnSync('cmd', ['/d', '/c', 'rmdir', docDir], { encoding: 'utf8' });
    }
  });

  it.skipIf(linkRefusal !== null)(`(8) copie remplacée par un lien, relevé automatique demandé directement au service : passée sans version ni refus${IGNORE}`, async () => {
    const doc = await importDocx('Compte rendu');
    const target = writeDocx(join(env.root, 'ailleurs', 'Autre.docx'), p('Hors de l’espace'));
    unlinkSync(doc.workingPath!);
    symlinkSync(target, doc.workingPath!);
    // Le gestionnaire passe par `needsRelease` ; l'appel direct du service atteint le relevé lui-même (`prepareReleve`).
    expect(service().syncExternal({ projectId, automatic: true })).toEqual([]);
    expect(service().syncExternalDocument(doc.item.id, { projectId, automatic: true })).toBeNull();
    expect(versionsOf(doc.item.id).map((v) => v.version)).toEqual([1]);
    expect(lstatSync(doc.workingPath!).isSymbolicLink()).toBe(true);
  });
});

describe('(6) double du texte sous l’extension de la copie : seulement pour un format lu, dans la capacité du lecteur', () => {
  beforeEach(setup);
  afterEach(teardown);
  const doubles = (ext: string) => hook.copies.filter((f) => basename(f).startsWith('.releve-') && f.endsWith(`${TEMP_SUFFIX}${ext}`));

  it('format qu’aucun lecteur ne connaît (.xyz) : version relevée sans texte, aucun double créé', async () => {
    const source = join(env.root, 'Relevé.xyz');
    writeFileSync(source, 'octets d’un format inconnu');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Relevé' });
    writeFileSync(d.workingPath!, 'octets modifiés dans un outil du poste');
    hook.copies = [];
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toHaveLength(1);
    expect(doubles('.xyz')).toEqual([]);
    expect(versionsOf(d.item.id).map((v) => [v.version, v.content_text])).toEqual([[1, ''], [2, '']]);
  });

  it('copie relevée au-delà de la capacité du lecteur (.fodg) : version sans texte, note de capacité, aucun double ; dans sa capacité, double créé puis retiré', async () => {
    const source = join(CORPUS_DIR, 'pieces', 'plan.fodg');
    const xml = readFileSync(source, 'utf8');
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Plan' });
    truncateSync(d.workingPath!, READ_TOOL_MAX_BYTES + 1);
    hook.copies = [];
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toHaveLength(1);
    expect(doubles('.fodg')).toEqual([]);
    const v2 = versionsOf(d.item.id)[1]!;
    expect(v2.content_text).toBe('');
    expect(v2.note).not.toBeNull();
    // Garde : dans sa capacité, le double est créé puis retiré (texte lu sous l'extension de la copie).
    writeFileSync(d.workingPath!, xml.replace('Salle A', 'Salle Z'));
    hook.copies = [];
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toHaveLength(1);
    expect(doubles('.fodg')).toHaveLength(1);
    expect(existsSync(doubles('.fodg')[0]!)).toBe(false);
    expect(versionsOf(d.item.id)[2]!.content_text).toContain('Salle Z');
  });
});

describe('(2) imports : dossier d’un lot retiré après un échec, sans parcourir un autre volume', () => {
  const SETTINGS = { mapping: ['externalKey', 'title'], externalSource: 'jira' };
  beforeEach(async () => {
    hook.mounts.clear();
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  });
  afterEach(teardown);

  it('dossier d’un autre volume dans le dossier du lot (montage imité par les appareils) : rien n’y est retiré, le reste du lot oui', async () => {
    const sourcePath = join(env.root, 'tickets.csv');
    writeFileSync(sourcePath, 'Clé;Titre\nPRJ-1;Premier ticket\n', 'utf8');
    const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS });
    const directory = app.requireSession().info.directory;
    let mounted = '';
    let mountedMode = -1;
    let stored = '';
    vi.spyOn(ImportService.prototype as unknown as { applyBatch: (p: unknown, storedPath: string | null) => void }, 'applyBatch').mockImplementation((_p, storedPath) => {
      stored = join(directory, storedPath!);
      mounted = join(dirname(stored), 'volume-monte');
      mkdirSync(mounted);
      writeFileSync(join(mounted, 'donnee.txt'), 'octets d’un autre volume');
      chmodSync(join(mounted, 'donnee.txt'), 0o444);
      mountedMode = statSync(mounted).mode & 0o777;
      hook.mounts.add(mounted);
      throw new PosError('CONFLICT', 'Échec simulé du lot.');
    });
    const before = () => [readFileSync(join(mounted, 'donnee.txt'), 'utf8'), statSync(join(mounted, 'donnee.txt')).mode & 0o777];
    const e = await rejection(app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    hook.mounts.clear();
    // Retrait arrêté au dossier de l'autre volume (EXDEV, sans conséquence) : ce qui le précède est retiré, lui jamais.
    expect(before()).toEqual(['octets d’un autre volume', 0o444]);
    // Mode du dossier relevé avant et après (sous Windows, un dossier n'a que l'attribut « lecture seule »).
    expect(statSync(mounted).mode & 0o777).toBe(mountedMode);
  });
});

// Garde : le contrôle de place relit le chemin réel par `realpathSync.native` de Node quand rien n'est injecté.
it('COPY_PLACE : chemin réel de Node par défaut', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-place-'));
  try {
    expect(COPY_PLACE.realpath(dir)).toBe(realpathSync.native(dir));
    expect(COPY_PLACE.platform).toBeUndefined();
  } finally {
    removeTreeSync(dir);
  }
});
