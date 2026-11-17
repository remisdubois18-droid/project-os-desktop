/**
 * D231-MODELES-SANS-LIEN (UC-23, UC-24) — décision du propriétaire du 2026-11-15, point 8 de D-226, option (a), m7 de la revue
 * de D229-COPIES-SANS-LIEN : rien du dossier d'un modèle (`files/documents/modeles/<id>`) n'est écrit ni protégé à travers
 * un lien.
 *
 * Défaut reproduit (revue d'ORCH, Linux) : le dossier d'un modèle remplacé par un lien vers un dossier hors de l'espace
 * recevait la nouvelle version importée (`documents.importTemplateVersion`) ; un lien posé à la place du fichier d'une
 * version brouillon recevait `chmod 0o444` à la publication (`documents.publishTemplateVersion`) : le fichier visé, hors
 * de l'espace, changeait de mode.
 *
 * Après le correctif : chaque dossier du chemin sous la racine des documents est relevé par `lstat` et vérifié à sa place
 * (`copyLink`, `atItsPlace`) avant toute écriture ; un lien (même sans cible) à la place du fichier d'une version refuse
 * la publication avant toute inscription ; le mode est posé sur un descripteur ouvert sans suivre de lien.
 *
 * Chaque essai est joué deux fois : avec le drapeau `O_NOFOLLOW` de ce poste, puis en Windows simulé (`NO_FOLLOW_OPEN.flag =
 * 0`), sans variable d'environnement. Jonction : `COPY_PLACE` (chemin réel et plate-forme injectés). Non éprouvé sous Windows.
 */
import { chmodSync, constants, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { chosenNodeVerdict, COPY_PLACE, DocumentService } from '../../src/backend/modules/documents/service';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeV2, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';
import { replaceFile } from '../helpers/remplacer-fichier';

const hook = vi.hoisted(() => ({
  afterWrite: null as ((target: string) => void) | null,
  afterLibrary: null as ((path: string) => void) | null,
  removeFails: false,
  readChanges: false,
  /** Chemins lus par `readBoundedFile` (aucune lecture du contenu d'une source refusée). */
  reads: [] as string[],
  /** Appelé juste avant la lecture d'une source (course : un état change entre le contrôle et la lecture). */
  beforeRead: null as ((path: string) => void) | null,
  /** Appelé juste après la lecture d'une source (D-232, ORCH : retrait ou échange du nom après la lecture). */
  afterRead: null as ((path: string) => void) | null,
  /** Chemins remis en écriture par `makeWritable` (D-232, ORCH). */
  writable: [] as string[],
  /** Lectures bornées d'un descripteur (`readBoundedFd`, D-232 : source choisie lue sur le descripteur contrôlé). */
  fdReads: 0,
  /** Appelés juste avant et juste après la lecture d'un descripteur (course : le nom change pendant la lecture). */
  beforeFdRead: null as (() => void) | null,
  afterFdRead: null as (() => void) | null,
  /** Appelé juste après une ouverture sans suivi (course : le nom change entre l'ouverture et le premier relevé). */
  afterOpen: null as ((path: string) => void) | null,
  /** Appelé juste avant une ouverture sans suivi (course : un dossier du chemin change entre la marche et l'ouverture). */
  beforeOpen: null as ((path: string) => void) | null,
  /** Appelé juste après un `lstat` bigint (D-232 : relevé final de la source choisie, entre les deux marches refaites). */
  afterBigLstat: null as ((path: string) => void) | null,
}));
// Relevé final de la source choisie (`lstatSync` bigint de `readChosenSource`) : crochet juste après, pour placer un état entre ce
// relevé et la seconde marche refaite (D-232, quatrième relecture des correctifs d'ORCH : rôle propre de chaque marche).
vi.mock('node:fs', async (importOriginal) => {
  const orig = await importOriginal<typeof import('node:fs')>();
  const lstatSync = ((path: Parameters<typeof orig.lstatSync>[0], options?: Parameters<typeof orig.lstatSync>[1]) => {
    const st = orig.lstatSync(path, options);
    if ((options as { bigint?: boolean } | undefined)?.bigint) hook.afterBigLstat?.(String(path));
    return st;
  }) as typeof orig.lstatSync;
  return { ...orig, lstatSync, default: { ...orig, lstatSync } };
});
vi.mock('../../src/backend/util/files', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/util/files')>();
  return {
    ...orig,
    writeFileAtomic: (target: string, ...rest: unknown[]) => {
      (orig.writeFileAtomic as (...a: unknown[]) => void)(target, ...rest);
      hook.afterWrite?.(target);
    },
    makeWritable: (path: string) => {
      hook.writable.push(path);
      orig.makeWritable(path);
    },
  };
});
// Paquet de la bibliothèque : crochet juste après sa construction (dossier de travail privé).
vi.mock('../../src/backend/modules/documents/docx', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/modules/documents/docx')>();
  return {
    ...orig,
    writeLibraryPackage: (...args: Parameters<typeof orig.writeLibraryPackage>) => {
      orig.writeLibraryPackage(...args);
      hook.afterLibrary?.(args[1]);
    },
  };
});
// Retrait du dossier de travail (`removeWorkDirectory` passe par `fs.promises.rm`) : refus simulé, code non passager (aucune reprise).
vi.mock('node:fs/promises', async (importOriginal) => {
  const orig = await importOriginal<typeof import('node:fs/promises')>();
  const rm = (...args: Parameters<typeof orig.rm>): Promise<void> =>
    hook.removeFails && String(args[0]).includes('project-os-modele-') ? Promise.reject(Object.assign(new Error('retrait refusé (essai)'), { code: 'EINVAL' })) : orig.rm(...args);
  return { ...orig, rm, default: { ...orig, rm } };
});

// Lecture bornée d'une source : changement de taille simulé pendant la lecture (le texte est celui de `bounded-file.ts`, que le produit réécrit).
vi.mock('../../src/backend/util/bounded-file', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/util/bounded-file')>();
  return {
    ...orig,
    readBoundedFile: (...args: Parameters<typeof orig.readBoundedFile>) => {
      hook.reads.push(args[0]);
      hook.beforeRead?.(args[0]);
      if (hook.readChanges) throw new PosError('UNSUPPORTED', `${args[2] ?? 'Le fichier'} a changé pendant la lecture. Relancez l’aperçu.`);
      const bytes = orig.readBoundedFile(...args);
      hook.afterRead?.(args[0]);
      return bytes;
    },
    openNoFollowSync: (...args: Parameters<typeof orig.openNoFollowSync>) => {
      hook.beforeOpen?.(args[0]);
      const fd = orig.openNoFollowSync(...args);
      hook.afterOpen?.(args[0]);
      return fd;
    },
    readBoundedFd: (...args: Parameters<typeof orig.readBoundedFd>) => {
      hook.fdReads += 1;
      hook.beforeFdRead?.();
      if (hook.readChanges) throw new PosError('UNSUPPORTED', `${args[2] ?? 'Le fichier'} a changé pendant la lecture. Relancez l’aperçu.`);
      const bytes = orig.readBoundedFd(...args);
      hook.afterFdRead?.();
      return bytes;
    },
  };
});

const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const REAL_PLACE = { realpath: COPY_PLACE.realpath, platform: COPY_PLACE.platform };
const PLATFORMS: [string, number][] = [
  [REAL_FLAG !== 0 ? 'avec O_NOFOLLOW (Linux, macOS)' : 'drapeau de ce poste (Windows : O_NOFOLLOW absent)', REAL_FLAG],
  ['Windows simulé (NO_FOLLOW_OPEN.flag = 0)', 0],
];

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
/** Un lien physique (`linkSync`) ne se crée pas partout (volumes sans lien physique, droits) : les essais qui en posent un sont alors ignorés. */
const hardLinkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-physique-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    linkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code ?? 'inconnu';
  } finally {
    removeTreeSync(dir);
  }
})();
/** Textes d'un fichier de version qui a plus d'un nom (lien physique), mot pour mot (relance 5, R1). */
const OTHER_NAME_PUBLISH = 'Ce fichier a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l’a ni protégé ni publié. Retirez l’autre nom, puis réessayez.';
const OTHER_NAME_IMPORT = 'Ce fichier a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l’a ni protégé ni importé. Retirez l’autre nom, puis réessayez.';
const OTHER_NAME_HISTORY = 'ce fichier a un autre nom ailleurs sur le disque (lien physique) : rien protégé';
const OTHER_NAME_DISCARD = 'Ce fichier a un autre nom ailleurs sur le disque (lien physique) : Project OS n’a rien retiré ni changé. Retirez l’autre nom, puis réessayez.';
const OTHER_NAME_DISCARD_HISTORY = 'un autre nom existe : rien retiré ni changé';
/** Refus d'une source choisie qui est un lien ou dont un dossier est un lien (`chosenSourceLink` du service), texte exact. */
const LINK_IN_PATH = (name: string): string =>
  `Le fichier choisi est un lien, ou se trouve dans un dossier qui est un lien (« ${name} ») : Project OS ne le suit pas et n’a rien importé. Choisissez le fichier à son emplacement réel.`;
const OTHER_NAME_SOURCE = 'Le fichier choisi a un autre nom ailleurs sur le disque (lien physique) : Project OS n’a rien importé. Retirez l’autre nom ou choisissez une copie du fichier, puis réessayez.';
const IGNORE_PHYSIQUE = hardLinkRefusal ? ` — ignoré : ce poste refuse de créer un lien physique (${hardLinkRefusal})` : '';
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let env: TestEnv;
let app: BackendApp;
let workspace: string;
let outside: string;
let privateTmp: string;
const TMP_VARIABLES = ['TMPDIR', 'TEMP', 'TMP'] as const;
const savedTmp = new Map<string, string | undefined>();
const contexts = new Map<string, ModuleContext>();
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => { contexts.set(m.id, ctx); return m.createHandlers!(ctx); } } : m));
}

const modelDir = (id: string) => join(workspace, 'files', 'documents', 'modeles', id);
const versionRel = (id: string) => app.requireSession().db.all<{ relative_path: string }>('SELECT relative_path FROM document_template_versions WHERE template_id = ? ORDER BY version', id).map((r) => r.relative_path);
const files = (dir: string): string[] => (existsSync(dir) ? (readdirSync(dir, { recursive: true }) as string[]).sort() : []);
const rejected = (p: Promise<unknown>): Promise<unknown> => p.then(() => null, (e: unknown) => e);

async function draftTemplate(name = 'Note'): Promise<{ id: string; versionId: string }> {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, `${name}.docx`)), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  return { id: t.id, versionId: t.versions[0]!.id };
}
async function publish(versionId: string): Promise<void> {
  await app.call('documents.setBindings', { versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId });
}
async function publishedTemplate(): Promise<string> {
  const t = await draftTemplate();
  await publish(t.versionId);
  return t.id;
}
/** Déplace le dossier du modèle hors de l'espace et pose un lien à sa place ; rend le dossier visé. */
function linkDir(path: string, moved: string): string {
  renameSync(path, moved);
  symlinkSync(moved, path, 'dir');
  return moved;
}

describe.each(PLATFORMS)('modèles sans lien — %s', (_label, flag) => {
  beforeEach(async () => {
    NO_FOLLOW_OPEN.flag = flag;
    env = testEnv();
    contexts.clear();
    app = env.makeApp({ modules: withContexts() });
    // Dossier temporaire du système propre à cet essai : les dossiers de travail des modèles (`project-os-modele-*`) y sont comptés.
    privateTmp = join(env.root, 'tmp-systeme');
    mkdirSync(privateTmp);
    for (const name of TMP_VARIABLES) {
      savedTmp.set(name, process.env[name]);
      process.env[name] = privateTmp;
    }
    workspace = join(env.workspacesDir, 'ws');
    await app.call('workspace.create', { directory: workspace, name: 'WS' });
    await app.call('methods.importDefinition', { definition: methodeV2() });
    outside = join(env.root, 'ailleurs');
    mkdirSync(outside);
  });
  afterEach(() => {
    hook.afterWrite = null;
    hook.afterLibrary = null;
    hook.removeFails = false;
    hook.reads = [];
    hook.beforeRead = null;
    hook.afterRead = null;
    hook.writable = [];
    hook.fdReads = 0;
    hook.beforeFdRead = null;
    hook.afterFdRead = null;
    hook.afterOpen = null;
    hook.beforeOpen = null;
    hook.afterBigLstat = null;
    vi.restoreAllMocks();
    NO_FOLLOW_OPEN.flag = REAL_FLAG;
    COPY_PLACE.realpath = REAL_PLACE.realpath;
    COPY_PLACE.platform = REAL_PLACE.platform;
    for (const name of TMP_VARIABLES) {
      const before = savedTmp.get(name);
      if (before === undefined) delete process.env[name];
      else process.env[name] = before;
    }
    env.cleanup();
  });

  it('cas sains : import, publication (0o444), nouvelle version importée et publiée', async () => {
    const id = await publishedTemplate();
    expect(statSync(join(workspace, ...versionRel(id)[0]!.split('/'))).mode & 0o777).toBe(0o444);
    const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') });
    expect(t.versions).toHaveLength(2);
    expect(files(modelDir(id)).filter((f) => f.endsWith('.anon'))).toEqual([]);
    await publish(t.versions[1]!.id);
    expect(statSync(join(workspace, ...versionRel(id)[1]!.split('/'))).mode & 0o777).toBe(0o444);
  });

  it.skipIf(linkRefusal !== null)(`dossier du modèle remplacé par un lien : import d'une version refusé, rien écrit dans le dossier visé${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const moved = linkDir(modelDir(id), join(outside, 'deplace'));
    const avant = files(moved);
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx')) }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual(avant);
    expect(versionRel(id)).toHaveLength(1);
  });

  it.skipIf(linkRefusal !== null)(`copie anonymisée dont le dossier « modeles » est un lien : refus, rien écrit${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const moved = linkDir(join(workspace, 'files', 'documents', 'modeles'), join(outside, 'modeles'));
    const avant = files(moved);
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', library: true }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual(avant);
  });

  it.skipIf(linkRefusal !== null)(`bibliothèque : dossier « modeles » remplacé par un lien : refus, rien écrit${IGNORE}`, async () => {
    const lib = (await app.call('documents.library', {})) as { key: string }[];
    expect(lib.length).toBeGreaterThan(0);
    const modeles = join(workspace, 'files', 'documents', 'modeles');
    mkdirSync(modeles, { recursive: true });
    const moved = linkDir(modeles, join(outside, 'modeles'));
    const e = await rejected(app.call('documents.addFromLibrary', { libraryKey: lib[0]!.key }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual([]);
  });

  it('jonction simulée (COPY_PLACE) : même refus, rien écrit', async () => {
    const id = await publishedTemplate();
    const dir = modelDir(id);
    const avant = files(dir);
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => (p === dir ? join(outside, 'ailleurs-du-volume') : REAL_PLACE.realpath(p));
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx')) }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(dir)).toEqual(avant);
    expect(versionRel(id)).toHaveLength(1);
  });

  /** Parcours sain complet (import, publication, nouvelle version, bibliothèque, copie) : jamais un faux refus. */
  async function parcoursSain(): Promise<void> {
    const id = await publishedTemplate();
    const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') });
    expect(t.versions).toHaveLength(2);
    await publish(t.versions[1]!.id);
    const lib = (await app.call('documents.library', {})) as { key: string }[];
    await app.call('documents.addFromLibrary', { libraryKey: lib[0]!.key });
    await app.call('documents.copyTemplate', { templateId: id, name: 'Copie' });
  }

  it('macOS : « Dossier des documents » accentué dont les sous-dossiers sont rendus en forme décomposée (NFD) : jamais un faux refus', async () => {
    const racine = join(env.root, 'Modèles été');
    mkdirSync(racine);
    await app.call('documents.setFolder', { folderPath: racine });
    const racineReelle = REAL_PLACE.realpath(racine);
    COPY_PLACE.platform = 'darwin';
    COPY_PLACE.realpath = (p) => (p === racineReelle ? p : REAL_PLACE.realpath(p).normalize('NFD'));
    await parcoursSain();
    expect(readdirSync(racine).length).toBeGreaterThan(0);
  });

  it('Windows : chemin réel rendu dans une autre casse : jamais un faux refus', async () => {
    const racine = join(env.root, 'Partage Été');
    mkdirSync(racine);
    await app.call('documents.setFolder', { folderPath: racine });
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => REAL_PLACE.realpath(p).toUpperCase();
    await parcoursSain();
  });

  it.skipIf(linkRefusal !== null)(`« Dossier des documents » réglé par un chemin qui est un lien : jamais un faux refus${IGNORE}`, async () => {
    const reel = join(env.root, 'Partage Été');
    mkdirSync(reel);
    const viaLien = join(env.root, 'partage-lien');
    symlinkSync(reel, viaLien, 'dir');
    await app.call('documents.setFolder', { folderPath: viaLien });
    await parcoursSain();
  });

  it('chemin réel qui ne se relève pas : jamais un faux refus', async () => {
    const id = await publishedTemplate();
    COPY_PLACE.realpath = () => {
      throw new Error('EACCES');
    };
    const again = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v3.docx'), undefined, 'Trois') });
    expect(again.versions).toHaveLength(2);
  });

  it.skipIf(linkRefusal !== null)(`fichier de la version remplacé par un lien vers un fichier hors de l'espace : publication refusée, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftTemplate();
    await app.call('documents.setBindings', { versionId: t.versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const file = join(workspace, ...versionRel(t.id)[0]!.split('/'));
    const target = writeDocx(join(outside, 'visé.docx'), undefined, 'Hors de l’espace');
    chmodSync(target, 0o644);
    const modeBefore = statSync(target).mode & 0o777; // portable : sous Windows, Node rend 0o666 (ou 0o444 en lecture seule)
    const sha = sha256(readFileSync(target));
    unlinkSync(file);
    symlinkSync(target, file);
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(statSync(target).mode & 0o777).toBe(modeBefore);
    expect(statSync(target).mode & 0o200).not.toBe(0);
    expect(sha256(readFileSync(target))).toBe(sha);
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
    expect((await app.call('documents.getTemplate', { templateId: t.id })).versions[0]!.status).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`lien sans cible à la place du fichier de la version : refus, rien créé${IGNORE}`, async () => {
    const t = await draftTemplate();
    await app.call('documents.setBindings', { versionId: t.versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const file = join(workspace, ...versionRel(t.id)[0]!.split('/'));
    const ghost = join(outside, 'fantome.docx');
    unlinkSync(file);
    symlinkSync(ghost, file);
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(ghost)).toBe(false);
    expect(files(outside)).toEqual([]);
  });

  /* ---------- Relance 1 : publication, abandon, course, rejeu reçu ---------- */

  type Probe = { copyLink: (relativePath: string) => string | null; templateFile: (v: unknown) => string; assertTemplatePathInPlace: (...a: unknown[]) => void; versionRow: (id: string) => unknown; applyTemplateVersionRecord: (...a: unknown[]) => unknown };
  const proto = DocumentService.prototype as unknown as Probe;

  /** Brouillon prêt à publier + un fichier visé hors de l'espace (mode connu, empreinte). */
  async function draftWithTarget(): Promise<{ id: string; versionId: string; file: string; target: string; modeBefore: number; sha: string }> {
    const t = await draftTemplate();
    await app.call('documents.setBindings', { versionId: t.versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const target = writeDocx(join(outside, 'cible.docx'), undefined, 'Hors de l’espace');
    chmodSync(target, 0o644);
    return { ...t, file: join(workspace, ...versionRel(t.id)[0]!.split('/')), target, modeBefore: statSync(target).mode & 0o777, sha: sha256(readFileSync(target)) };
  }
  const intact = (target: string, modeBefore: number, sha: string): void => {
    expect(statSync(target).mode & 0o777).toBe(modeBefore);
    expect(statSync(target).mode & 0o200).not.toBe(0);
    expect(sha256(readFileSync(target))).toBe(sha);
  };
  const status = (versionId: string): string | undefined => app.requireSession().db.get<{ status: string }>('SELECT status FROM document_template_versions WHERE id = ?', versionId)?.status;
  const summaries = (templateId: string): string[] =>
    app.requireSession().db.all<{ data: string }>('SELECT data FROM events WHERE entity_id = ? ORDER BY rowid', templateId).map((r) => String((JSON.parse(r.data) as { summary?: string }).summary ?? ''));
  const receive = async (method: string, params: Record<string, unknown>, source: 'received' | 'point' = 'received') => {
    const actor = app.requireSession().actor;
    return contexts.get('sync')!.capture.replay({ id: `op-${method}-${Math.random()}`, method, params, createdIds: [], accountId: actor.id, accountName: actor.name, at: new Date().toISOString(), source });
  };

  it.skipIf(linkRefusal !== null)(`publication : dossier du modèle remplacé par un lien vers un dossier hors de l'espace : refus, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o644);
    const mode = statSync(vise).mode & 0o777;
    const sha = sha256(readFileSync(vise));
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    intact(vise, mode, sha);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`publication : dossier « modeles » remplacé par un lien : refus, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(join(workspace, 'files', 'documents', 'modeles'), join(outside, 'modeles'));
    const vise = join(moved, t.id, basename(t.file));
    chmodSync(vise, 0o644);
    const mode = statSync(vise).mode & 0o777;
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(statSync(vise).mode & 0o777).toBe(mode);
    expect(status(t.versionId)).toBe('draft');
  });

  it('publication : jonction simulée (COPY_PLACE) à la place du dossier du modèle : refus, version en brouillon', async () => {
    const t = await draftWithTarget();
    const dir = modelDir(t.id);
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => (p === dir ? join(outside, 'ailleurs-du-volume') : REAL_PLACE.realpath(p));
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(status(t.versionId)).toBe('draft');
    expect(statSync(t.file).mode & 0o200).not.toBe(0);
  });

  it.skipIf(linkRefusal !== null)(`course : lien posé entre le relevé et l'ouverture : publication refusée (ELOOP), le fichier visé garde son mode, rien inscrit${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const original = proto.assertTemplatePathInPlace;
    vi.spyOn(proto, 'assertTemplatePathInPlace').mockImplementation(function (this: unknown, ...args: unknown[]) {
      original.apply(this, args); // le relevé voit un fichier ordinaire …
      unlinkSync(t.file); // … puis un lien est posé à sa place, avant l'ouverture
      symlinkSync(t.target, t.file);
    });
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    intact(t.target, t.modeBefore, t.sha);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`course : lien posé après l'ouverture : la publication réussit, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const original = proto.versionRow;
    let calls = 0;
    vi.spyOn(proto, 'versionRow').mockImplementation(function (this: unknown, id: string) {
      const row = original.call(this, id);
      if (++calls === 2) {
        unlinkSync(t.file);
        symlinkSync(t.target, t.file);
      }
      return row;
    });
    await app.call('documents.publishTemplateVersion', { versionId: t.versionId });
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : fichier de la version remplacé par un lien : publié quand même (le point fait foi), rien protégé à travers le lien, l'historique le dit${IGNORE}`, async () => {
    const t = await draftWithTarget();
    unlinkSync(t.file);
    symlinkSync(t.target, t.file);
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    intact(t.target, t.modeBefore, t.sha);
    expect(lstatSync(t.file).isSymbolicLink()).toBe(true);
    expect(summaries(t.id).some((m) => m.includes('publiée') && m.includes('lien') && m.includes('rien protégé'))).toBe(true);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : dossier du modèle remplacé par un lien : publié quand même, fichier visé intact${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o644);
    const mode = statSync(vise).mode & 0o777;
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    expect(statSync(vise).mode & 0o777).toBe(mode);
  });

  it('rejeu reçu, cas sain : publié et protégé (lecture seule) comme avant', async () => {
    const t = await draftWithTarget();
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    expect(statSync(t.file).mode & 0o200).toBe(0);
  });

  it.skipIf(linkRefusal !== null)(`abandon d'un brouillon : dossier du modèle remplacé par un lien : refus, rien retiré ni rendu inscriptible${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o444);
    const mode = statSync(vise).mode & 0o777;
    const e = await rejected(app.call('documents.discardTemplateDraft', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(existsSync(vise)).toBe(true);
    expect(statSync(vise).mode & 0o777).toBe(mode);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`abandon d'un brouillon : dossier « modeles » remplacé par un lien : refus, rien retiré${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(join(workspace, 'files', 'documents', 'modeles'), join(outside, 'modeles'));
    const e = await rejected(app.call('documents.discardTemplateDraft', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(join(moved, t.id, basename(t.file)))).toBe(true);
    expect(status(t.versionId)).toBe('draft');
  });

  it("abandon d'un brouillon : jonction simulée (COPY_PLACE) à la place du dossier du modèle : refus, fichier gardé", async () => {
    const t = await draftWithTarget();
    const dir = modelDir(t.id);
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => (p === dir ? join(outside, 'ailleurs-du-volume') : REAL_PLACE.realpath(p));
    const e = await rejected(app.call('documents.discardTemplateDraft', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(t.file)).toBe(true);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`abandon d'un brouillon : lien à la place du fichier lui-même : le lien est retiré, jamais la cible${IGNORE}`, async () => {
    const t = await draftWithTarget();
    unlinkSync(t.file);
    symlinkSync(t.target, t.file);
    await app.call('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(lstatSync(t.file, { throwIfNoEntry: false })).toBeUndefined();
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : abandon avec un dossier du modèle remplacé par un lien : ligne retirée, fichier visé ni retiré ni rendu inscriptible, l'historique le dit${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o444);
    const mode = statSync(vise).mode & 0o777;
    const r = await receive('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBeUndefined();
    expect(existsSync(vise)).toBe(true);
    expect(statSync(vise).mode & 0o777).toBe(mode);
    expect(summaries(t.id).some((m) => m.includes('abandonné') && m.includes('lien') && m.includes('rien retiré'))).toBe(true);
  });

  it('rejeu reçu : abandon, cas sain : fichier retiré comme avant', async () => {
    const t = await draftWithTarget();
    const r = await receive('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(existsSync(t.file)).toBe(false);
  });

  it.skipIf(linkRefusal !== null)(`échec de l'inscription d'une version : dossier remplacé par un lien pendant l'opération : rien retiré à travers le lien${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const dir = modelDir(id);
    const victime = join(outside, 'victime');
    mkdirSync(victime);
    // Le fichier que l'import va écrire sous « v2-… » existe aussi, sous le même nom, dans le dossier visé.
    const nom = 'v2-v2.docx';
    const fichier = writeDocx(join(victime, nom), undefined, 'Victime');
    chmodSync(fichier, 0o444);
    const mode = statSync(fichier).mode & 0o777;
    vi.spyOn(proto, 'applyTemplateVersionRecord').mockImplementation(() => {
      renameSync(dir, join(outside, 'deplace'));
      symlinkSync(victime, dir, 'dir');
      throw new Error('échec simulé de l’inscription');
    });
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx')) }));
    expect(e).toBeTruthy();
    expect(existsSync(fichier)).toBe(true);
    expect(statSync(fichier).mode & 0o777).toBe(mode);
  });

  it.skipIf(linkRefusal !== null)(`copie anonymisée de travail remplacée par un lien après son écriture : refus, jamais lue à travers le lien${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const adapter = adapterFor('x.docx');
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const original = adapter.anonymizedCopy.bind(adapter);
    vi.spyOn(adapter, 'anonymizedCopy').mockImplementation((source: string, out: string) => {
      const removed = original(source, out);
      unlinkSync(out);
      symlinkSync(secret, out);
      return removed;
    });
    // Jamais inspectée à travers le lien : aucune inspection d'un chemin qui est un lien au moment de l'appel.
    const inspectedLinks: string[] = [];
    const inspect = adapter.inspect.bind(adapter);
    vi.spyOn(adapter, 'inspect').mockImplementation((path: string) => {
      if (lstatSync(path).isSymbolicLink()) inspectedLinks.push(path);
      return inspect(path);
    });
    const modeles = join(workspace, 'files', 'documents', 'modeles');
    const fichiers = () => files(modeles).filter((f) => f.includes('.')); // le dossier vide du nouveau modèle reste (comme avant)
    const avant = fichiers();
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', library: true }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Un lien a pris la place de la copie anonymisée pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez.' });
    expect(files(modeles).filter((f) => f.endsWith('.anon'))).toEqual([]);
    expect(inspectedLinks).toEqual([]);
    expect(fichiers()).toEqual(avant);
    expect(existsSync(secret)).toBe(true);
  });

  /* ---------- Relance 2 : dossier de travail privé, empreinte des octets écrits, preuves manquantes ---------- */

  const insideWorkspace = (p: string): boolean => p.startsWith(workspace);
  const versionShas = (): string[] => app.requireSession().db.all<{ sha256: string }>('SELECT sha256 FROM document_template_versions').map((r) => r.sha256);
  /** Aucune version qui porte ces octets : ni la ligne, ni un fichier sous « modeles ». */
  const carriesNothingOf = (secret: string): void => {
    const sha = sha256(readFileSync(secret));
    expect(versionShas()).not.toContain(sha);
    const modeles = join(workspace, 'files', 'documents', 'modeles');
    for (const f of files(modeles)) {
      const full = join(modeles, f);
      if (lstatSync(full).isFile()) expect(sha256(readFileSync(full))).not.toBe(sha);
    }
  };

  it.skipIf(linkRefusal !== null)(`bibliothèque : paquet construit hors de l'espace ; remplacé par un lien avant sa relecture : CONFLICT, aucune version qui porte les octets visés${IGNORE}`, async () => {
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const built: string[] = [];
    hook.afterLibrary = (path) => {
      built.push(path);
      unlinkSync(path);
      symlinkSync(secret, path);
    };
    const lib = (await app.call('documents.library', {})) as { key: string }[];
    const e = await rejected(app.call('documents.addFromLibrary', { libraryKey: lib[0]!.key }));
    expect(built).toHaveLength(1);
    expect(insideWorkspace(built[0]!)).toBe(false); // le paquet n'est jamais construit dans le dossier des documents
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Un lien a pris la place du paquet du modèle pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez.' });
    carriesNothingOf(secret);
    expect(versionShas()).toEqual([]);
  });

  it.skipIf(linkRefusal !== null)(`copie anonymisée : copie de travail hors de l'espace ; remplacée par un lien avant sa relecture : CONFLICT, aucune version qui porte les octets visés${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const adapter = adapterFor('x.docx');
    const original = adapter.inspect.bind(adapter);
    const seen: string[] = [];
    vi.spyOn(adapter, 'inspect').mockImplementation((path: string) => {
      seen.push(path);
      if (/[\\/]copie\.[a-z]+$/.test(path) && !insideWorkspace(path)) {
        unlinkSync(path);
        symlinkSync(secret, path);
      }
      return original(path);
    });
    const avant = versionShas();
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', library: true }));
    expect(seen.some((p) => !insideWorkspace(p))).toBe(true); // la copie anonymisée n'est jamais produite dans le dossier des documents
    expect(e).toMatchObject({ code: 'CONFLICT' });
    carriesNothingOf(secret);
    expect(versionShas()).toEqual(avant);
  });

  it.skipIf(linkRefusal !== null)(`fichier de la version remplacé par un lien juste après son écriture : la ligne ne porte ni l'empreinte, ni la taille, ni les emplacements du fichier visé${IGNORE}`, async () => {
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const secretSha = sha256(readFileSync(secret));
    const source = writeDocx(join(env.root, 'Note.docx'));
    const sourceSize = readFileSync(source).length;
    const sourceSlots = JSON.stringify(adapterFor('x.docx').inspect(source).slots);
    let swapped = false;
    hook.afterWrite = (target) => {
      if (!swapped && /modeles[\\/][^\\/]+[\\/]v1-/.test(target)) {
        swapped = true;
        unlinkSync(target);
        symlinkSync(secret, target);
      }
    };
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
    expect(swapped).toBe(true); // le lien a bien été posé
    const row = app.requireSession().db.get<{ sha256: string; size: number; slots: string }>('SELECT sha256, size, slots FROM document_template_versions WHERE template_id = ?', t.id)!;
    expect(row.sha256).not.toBe(secretSha);
    // Taille et emplacements viennent des octets lus de la source, jamais d'une relecture par chemin de la cible (MX8).
    expect(row.size).toBe(sourceSize);
    expect(row.slots).toBe(sourceSlots);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : lien posé après l'ouverture (descripteur déjà ouvert) : la publication réussit (jamais refusée), cible intacte${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const original = proto.versionRow;
    let calls = 0;
    vi.spyOn(proto, 'versionRow').mockImplementation(function (this: unknown, id: string) {
      const row = original.call(this, id);
      if (++calls === 2) {
        unlinkSync(t.file);
        symlinkSync(t.target, t.file);
      }
      return row;
    });
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(calls).toBeGreaterThanOrEqual(2);
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`rejeu de source « point » : traité comme un geste local, refusé si le fichier est un lien (choix écrit : seule la réception du point fait foi)${IGNORE}`, async () => {
    const t = await draftWithTarget();
    unlinkSync(t.file);
    symlinkSync(t.target, t.file);
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId }, 'point');
    expect(r.ok).toBe(false);
    expect(status(t.versionId)).toBe('draft');
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`échec de l'inscription d'un nouveau modèle : dossier remplacé par un lien pendant l'opération : rien retiré à travers le lien${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const victime = join(outside, 'victime');
    mkdirSync(victime);
    let fichier = '';
    vi.spyOn(proto as unknown as { applyTemplateRecord: (...a: unknown[]) => unknown }, 'applyTemplateRecord').mockImplementation((...a: unknown[]) => {
      const p = a[0] as { templateId: string };
      const dir = modelDir(p.templateId);
      fichier = writeDocx(join(victime, readdirSync(dir)[0]!), undefined, 'Victime');
      chmodSync(fichier, 0o444);
      renameSync(dir, join(outside, 'deplace'));
      symlinkSync(victime, dir, 'dir');
      throw new Error('échec simulé de l’inscription');
    });
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie' }));
    expect(e).toBeTruthy();
    expect(fichier).not.toBe('');
    expect(existsSync(fichier)).toBe(true);
    expect(statSync(fichier).mode & 0o200).toBe(0); // jamais rendu inscriptible
  });

  it.skipIf(linkRefusal !== null)(`abandon local : dossier remplacé par un lien après l'inscription : second relevé, rien retiré à travers le lien${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const dir = modelDir(t.id);
    const victime = join(outside, 'victime');
    mkdirSync(victime);
    const fichier = writeDocx(join(victime, basename(t.file)), undefined, 'Victime');
    chmodSync(fichier, 0o444);
    const record = (DocumentService.prototype as unknown as { record: (...a: unknown[]) => unknown }).record;
    vi.spyOn(proto as unknown as { record: (...a: unknown[]) => unknown }, 'record').mockImplementation(function (this: unknown, ...a: unknown[]) {
      const out = record.apply(this, a);
      if (a[3] === 'template_draft_discarded') {
        renameSync(dir, join(outside, 'deplace'));
        symlinkSync(victime, dir, 'dir');
      }
      return out;
    });
    await app.call('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(existsSync(fichier)).toBe(true);
    expect(statSync(fichier).mode & 0o200).toBe(0);
    // Un lien vu seulement au second relevé : l'historique le dit aussi.
    expect(summaries(t.id).some((m) => m.includes('lien') && m.includes('rien retiré'))).toBe(true);
  });

  it("abandon dans le parcours sain : brouillon d'une version, modèle neuf et copie abandonnés, jamais un faux refus (NFD darwin, casse win32, chemin réel illisible)", async () => {
    let n = 0;
    const sain = async (): Promise<void> => {
      n++;
      const id = await publishedTemplate();
      const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, `v2-${n}.docx`), undefined, 'Deuxième') });
      await app.call('documents.discardTemplateDraft', { versionId: t.versions[1]!.id });
      expect(versionRel(id)).toHaveLength(1);
      const neuf = await draftTemplate(`Neuf${n}`);
      await app.call('documents.discardTemplateDraft', { versionId: neuf.versionId });
      expect(status(neuf.versionId)).toBeUndefined();
      const c = await app.call('documents.copyTemplate', { templateId: id, name: `Copie${n}`, anonymize: true });
      await app.call('documents.discardTemplateDraft', { versionId: c.versions[0]!.id });
      expect(status(c.versions[0]!.id)).toBeUndefined();
    };
    const racine = join(env.root, 'Modèles été');
    mkdirSync(racine);
    await app.call('documents.setFolder', { folderPath: racine });
    const racineReelle = REAL_PLACE.realpath(racine);
    COPY_PLACE.platform = 'darwin';
    COPY_PLACE.realpath = (p) => (p === racineReelle ? p : REAL_PLACE.realpath(p).normalize('NFD'));
    await sain();
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => REAL_PLACE.realpath(p).toUpperCase();
    await sain();
    COPY_PLACE.realpath = () => {
      throw new Error('EACCES');
    };
    await sain();
  });

  it.skipIf(linkRefusal !== null)(`abandon dans le parcours sain : « Dossier des documents » réglé par un lien${IGNORE}`, async () => {
    const reel = join(env.root, 'Partage Été');
    mkdirSync(reel);
    const viaLien = join(env.root, 'partage-lien');
    symlinkSync(reel, viaLien, 'dir');
    await app.call('documents.setFolder', { folderPath: viaLien });
    const t = await draftTemplate();
    await app.call('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(status(t.versionId)).toBeUndefined();
  });

  it.each([['я'.repeat(96)], ['模'.repeat(62)]])("import d'un modèle au nom long non latin (%s) par documents.importTemplate : réussi, copie anonymisée comprise", async (nom) => {
    const sourcePath = writeDocx(join(env.root, `${nom}.docx`));
    const t = await app.call('documents.importTemplate', { sourcePath, name: 'Long', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t.versions).toHaveLength(1);
    expect(files(modelDir(t.id)).filter((f) => f.includes('.anon'))).toEqual([]);
    await app.call('documents.discardTemplateDraft', { versionId: t.versions[0]!.id });
    const again = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, `${nom}-2.docx`)), name: 'Long 2', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'remove' });
    expect(again.versions).toHaveLength(1);
  });

  /* ---------- Relance 3 : source lue une fois, dossier de travail du contrat commun, publication ---------- */

  const leftovers = (): string[] => readdirSync(privateTmp).filter((n) => n.startsWith('project-os-modele-'));
  const storedPathOf = (versionId: string): string => {
    const row = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_template_versions WHERE id = ?', versionId)!;
    return join(workspace, ...row.relative_path.split('/'));
  };
  const rowOf = (versionId: string) => app.requireSession().db.get<{ slots: string; sha256: string; size: number }>('SELECT slots, sha256, size FROM document_template_versions WHERE id = ?', versionId)!;
  const slotsOfFile = (path: string): string => JSON.stringify(adapterFor('x.docx').inspect(path).slots);

  it('dossier de travail privé (SONDE-P4) : aucun project-os-modele-* resté après bibliothèque, import, copie anonymisée ou non, version importée et un échec', async () => {
    const lib = (await app.call('documents.library', {})) as { key: string }[];
    await app.call('documents.addFromLibrary', { libraryKey: lib[0]!.key });
    expect(leftovers()).toEqual([]);
    const id = await publishedTemplate(); // import anonymisé
    await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Garde.docx')), name: 'Garde', metadata: 'keep' });
    await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') });
    await app.call('documents.copyTemplate', { templateId: id, name: 'Anonyme', anonymize: true });
    await app.call('documents.copyTemplate', { templateId: id, name: 'Simple' });
    expect(leftovers()).toEqual([]);
    const adapter = adapterFor('x.docx');
    const seen: string[] = [];
    vi.spyOn(adapter, 'inspect').mockImplementation((path: string) => {
      seen.push(path);
      throw new Error('échec simulé');
    });
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Échec', anonymize: true }));
    vi.restoreAllMocks();
    expect(e).toBeTruthy();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((p) => p.startsWith(privateTmp) && /project-os-modele-/.test(p))).toBe(true); // l'inspection se fait dans le dossier de travail privé
    expect(leftovers()).toEqual([]);
  });

  it('dossier de travail privé : un retrait impossible après un succès est tracé (console.warn), le modèle est importé ; après un échec, l’avertissement est joint au message', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    hook.removeFails = true;
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note' });
    expect(t.versions).toHaveLength(1);
    const [dir] = leftovers();
    expect(dir).toBeDefined();
    const notice = (d: string) => `[documents:nettoyage] Le dossier de travail temporaire du modèle n’a pas pu être supprimé : il contient une copie du modèle, supprimez-le (${join(privateTmp, d)}).`;
    expect(warn).toHaveBeenCalledWith(notice(dir!));
    vi.spyOn(adapterFor('x.docx'), 'inspect').mockImplementation(() => {
      throw new Error('échec simulé');
    });
    const e = await rejected(app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Autre.docx')), name: 'Autre' }));
    vi.restoreAllMocks();
    expect(e).toMatchObject({ message: expect.stringContaining('Le dossier de travail temporaire du modèle n’a pas pu être supprimé') });
    hook.removeFails = false;
    for (const d of leftovers()) removeTreeSync(join(privateTmp, d));
  });

  /** Source réécrite (sans emplacement) juste après sa première inspection : la ligne décrit les octets rangés (SONDE-P3, MX8). */
  const rewritten = (source: string, when: 'before' | 'after' = 'after', macros = false): { swapped: () => boolean } => {
    const adapter = adapterFor('x.docx');
    const original = adapter.inspect.bind(adapter);
    let done = false;
    const swap = () => {
      done = true;
      chmodSync(source, 0o644);
      writeDocx(source, undefined, 'Autre {{champ_inconnu_sonde}}', macros ? [{ name: 'word/vbaProject.bin', text: 'macros (essai)' }] : []);
    };
    vi.spyOn(adapter, 'inspect').mockImplementation((path: string) => {
      if (!done && when === 'before') swap();
      const out = original(path);
      if (!done) swap();
      return out;
    });
    return { swapped: () => done };
  };

  it('source réécrite après sa première inspection : version importée, emplacements et empreinte de la ligne égaux à ceux du fichier rangé (P3)', async () => {
    const id = await publishedTemplate();
    const source = writeDocx(join(env.root, 'v2.docx'), undefined, 'Référence {{reference}}');
    const probe = rewritten(source);
    const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: source });
    vi.restoreAllMocks();
    expect(probe.swapped()).toBe(true);
    const stored = storedPathOf(t.versions[1]!.id);
    const row = rowOf(t.versions[1]!.id);
    expect(row.slots).toBe(slotsOfFile(stored));
    expect(row.slots).not.toContain('champ_inconnu_sonde');
    expect(row.sha256).toBe(sha256(readFileSync(stored)));
    expect(row.size).toBe(readFileSync(stored).length);
  });

  it('source réécrite entre sa lecture et sa première inspection : version importée, emplacements de la ligne égaux à ceux du fichier rangé (MX2)', async () => {
    const id = await publishedTemplate();
    const source = writeDocx(join(env.root, 'v2.docx'), undefined, 'Référence {{reference}}');
    const probe = rewritten(source, 'before');
    const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: source });
    vi.restoreAllMocks();
    expect(probe.swapped()).toBe(true);
    const stored = storedPathOf(t.versions[1]!.id);
    expect(rowOf(t.versions[1]!.id).slots).toBe(slotsOfFile(stored));
    expect(rowOf(t.versions[1]!.id).slots).not.toContain('champ_inconnu_sonde');
  });

  it('source réécrite après sa première inspection : import avec métadonnées conservées, emplacements de la ligne égaux à ceux du fichier rangé (P3)', async () => {
    const source = writeDocx(join(env.root, 'Note.docx'), undefined, 'Référence {{reference}}');
    const probe = rewritten(source);
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Note', metadata: 'keep' });
    vi.restoreAllMocks();
    expect(probe.swapped()).toBe(true);
    const stored = storedPathOf(t.versions[0]!.id);
    expect(rowOf(t.versions[0]!.id).slots).toBe(slotsOfFile(stored));
    expect(rowOf(t.versions[0]!.id).slots).not.toContain('champ_inconnu_sonde');
  });

  it('source de l’espace réécrite après sa première inspection : copie, emplacements de la ligne égaux à ceux du fichier rangé (P3)', async () => {
    const id = await publishedTemplate();
    const source = storedPathOf((await app.call('documents.getTemplate', { templateId: id })).versions[0]!.id);
    const probe = rewritten(source);
    const copy = await app.call('documents.copyTemplate', { templateId: id, name: 'Copie' });
    vi.restoreAllMocks();
    expect(probe.swapped()).toBe(true);
    const stored = storedPathOf(copy.versions[0]!.id);
    expect(rowOf(copy.versions[0]!.id).slots).toBe(slotsOfFile(stored));
    expect(rowOf(copy.versions[0]!.id).sha256).toBe(sha256(readFileSync(stored)));
  });

  describe.each([[false], [true]])('copie d’un modèle, anonymisation : %s', (anonymize) => {
    it.skipIf(linkRefusal !== null)(`fichier de la version remplacé par un lien après le contrôle de templateFile : CONFLICT, aucune version ne porte l'empreinte du fichier visé (P5)${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
      const secretSha = sha256(readFileSync(secret));
      const original = proto.templateFile;
      vi.spyOn(proto, 'templateFile').mockImplementation(function (this: unknown, v: unknown) {
        const path = original.call(this, v);
        chmodSync(path, 0o644);
        unlinkSync(path);
        symlinkSync(secret, path);
        return path;
      });
      const avant = versionShas();
      const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', anonymize }));
      vi.restoreAllMocks();
      expect(e).toMatchObject({ code: 'CONFLICT', message: 'Un lien a pris la place du fichier du modèle pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez.' });
      expect(versionShas()).toEqual(avant);
      expect(versionShas()).not.toContain(secretSha);
      carriesNothingOf(secret);
      expect(leftovers()).toEqual([]);
    });

    it(`fichier de la version remplacé par un autre fichier après le contrôle de templateFile : CONFLICT (empreinte différente), rien écrit`, async () => {
      const id = await publishedTemplate();
      const autre = writeDocx(join(outside, 'autre.docx'), undefined, 'Autre {{champ_inconnu_sonde}}');
      const autreSha = sha256(readFileSync(autre));
      const original = proto.templateFile;
      vi.spyOn(proto, 'templateFile').mockImplementation(function (this: unknown, v: unknown) {
        const path = original.call(this, v);
        chmodSync(path, 0o644);
        writeFileSync(path, readFileSync(autre));
        return path;
      });
      const avant = versionShas();
      const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', anonymize }));
      vi.restoreAllMocks();
      expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé pendant la copie') });
      expect(versionShas()).toEqual(avant);
      expect(versionShas()).not.toContain(autreSha);
      expect(leftovers()).toEqual([]);
    });
  });

  it('deux imports de version simultanés pour un même modèle : un seul est inscrit, le fichier rangé est celui de sa ligne', async () => {
    const id = await publishedTemplate();
    mkdirSync(join(env.root, 'a'));
    mkdirSync(join(env.root, 'b'));
    const a = writeDocx(join(env.root, 'a', 'v2.docx'), undefined, 'Première');
    const b = writeDocx(join(env.root, 'b', 'v2.docx'), undefined, 'Seconde');
    const results = await Promise.allSettled([a, b].map((sourcePath) => app.call('documents.importTemplateVersion', { templateId: id, sourcePath })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'CONFLICT' } });
    const rows = app.requireSession().db.all<{ relative_path: string; sha256: string }>('SELECT relative_path, sha256 FROM document_template_versions WHERE template_id = ? ORDER BY version', id);
    expect(rows).toHaveLength(2);
    expect(sha256(readFileSync(join(workspace, ...rows[1]!.relative_path.split('/'))))).toBe(rows[1]!.sha256);
    expect(leftovers()).toEqual([]);
  });

  it.skipIf(linkRefusal !== null)(`dossier du modèle remplacé par un lien pendant l'attente du dossier de travail : import d'une version refusé juste avant l'écriture, rien écrit dans le dossier visé${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const dir = modelDir(id);
    const adapter = adapterFor('x.docx');
    const original = adapter.inspect.bind(adapter);
    let moved = '';
    let avant: string[] = [];
    vi.spyOn(adapter, 'inspect').mockImplementation((path: string) => {
      if (!moved) {
        moved = linkDir(dir, join(outside, 'deplace')); // après le premier relevé, pendant le travail hors de l'espace
        avant = files(moved);
      }
      return original(path);
    });
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') }));
    vi.restoreAllMocks();
    expect(moved).not.toBe('');
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual(avant);
    expect(versionRel(id)).toHaveLength(1);
    expect(leftovers()).toEqual([]);
  });

  /* Publication : relevé, ouverture et identité du descripteur (m3, m4) */

  /** Plante `act` juste après le premier relevé (`copyLink`) d'un chemin de modèle. */
  const afterFirstCopyLink = (act: () => void): void => {
    const original = proto.copyLink;
    let done = false;
    vi.spyOn(proto, 'copyLink').mockImplementation(function (this: unknown, r: string) {
      const out = original.call(this, r);
      if (!done && r.includes('modeles')) {
        done = true;
        act();
      }
      return out;
    });
  };
  /** Dossier du modèle déplacé hors de l'espace, lien posé à sa place vers un dossier « victime » qui contient un fichier de même nom. */
  const victimDirectory = (t: { id: string; file: string }): { plant: () => void; fichier: string; mode: number } => {
    const dir = modelDir(t.id);
    const victime = join(outside, 'victime');
    mkdirSync(victime);
    const fichier = writeDocx(join(victime, basename(t.file)), undefined, 'Victime');
    chmodSync(fichier, 0o644);
    return {
      fichier,
      mode: statSync(fichier).mode & 0o777,
      plant: () => {
        renameSync(dir, join(outside, 'deplace'));
        symlinkSync(victime, dir, 'dir');
      },
    };
  };

  it.skipIf(linkRefusal !== null)(`rejeu reçu : lien posé entre le relevé et l'ouverture (dans la transaction) : publié, cible intacte, l'historique dit « rien protégé »${IGNORE}`, async () => {
    const t = await draftWithTarget();
    afterFirstCopyLink(() => {
      unlinkSync(t.file);
      symlinkSync(t.target, t.file);
    });
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    vi.restoreAllMocks();
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    intact(t.target, t.modeBefore, t.sha);
    expect(summaries(t.id).some((m) => m.includes('publiée') && m.includes('rien protégé'))).toBe(true);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : dossier remplacé par un lien entre le relevé et l'ouverture (P2) : publié, fichier visé dans son mode d'origine, l'historique dit « rien protégé »${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const v = victimDirectory(t);
    afterFirstCopyLink(v.plant);
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    vi.restoreAllMocks();
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    expect(statSync(v.fichier).mode & 0o200).not.toBe(0);
    expect(statSync(v.fichier).mode & 0o777).toBe(v.mode);
    expect(summaries(t.id).some((m) => m.includes('publiée') && m.includes('rien protégé'))).toBe(true);
  });

  it.skipIf(linkRefusal !== null)(`publication locale : dossier remplacé par un lien juste après le relevé (P2b) : refus CONFLICT, fichier visé dans son mode d'origine, version en brouillon${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const v = victimDirectory(t);
    const original = proto.assertTemplatePathInPlace;
    vi.spyOn(proto, 'assertTemplatePathInPlace').mockImplementation(function (this: unknown, ...args: unknown[]) {
      original.apply(this, args);
      v.plant();
    });
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    vi.restoreAllMocks();
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(statSync(v.fichier).mode & 0o200).not.toBe(0);
    expect(status(t.versionId)).toBe('draft');
  });

  /** Fichier de la version remplacé par un autre fichier ordinaire (nouveau nœud) au moment du recoupement du descripteur. */
  // Sous Windows, le fichier ouvert est d'abord retiré (un renommage par-dessus est refusé, troisième recette, D-238) ; si Windows
  // refuse encore, la raison est rendue par `refus()` et l'essai se saute avec elle.
  const replacedAtRecheck = (t: { file: string }): { refus: () => string | null } => {
    const original = proto.copyLink;
    let calls = 0;
    let refus: string | null = null;
    vi.spyOn(proto, 'copyLink').mockImplementation(function (this: unknown, r: string) {
      if (r.includes('modeles') && ++calls === 2) {
        const neuf = `${t.file}.neuf`;
        writeFileSync(neuf, readFileSync(t.file));
        refus = replaceFile(neuf, t.file);
      }
      return original.call(this, r);
    });
    return { refus: () => refus };
  };

  it('publication locale : fichier remplacé par un autre nœud entre l’ouverture et le recoupement : refus CONFLICT, version en brouillon, rien protégé', async (ctx) => {
    const t = await draftWithTarget();
    const swap = replacedAtRecheck(t);
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    vi.restoreAllMocks();
    if (swap.refus() !== null) ctx.skip(swap.refus()!);
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Le fichier de cette version a changé pendant la publication : Project OS n’y a rien protégé ni publié. Réessayez.' });
    expect(status(t.versionId)).toBe('draft');
    expect(statSync(t.file).mode & 0o200).not.toBe(0);
  });

  it('rejeu reçu : fichier remplacé par un autre nœud entre l’ouverture et le recoupement : publié (jamais refusé), rien protégé, l’historique le dit', async (ctx) => {
    const t = await draftWithTarget();
    const swap = replacedAtRecheck(t);
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    vi.restoreAllMocks();
    if (swap.refus() !== null) ctx.skip(swap.refus()!);
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    expect(statSync(t.file).mode & 0o200).not.toBe(0);
    expect(summaries(t.id).some((m) => m.includes('publiée') && m.includes('le fichier de cette version a changé pendant la publication : rien protégé'))).toBe(true);
    // Aucun lien n'existe : l'historique ne parle pas d'un lien.
    expect(summaries(t.id).some((m) => m.includes('publiée') && m.includes('est un lien'))).toBe(false);
  });

  /* ---------- Relance 4 : lien physique, source sous la racine des documents, import anonymisé, messages ---------- */

  const hardLinkTo = (file: string, target: string): void => {
    unlinkSync(file);
    linkSync(target, file);
  };

  it.skipIf(hardLinkRefusal !== null)(`publication locale : fichier de la version remplacé par un lien physique vers un fichier hors de l'espace (PH1) : refus CONFLICT, fichier visé dans son mode d'origine, version en brouillon${IGNORE_PHYSIQUE}`, async () => {
    const t = await draftWithTarget();
    hardLinkTo(t.file, t.target);
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME_PUBLISH });
    expect((e as PosError).message).not.toMatch(/remplacé par un lien|Remettez/);
    intact(t.target, t.modeBefore, t.sha);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(hardLinkRefusal !== null)(`rejeu reçu : fichier de la version remplacé par un lien physique (PH2) : publié (jamais refusé), fichier visé dans son mode d'origine, l'historique dit « rien protégé »${IGNORE_PHYSIQUE}`, async () => {
    const t = await draftWithTarget();
    hardLinkTo(t.file, t.target);
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    intact(t.target, t.modeBefore, t.sha);
    expect(summaries(t.id).some((m) => m.includes('publiée') && m.includes(OTHER_NAME_HISTORY))).toBe(true);
    expect(summaries(t.id).some((m) => m.includes('est un lien') || m.includes('remplacé par un lien'))).toBe(false);
  });

  it.skipIf(hardLinkRefusal !== null)(`import d'une version : cible déjà présente qui a plus d'un nom (lien physique vers un fichier en lecture seule hors de l'espace, PH3) : refus CONFLICT avant toute écriture, fichier visé intact${IGNORE_PHYSIQUE}`, async () => {
    const id = await publishedTemplate();
    const victime = writeDocx(join(outside, 'victime.docx'), undefined, 'Victime');
    chmodSync(victime, 0o444);
    const mode = statSync(victime).mode & 0o777;
    const sha = sha256(readFileSync(victime));
    linkSync(victime, join(modelDir(id), 'v2-v2.docx')); // nom prévisible de la version suivante
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME_IMPORT });
    expect((e as PosError).message).not.toMatch(/remplacé par un lien|Remettez/);
    expect(statSync(victime).mode & 0o777).toBe(mode);
    expect(sha256(readFileSync(victime))).toBe(sha);
    expect(versionRel(id)).toHaveLength(1);
    expect(leftovers()).toEqual([]);
  });

  /* ---------- Relance 5 : autre nom (lien physique) ---------- */

  it.skipIf(hardLinkRefusal !== null)(`publication locale : second nom posé par le réalignement (« .<nom>.realign-ancien ») : refus avec le texte du lien physique, aucun fchmod ; une fois l'autre nom retiré, la publication réussit${IGNORE_PHYSIQUE}`, async () => {
    const t = await draftWithTarget();
    const ancien = join(modelDir(t.id), `.${basename(t.file)}.realign-ancien`);
    linkSync(t.file, ancien);
    const modeBefore = statSync(t.file).mode & 0o777;
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME_PUBLISH });
    expect(status(t.versionId)).toBe('draft');
    expect(statSync(t.file).mode & 0o777).toBe(modeBefore);
    unlinkSync(ancien);
    await app.call('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(status(t.versionId)).toBe('published');
    expect(statSync(t.file).mode & 0o200).toBe(0);
  });

  describe.each([
    ['geste local', false],
    ['rejeu reçu', true],
  ] as const)('abandon d’un brouillon dont le fichier a un autre nom (HL-DISCARD) — %s', (_what, received) => {
    const discard = (versionId: string) => (received ? receive('documents.discardTemplateDraft', { versionId }) : app.call('documents.discardTemplateDraft', { versionId }));
    /** Brouillon dont le fichier est remplacé par un second nom d'un fichier en lecture seule hors de l'espace. */
    async function sharedDraft() {
      const t = await draftWithTarget();
      chmodSync(t.target, 0o444);
      const mode = statSync(t.target).mode & 0o777;
      hardLinkTo(t.file, t.target);
      return { ...t, mode };
    }
    const victimIntact = (t: { target: string; mode: number; sha: string }): void => {
      expect(statSync(t.target).mode & 0o777).toBe(t.mode);
      expect(sha256(readFileSync(t.target))).toBe(t.sha);
    };

    // D-232 (ORCH, cinquième revue) : hors Windows, retirer un nom ne demande jamais le droit d'écriture sur le fichier ; le fichier
    // d'un brouillon n'est donc jamais remis en écriture par chemin (un second nom posé juste avant changerait le mode de l'autre nom).
    // Branche « hors Windows » : écartée sur un vrai Windows (la plate-forme du processus y décide ; essais de la recette, D-232).
    it.skipIf(process.platform === 'win32')(`(D-232) hors Windows : un brouillon à un seul nom est retiré sans remise en écriture par chemin`, async () => {
      const t = await draftWithTarget();
      hook.writable = [];
      const r = await discard(t.versionId);
      if (received) expect((r as { ok: boolean }).ok).toBe(true);
      expect(status(t.versionId)).toBeUndefined();
      expect(lstatSync(t.file, { throwIfNoEntry: false })).toBeUndefined();
      expect(hook.writable.filter((p) => p === t.file)).toEqual([]);
    });

    it.skipIf(hardLinkRefusal !== null || process.platform === 'win32')(`hors Windows : le nom du brouillon est retiré, l'autre nom garde son contenu et son mode (jamais remis en écriture)${IGNORE_PHYSIQUE}`, async () => {
      const t = await sharedDraft();
      const r = await discard(t.versionId);
      if (received) expect((r as { ok: boolean }).ok).toBe(true);
      expect(status(t.versionId)).toBeUndefined();
      expect(lstatSync(t.file, { throwIfNoEntry: false })).toBeUndefined();
      victimIntact(t);
      expect(summaries(t.id).some((m) => m.includes(OTHER_NAME_DISCARD_HISTORY))).toBe(false);
    });

    it.skipIf(hardLinkRefusal !== null)(`Windows simulé (COPY_PLACE.platform) : rien n'est retiré ni changé ; ${received ? 'la ligne est retirée et l’historique le dit' : 'refus CONFLICT, le brouillon reste'}${IGNORE_PHYSIQUE}`, async () => {
      const t = await sharedDraft();
      COPY_PLACE.platform = 'win32';
      if (received) {
        const r = await discard(t.versionId);
        expect((r as { ok: boolean }).ok).toBe(true);
        expect(status(t.versionId)).toBeUndefined();
        expect(summaries(t.id).some((m) => m.includes('abandonné') && m.includes(OTHER_NAME_DISCARD_HISTORY))).toBe(true);
      } else {
        const e = await rejected(discard(t.versionId));
        expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME_DISCARD });
        expect((e as PosError).message).not.toMatch(/remplacé par un lien|Remettez/);
        expect(status(t.versionId)).toBe('draft');
      }
      expect(lstatSync(t.file).isFile()).toBe(true);
      victimIntact(t);
    });
  });

  it.skipIf(hardLinkRefusal !== null)(`échec de l'inscription d'une version (HL-FAILPATH) : second nom posé juste après l'écriture ; hors Windows le nom est retiré sans remise en écriture, sous Windows simulé rien n'est retiré${IGNORE_PHYSIQUE}`, async () => {
    // Tour « hors Windows » écarté sur un vrai Windows (la plate-forme du processus y décide ; D-232).
    for (const windows of process.platform === 'win32' ? [true] : [false, true]) {
      const id = await publishedTemplate();
      const victime = writeDocx(join(outside, `victime-${windows ? 'w' : 'p'}.docx`), undefined, 'Victime');
      chmodSync(victime, 0o444);
      const mode = statSync(victime).mode & 0o777;
      const sha = sha256(readFileSync(victime));
      const fichier = join(modelDir(id), `v${versionRel(id).length + 1}-v2.docx`);
      hook.afterWrite = (target) => {
        if (target === fichier) hardLinkTo(target, victime);
      };
      vi.spyOn(proto, 'applyTemplateVersionRecord').mockImplementation(() => {
        throw new Error('échec simulé de l’inscription');
      });
      COPY_PLACE.platform = windows ? 'win32' : REAL_PLACE.platform;
      const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') }));
      vi.restoreAllMocks();
      hook.afterWrite = null;
      expect(e).toBeTruthy();
      expect(existsSync(victime)).toBe(true);
      expect(statSync(victime).mode & 0o777).toBe(mode);
      expect(sha256(readFileSync(victime))).toBe(sha);
      expect(lstatSync(fichier, { throwIfNoEntry: false }) === undefined).toBe(!windows);
      // Nettoyage du second nom pour le tour suivant (le fichier d'un modèle abandonné n'a pas d'autre sort ici).
      if (windows) unlinkSync(fichier);
      COPY_PLACE.platform = REAL_PLACE.platform;
    }
  });

  it.skipIf(hardLinkRefusal !== null)(`échec de l'inscription d'un nouveau modèle (HL-FAILPATH) : second nom posé juste après l'écriture ; le fichier visé garde son mode${IGNORE_PHYSIQUE}`, async () => {
    const victime = writeDocx(join(outside, 'victime.docx'), undefined, 'Victime');
    chmodSync(victime, 0o444);
    const mode = statSync(victime).mode & 0o777;
    hook.afterWrite = (target) => {
      if (/modeles/.test(target) && target.endsWith('.docx')) hardLinkTo(target, victime);
    };
    vi.spyOn(proto as unknown as { applyTemplateRecord: (...a: unknown[]) => unknown }, 'applyTemplateRecord').mockImplementation(() => {
      throw new Error('échec simulé de l’inscription');
    });
    const e = await rejected(app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Nouveau.docx')), name: 'Nouveau' }));
    vi.restoreAllMocks();
    hook.afterWrite = null;
    expect(e).toBeTruthy();
    expect(existsSync(victime)).toBe(true);
    expect(statSync(victime).mode & 0o777).toBe(mode);
  });

  /** Source choisie sous la racine des documents ou de l'espace : lue sans suivre de lien, dossier lié refusé (PWS). */
  const documentsRoot = (): string => join(workspace, 'files', 'documents');
  const shared = (name: string, dir = join(documentsRoot(), 'partage')): { dir: string; file: string } => {
    mkdirSync(dir, { recursive: true });
    return { dir, file: join(dir, name) };
  };
  const nothingCarried = (secret: string): void => {
    expect(versionShas()).not.toContain(sha256(readFileSync(secret)));
    carriesNothingOf(secret);
    expect(leftovers()).toEqual([]);
  };

  describe.each([
    ['Modèle importé', (_id: string, sourcePath: string) => app.call('documents.importTemplate', { sourcePath, name: 'Commun', metadata: 'keep' })],
    ['Version importée', (id: string, sourcePath: string) => app.call('documents.importTemplateVersion', { templateId: id, sourcePath })],
  ] as const)('source choisie sous la racine des documents — %s', (what, run) => {
    it.skipIf(linkRefusal !== null)(`fichier qui est un lien vers un fichier hors de l'espace (PWS) : CONFLICT, rien écrit, aucune version ne porte les octets visés${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
      const s = shared('Modèle commun.docx');
      symlinkSync(secret, s.file);
      const avant = versionShas();
      const e = await rejected(run(id, s.file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
      expect(versionShas()).toEqual(avant);
      nothingCarried(secret);
    });

    it.skipIf(linkRefusal !== null)(`dossier qui est un lien vers un dossier hors de l'espace : CONFLICT, rien écrit${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const dossier = join(outside, 'dossier-secret');
      mkdirSync(dossier);
      const secret = writeDocx(join(dossier, 'secret.docx'), undefined, 'Secret {{reference}}');
      mkdirSync(documentsRoot(), { recursive: true });
      symlinkSync(dossier, join(documentsRoot(), 'partage-lien'), 'dir');
      const avant = versionShas();
      const e = await rejected(run(id, join(documentsRoot(), 'partage-lien', 'secret.docx')));
      expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
      expect(versionShas()).toEqual(avant);
      nothingCarried(secret);
    });

    it.skipIf(linkRefusal !== null)(`sous le dossier de l'espace (hors des documents) : fichier lié ou dossier lié, CONFLICT, rien écrit${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
      const depot = join(workspace, 'depot');
      mkdirSync(depot);
      symlinkSync(secret, join(depot, 'lien.docx'));
      symlinkSync(outside, join(depot, 'dossier-lie'), 'dir');
      const avant = versionShas();
      for (const source of [join(depot, 'lien.docx'), join(depot, 'dossier-lie', 'secret.docx')]) {
        const e = await rejected(run(id, source));
        expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
      }
      expect(versionShas()).toEqual(avant);
      nothingCarried(secret);
    });

    it.skipIf(linkRefusal !== null)(`« Dossier des documents » réglé hors de l'espace : fichier lié dessous refusé (CONFLICT), rien écrit${IGNORE}`, async () => {
      const racine = join(env.root, 'Partage externe');
      mkdirSync(racine);
      await app.call('documents.setFolder', { folderPath: racine });
      const id = await publishedTemplate();
      const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
      symlinkSync(secret, join(racine, 'commun.docx'));
      const avant = versionShas();
      const e = await rejected(run(id, join(racine, 'commun.docx')));
      expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
      expect(versionShas()).toEqual(avant);
      nothingCarried(secret);
    });

    it.skipIf(hardLinkRefusal !== null)(`fichier qui a plus d'un nom (lien physique vers un fichier hors de l'espace) : CONFLICT avant toute lecture, rien écrit, aucune version ne porte les octets visés${IGNORE_PHYSIQUE}`, async () => {
      const id = await publishedTemplate();
      const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
      const s = shared('Modèle commun.docx');
      linkSync(secret, s.file);
      const depot = join(workspace, 'depot');
      mkdirSync(depot);
      linkSync(secret, join(depot, 'second.docx'));
      const avant = versionShas();
      for (const source of [s.file, join(depot, 'second.docx')]) {
        hook.reads = [];
        hook.fdReads = 0;
        const e = await rejected(run(id, source));
        expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME_SOURCE });
        expect(hook.reads).not.toContain(source);
        expect(hook.fdReads).toBe(0);
      }
      expect(versionShas()).toEqual(avant);
      nothingCarried(secret);
    });

    // D-232 (relecture des correctifs d'ORCH) : la source est lue sur le descripteur contrôlé (`readBoundedFd`) ; un échange du nom
    // pendant la lecture (second nom d'un fichier hors de l'espace posé au chemin, nom retiré ou remplacé, échange puis retour du nœud
    // d'origine) ne change pas ce qui est lu : le fichier contrôlé ; aucune version ne porte jamais les octets visés.
    for (const [quoi, avant, apres, refus] of [
      ['second nom posé au chemin pendant la lecture', (file: string, secret: string) => { unlinkSync(file); linkSync(secret, file); }, null, true],
      ['second nom posé avant la lecture, nom retiré juste après', (file: string, secret: string) => { unlinkSync(file); linkSync(secret, file); }, (file: string) => unlinkSync(file), true],
      ['second nom posé avant la lecture, nom remplacé par un autre fichier juste après', (file: string, secret: string) => { unlinkSync(file); linkSync(secret, file); }, (file: string) => {
        const autre = writeDocx(join(outside, 'autre.docx'), undefined, 'Autre {{reference}}');
        renameSync(autre, file);
      }, true],
      ['nœud d’origine écarté, second nom posé, puis nœud d’origine remis avant la fin', (file: string, secret: string) => { renameSync(file, `${file}.ecarte`); linkSync(secret, file); }, (file: string) => {
        unlinkSync(file);
        renameSync(`${file}.ecarte`, file);
      }, false],
    ] as const) {
      it.skipIf(hardLinkRefusal !== null)(`(D-232) ${quoi} : ${refus ? 'refus' : 'le fichier contrôlé est lu'}, aucune version ne porte les octets visés${IGNORE_PHYSIQUE}`, async () => {
        const id = await publishedTemplate();
        const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
        const s = shared('Commun.docx');
        writeDocx(s.file, undefined, 'Commun {{reference}}');
        const avantShas = versionShas();
        hook.beforeFdRead = () => avant(s.file, secret);
        if (apres) hook.afterFdRead = () => apres(s.file);
        const e = await rejected(run(id, s.file));
        expect(hook.fdReads).toBe(1);
        if (refus) {
          expect(['CONFLICT', 'UNSUPPORTED']).toContain((e as PosError | null)?.code);
          expect(versionShas()).toEqual(avantShas);
        } else {
          expect(e).toBeNull();
          expect(versionShas().length).toBe(avantShas.length + 1);
        }
        nothingCarried(secret);
      });
    }

    // D-232 (troisième relecture des correctifs d'ORCH) : un dossier du chemin remplacé par un lien vers un dossier hors de l'espace
    // entre la marche des dossiers et l'ouverture (l'ouverture sans suivi ne protège que le dernier élément) : la marche refaite après
    // la lecture le voit ; refus, aucune version ne porte les octets visés.
    it.skipIf(linkRefusal !== null)(`(D-232) dossier du chemin remplacé par un lien entre la marche et l’ouverture, laissé en place : refus, aucune version ne porte les octets visés${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const s = shared('Commun.docx');
      writeDocx(s.file, undefined, 'Commun {{reference}}');
      const faux = join(outside, 'partage-faux');
      mkdirSync(faux);
      const secret = writeDocx(join(faux, 'Commun.docx'), undefined, 'Secret {{reference}}');
      const avantShas = versionShas();
      hook.beforeOpen = (path) => {
        if (path === s.file) {
          hook.beforeOpen = null;
          renameSync(s.dir, `${s.dir}.vrai`);
          symlinkSync(faux, s.dir, 'dir');
        }
      };
      const e = await rejected(run(id, s.file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('partage') });
      expect(versionShas()).toEqual(avantShas);
      nothingCarried(secret);
    });

    // D-232 (quatrième relecture des correctifs d'ORCH) : rôle propre de chacune des deux marches refaites après la lecture. La
    // première voit un lien encore présent au relevé final et retiré juste après (à travers le lien, le relevé désigne bien le nœud
    // ouvert) ; la seconde voit un lien remis après la première. Chaque essai échoue si l'on retire la marche qu'il vise.
    const linkedPartage = (s: { dir: string }) => {
      const faux = join(outside, 'partage-faux');
      mkdirSync(faux);
      const secret = writeDocx(join(faux, 'Commun.docx'), undefined, 'Secret {{reference}}');
      const swap = () => {
        renameSync(s.dir, `${s.dir}.vrai`);
        symlinkSync(faux, s.dir, 'dir');
      };
      const restore = () => {
        unlinkSync(s.dir);
        renameSync(`${s.dir}.vrai`, s.dir);
      };
      return { secret, swap, restore };
    };

    it.skipIf(linkRefusal !== null)(`(D-232) dossier du chemin devenu un lien avant l’ouverture, rétabli juste après le relevé final : refus par la marche refaite avant ce relevé, aucune version ne porte les octets visés${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const s = shared('Commun.docx');
      writeDocx(s.file, undefined, 'Commun {{reference}}');
      const { secret, swap, restore } = linkedPartage(s);
      const avantShas = versionShas();
      hook.beforeOpen = (path) => {
        if (path === s.file) {
          hook.beforeOpen = null;
          swap();
        }
      };
      // Armé après la lecture du descripteur : seul le relevé final (`lstat` bigint du chemin choisi) le déclenche.
      hook.afterFdRead = () => {
        hook.afterFdRead = null;
        hook.afterBigLstat = (path) => {
          if (path === s.file) {
            hook.afterBigLstat = null;
            restore();
          }
        };
      };
      const e = await rejected(run(id, s.file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('partage') });
      expect(versionShas()).toEqual(avantShas);
      nothingCarried(secret);
    });

    it.skipIf(linkRefusal !== null)(`(D-232) dossier du chemin devenu un lien avant l’ouverture, rétabli pendant la première marche refaite puis remis : refus par la marche refaite après le relevé final, aucune version ne porte les octets visés${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const s = shared('Commun.docx');
      writeDocx(s.file, undefined, 'Commun {{reference}}');
      const { secret, swap, restore } = linkedPartage(s);
      const avantShas = versionShas();
      hook.beforeOpen = (path) => {
        if (path === s.file) {
          hook.beforeOpen = null;
          swap();
        }
      };
      const proto = DocumentService.prototype as unknown as { chosenSourceLink: (p: string) => string | null };
      const original = proto.chosenSourceLink;
      let armed = false;
      hook.afterFdRead = () => {
        hook.afterFdRead = null;
        armed = true;
      };
      vi.spyOn(proto, 'chosenSourceLink').mockImplementation(function (this: unknown, path: string) {
        if (!armed) return original.call(this, path);
        armed = false;
        restore();
        try {
          return original.call(this, path);
        } finally {
          swap();
        }
      });
      let e: unknown;
      try {
        e = await rejected(run(id, s.file));
      } finally {
        vi.restoreAllMocks();
      }
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('partage') });
      expect(versionShas()).toEqual(avantShas);
      nothingCarried(secret);
    });

    // D-232 (seconde relecture des correctifs d'ORCH) : le chemin choisi est un second nom d'un fichier hors de l'espace, et ce nom
    // est retiré (ou remplacé par un fichier sain) entre l'ouverture et le premier relevé : le descripteur n'a plus qu'un nom, mais le
    // relevé final du chemin dit qu'il ne désigne plus ce nœud : refus.
    for (const [quoi, apresOuverture] of [
      ['nom de l’espace retiré juste après l’ouverture', (file: string) => unlinkSync(file)],
      ['nom de l’espace retiré juste après l’ouverture, puis fichier sain remis', (file: string) => {
        unlinkSync(file);
        writeDocx(file, undefined, 'Sain {{reference}}');
      }],
    ] as const) {
      it.skipIf(hardLinkRefusal !== null)(`(D-232) second nom d’un fichier hors de l’espace à l’ouverture, ${quoi} : refus, aucune version ne porte les octets visés${IGNORE_PHYSIQUE}`, async () => {
        const id = await publishedTemplate();
        const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
        const s = shared('Commun.docx');
        linkSync(secret, s.file);
        const avantShas = versionShas();
        // Le contrôle du nombre de noms juste après l'ouverture voit déjà 2 noms : le crochet retire le nom de l'espace avant ce relevé.
        hook.afterOpen = (path) => {
          if (path === s.file) {
            hook.afterOpen = null;
            apresOuverture(s.file);
          }
        };
        const e = await rejected(run(id, s.file));
        expect(['CONFLICT', 'UNSUPPORTED']).toContain((e as PosError | null)?.code);
        expect(versionShas()).toEqual(avantShas);
        nothingCarried(secret);
      });
    }

    it.skipIf(hardLinkRefusal !== null)(`(D-232) second nom donné au fichier contrôlé pendant la lecture : refus CONFLICT (nombre de noms revu sur le descripteur), rien écrit${IGNORE_PHYSIQUE}`, async () => {
      const id = await publishedTemplate();
      const s = shared('Commun.docx');
      writeDocx(s.file, undefined, 'Commun {{reference}}');
      const avantShas = versionShas();
      hook.beforeFdRead = () => linkSync(s.file, join(outside, 'autre-nom.docx'));
      const e = await rejected(run(id, s.file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME_SOURCE });
      expect(versionShas()).toEqual(avantShas);
    });

    it(`(D-232) source sous la racine changée pendant la lecture du descripteur : UNSUPPORTED « rien n’a été importé », rien écrit`, async () => {
      const id = await publishedTemplate();
      const s = shared('Commun.docx');
      writeDocx(s.file, undefined, 'Commun {{reference}}');
      const avantShas = versionShas();
      hook.readChanges = true;
      const e = await rejected(run(id, s.file));
      hook.readChanges = false;
      expect(e).toMatchObject({ code: 'UNSUPPORTED', message: 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.' });
      expect(versionShas()).toEqual(avantShas);
    });

    it.skipIf(linkRefusal !== null)(`chemin « lien/../x » : normalisé une fois, le fichier hors de la racine atteint par le lien n'est jamais lu (DOTDOT)${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const dossier = join(outside, 'dossier');
      mkdirSync(dossier);
      writeDocx(join(dossier, 'secret.docx'), undefined, 'Dans le dossier lié');
      const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}'); // atteint par « lie/.. » à travers le lien
      mkdirSync(documentsRoot(), { recursive: true });
      symlinkSync(dossier, join(documentsRoot(), 'lie'), 'dir');
      const source = `${documentsRoot()}${sep}lie${sep}..${sep}secret.docx`;
      const avant = versionShas();
      hook.reads = [];
      const e = await rejected(run(id, source));
      // Le fichier attendu (sous la racine) n'existe pas : la taille, comme la lecture, se demande au chemin normalisé (jamais au fichier d'au-delà du lien).
      expect(e).toMatchObject({ code: 'NOT_FOUND' });
      expect(hook.reads).toEqual([]);
      expect(versionShas()).toEqual(avant);
      nothingCarried(secret);
    });

    it.skipIf(linkRefusal !== null)(`chemin « lien/../x » : le fichier attendu sous la racine est le seul lu, jamais celui d'au-delà du lien (DOTDOT)${IGNORE}`, async () => {
      const id = await publishedTemplate();
      const dossier = join(outside, 'dossier');
      mkdirSync(dossier);
      const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
      mkdirSync(documentsRoot(), { recursive: true });
      symlinkSync(dossier, join(documentsRoot(), 'lie'), 'dir');
      const sain = writeDocx(join(documentsRoot(), 'secret.docx'), undefined, 'Sain {{reference}}');
      const source = `${documentsRoot()}${sep}lie${sep}..${sep}secret.docx`;
      await run(id, source).then(() => null, () => null);
      expect(versionShas()).toContain(sha256(readFileSync(sain)));
      nothingCarried(secret);
    });

    it('jonction simulée (COPY_PLACE) : dossier de la source qui n’est pas à sa place, refus CONFLICT, rien écrit', async () => {
      const id = await publishedTemplate();
      const s = shared('Commun.docx', join(documentsRoot(), 'jonction'));
      writeDocx(s.file, undefined, 'Commun {{reference}}');
      COPY_PLACE.platform = 'win32';
      COPY_PLACE.realpath = (p) => (p === s.dir ? join(outside, 'ailleurs-du-volume') : REAL_PLACE.realpath(p));
      const avant = versionShas();
      const e = await rejected(run(id, s.file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
      expect(versionShas()).toEqual(avant);
      expect(leftovers()).toEqual([]);
    });

    it('fichier ordinaire sous la racine des documents, avec les relevés de macOS (NFD), de Windows (autre casse) et un chemin réel illisible : importé, jamais un faux refus', async () => {
      const racine = join(env.root, 'Modèles été');
      mkdirSync(racine);
      await app.call('documents.setFolder', { folderPath: racine });
      const id = await publishedTemplate();
      const source = join(racine, 'partage', 'Modèle commun.docx');
      mkdirSync(join(racine, 'partage'));
      const racineReelle = REAL_PLACE.realpath(racine);
      const relevés: [NodeJS.Platform, (p: string) => string][] = [
        ['darwin', (p) => (p === racineReelle ? p : REAL_PLACE.realpath(p).normalize('NFD'))],
        ['win32', (p) => REAL_PLACE.realpath(p).toUpperCase()],
        ['linux', () => { throw new Error('EACCES'); }],
      ];
      let n = 0;
      for (const [platform, realpath] of relevés) {
        writeDocx(source, undefined, `Modèle ${++n} {{reference}}`);
        COPY_PLACE.platform = platform;
        COPY_PLACE.realpath = realpath;
        const t = await run(id, source);
        expect(t.versions.length).toBeGreaterThan(0);
        COPY_PLACE.platform = REAL_PLACE.platform;
        COPY_PLACE.realpath = REAL_PLACE.realpath;
        if (what === 'Version importée') await app.call('documents.discardTemplateDraft', { versionId: t.versions[t.versions.length - 1]!.id });
      }
    });

    it.skipIf(linkRefusal !== null)(`« Dossier des documents » réglé par un lien : fichier ordinaire dessous importé, jamais un faux refus${IGNORE}`, async () => {
      const reel = join(env.root, 'Partage Été');
      mkdirSync(reel);
      const viaLien = join(env.root, 'partage-lien');
      symlinkSync(reel, viaLien, 'dir');
      await app.call('documents.setFolder', { folderPath: viaLien });
      const id = await publishedTemplate();
      const t = await run(id, writeDocx(join(viaLien, 'Commun.docx'), undefined, 'Commun {{reference}}'));
      expect(t.versions.length).toBeGreaterThan(0);
    });
  });

  it.skipIf(linkRefusal !== null)(`source choisie sous la racine des documents remplacée par un lien après le contrôle de sa place : la lecture sans suivre de lien la refuse (CONFLICT), aucune version ne porte les octets visés${IGNORE}`, async () => {
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret {{reference}}');
    const s = shared('Commun.docx');
    writeDocx(s.file, undefined, 'Commun {{reference}}');
    const original = (DocumentService.prototype as unknown as { chosenSourceLink: (p: string) => string | null }).chosenSourceLink;
    vi.spyOn(DocumentService.prototype as unknown as { chosenSourceLink: (p: string) => string | null }, 'chosenSourceLink').mockImplementation(function (this: unknown, path: string) {
      const out = original.call(this, path);
      unlinkSync(s.file);
      symlinkSync(secret, s.file);
      return out;
    });
    const e = await rejected(app.call('documents.importTemplate', { sourcePath: s.file, name: 'Commun', metadata: 'keep' }));
    vi.restoreAllMocks();
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Un lien a pris la place du fichier pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez.' });
    nothingCarried(secret);
  });

  it.skipIf(linkRefusal !== null)(`source choisie hors de la racine des documents et de l'espace : un lien est suivi comme avant (limite écrite : le choix de la personne)${IGNORE}`, async () => {
    const vrai = writeDocx(join(outside, 'vrai.docx'), undefined, 'Vrai {{reference}}');
    const lien = join(env.root, 'lien.docx');
    symlinkSync(vrai, lien);
    const t = await app.call('documents.importTemplate', { sourcePath: lien, name: 'Suivi', metadata: 'keep' });
    expect(t.versions).toHaveLength(1);
  });

  it('source changée pendant la lecture d’un import : UNSUPPORTED « rien n’a été importé », sans « Relancez l’aperçu », rien écrit', async () => {
    const source = writeDocx(join(env.root, 'Note.docx'));
    hook.readChanges = true;
    const e = await rejected(app.call('documents.importTemplate', { sourcePath: source, name: 'Note' }));
    hook.readChanges = false;
    expect(e).toMatchObject({ code: 'UNSUPPORTED', message: 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.' });
    expect(versionShas()).toEqual([]);
    expect(leftovers()).toEqual([]);
  });

  /* Import anonymisé (réglage par défaut) : l'anonymisation part de la copie privée (mutation F) */

  it('import anonymisé par défaut, source réécrite après sa première inspection : emplacements de la ligne égaux à ceux du fichier rangé, aucun champ de la source réécrite (P3)', async () => {
    const source = writeDocx(join(env.root, 'Note.docx'), undefined, 'Référence {{reference}}');
    const probe = rewritten(source);
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Note' });
    vi.restoreAllMocks();
    expect(probe.swapped()).toBe(true);
    const stored = storedPathOf(t.versions[0]!.id);
    const row = rowOf(t.versions[0]!.id);
    expect(row.slots).toBe(slotsOfFile(stored));
    expect(row.slots).not.toContain('champ_inconnu_sonde');
    expect(slotsOfFile(stored)).not.toContain('champ_inconnu_sonde');
    expect(row.sha256).toBe(sha256(readFileSync(stored)));
  });

  it('copie anonymisée d’un modèle, source de l’espace réécrite après sa première inspection : emplacements de la ligne égaux à ceux du fichier rangé, aucun champ de la source réécrite (P3)', async () => {
    const id = await publishedTemplate();
    const source = storedPathOf((await app.call('documents.getTemplate', { templateId: id })).versions[0]!.id);
    const probe = rewritten(source);
    const copy = await app.call('documents.copyTemplate', { templateId: id, name: 'Copie', anonymize: true });
    vi.restoreAllMocks();
    expect(probe.swapped()).toBe(true);
    const stored = storedPathOf(copy.versions[0]!.id);
    expect(rowOf(copy.versions[0]!.id).slots).toBe(slotsOfFile(stored));
    expect(slotsOfFile(stored)).not.toContain('champ_inconnu_sonde');
  });

  it('import anonymisé par défaut, source réécrite avec des macros juste après sa première inspection (EC-31) : le fichier rangé n’a aucun contenu actif, ou l’import est refusé', async () => {
    const source = writeDocx(join(env.root, 'Note.docx'), undefined, 'Référence {{reference}}');
    const probe = rewritten(source, 'after', true);
    const e = await rejected(app.call('documents.importTemplate', { sourcePath: source, name: 'Note' }));
    vi.restoreAllMocks();
    expect(probe.swapped()).toBe(true);
    if (e) {
      expect(e).toMatchObject({ code: expect.stringMatching(/VALIDATION|CONFLICT/) });
      expect(versionShas()).toEqual([]);
    } else {
      const [row] = app.requireSession().db.all<{ id: string }>('SELECT id FROM document_template_versions');
      expect(adapterFor('x.docx').inspect(storedPathOf(row!.id)).activeContent).toEqual([]);
    }
    expect(leftovers()).toEqual([]);
  });
});

// D-232 (troisième relecture des correctifs d'ORCH) : relevé final de la source choisie, cas par cas (jamais de faux refus d'un cas
// sain : volume différent sous Windows, numéro 0 de même taille et date).
describe('chosenNodeVerdict (relevé final de la source choisie, D-232)', () => {
  const st = (over: Partial<Record<'nlink' | 'dev' | 'ino' | 'size' | 'mtimeNs', bigint>> & { file?: boolean } = {}) =>
    ({ isFile: () => over.file ?? true, nlink: over.nlink ?? 1n, dev: over.dev ?? 7n, ino: over.ino ?? 42n, size: over.size ?? 100n, mtimeNs: over.mtimeNs ?? 5000n }) as unknown as import('node:fs').BigIntStats;
  it('même nœud, seul nom : « same », hors Windows comme sous Windows', () => {
    expect(chosenNodeVerdict(st(), st(), false)).toBe('same');
    expect(chosenNodeVerdict(st(), st(), true)).toBe('same');
  });
  it('chemin absent ou autre chose qu’un fichier : « changed »', () => {
    expect(chosenNodeVerdict(st(), undefined, false)).toBe('changed');
    expect(chosenNodeVerdict(st(), st({ file: false }), true)).toBe('changed');
  });
  it('second nom au relevé final : « names »', () => {
    expect(chosenNodeVerdict(st(), st({ nlink: 2n }), false)).toBe('names');
    expect(chosenNodeVerdict(st(), st({ nlink: 2n }), true)).toBe('names');
  });
  it('volume différent : refusé hors Windows, jamais sous Windows (deux API de relevé)', () => {
    expect(chosenNodeVerdict(st(), st({ dev: 8n }), false)).toBe('changed');
    expect(chosenNodeVerdict(st(), st({ dev: 8n }), true)).toBe('same');
  });
  it('autre numéro : « changed »', () => {
    expect(chosenNodeVerdict(st(), st({ ino: 43n }), true)).toBe('changed');
  });
  it('numéro 0 : même taille et même date acceptées ; autre taille ou autre date : « changed »', () => {
    expect(chosenNodeVerdict(st({ ino: 0n }), st({ ino: 0n }), true)).toBe('same');
    expect(chosenNodeVerdict(st({ ino: 0n }), st({ ino: 0n, size: 101n }), true)).toBe('changed');
    expect(chosenNodeVerdict(st({ ino: 0n }), st({ ino: 0n, mtimeNs: 5001n }), true)).toBe('changed');
  });
});
