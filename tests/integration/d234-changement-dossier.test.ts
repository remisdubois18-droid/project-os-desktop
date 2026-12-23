/**
 * D234-CHANGEMENT-DOSSIER (UC-02, UC-42 ; fonction touchée : réglage « Dossier des documents » de P4B, UC-25 et UC-27) —
 * changer le « Dossier des documents » sans jamais lire ni écrire à travers un lien.
 *
 * Étape a : les cas qui passent par l'API publique (application réelle, `documents.setFolder`, liens réels) : 1 à 8, 10 a, 11 à
 * 13, 17, 24, 26 et 28, rouges contre la base jusqu'à la réécriture de `changeFolder` (étape b), verts depuis ; les témoins de la
 * conduite d'avant (14, 15, 16, 25, 27) sont verts avant et après.
 * Étape b : les cas qui passent par les réglages d'essai, jamais lus d'une variable d'environnement : `FOLDER_CHANGE` (`folder.ts` :
 * relevés de la nouvelle racine, crochets entre un contrôle et un usage), `COPY_PLACE` (racine en usage), `NO_FOLLOW_OPEN.flag`
 * (ouverture sans `O_NOFOLLOW`) et `vi.mock` de `node:fs` (`openSync` : entre la marche et l'ouverture, ouverture refusée ;
 * `readdirSync` : lecture d'un dossier refusée) : 9 a à f, 10 b, 18 à 20 et 23, rouges contre la base munie de `FOLDER_CHANGE`
 * sans changement de conduite ; témoins 21 et 22 ; ordre de la liste des refus (décision O-17 d'ORCH) ; textes des refus, comparés
 * mot pour mot à la section 5 de la fiche.
 *
 * Un fichier ou un dossier témoin **hors** des deux racines n'est jamais lu ni écrit : son contenu n'apparaît nulle part
 * dans le nouveau dossier, et un dossier témoin reste vide. Liens réels sous Linux ; ignorés avec la raison dans le titre
 * là où ce poste refuse un lien, ou sous le superutilisateur pour les cas de droits. Les disques montés sans lettre sont joués
 * (volume et chemin réel d'un dossier ordinaire) : non éprouvé sous Windows (voir `d234-changement-dossier-windows.test.ts`).
 */
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  chmodSync,
  cpSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { FOLDER_CHANGE } from '../../src/backend/modules/documents/folder';
import { COPY_PLACE } from '../../src/backend/modules/documents/service-support';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { placeReads, type PlaceStat } from '../../src/backend/util/place';
import type { Binding, DocumentsFolderRefusal } from '../../src/core/contracts/api/documents';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Fichiers en clair sur le disque, comme ceux d'avant D-500 : ce sont leurs protections qui sont essayées ici. */
vi.mock('../../src/backend/workspace/document-contents', async (original) => ({ ...(await original<typeof import('../../src/backend/workspace/document-contents')>()), storesDocuments: () => false }));

/** Crochets de `node:fs` (essai seulement) : chemins surveillés, geste joué juste avant leur première ouverture, erreurs jouées. */
const hook = vi.hoisted(() => ({
  /** Chemins dont l'ouverture synchrone en lecture (drapeaux numériques : celle de la suite commune) est surveillée. */
  watch: [] as string[],
  /** Appelé une fois, juste avant la première ouverture d'un chemin surveillé (entre la marche et l'ouverture). */
  beforeOpen: null as (() => void) | null,
  /** Code de l'erreur levée à l'ouverture d'un chemin surveillé (droit de lecture retiré, fichier verrouillé). */
  openError: null as string | null,
  /** Nombre d'ouvertures refusées avant que l'ouverture réussisse de nouveau (absent : toujours refusée). */
  openErrorTimes: null as number | null,
  /** Appelé une fois, juste après la dernière ouverture refusée (le fichier est « libéré »). */
  afterLastOpenError: null as (() => void) | null,
  /** Lecture d'un dossier refusée : son chemin et le code de l'erreur (droits, dossier retiré par un autre poste). */
  listError: null as { path: string; code: string } | null,
  /** Lecture des octets d'un descripteur contrôlé interrompue (support, partage coupé) : empreinte impossible. */
  hashError: false,
  /** Chemins surveillés dont l'ouverture a été tentée (espion : rien n'est ouvert hors de sa place avant le verdict). */
  opened: [] as string[],
  /** Création d'un dossier refusée : son chemin. */
  mkdirError: null as string | null,
  /** Mise en place d'une copie refusée dans ce dossier (publication de `copyFileAtomic`). */
  publishError: null as string | null,
  /** Relevé du genre d'un élément listé refusé (élément disparu entre la liste de son dossier et son relevé) : son chemin. */
  lstatError: null as string | null,
}));

vi.mock('../../src/backend/util/hash', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/util/hash')>();
  return {
    ...orig,
    sha256Fd: (fd: number) => (hook.hashError ? Promise.reject(Object.assign(new Error('EIO: lecture interrompue (essai), read'), { code: 'EIO', syscall: 'read' })) : orig.sha256Fd(fd)),
  };
});

vi.mock('node:fs', async (importOriginal) => {
  const orig = await importOriginal<typeof import('node:fs')>();
  const openSync = ((path: Parameters<typeof orig.openSync>[0], flags: Parameters<typeof orig.openSync>[1], mode?: Parameters<typeof orig.openSync>[2]) => {
    const text = String(path);
    if (typeof flags === 'number' && hook.watch.includes(text)) {
      hook.opened.push(text);
      const before = hook.beforeOpen;
      hook.beforeOpen = null;
      before?.();
      if (hook.openError !== null) {
        const code = hook.openError;
        if (hook.openErrorTimes !== null) {
          hook.openErrorTimes -= 1;
          if (hook.openErrorTimes <= 0) {
            hook.openError = null;
            hook.openErrorTimes = null;
            const after = hook.afterLastOpenError;
            hook.afterLastOpenError = null;
            after?.();
          }
        }
        throw Object.assign(new Error(`${code}: ouverture refusée (essai), open '${text}'`), { code, syscall: 'open', path: text });
      }
    }
    return orig.openSync(path, flags, mode);
  }) as typeof orig.openSync;
  const readdirSync = ((path: Parameters<typeof orig.readdirSync>[0], options?: unknown) => {
    const text = String(path);
    if (hook.listError !== null && hook.listError.path === text) {
      throw Object.assign(new Error(`${hook.listError.code}: lecture du dossier refusée (essai), scandir '${text}'`), { code: hook.listError.code, syscall: 'scandir', path: text });
    }
    return (orig.readdirSync as (p: unknown, o?: unknown) => unknown)(path, options);
  }) as typeof orig.readdirSync;
  const mkdirSync = ((path: Parameters<typeof orig.mkdirSync>[0], options?: Parameters<typeof orig.mkdirSync>[1]) => {
    const text = String(path);
    if (hook.mkdirError === text) {
      throw Object.assign(new Error(`EACCES: création refusée (essai), mkdir '${text}'`), { code: 'EACCES', syscall: 'mkdir', path: text });
    }
    return orig.mkdirSync(path, options);
  }) as typeof orig.mkdirSync;
  const lstatSync = ((path: Parameters<typeof orig.lstatSync>[0], options?: Parameters<typeof orig.lstatSync>[1]) => {
    // Seulement le relevé sans option : celui de la liste de l'ancien dossier (les marches relèvent en `bigint`).
    if (options === undefined && hook.lstatError !== null && hook.lstatError === String(path)) {
      throw Object.assign(new Error(`ENOENT: élément disparu (essai), lstat '${String(path)}'`), { code: 'ENOENT', syscall: 'lstat', path: String(path) });
    }
    return orig.lstatSync(path, options);
  }) as typeof orig.lstatSync;
  const linkSync = ((from: Parameters<typeof orig.linkSync>[0], to: Parameters<typeof orig.linkSync>[1]) => {
    if (hook.publishError !== null && dirname(String(to)) === hook.publishError) {
      throw Object.assign(new Error(`EACCES: mise en place refusée (essai), link '${String(from)}' -> '${String(to)}'`), { code: 'EACCES', syscall: 'link', path: String(from) });
    }
    return orig.linkSync(from, to);
  }) as typeof orig.linkSync;
  return { ...orig, openSync, readdirSync, mkdirSync, lstatSync, linkSync, default: { ...orig, openSync, readdirSync, mkdirSync, lstatSync, linkSync } };
});

const linkRefusal = ((): string | null => {
  const probe = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(probe, 'cible'), '');
    symlinkSync(join(probe, 'cible'), join(probe, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    rmSync(probe, { recursive: true, force: true });
  }
})();
const NO_LINK = linkRefusal !== null;
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
const NO_RIGHTS = isRoot || process.platform === 'win32';
const IGNORE_RIGHTS = isRoot ? ' — ignoré : superutilisateur (les droits ne bloquent rien)' : process.platform === 'win32' ? ' — ignoré sous Windows (droits POSIX)' : '';
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const SECRET = 'CONTENU-TEMOIN-HORS-DES-RACINES';
const REAL_PLACE = { realpath: COPY_PLACE.realpath };
const REAL_READS = FOLDER_CHANGE.reads;
const REAL_FLAG = NO_FOLLOW_OPEN.flag;

/* Textes des refus : section 5 de la fiche (texte figé), écrits ici en toutes lettres, jamais repris du produit. `x` : le libellé. */
const MOUNT_ADVICE_TEXT =
  'Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Paramètres > Dossiers à autoriser)';
/** Un libellé placé après « Dans le nouveau dossier, » commence par une minuscule (décision d'ORCH, D-235). */
const low = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
const TEXT = {
  oldLink: (x: string) => `${x} est un lien : Project OS ne le suit pas et ne l’a pas copié. Remettez à sa place le dossier ou le fichier d’origine, puis recommencez.`,
  oldElsewhere: (x: string) => `${x} ne mène pas à l’endroit attendu : Project OS ne l’a pas lu. Remettez à sa place le dossier ou le fichier d’origine, puis recommencez.`,
  newElsewhere: (x: string) => `Dans le nouveau dossier, ${low(x)} ne mène pas à l’endroit attendu : Project OS n’y a rien écrit. Remettez à sa place le dossier ou le fichier d’origine, puis recommencez.`,
  /** Dossier de la nouvelle racine remplacé par un lien (relecture B, décision d'ORCH). */
  newLinkFolder: (x: string) => `Dans le nouveau dossier, ${low(x)} est un lien : Project OS ne le suit pas et n’y a rien écrit. Retirez ce lien et remettez à sa place un dossier ordinaire, puis recommencez.`,
  /** Second nom d'un fichier déjà présent dans le nouveau dossier (relecture B, décision d'ORCH). */
  newOtherName: (x: string) => `Dans le nouveau dossier, ${low(x)} a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l’a ni lu ni remplacé. Retirez l’autre nom, puis recommencez.`,
  /** Copie publiée qui ne se rouvre pas pour sa relecture (relecture A, décision d'ORCH) : jamais « a changé », la copie reste. */
  newReread: (x: string) => `Dans le nouveau dossier, ${low(x)} : la copie n’a pas pu être relue (fichier occupé par un autre programme ?) ; Project OS n’a pas pu la vérifier et l’a laissée en place. Recommencez le changement.`,
  oldMount: (x: string) =>
    `${x} est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et ne l’a pas copié. ${MOUNT_ADVICE_TEXT}, puis recommencez le changement.`,
  newMount: (x: string) =>
    `Dans le nouveau dossier, ${low(x)} est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien écrit. Retirez ce point de montage et remettez à sa place un dossier ordinaire, puis recommencez le changement. Vous pouvez aussi changer quand même, puis autoriser ce dossier sur ce poste (Paramètres > Dossiers à autoriser) : pour y recopier ensuite ses documents, revenez à l’ancien dossier puis à celui-ci.`,
  newNotFolder: (x: string) => `Dans le nouveau dossier, ${low(x)} n’est pas un dossier : Project OS n’y a rien écrit. Retirez cet élément, puis recommencez.`,
  otherName: (x: string) => `${x} a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l’a pas copié. Retirez l’autre nom, puis recommencez.`,
  newLink: (x: string) => `Dans le nouveau dossier, ${low(x)} est un lien (ou n’est pas un fichier ordinaire) : Project OS ne l’a ni lu ni remplacé. Retirez cet élément, puis recommencez.`,
  oldFolderUnread: (x: string) => `${x} n’a pas pu être lu (droits du dossier partagé, ou dossier retiré par un autre poste). Rétablissez l’accès, puis recommencez.`,
  oldFileUnread: (x: string) => `${x} n’a pas pu être lu jusqu’au bout (ouvert dans un éditeur ?). Fermez le document, puis recommencez.`,
  /** Hors du tableau de la fiche (section 3, points 3 et 4 : cible apparue pendant la copie, copie publiée qui ne se vérifie pas). */
  newChanged: (x: string) => `Dans le nouveau dossier, ${low(x)} a changé pendant la copie : Project OS n’y a rien laissé qu’il n’ait vérifié. Vérifiez ce dossier, puis recommencez.`,
};

let env: TestEnv;
let app: BackendApp;
let dir: string;
let A: string;
let B: string;
let outside: string;
let projectId: string;
let templateId: string;
let templateRel: string;
let d1: { id: string; version: string; working: string; title: string };
let d2: { id: string; version: string; working: string; title: string };
const restoreRights: Array<() => void> = [];

interface Failure {
  code: string;
  message: string;
  details: { refused?: DocumentsFolderRefusal[]; refusedCount?: number; copied?: number; alreadyThere?: number } | undefined;
}
async function failureOf(p: Promise<unknown>): Promise<Failure | null> {
  try {
    await p;
    return null;
  } catch (e) {
    const err = e as { code?: string; message: string; details?: Failure['details'] };
    return { code: String(err.code), message: err.message, details: err.details };
  }
}
const setFolder = (folderPath: string | null, acceptRefused?: boolean) => app.call('documents.setFolder', acceptRefused === undefined ? { folderPath } : { folderPath, acceptRefused });
const currentFolder = async () => (await app.call('documents.getFolder', {})).folder;
/** Chemin absolu sous une racine de documents d'un chemin relatif à l'espace (`files/documents/…`). */
const inRoot = (root: string, rel: string) => join(root, ...rel.slice('files/documents/'.length).split('/'));

/** Fichiers ordinaires sous `root`, sans suivre de lien. */
function regularFiles(root: string): string[] {
  const out: string[] = [];
  if (!existsSync(root)) return out;
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      const st = lstatSync(p);
      if (st.isDirectory()) walk(p);
      else if (st.isFile()) out.push(p);
    }
  };
  walk(root);
  return out;
}
/** Aucun fichier du dossier ne porte le contenu témoin (rien n'a été lu hors des racines). */
const expectNoSecretIn = (root: string) => {
  for (const f of regularFiles(root)) expect(readFileSync(f, 'utf8').includes(SECRET), f).toBe(false);
};
/** Instantané d'une arborescence, liens compris (sans les suivre) : chemin → contenu, cible du lien, ou « dossier ». */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string, rel: string) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      const r = rel ? `${rel}/${name}` : name;
      const st = lstatSync(p);
      if (st.isSymbolicLink()) out[r] = `lien → ${readlinkSync(p)}`;
      else if (st.isDirectory()) {
        out[r] = 'dossier';
        walk(p, r);
      } else out[r] = readFileSync(p).toString('base64');
    }
  };
  walk(root, '');
  return out;
}
/** L'élément attendu est dans la liste ; chaque élément est écrit pour une personne, sans identifiant ni chemin. */
function expectRefused(refused: DocumentsFolderRefusal[] | undefined, match: Partial<DocumentsFolderRefusal>): void {
  expect(refused, 'liste des éléments refusés').toBeDefined();
  expect(refused).toEqual(expect.arrayContaining([expect.objectContaining(match)]));
  for (const r of refused!) {
    expect(r.label.length).toBeGreaterThan(0);
    expect(r.advice.length).toBeGreaterThan(0);
    for (const t of [r.label, r.advice]) {
      expect(t).not.toMatch(UUID);
      expect(motsInterdits(t).map(([nom]) => nom), t).toEqual([]);
      for (const root of [A, B, dir, outside]) expect(t.includes(root)).toBe(false);
    }
  }
}
const generate = async (title: string) => {
  const g = await app.call('documents.generate', { projectId, templateId, title });
  return { id: g.document.item.id, version: g.version.relativePath, working: g.document.workingPath!, title };
};
/** Libellés attendus : le dossier du document, puis ce que c'est (jamais un identifiant ni un nom de fichier). */
/** Ajouté au texte d'une copie de travail refusée dans l'ancien dossier (relecture A, décision d'ORCH). */
const WORKING_KEPT = ' Cette copie de travail peut avoir été modifiée ; si vous changez quand même, elle reste dans l’ancien dossier.';
/** Ajouté au texte d'un dossier refusé ou illisible de l'ancien dossier qui contient, selon la base, une copie de travail. */
const FOLDER_WORKING_KEPT = ' La copie de travail de ce document peut avoir été modifiée ; si vous changez quand même, elle reste dans l’ancien dossier.';
const folderLabel = (d: { title: string }) => `Dossier du document « ${d.title} »`;
const versionLabel = (d: { title: string }) => `${folderLabel(d)}, une version`;
/** Rend un chemin inaccessible (droits) jusqu'à la fin de l'essai. */
const withoutRights = (path: string, mode: number) => {
  chmodSync(path, mode);
  restoreRights.push(() => chmodSync(path, 0o755));
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  A = join(env.root, 'partage-A');
  B = join(env.root, 'partage-B');
  outside = join(env.root, 'hors-des-racines');
  for (const d of [A, B, outside]) mkdirSync(d, { recursive: true });
  writeFileSync(join(outside, 'secret.txt'), SECRET);
  mkdirSync(join(outside, 'temoin-dossier'));
  await app.call('workspace.create', { directory: dir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  templateRel = t.versions[0]!.relativePath;
  d1 = await generate('Doc un');
  d2 = await generate('Doc deux');
});
afterEach(() => {
  COPY_PLACE.realpath = REAL_PLACE.realpath;
  delete COPY_PLACE.lstat;
  delete COPY_PLACE.stat;
  delete COPY_PLACE.platform;
  FOLDER_CHANGE.reads = REAL_READS;
  for (const key of ['platform', 'beforeSource', 'beforeCopy', 'beforeRecheck', 'afterCreate', 'betweenFiles'] as const) delete FOLDER_CHANGE[key];
  NO_FOLLOW_OPEN.flag = REAL_FLAG;
  Object.assign(hook, { watch: [], beforeOpen: null, openError: null, openErrorTimes: null, afterLastOpenError: null, listError: null, hashError: false, opened: [], mkdirError: null, publishError: null, lstatError: null });
  for (const f of restoreRights.splice(0).reverse()) {
    try {
      f();
    } catch {
      /* déjà retiré */
    }
  }
  env.cleanup();
});

/** Les documents passent de l'espace au dossier partagé A (ancien dossier des cas « côté ancien »). */
async function intoA(): Promise<void> {
  await setFolder(A);
  expect(await currentFolder()).toBe(A);
}

describe('D234 — côté ancien dossier (API publique)', () => {
  it.skipIf(NO_LINK)(`(1) une version remplacée par un lien de fichier : rien n’en est lu, listée, réglage gardé, le reste copié${IGNORE}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    unlinkSync(v1);
    symlinkSync(join(outside, 'secret.txt'), v1);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldLink(versionLabel(d1)) });
    expect(f?.details?.refusedCount).toBeGreaterThanOrEqual(1);
    expect(await currentFolder()).toBe(A);
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(readFileSync(inRoot(B, d2.version)).equals(readFileSync(inRoot(A, d2.version)))).toBe(true);
    expectNoSecretIn(B);
  });

  it.skipIf(NO_LINK)(`(2) même cas, puis « Changer quand même » : changement fait, refus et manquants dits, trace sans chemin ni titre${IGNORE}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    unlinkSync(v1);
    symlinkSync(join(outside, 'secret.txt'), v1);
    expect((await failureOf(setFolder(B)))?.code).toBe('CONFLICT');
    const r = await setFolder(B, true);
    expect(r.folder).toBe(B);
    expectRefused(r.refused, { side: 'old', cause: 'link', holdsRecorded: true });
    expect(r.refusedCount).toBeGreaterThanOrEqual(1);
    expect(r.missing).toBeGreaterThanOrEqual(1);
    expect(new AppSettingsStore(env.settingsDir).get().documentsFolders[(await app.call('workspace.current'))!.id]).toBe(B);
    const events = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'documents.folder.changed' ORDER BY seq");
    const last = JSON.parse(events.at(-1)!.data) as Record<string, unknown>;
    expect(last).toMatchObject({ accepted: true });
    expect(last.refused).toBeGreaterThanOrEqual(1);
    const raw = events.at(-1)!.data;
    for (const t of [A, B, outside, d1.title, d2.title]) expect(raw.includes(t)).toBe(false);
    expect(raw).not.toMatch(UUID);
    expectNoSecretIn(B);
  });

  it.skipIf(NO_LINK)(`(3) le dossier d’un document remplacé par un lien vers un dossier hors des racines : rien lu au-delà, listé, le reste copié${IGNORE}`, async () => {
    await intoA();
    const folder = join(A, d1.id);
    const away = join(outside, 'dossier-du-document');
    renameSync(folder, away);
    writeFileSync(join(away, 'versions', 'piege.txt'), SECRET);
    symlinkSync(away, folder, 'dir');
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldLink(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(existsSync(join(B, d1.id))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expectNoSecretIn(B);
  });

  it.skipIf(NO_LINK)(`(4) « modeles » remplacé par un lien : les modèles listés, rien lu${IGNORE}`, async () => {
    await intoA();
    const away = join(outside, 'modeles-ailleurs');
    renameSync(join(A, 'modeles'), away);
    symlinkSync(away, join(A, 'modeles'), 'dir');
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: 'Un dossier des modèles', advice: TEXT.oldLink('Un dossier des modèles') });
    expect(existsSync(inRoot(B, templateRel))).toBe(false);
    expect(existsSync(join(B, 'modeles'))).toBe(false);
    expect(existsSync(inRoot(B, d1.version))).toBe(true);
  });

  it(`(5) un fichier à second nom (lien physique hors des racines) : « otherName », rien copié`, async () => {
    await intoA();
    linkSync(inRoot(A, d1.version), join(outside, 'second-nom.docx'));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'otherName', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.otherName(versionLabel(d1)) });
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
  });

  it.skipIf(NO_RIGHTS)(`(10 a) un fichier sans droit de lecture dès le départ : listé « illisible », les autres copiés${IGNORE_RIGHTS}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    withoutRights(v1, 0o000);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldFileUnread(versionLabel(d1)) });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`(11) un élément refusé qui ne contient rien d’enregistré : changement sans confirmation, élément listé${IGNORE}`, async () => {
    await intoA();
    symlinkSync(join(outside, 'secret.txt'), join(A, d1.id, 'versions', 'piece-jointe.docx'));
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expectRefused(r.refused, { side: 'old', cause: 'link', holdsRecorded: false });
    expect(r.refusedCount).toBe(1);
    expect(r.missing).toBe(0);
    expectNoSecretIn(B);
  });

  it.skipIf(NO_LINK)(`(12) recommencer après correction : déjà copiés « déjà présents à l’identique », le reste copié, le réglage change${IGNORE}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    const original = readFileSync(v1);
    unlinkSync(v1);
    symlinkSync(join(outside, 'secret.txt'), v1);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    const copiedFirst = f?.details?.copied ?? -1;
    expect(copiedFirst).toBeGreaterThan(0);
    unlinkSync(v1);
    writeFileSync(v1, original);
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expect(r.alreadyThere).toBe(copiedFirst);
    expect(r.copied).toBe(1);
    expect(r.missing).toBe(0);
    expect(r.refused).toBeUndefined();
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
  });

  it.skipIf(NO_LINK)(`(13) retour dans l’espace avec une version refusée absente de l’espace : VALIDATION avec la liste ; acceptRefused sans effet${IGNORE}`, async () => {
    await intoA();
    const d3 = await generate('Doc trois'); // seulement dans A
    const v3 = inRoot(A, d3.version);
    unlinkSync(v3);
    symlinkSync(join(outside, 'secret.txt'), v3);
    const f = await failureOf(setFolder(null));
    expect(f?.code).toBe('VALIDATION');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true });
    const again = await failureOf(setFolder(null, true));
    expect(again?.code).toBe('VALIDATION');
    expectRefused(again?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true });
    expect(await currentFolder()).toBe(A);
    expectNoSecretIn(join(dir, 'files', 'documents'));
  });

  it.skipIf(NO_LINK)(`(13 bis) retour dans l’espace avec la seule copie de travail refusée : CONFLICT qui laisse le choix ; « Changer quand même » fait le retour${IGNORE}`, async () => {
    await intoA();
    const d3 = await generate('Doc trois'); // seulement dans A
    unlinkSync(d3.working);
    symlinkSync(join(outside, 'secret.txt'), d3.working);
    const f = await failureOf(setFolder(null));
    expect(f?.code).toBe('CONFLICT');
    const label = `${folderLabel(d3)}, la copie de travail`;
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label, advice: `${TEXT.oldLink(label)}${WORKING_KEPT}` });
    expect(f?.details?.refusedCount).toBe(1);
    expect(await currentFolder()).toBe(A);
    const r = await setFolder(null, true);
    expect(r.folder).toBeNull();
    expect(r.missing).toBe(0);
    expectRefused(r.refused, { side: 'old', cause: 'link', holdsRecorded: true, label });
    expect((await app.call('documents.get', { documentId: d3.id })).versions[0]!.intact).toBe(true);
    expectNoSecretIn(join(dir, 'files', 'documents'));
    const events = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'documents.folder.changed' ORDER BY seq");
    expect(JSON.parse(events.at(-1)!.data)).toMatchObject({ refused: 1, accepted: true });
  });

  it.skipIf(NO_RIGHTS)(`(28) le dossier d’un document sans droit de lecture : refusé, listé avec holdsRecorded d’après la base, le reste copié${IGNORE_RIGHTS}`, async () => {
    await intoA();
    withoutRights(join(A, d1.id), 0o300);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldFolderUnread(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });
});

describe('D234 — côté nouveau dossier (API publique)', () => {
  it.skipIf(NO_LINK)(`(6) le dossier d’un document connu est un lien vers un dossier témoin : rien n’est créé ni écrit à travers${IGNORE}`, async () => {
    await intoA();
    symlinkSync(join(outside, 'temoin-dossier'), join(B, d1.id), 'dir');
    const f = await failureOf(setFolder(B));
    expect(readdirSync(join(outside, 'temoin-dossier'))).toEqual([]);
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: TEXT.newLinkFolder(folderLabel(d1)) });
    // En toutes lettres : le libellé garde sa majuscule (`label`), et la perd après « Dans le nouveau dossier, ».
    expectRefused(f?.details?.refused, {
      label: 'Dossier du document « Doc un »',
      advice: 'Dans le nouveau dossier, dossier du document « Doc un » est un lien : Project OS ne le suit pas et n’y a rien écrit. Retirez ce lien et remettez à sa place un dossier ordinaire, puis recommencez.',
    });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`(7) la cible est un lien de fichier (mort, puis vers un fichier témoin) : jamais « déjà présente », jamais lue ni remplacée, listée${IGNORE}`, async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    mkdirSync(join(target, '..'), { recursive: true });
    // Lien mort.
    symlinkSync(join(outside, 'absent.docx'), target);
    let f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'link', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.newLink(versionLabel(d1)) });
    expect(existsSync(join(outside, 'absent.docx'))).toBe(false);
    // Lien vers un fichier témoin qui porte les octets de la version : jamais compté « déjà présent ».
    unlinkSync(target);
    const witness = join(outside, 'temoin-version.docx');
    writeFileSync(witness, readFileSync(inRoot(A, d1.version)));
    const before = readFileSync(witness);
    symlinkSync(witness, target);
    f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'link', holdsRecorded: true });
    expect(lstatSync(target).isSymbolicLink()).toBe(true);
    expect(readFileSync(witness).equals(before)).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it(`(8) la cible a un second nom : refusée, jamais « déjà présente »`, async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, readFileSync(inRoot(A, d1.version)));
    linkSync(target, join(outside, 'second-nom-cible.docx'));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'otherName', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.newOtherName(versionLabel(d1)) });
    expect(await currentFolder()).toBe(A);
  });

  it(`(26) le dossier d’un document est un fichier ordinaire là où un dossier est attendu : refusé, listé, le reste copié`, async () => {
    await intoA();
    writeFileSync(join(B, d1.id), 'pas un dossier');
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'notRegular', holdsRecorded: true, label: folderLabel(d1), advice: TEXT.newNotFolder(folderLabel(d1)) });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(readFileSync(join(B, d1.id), 'utf8')).toBe('pas un dossier');
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`(17) après « Changer quand même » avec un lien de dossier côté nouveau : même dossier sans copie ; retour à l’ancien lisible ; après correction, les manquants copiés${IGNORE}`, async () => {
    await intoA();
    const link = join(B, d1.id);
    symlinkSync(join(outside, 'temoin-dossier'), link, 'dir');
    expect((await failureOf(setFolder(B)))?.code).toBe('CONFLICT');
    const accepted = await setFolder(B, true);
    expect(accepted.folder).toBe(B);
    expectRefused(accepted.refused, { side: 'new', cause: 'link', holdsRecorded: true });
    expect(readdirSync(join(outside, 'temoin-dossier'))).toEqual([]);
    // Même dossier : rien à copier.
    expect(await setFolder(B)).toMatchObject({ copied: 0 });
    // Retour à l'ancien dossier : ses fichiers y sont restés, les documents sont lisibles. Le dossier quitté (B) porte un lien à
    // la place du dossier du document : ce qu'il y a derrière n'est pas lu, et la copie de travail pourrait y avoir été modifiée ;
    // le choix est donc demandé de nouveau (décision d'ORCH, D-235, scénario C3 de la relecture des correctifs).
    const held = await failureOf(setFolder(A));
    expect(held?.code).toBe('CONFLICT');
    expectRefused(held?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldLink(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    const back = await setFolder(A, true);
    expect(back.folder).toBe(A);
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
    // Correction (lien retiré), puis dernier changement : les manquants copiés.
    unlinkSync(link);
    const last = await setFolder(B);
    expect(last.folder).toBe(B);
    expect(last.copied).toBeGreaterThanOrEqual(1);
    expect(last.missing).toBe(0);
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
    expect(readdirSync(join(outside, 'temoin-dossier'))).toEqual([]);
  });
});

describe('D234 — critère du choix 2 (décision O-4, API publique)', () => {
  // Décision d'ORCH (D-235, relecture des correctifs, scénario C3) : un dossier refusé de l'ancien dossier qui contient, selon la
  // base, une copie de travail retient toujours le réglage (elle n'a pas pu être lue). Le critère O-4 (versions déjà présentes au
  // même contenu : pas de confirmation) reste éprouvé tel quel sur un dossier sans copie de travail (« modeles »), et le dossier
  // d'un document garde ce critère pour ses versions, mais demande le choix pour sa copie de travail.
  it.skipIf(NO_LINK)(`(24 a) espace → B avec « Changer quand même » (B/modeles est un lien), puis retour dans l’espace : sans confirmation${IGNORE}`, async () => {
    symlinkSync(join(outside, 'temoin-dossier'), join(B, 'modeles'), 'dir');
    const r = await setFolder(B, true);
    expect(r.folder).toBe(B);
    expectRefused(r.refused, { side: 'new', cause: 'link', holdsRecorded: true, label: 'Un dossier des modèles' });
    expect(readdirSync(join(outside, 'temoin-dossier'))).toEqual([]);
    const back = await setFolder(null);
    expect(back.folder).toBeNull();
    expectRefused(back.refused, { side: 'old', cause: 'link', holdsRecorded: false, label: 'Un dossier des modèles', advice: TEXT.oldLink('Un dossier des modèles') });
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
  });

  it.skipIf(NO_LINK)(`(24 a, dossier d’un document) espace → B avec « Changer quand même » (B/<id> est un lien), puis retour dans l’espace : le choix est demandé pour la copie de travail, jamais VALIDATION${IGNORE}`, async () => {
    symlinkSync(join(outside, 'temoin-dossier'), join(B, d1.id), 'dir');
    const r = await setFolder(B, true);
    expect(r.folder).toBe(B);
    expectRefused(r.refused, { side: 'new', cause: 'link' });
    expect(readdirSync(join(outside, 'temoin-dossier'))).toEqual([]);
    const f = await failureOf(setFolder(null));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldLink(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    const back = await setFolder(null, true);
    expect(back.folder).toBeNull();
    expect(back.missing).toBe(0);
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
  });

  /** B (en usage) dont le dossier des modèles est devenu un lien ; A contient déjà les fichiers de ce dossier. */
  async function bWithTemplatesLinkAndAFilled(): Promise<void> {
    await setFolder(B);
    cpSync(B, A, { recursive: true });
    const away = join(outside, 'b-modeles');
    renameSync(join(B, 'modeles'), away);
    symlinkSync(away, join(B, 'modeles'), 'dir');
  }

  it.skipIf(NO_LINK)(`(24 b) B → A, A contient déjà au même contenu les versions de l’élément refusé (modeles) : changement sans acceptRefused${IGNORE}`, async () => {
    await bWithTemplatesLinkAndAFilled();
    const r = await setFolder(A);
    expect(r.folder).toBe(A);
    expectRefused(r.refused, { side: 'old', cause: 'link', holdsRecorded: false, label: 'Un dossier des modèles' });
    expect(r.refusedCount).toBe(1);
  });

  it.skipIf(NO_LINK)(`(24 c) même cas, une version de A d’un autre contenu que la base : CONFLICT, holdsRecorded${IGNORE}`, async () => {
    await bWithTemplatesLinkAndAFilled();
    const inA = inRoot(A, templateRel);
    chmodSync(inA, 0o644);
    writeFileSync(inA, 'autre contenu');
    const f = await failureOf(setFolder(A));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: 'Un dossier des modèles', advice: TEXT.oldLink('Un dossier des modèles') });
    expect(await currentFolder()).toBe(B);
  });

  /** B (en usage) dont le dossier d'un document est devenu un lien ; A contient déjà les fichiers de ce dossier. */
  async function bWithLinkAndAFilled(): Promise<void> {
    await setFolder(B);
    cpSync(B, A, { recursive: true });
    const away = join(outside, 'b-dossier-du-document');
    renameSync(join(B, d1.id), away);
    symlinkSync(away, join(B, d1.id), 'dir');
  }

  it.skipIf(NO_LINK)(`(24 b, dossier d’un document) B → A, A contient déjà au même contenu les fichiers de l’élément refusé : le choix est demandé pour la copie de travail${IGNORE}`, async () => {
    await bWithLinkAndAFilled();
    const f = await failureOf(setFolder(A));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldLink(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(f?.details?.refusedCount).toBe(1);
    expect(await currentFolder()).toBe(B);
    const r = await setFolder(A, true);
    expect(r.folder).toBe(A);
    expect(r.missing).toBe(0);
  });
});

describe('D234 — témoins de la conduite d’aujourd’hui (verts avant et après)', () => {
  it.skipIf(NO_LINK)(`(14) les racines elles-mêmes sont des liens (ancienne et nouvelle) : changement normal${IGNORE}`, async () => {
    const realA = join(env.root, 'vrai-A');
    const realB = join(env.root, 'vrai-B');
    mkdirSync(realA);
    mkdirSync(realB);
    const linkA = join(env.root, 'lien-A');
    const linkB = join(env.root, 'lien-B');
    symlinkSync(realA, linkA, 'dir');
    symlinkSync(realB, linkB, 'dir');
    expect((await setFolder(linkA)).missing).toBe(0);
    const r = await setFolder(linkB);
    expect(r.folder).toBe(linkB);
    expect(r.copied).toBeGreaterThan(0);
    expect(r.missing).toBe(0);
    expect(existsSync(inRoot(realB, d1.version))).toBe(true);
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
  });

  it.skipIf(NO_LINK)(`(15) l’ancien dossier n’est jamais vidé, octet pour octet${IGNORE}`, async () => {
    await intoA();
    symlinkSync(join(outside, 'secret.txt'), join(A, d1.id, 'versions', 'piece-jointe.docx'));
    const before = snapshot(A);
    await setFolder(B);
    expect(snapshot(A)).toEqual(before);
  });

  it.skipIf(NO_RIGHTS)(`(16) écriture impossible dans le nouveau dossier : arrêt, réglage inchangé, copies faites gardées, message explicite${IGNORE_RIGHTS}`, async () => {
    await intoA();
    const versions = join(B, d1.id, 'versions');
    mkdirSync(versions, { recursive: true });
    withoutRights(versions, 0o555);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('INTERNAL');
    expect(f?.message).toMatch(/n’a pas pu être copié vers le nouveau dossier des documents/);
    expect(await currentFolder()).toBe(A);
    expect(readdirSync(versions)).toEqual([]);
  });

  it(`(25) « ${PROJECT_FILES_DIR} » de l’ancien dossier : ni copié, ni jugé, ni listé`, async () => {
    await intoA();
    mkdirSync(join(A, PROJECT_FILES_DIR));
    writeFileSync(join(A, PROJECT_FILES_DIR, 'fichier-du-projet.txt'), 'réservé');
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expect(existsSync(join(B, PROJECT_FILES_DIR, 'fichier-du-projet.txt'))).toBe(false);
    expect(r.refusedCount ?? 0).toBe(0);
    expect(r.refused ?? []).toEqual([]);
  });

  it('(27) retour dans l’espace sur un espace où « files/documents » n’a jamais existé : la racine est créée, le retour réussit', async () => {
    const app2 = env.makeApp({ settingsDir: join(env.root, 'reglages-2') });
    const dir2 = join(env.workspacesDir, 'ws2');
    const A2 = join(env.root, 'partage-A2');
    mkdirSync(A2);
    await app2.call('workspace.create', { directory: dir2, name: 'WS2' });
    expect(existsSync(join(dir2, 'files', 'documents'))).toBe(false);
    await app2.call('documents.setFolder', { folderPath: A2 });
    await app2.call('methods.importDefinition', { definition: noteMethod() });
    const p2 = (await app2.call('projects.create', { name: 'P2', code: 'P2', methodKey: NOTE_METHOD_KEY })).id;
    const doc = await app2.call('documents.importFile', { projectId: p2, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'source.docx')), title: 'Importé' });
    expect(existsSync(join(dir2, 'files', 'documents'))).toBe(false);
    const back = await app2.call('documents.setFolder', { folderPath: null });
    expect(back).toMatchObject({ folder: null, status: 'none', missing: 0 });
    expect(back.copied).toBeGreaterThan(0);
    const v = (await app2.call('documents.get', { documentId: doc.item.id })).versions[0]!;
    expect(v.absolutePath.startsWith(join(dir2, 'files', 'documents'))).toBe(true);
    expect(v.intact).toBe(true);
  });
});

/* ====================================================================================================================== */
/* Étape b : réglages d'essai (`FOLDER_CHANGE`, `COPY_PLACE`, `NO_FOLLOW_OPEN`, `vi.mock` de `node:fs`)                     */
/* ====================================================================================================================== */

const sha256Of = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');
const under = (target: string) => (p: string) => p === target || p.startsWith(`${target}${sep}`);
/** Relevé d'un nœud comme s'il était sur un autre volume que son dossier parent. */
function onOtherVolume(p: string): PlaceStat {
  const st = lstatSync(p, { bigint: true });
  return Object.assign(Object.create(Object.getPrototypeOf(st) as object) as typeof st, st, { dev: st.dev + 1000n });
}
/**
 * Relevés joués pour `targets` (et dessous) : `mount`, les deux signes (autre volume, chemin réel illisible : disque monté sans
 * lettre) ; `elsewhere`, chemin réel lisible qui mène ailleurs (même volume joué que `mount` : une autorisation donnée au disque
 * désigne encore ce dossier) ; `otherVolume` et `unreadable`, un seul signe chacun.
 */
function played(kind: 'mount' | 'elsewhere' | 'otherVolume' | 'unreadable', ...targets: string[]): { realpath(p: string): string; lstat(p: string): PlaceStat } {
  const inside = (p: string) => targets.some((target) => under(target)(p));
  return {
    realpath: (p) => {
      if (inside(p) && (kind === 'mount' || kind === 'unreadable')) throw new Error('EINVAL : chemin réel illisible');
      if (inside(p) && kind === 'elsewhere') return join(outside, 'ailleurs', basename(p));
      return REAL_PLACE.realpath(p);
    },
    lstat: (p) => (inside(p) && kind !== 'unreadable' ? onOtherVolume(p) : lstatSync(p, { bigint: true })),
  };
}
/** Racine en usage (`COPY_PLACE`, règle à deux signes du service). */
function inUsePlayed(kind: Parameters<typeof played>[0], ...targets: string[]): void {
  const reads = played(kind, ...targets);
  COPY_PLACE.realpath = reads.realpath;
  COPY_PLACE.lstat = reads.lstat;
}
/** Nouvelle racine (`FOLDER_CHANGE.reads`, marche de `changeFolder`). */
function newPlayed(kind: Parameters<typeof played>[0], ...targets: string[]): void {
  FOLDER_CHANGE.reads = placeReads(played(kind, ...targets));
}
const mounts = () => app.call('workspace.mounts');
const allowMount = (id: string) => app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${id}`, acknowledged: true });
const tempsIn = (root: string) => regularFiles(root).filter((f) => f.endsWith('.project-os-tmp'));

describe('D234 — remplacements entre contrôle et usage (étape b, crochets de FOLDER_CHANGE)', () => {
  it.skipIf(NO_LINK)(`(9 a) le fichier remplacé par un lien après la liste, avant la suite commune : refusé « link », rien du témoin publié${IGNORE}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    let swaps = 0;
    FOLDER_CHANGE.beforeSource = (source) => {
      if (source !== v1 || swaps > 0) return;
      swaps += 1;
      unlinkSync(v1);
      symlinkSync(join(outside, 'secret.txt'), v1);
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(swaps).toBe(1);
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldLink(versionLabel(d1)) });
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expectNoSecretIn(B);
    expect(tempsIn(B)).toEqual([]);
    expect(await currentFolder()).toBe(A);
  });

  it('(9 b) le fichier remplacé par un autre contenu après le premier verdict : l’empreinte copiée est celle de l’original, rien publié, « a changé »', async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    const original = readFileSync(v1);
    let seen: string | null = null;
    FOLDER_CHANGE.beforeCopy = (source) => {
      if (source !== v1) return;
      unlinkSync(v1);
      writeFileSync(v1, 'AUTRE CONTENU, posé après le premier verdict');
    };
    FOLDER_CHANGE.beforeRecheck = (copy, source) => {
      if (source === v1) seen = copy.sha256;
    };
    const f = await failureOf(setFolder(B));
    expect(seen).toBe(sha256Of(original));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'changed', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldFileUnread(versionLabel(d1)) });
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(tempsIn(B)).toEqual([]);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`(9 c) un dossier échangé contre un lien entre la marche et l’ouverture, puis remis : refusé au premier verdict, rien du témoin écrit nulle part${IGNORE}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    const folder = join(A, d1.id);
    // Dossier témoin, hors des racines : même arborescence, le fichier du même nom porte le contenu témoin.
    const decoy = join(outside, 'dossier-echange');
    const decoyFile = join(decoy, relative(folder, v1));
    mkdirSync(dirname(decoyFile), { recursive: true });
    writeFileSync(decoyFile, SECRET);
    const kept = join(outside, 'dossier-garde');
    let restored = 0;
    let rechecks = 0;
    hook.watch = [v1];
    hook.beforeOpen = () => {
      renameSync(folder, kept);
      symlinkSync(decoy, folder, 'dir');
    };
    // Si le premier verdict manquait, le dossier d'origine serait remis ici et les contrôles d'après ne verraient rien.
    FOLDER_CHANGE.beforeCopy = (source) => {
      if (source !== v1) return;
      restored += 1;
      unlinkSync(folder);
      renameSync(kept, folder);
    };
    FOLDER_CHANGE.beforeRecheck = (_copy, source) => {
      if (source === v1) rechecks += 1;
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(hook.beforeOpen, 'le crochet d’avant l’ouverture a joué').toBeNull();
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldLink(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(restored).toBe(0);
    expect(rechecks).toBe(0);
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expectNoSecretIn(B);
    expect(tempsIn(B)).toEqual([]);
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`(9 d) un niveau créé du nouveau dossier échangé contre un lien : vu par la marche d’avant la copie, rien écrit, témoin vide${IGNORE}`, async () => {
    await intoA();
    const witness = join(outside, 'temoin-dossier');
    const target = join(B, d1.id);
    let swaps = 0;
    let rechecks = 0;
    FOLDER_CHANGE.afterCreate = (directory) => {
      if (swaps > 0 || !under(target)(directory)) return;
      swaps += 1;
      renameSync(target, join(outside, 'niveau-cree'));
      symlinkSync(witness, target, 'dir');
    };
    FOLDER_CHANGE.beforeRecheck = (_copy, _source, to) => {
      if (under(target)(to)) rechecks += 1;
    };
    const f = await failureOf(setFolder(B));
    expect(readdirSync(witness)).toEqual([]);
    expect(f?.code).toBe('CONFLICT');
    expect(swaps).toBe(1);
    expect(rechecks).toBe(0);
    expectRefused(f?.details?.refused, { side: 'new', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: TEXT.newLinkFolder(folderLabel(d1)) });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`(9 e) le dossier de la cible échangé contre un lien après la marche d’avant la copie : rien publié, temporaire retiré, élément signalé (limite connue : le temporaire passe un instant par le lien)${IGNORE}`, async () => {
    await intoA();
    const witness = join(outside, 'temoin-dossier');
    const target = join(B, d1.id);
    let swaps = 0;
    const atRecheck: string[] = [];
    FOLDER_CHANGE.beforeCopy = (_source, to) => {
      if (swaps > 0 || !under(target)(to)) return;
      swaps += 1;
      renameSync(target, join(outside, 'cible-gardee'));
      symlinkSync(witness, target, 'dir');
    };
    FOLDER_CHANGE.beforeRecheck = (copy, _source, to) => {
      if (under(target)(to)) atRecheck.push(`temporaire présent : ${existsSync(copy.temp)} ; fichiers du témoin : ${regularFiles(witness).length}`);
    };
    const f = await failureOf(setFolder(B));
    expect(regularFiles(witness)).toEqual([]);
    expect(f?.code).toBe('CONFLICT');
    expect(swaps).toBe(1);
    // Limite connue : la copie du nœud vérifié (jamais un fichier lu hors des racines) a été écrite à travers le lien, puis retirée.
    expect(atRecheck).toEqual(['temporaire présent : true ; fichiers du témoin : 1']);
    expectRefused(f?.details?.refused, { side: 'new', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: TEXT.newLinkFolder(folderLabel(d1)) });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it('(9 f) la source agrandie après la copie, avant la publication : rien publié, « a changé »', async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    let grown = 0;
    FOLDER_CHANGE.beforeRecheck = (_copy, source) => {
      if (source !== v1 || grown > 0) return;
      grown += 1;
      chmodSync(v1, 0o644);
      appendFileSync(v1, 'quelques octets de plus');
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(grown).toBe(1);
    expectRefused(f?.details?.refused, { side: 'old', cause: 'changed', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldFileUnread(versionLabel(d1)) });
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(tempsIn(B)).toEqual([]);
    expect(await currentFolder()).toBe(A);
  });

  it('(10 b) le droit de lecture du fichier suivant retiré entre deux fichiers, après son plan : listé « illisible », les autres copiés', async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    let refusedOpen = 0;
    FOLDER_CHANGE.betweenFiles = (next) => {
      if (next !== v1) return;
      refusedOpen += 1;
      // Droit retiré pour de bon là où il bloque ; ouverture refusée jouée partout (superutilisateur, Windows).
      if (!NO_RIGHTS) withoutRights(v1, 0o000);
      hook.watch = [v1];
      hook.openError = 'EACCES';
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(refusedOpen).toBe(1);
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldFileUnread(versionLabel(d1)) });
    expect(f?.details?.refusedCount).toBe(1);
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(f?.details?.copied).toBeGreaterThan(0);
    expect(await currentFolder()).toBe(A);
  });

  it.each([
    ['EACCES', 'droits du dossier partagé'],
    ['ENOENT', 'dossier retiré par un autre poste pendant la liste'],
  ])('(28, joué) la lecture du dossier d’un document refusée (%s : %s) : listé avec holdsRecorded d’après la base, le reste copié', async (code) => {
    await intoA();
    hook.listError = { path: join(A, d1.id), code };
    const f = await failureOf(setFolder(B));
    hook.listError = null;
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldFolderUnread(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(f?.details?.refusedCount).toBe(1);
    expect(existsSync(join(B, d1.id))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it('(lecture interrompue) l’empreinte d’un fichier déjà présent ne peut pas être lue jusqu’au bout : listé « illisible », jamais un arrêt du changement', async () => {
    await intoA();
    expect((await setFolder(B)).folder).toBe(B);
    expect((await setFolder(A)).folder).toBe(A); // les fichiers sont maintenant des deux côtés : le plan compare leurs empreintes
    hook.hashError = true;
    const f = await failureOf(setFolder(B));
    hook.hashError = false;
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldFileUnread(versionLabel(d1)) });
    expect(f?.details?.refused?.every((r) => r.side === 'old' && r.cause === 'unreadable')).toBe(true);
    expect(f?.details).toMatchObject({ copied: 0, alreadyThere: 0 });
    expect(await currentFolder()).toBe(A);
    // La lecture rétablie : tout est reconnu « déjà présent à l'identique ».
    const r = await setFolder(B);
    expect(r).toMatchObject({ folder: B, copied: 0, missing: 0 });
    expect(r.alreadyThere).toBeGreaterThanOrEqual(5);
    expect(r.refused).toBeUndefined();
  });

  it('(cible apparue pendant la copie) un fichier posé à la place de la cible après le plan : jamais remplacé, listé, le reste copié', async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    let planted = 0;
    FOLDER_CHANGE.beforeCopy = (_source, to) => {
      if (to !== target || planted > 0) return;
      planted += 1;
      writeFileSync(target, 'posé par un autre poste');
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(planted).toBe(1);
    expectRefused(f?.details?.refused, { side: 'new', cause: 'changed', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.newChanged(versionLabel(d1)) });
    expect(readFileSync(target, 'utf8')).toBe('posé par un autre poste');
    expect(tempsIn(B)).toEqual([]);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });
});

describe('D234 — après la publication : la cible est relue (étape b)', () => {
  it('le temporaire de la copie resté comme second nom (retrait échoué) est retiré de nouveau : la copie est bonne', async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    let temp = '';
    FOLDER_CHANGE.beforeRecheck = (copy, _source, to) => {
      if (to === target) temp = copy.temp;
    };
    hook.watch = [target];
    hook.beforeOpen = () => linkSync(target, temp); // première ouverture de la cible : sa relecture, juste après la publication
    const r = await setFolder(B);
    expect(hook.beforeOpen, 'le crochet d’avant la relecture a joué').toBeNull();
    expect(r.folder).toBe(B);
    expect(r.refused).toBeUndefined();
    expect(r.missing).toBe(0);
    expect(existsSync(temp)).toBe(false);
    expect(lstatSync(target).nlink).toBe(1);
    expect(readFileSync(target).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
  });

  it('un autre second nom sur la copie publiée : la copie est retirée, l’élément signalé, l’autre nom jamais touché', async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    const other = join(outside, 'second-nom-de-la-copie.docx');
    hook.watch = [target];
    hook.beforeOpen = () => linkSync(target, other);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(hook.beforeOpen, 'le crochet d’avant la relecture a joué').toBeNull();
    expectRefused(f?.details?.refused, { side: 'new', cause: 'changed', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.newChanged(versionLabel(d1)) });
    expect(existsSync(target)).toBe(false);
    expect(existsSync(other)).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it('la copie publiée altérée avant sa relecture : elle est retirée, l’élément signalé, le reste copié', async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    hook.watch = [target];
    hook.beforeOpen = () => {
      chmodSync(target, 0o644);
      writeFileSync(target, 'contenu altéré après la publication');
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(hook.beforeOpen, 'le crochet d’avant la relecture a joué').toBeNull();
    expectRefused(f?.details?.refused, { side: 'new', cause: 'changed', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.newChanged(versionLabel(d1)) });
    expect(existsSync(target)).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });
});

describe('D234 — ordre de la liste des refus (décision O-17 d’ORCH, étape b)', () => {
  it.skipIf(NO_LINK)(`plus de 50 éléments refusés dont un seul retient un document : il est rendu en tête, l’écran peut montrer le choix${IGNORE}`, async () => {
    await intoA();
    // 55 liens sans rien d'enregistré, listés avant le dossier de tout document (leur nom précède tout identifiant).
    for (let i = 0; i < 55; i += 1) symlinkSync(join(outside, 'secret.txt'), join(A, `000-lien-${String(i).padStart(2, '0')}`));
    const v1 = inRoot(A, d1.version);
    unlinkSync(v1);
    symlinkSync(join(outside, 'secret.txt'), v1);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(f?.details?.refusedCount).toBe(56);
    expect(f?.details?.refused).toHaveLength(50);
    expect(f?.details?.refused?.[0]).toMatchObject({ side: 'old', cause: 'link', holdsRecorded: true, label: versionLabel(d1) });
    expect(f?.details?.refused?.filter((r) => r.holdsRecorded)).toHaveLength(1);
    expectNoSecretIn(B);
    // « Changer quand même » : même ordre dans le résultat, et la trace dit que le choix a été fait.
    const r = await setFolder(B, true);
    expect(r.folder).toBe(B);
    expect(r.refusedCount).toBe(56);
    expect(r.refused).toHaveLength(50);
    expect(r.refused?.[0]).toMatchObject({ holdsRecorded: true, label: versionLabel(d1) });
    const events = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'documents.folder.changed' ORDER BY seq");
    expect(JSON.parse(events.at(-1)!.data)).toMatchObject({ refused: 56, accepted: true });
  });

  it.skipIf(NO_LINK)(`sans élément qui retient un document, la trace ne dit pas « accepté », même si le choix était envoyé${IGNORE}`, async () => {
    await intoA();
    symlinkSync(join(outside, 'secret.txt'), join(A, d1.id, 'versions', 'piece-jointe.docx'));
    const r = await setFolder(B, true);
    expect(r.folder).toBe(B);
    expect(r.refusedCount).toBe(1);
    expect(r.refused?.[0]).toMatchObject({ side: 'old', cause: 'link', holdsRecorded: false, label: `${folderLabel(d1)}, un autre fichier` });
    const events = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'documents.folder.changed' ORDER BY seq");
    expect(JSON.parse(events.at(-1)!.data)).toMatchObject({ refused: 1, accepted: false });
    expect(JSON.parse(events.at(0)!.data)).toMatchObject({ refused: 0, accepted: false });
  });
});

describe('D234 — cas Windows simulés sous Linux (étape b : relevés joués, jamais une variable d’environnement)', () => {
  it('(18) ancien dossier : un dossier de document est un disque monté sans lettre : refusé et noté ; autorisé, le changement le copie', async () => {
    await intoA();
    inUsePlayed('mount', join(A, d1.id));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unletteredMount', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldMount(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(f?.details?.refusedCount).toBe(1);
    expect(existsSync(join(B, d1.id))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
    expect((await mounts()).refused).toEqual([expect.objectContaining({ place: 'documents', path: `files/documents/${d1.id}`, label: folderLabel(d1) })]);
    const allowed = await allowMount(d1.id);
    expect(allowed.refused).toEqual([]);
    expect(allowed.allowed).toEqual([expect.objectContaining({ place: 'documents', path: `files/documents/${d1.id}` })]);
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expect(r.refused).toBeUndefined();
    expect(r.copied).toBeGreaterThanOrEqual(2);
    expect(r.missing).toBe(0);
    expect(readFileSync(inRoot(B, d1.version)).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
  });

  it('(18, entre la marche et l’ouverture) un disque monté sans lettre apparu sous un dossier déjà relevé : refusé au premier verdict par la marche de la racine en usage', async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    hook.watch = [v1];
    hook.beforeOpen = () => inUsePlayed('mount', join(A, d1.id));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(hook.beforeOpen, 'le crochet d’avant l’ouverture a joué').toBeNull();
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unletteredMount', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldMount(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(tempsIn(B)).toEqual([]);
    expect((await mounts()).refused).toEqual([expect.objectContaining({ place: 'documents', path: `files/documents/${d1.id}` })]);
    expect(await currentFolder()).toBe(A);
  });

  it('(19) nouveau dossier : disque monté sans lettre : a. refusé seul, sans note ; b. « Changer quand même » : noté, autorisable ; c. ancien puis nouveau : reconnu sans note, manquants copiés', async () => {
    await intoA();
    const mount = join(B, d1.id);
    mkdirSync(mount);
    newPlayed('mount', mount);
    inUsePlayed('mount', mount); // le même disque, vu par le service dès que B est en usage
    // a. Avant le changement : refusé seul, rien écrit, le reste copié ; la rubrique ne le montre pas (le geste échouerait).
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'unletteredMount', holdsRecorded: true, label: folderLabel(d1), advice: TEXT.newMount(folderLabel(d1)) });
    expect(f?.details?.refusedCount).toBe(1);
    expect(readdirSync(mount)).toEqual([]);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect((await mounts()).refused).toEqual([]);
    expect(await currentFolder()).toBe(A);
    // b. « Changer quand même » : la rubrique le montre aussitôt, et l'autorisation réussit.
    const accepted = await setFolder(B, true);
    expect(accepted.folder).toBe(B);
    expectRefused(accepted.refused, { side: 'new', cause: 'unletteredMount', holdsRecorded: true });
    expect(readdirSync(mount)).toEqual([]);
    expect((await mounts()).refused).toEqual([expect.objectContaining({ place: 'documents', path: `files/documents/${d1.id}`, label: folderLabel(d1) })]);
    const allowed = await allowMount(d1.id);
    expect(allowed.refused).toEqual([]);
    expect(allowed.allowed).toEqual([expect.objectContaining({ place: 'documents', path: `files/documents/${d1.id}` })]);
    // c. Retour à l'ancien dossier, puis au nouveau : autorisation reconnue sans note, fichiers manquants copiés dans le disque.
    expect((await setFolder(A)).folder).toBe(A);
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expect(r.refused).toBeUndefined();
    expect(r.copied).toBeGreaterThanOrEqual(2);
    expect(r.missing).toBe(0);
    expect(readFileSync(inRoot(B, d1.version)).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
    expect((await mounts()).refused).toEqual([]);
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
  });

  it('(20, ancien) un dossier qui mène ailleurs : refus dur, jamais levé par une autorisation donnée à ce dossier', async () => {
    await intoA();
    const folder = join(A, d1.id);
    inUsePlayed('mount', folder);
    expect((await failureOf(setFolder(B)))?.code).toBe('CONFLICT');
    await allowMount(d1.id); // autorisation de ce dossier (même chemin, même volume, même numéro)
    inUsePlayed('elsewhere', folder);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'elsewhere', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldElsewhere(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(existsSync(join(B, d1.id))).toBe(false);
    expect(await currentFolder()).toBe(A);
    expect((await failureOf(allowMount(d1.id)))?.code).toBe('VALIDATION');
  });

  it('(20, nouveau) un dossier qui mène ailleurs : refus dur, jamais levé par une autorisation donnée à ce dossier', async () => {
    await intoA();
    const folder = join(B, d1.id);
    mkdirSync(folder);
    newPlayed('mount', folder);
    inUsePlayed('mount', folder);
    expect((await setFolder(B, true)).folder).toBe(B);
    await allowMount(d1.id);
    expect((await setFolder(A)).folder).toBe(A);
    newPlayed('elsewhere', folder);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'elsewhere', holdsRecorded: true, label: folderLabel(d1), advice: TEXT.newElsewhere(folderLabel(d1)) });
    expect(readdirSync(folder)).toEqual([]);
    expect(await currentFolder()).toBe(A);
  });

  it.each([
    ['otherVolume', 'autre volume, chemin réel lisible et juste'],
    ['unreadable', 'chemin réel illisible sur le même volume'],
  ] as const)('(21, témoin) un seul signe côté ancien (%s : %s) : copié, jamais un faux refus', async (...args) => {
    const kind = args[0];
    await intoA();
    inUsePlayed(kind, join(A, d1.id));
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expect(r.refusedCount ?? 0).toBe(0);
    expect(r.missing).toBe(0);
    expect(readFileSync(inRoot(B, d1.version)).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
  });

  it('(22, témoin) casse différente du chemin réel sous « win32 », côté ancien : copié', async () => {
    await intoA();
    const folder = join(A, d1.id);
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => (under(folder)(p) ? REAL_PLACE.realpath(p).toUpperCase() : REAL_PLACE.realpath(p));
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expect(r.refusedCount ?? 0).toBe(0);
    expect(r.missing).toBe(0);
    expect(readFileSync(inRoot(B, d1.version)).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
  });

  it.skipIf(NO_LINK)(`(23) ouverture sans O_NOFOLLOW : un lien de fichier est refusé ; un échange entre la liste et l’ouverture est refusé${IGNORE}`, async () => {
    await intoA();
    NO_FOLLOW_OPEN.flag = 0;
    const v1 = inRoot(A, d1.version);
    const v2 = inRoot(A, d2.version);
    unlinkSync(v1);
    symlinkSync(join(outside, 'secret.txt'), v1);
    let swaps = 0;
    FOLDER_CHANGE.beforeSource = (source) => {
      if (source !== v2 || swaps > 0) return;
      swaps += 1;
      unlinkSync(v2);
      symlinkSync(join(outside, 'secret.txt'), v2);
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(swaps).toBe(1);
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.oldLink(versionLabel(d1)) });
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: versionLabel(d2), advice: TEXT.oldLink(versionLabel(d2)) });
    expect(f?.details?.refusedCount).toBe(2);
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(false);
    expectNoSecretIn(B);
    expect(await currentFolder()).toBe(A);
  });
});

/* ====================================================================================================================== */
/* Relectures adverses de l'étape b (décisions d'ORCH, D-235) : scénarios de la relecture A, textes de la relecture B         */
/* ====================================================================================================================== */

describe('D234 — relectures de l’étape b (décisions d’ORCH, D-235)', () => {
  const spaceRoot = () => join(dir, 'files', 'documents');
  /** Chemin de la copie de travail d'un document sous une racine (`working` est son chemin dans l'espace, à la génération). */
  const workingIn = (root: string, d: { working: string }) => join(root, relative(spaceRoot(), d.working));
  const workingLabel = (d: { title: string }) => `${folderLabel(d)}, la copie de travail`;

  it('(R1) retour dans l’espace : version de l’espace d’un autre contenu, version de l’ancien dossier refusée : VALIDATION avec la liste ; « Changer quand même » sans effet', async () => {
    await intoA();
    const inSpace = inRoot(spaceRoot(), d1.version);
    chmodSync(inSpace, 0o644);
    writeFileSync(inSpace, 'contenu périmé dans l’espace');
    linkSync(inRoot(A, d1.version), join(outside, 'second-nom.docx'));
    for (const accept of [undefined, true]) {
      const f = await failureOf(setFolder(null, accept));
      expect(f?.code, `acceptRefused : ${String(accept)}`).toBe('VALIDATION');
      expect(f?.message).toContain('1 fichier de document est introuvable ou d’un autre contenu que la version enregistrée');
      expectRefused(f?.details?.refused, { side: 'old', cause: 'otherName', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.otherName(versionLabel(d1)) });
      expect((f?.details as { missing?: number } | undefined)?.missing).toBe(1);
    }
    expect(await currentFolder()).toBe(A);
    expect(readFileSync(inSpace, 'utf8')).toBe('contenu périmé dans l’espace');
  });

  it('(R1, sans élément refusé) retour dans l’espace : une version de l’espace d’un autre contenu, absente de l’ancien dossier : VALIDATION', async () => {
    await intoA();
    const inSpace = inRoot(spaceRoot(), d1.version);
    chmodSync(inSpace, 0o644);
    writeFileSync(inSpace, 'contenu périmé dans l’espace');
    unlinkSync(inRoot(A, d1.version));
    const f = await failureOf(setFolder(null, true));
    expect(f?.code).toBe('VALIDATION');
    expect(f?.message).toContain('1 fichier de document est introuvable ou d’un autre contenu que la version enregistrée');
    expect(f?.details).toEqual({ missing: 1 });
    expect(await currentFolder()).toBe(A);
  });

  it('(R2) copie de travail de l’ancien dossier refusée (modifiée, second nom), l’espace garde une ancienne copie : CONFLICT qui laisse le choix, jamais un retour silencieux', async () => {
    await intoA();
    const inA = workingIn(A, d1);
    appendFileSync(inA, 'MODIF-DANS-A');
    linkSync(inA, join(outside, 'second-nom-travail'));
    const f = await failureOf(setFolder(null));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'otherName', holdsRecorded: true, label: workingLabel(d1), advice: `${TEXT.otherName(workingLabel(d1))}${WORKING_KEPT}` });
    expect(f?.details?.refusedCount).toBe(1);
    expect(await currentFolder()).toBe(A);
    // « Changer quand même » : le retour se fait ; la copie modifiée reste dans l'ancien dossier, jamais lue.
    const r = await setFolder(null, true);
    expect(r.folder).toBeNull();
    expect(r.missing).toBe(0);
    expect(readFileSync(d1.working).includes('MODIF-DANS-A')).toBe(false);
    expect(readFileSync(inA).includes('MODIF-DANS-A')).toBe(true);
  });

  it('(R2, vers un dossier partagé) copie de travail refusée dans l’ancien dossier, une ancienne copie déjà dans le nouveau : elle retient le réglage', async () => {
    await intoA();
    expect((await setFolder(B)).folder).toBe(B);
    expect((await setFolder(A)).folder).toBe(A); // B garde une copie de chaque fichier
    const inA = workingIn(A, d1);
    appendFileSync(inA, 'MODIF-DANS-A');
    linkSync(inA, join(outside, 'second-nom-travail'));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'otherName', holdsRecorded: true, label: workingLabel(d1), advice: `${TEXT.otherName(workingLabel(d1))}${WORKING_KEPT}` });
    expect(await currentFolder()).toBe(A);
    expect(readFileSync(workingIn(B, d1)).includes('MODIF-DANS-A')).toBe(false);
  });

  it.skipIf(NO_LINK)(`(R2, dossier refusé) la copie de travail du nouveau dossier d’un autre contenu que sa référence en base : le dossier refusé retient le réglage${IGNORE}`, async () => {
    // Comme 24 b (B en usage, B/<d1> devenu un lien, A déjà rempli), mais la copie de travail de A a été modifiée.
    await setFolder(B);
    cpSync(B, A, { recursive: true });
    const away = join(outside, 'b-dossier-du-document');
    renameSync(join(B, d1.id), away);
    symlinkSync(away, join(B, d1.id), 'dir');
    appendFileSync(workingIn(A, d1), 'AUTRE-CONTENU-DANS-A');
    const f = await failureOf(setFolder(A));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldLink(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(await currentFolder()).toBe(B);
  });

  it.skipIf(NO_LINK)(`(premier verdict, côté ancien) un dossier échangé contre un lien après la liste : aucun fichier n’est ouvert derrière le lien avant le verdict${IGNORE}`, async () => {
    await intoA();
    const folder = join(A, d1.id);
    const files = [inRoot(A, d1.version), workingIn(A, d1)];
    // Dossier témoin hors des racines, même arborescence : chaque fichier du même nom porte le contenu témoin.
    const decoy = join(outside, 'dossier-echange');
    for (const f of files) {
      const twin = join(decoy, relative(folder, f));
      mkdirSync(dirname(twin), { recursive: true });
      writeFileSync(twin, SECRET);
    }
    let swaps = 0;
    FOLDER_CHANGE.betweenFiles = (next) => {
      if (swaps > 0 || !under(folder)(next)) return;
      swaps += 1;
      renameSync(folder, join(outside, 'dossier-garde'));
      symlinkSync(decoy, folder, 'dir');
    };
    hook.watch = files; // ouvrir l'un de ces chemins, ce serait ouvrir le fichier témoin à travers le lien
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(swaps).toBe(1);
    expect(hook.opened).toEqual([]);
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldLink(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expectNoSecretIn(B);
    expect(await currentFolder()).toBe(A);
  });

  it('(R4) la copie publiée ne se rouvre pas pour sa relecture (EBUSY) : « n’a pas pu être relu », jamais « a changé » ; la copie saine reste', async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    hook.watch = [target];
    hook.openError = 'EBUSY';
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(hook.opened.length).toBeGreaterThan(0);
    expectRefused(f?.details?.refused, { side: 'new', cause: 'unreadable', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.newReread(versionLabel(d1)) });
    expect(f?.details?.refused?.some((r) => r.cause === 'changed')).toBe(false);
    // Le message global ne dit pas « ni lu ni copié » d'un élément qui a été copié.
    expect(f?.message).toBe('Un élément n’a pas pu être vérifié, et un document enregistré en dépend : le réglage n’a pas été modifié. Recommencez, ou choisissez « Changer quand même ».');
    expect(readFileSync(target).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
    expect(await currentFolder()).toBe(A);
    // Le fichier libéré : un nouvel essai reconnaît la copie « déjà présente à l'identique ».
    hook.openError = null;
    const r = await setFolder(B);
    expect(r).toMatchObject({ folder: B, copied: 0, missing: 0 });
    expect(r.refused).toBeUndefined();
  });

  it.each([
    ['d’un dossier (marche avec création)', false],
    ['par copyFileAtomic (mise en place de la copie)', true],
  ] as const)('(R5) écriture impossible %s : INTERNAL, ni chemin ni identifiant dans le message ni dans les détails, l’élément dit par son libellé', async (...args) => {
    await intoA();
    if (args[1]) hook.publishError = dirname(inRoot(B, d1.version));
    else hook.mkdirError = join(B, d1.id);
    const f = await failureOf(setFolder(B));
    Object.assign(hook, { mkdirError: null, publishError: null });
    expect(f?.code).toBe('INTERNAL');
    expect(f?.message).toMatch(
      args[1]
        ? /^Le fichier n’a pas pu être copié vers le nouveau dossier des documents : rien n’a été remplacé\. Élément en cause : dossier du document « Doc un », une version\.$/
        : /^Le dossier n’a pas pu être créé dans le nouveau dossier des documents : rien n’a été remplacé\. Élément en cause : dossier du document « Doc un », (une version|la copie de travail)\.$/,
    );
    const all = `${f?.message} ${JSON.stringify(f?.details)}`;
    expect(all).not.toMatch(UUID);
    for (const root of [A, B, dir, outside]) expect(all.includes(root)).toBe(false);
    expect(f?.details).toMatchObject({ systemCode: 'EACCES' });
    expect(await currentFolder()).toBe(A);
  });

  it('(R6) conflit de contenu : le message et les détails parlent par libellé, sans chemin ni identifiant', async () => {
    await intoA();
    mkdirSync(dirname(inRoot(B, d1.version)), { recursive: true });
    writeFileSync(inRoot(B, d1.version), 'autre contenu');
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(f?.message).toBe(
      '1 fichier existe déjà dans le dossier choisi avec un contenu différent (par exemple dossier du document « Doc un », une version) : rien n’a été copié ni écrasé et le réglage n’a pas été modifié.',
    );
    expect(f?.details).toEqual({ conflicts: [versionLabel(d1)] });
    expect(`${f?.message} ${JSON.stringify(f?.details)}`).not.toMatch(UUID);
    expect(readFileSync(inRoot(B, d1.version), 'utf8')).toBe('autre contenu');
    expect(await currentFolder()).toBe(A);
  });

  it('(B, M3) un dossier disparu entre la liste de l’ancien dossier et son relevé : texte du dossier illisible ou disparu', async () => {
    await intoA();
    hook.lstatError = join(A, d1.id);
    const f = await failureOf(setFolder(B));
    hook.lstatError = null;
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldFolderUnread(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    expect(f?.details?.refusedCount).toBe(1);
    expect(existsSync(join(B, d1.id))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
  });
});

/* ====================================================================================================================== */
/* Relecture des correctifs (décisions d'ORCH, D-235) : scénarios C2, C3 et C6 de la relecture                               */
/* ====================================================================================================================== */

describe('D234 — relecture des correctifs de l’étape b (décisions d’ORCH, D-235)', () => {
  const workingIn = (root: string, d: { working: string }) => join(root, relative(join(dir, 'files', 'documents'), d.working));

  it('(C3) copie de travail modifiée sous un dossier illisible de l’ancien dossier, le nouveau en garde une copie non modifiée : le dossier retient le réglage, jamais un changement silencieux', async () => {
    await setFolder(B);
    await setFolder(null);
    await setFolder(A); // B et l'espace gardent une copie non modifiée de chaque fichier
    appendFileSync(workingIn(A, d1), 'MODIF-DANS-A');
    hook.listError = { path: join(A, d1.id), code: 'EACCES' };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, {
      side: 'old',
      cause: 'unreadable',
      holdsRecorded: true,
      label: folderLabel(d1),
      advice: `${TEXT.oldFolderUnread(folderLabel(d1))}${FOLDER_WORKING_KEPT}`,
    });
    expect(f?.details?.refusedCount).toBe(1);
    expect(await currentFolder()).toBe(A);
    // « Changer quand même » : le changement se fait ; la copie modifiée reste dans l'ancien dossier, jamais lue.
    const r = await setFolder(B, true);
    hook.listError = null;
    expect(r.folder).toBe(B);
    expect(readFileSync(workingIn(B, d1)).includes('MODIF-DANS-A')).toBe(false);
    expect(readFileSync(workingIn(A, d1)).includes('MODIF-DANS-A')).toBe(true);
  });

  it('(C6) retour dans l’espace : copie de travail sous un dossier illisible de l’ancien dossier : CONFLICT qui laisse le choix, jamais VALIDATION', async () => {
    await intoA();
    hook.listError = { path: join(A, d1.id), code: 'EACCES' };
    const f = await failureOf(setFolder(null));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true, label: folderLabel(d1), advice: `${TEXT.oldFolderUnread(folderLabel(d1))}${FOLDER_WORKING_KEPT}` });
    const r = await setFolder(null, true);
    hook.listError = null;
    expect(r.folder).toBeNull();
    expect(r.missing).toBe(0);
  });

  it('(C2) la relecture d’après publication échoue une fois, la vérification suivante réussit : la copie est comptée, l’élément n’est pas listé', async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    hook.watch = [target];
    hook.openError = 'EBUSY';
    hook.openErrorTimes = 1;
    const r = await setFolder(B);
    expect(hook.opened.length).toBeGreaterThanOrEqual(2);
    expect(r.folder).toBe(B);
    expect(r.refused).toBeUndefined();
    expect(r.refusedCount).toBeUndefined();
    expect(r.missing).toBe(0);
    expect(r.copied).toBe(5); // le modèle, et la copie de travail et la version de chacun des deux documents
    expect(readFileSync(target).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
  });

  it('(C2, copie altérée entre-temps) la relecture échoue une fois, puis la copie se relit avec un autre contenu : elle est retirée, « a changé »', async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    hook.watch = [target];
    hook.openError = 'EBUSY';
    hook.openErrorTimes = 1;
    hook.afterLastOpenError = () => {
      chmodSync(target, 0o644);
      writeFileSync(target, 'contenu altéré pendant que le fichier était occupé');
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'changed', holdsRecorded: true, label: versionLabel(d1), advice: TEXT.newChanged(versionLabel(d1)) });
    expect(f?.details?.refusedCount).toBe(1);
    expect(existsSync(target)).toBe(false);
    expect(f?.message).toBe('Un élément n’a été ni lu ni copié, et un document enregistré en dépend : le réglage n’a pas été modifié. Corrigez-le puis recommencez, ou choisissez « Changer quand même ».');
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`(message) un élément non copié et un élément copié mais non vérifié : le message global dit les deux${IGNORE}`, async () => {
    await intoA();
    const v2 = inRoot(A, d2.version);
    unlinkSync(v2);
    symlinkSync(join(outside, 'secret.txt'), v2);
    hook.watch = [inRoot(B, d1.version)];
    hook.openError = 'EBUSY';
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(f?.details?.refusedCount).toBe(2);
    expect(f?.message).toBe('2 éléments n’ont pas pu être copiés ou vérifiés, et des documents enregistrés en dépendent : le réglage n’a pas été modifié. Corrigez-les puis recommencez, ou choisissez « Changer quand même ».');
  });
});
