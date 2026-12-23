/**
 * D234-IMPORT-DOCUMENT-SANS-LIEN (UC-26, UC-42) — décision du propriétaire du 2026-11-16, section D-226, point 16, option (a) :
 * un fichier importé comme document (`documents.importFile`, `documents.importVersion`, tous formats) n'est jamais lu à travers un
 * lien, une jonction hors de sa place ni un second nom quand il est choisi sous le « Dossier des documents » ou le dossier de
 * l'espace, par son chemin ou par son chemin réel. Ailleurs, rien ne change (point 17 (d) : le choix de la personne).
 *
 * Défaut reproduit sur la base (`8d3602eb`) : un `.docx`, un `.pdf` ou un `.txt` remplacé par un lien sous la racine, un dossier
 * lié, un second nom d'un fichier hors de l'espace étaient copiés dans l'espace ; les anciens formats, les publications et les
 * petits `.one` étaient lus par leur chemin avant le service ; le texte de recherche était relu par le chemin choisi.
 *
 * Par le répartiteur réel (`app.call`). Chaque essai des groupes A à D et G à K est joué deux fois : avec le drapeau
 * `O_NOFOLLOW` de ce poste, puis en Windows simulé (`NO_FOLLOW_OPEN.flag = 0`). Crochets, jamais lus d'une variable
 * d'environnement : `documentCopyIo.read` et `.write` (avant et après un bloc, compte des octets écrits), `NO_FOLLOW_OPEN.flag`,
 * `COPY_PLACE.realpath` et `.platform`, `vi.mock` de `node:fs` pour `openSync` (avant et après l'ouverture du chemin choisi, compte
 * de ses ouvertures, ouvertures en création exclusive) et pour le relevé `lstatSync` en `bigint` du chemin choisi, `vi.mock` de
 * l'extraction de texte appelée par `textOf` (`adapterFor(...).read`, module `documents/adapters`), espion sur
 * `converterProcess.spawn` et sur le lecteur OneNote (`readOne`). Convertisseur d'essai : variable existante du produit
 * `PROJECT_OS_CONVERTER` et aide `writeFakeConverter`, comme `a2-ajout-document`. Non éprouvé sous Windows (groupe F : troisième
 * recette).
 */
import { spawnSync, spawn, type ChildProcess } from 'node:child_process';
import { closeSync, constants, fstatSync, ftruncateSync, linkSync, mkdirSync, mkdtempSync, openSync, readdirSync, renameSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, parse, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { PosError } from '../../src/core/contracts/errors';
import { CONVERTER_ENV, converterProcess, resetConverterCache } from '../../src/backend/modules/documents/converter';
import * as one from '../../src/backend/modules/documents/one';
import { COPY_PLACE } from '../../src/backend/util/place';
import { documentCopyIo } from '../../src/backend/modules/documents/copy-io';
import type { ChosenSourceOptions, ChosenSourceRefusal, ChosenSourceUse } from '../../src/backend/util/checked-source';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { LINK_REFUSAL, NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import { p as paragraphe, writeDocx } from '../fixtures/documents/docx-builder';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { contentXml, tp, writeOdt } from '../fixtures/formats/odf-builder';
import { redirectTmp } from '../fixtures/formats/private-tmp';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { copyFileSync, existsSync, readFileSync, statSync } from '../../src/backend/util/fs';

/** Fichiers en clair sur le disque, comme ceux d'avant D-500 : ce sont leurs protections qui sont essayées ici. */
vi.mock('../../src/backend/workspace/document-contents', async (original) => ({ ...(await original<typeof import('../../src/backend/workspace/document-contents')>()), storesDocuments: () => false }));

const hook = vi.hoisted(() => ({
  /** Chemins surveillés (le chemin choisi, parfois le fichier visé) : leurs ouvertures en lecture sont comptées. */
  watch: [] as string[],
  opens: 0,
  /** Chemins ouverts en création exclusive (`'wx'`) : temporaire `.import-…`, copie privée. */
  exclusive: [] as string[],
  /** Appelés une fois, juste avant et juste après la première ouverture d'un chemin surveillé. */
  beforeOpen: null as (() => void) | null,
  afterOpen: null as (() => void) | null,
  /** Code de l'erreur levée à l'ouverture d'un chemin surveillé (fichier verrouillé, droits). */
  openError: null as string | null,
  /** Appelé une fois, juste après un relevé `lstat` en `bigint` d'un chemin surveillé (relevé `chosenNodeVerdict`). */
  afterBigLstat: null as (() => void) | null,
  /** Lectures bornées d'un descripteur (`readBoundedFd`) : jamais employées par l'import d'un document. */
  fdReads: 0,
  /** Chemins passés à l'extraction de texte (`adapterFor(...).read`) ; crochet avant la première. */
  texts: [] as string[],
  beforeText: null as (() => void) | null,
}));

vi.mock('node:fs', async (importOriginal) => {
  const orig = await importOriginal<typeof import('node:fs')>();
  const openSync = ((path: Parameters<typeof orig.openSync>[0], flags: Parameters<typeof orig.openSync>[1], mode?: Parameters<typeof orig.openSync>[2]) => {
    const text = String(path);
    if (flags === 'wx') hook.exclusive.push(text);
    const watched = typeof flags === 'number' && hook.watch.includes(text);
    if (watched) {
      hook.opens += 1;
      const before = hook.beforeOpen;
      hook.beforeOpen = null;
      before?.();
      if (hook.openError !== null) throw Object.assign(new Error(`${hook.openError}: ouverture refusée (essai), open '${text}'`), { code: hook.openError, syscall: 'open', path: text });
    }
    const fd = orig.openSync(path, flags, mode);
    if (watched) {
      const after = hook.afterOpen;
      hook.afterOpen = null;
      after?.();
    }
    return fd;
  }) as typeof orig.openSync;
  const lstatSync = ((path: Parameters<typeof orig.lstatSync>[0], options?: Parameters<typeof orig.lstatSync>[1]) => {
    const st = orig.lstatSync(path, options);
    if ((options as { bigint?: boolean } | undefined)?.bigint && hook.watch.includes(String(path))) {
      const after = hook.afterBigLstat;
      hook.afterBigLstat = null;
      after?.();
    }
    return st;
  }) as typeof orig.lstatSync;
  return { ...orig, openSync, lstatSync, default: { ...orig, openSync, lstatSync } };
});
vi.mock('../../src/backend/util/bounded-file', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/util/bounded-file')>();
  return {
    ...orig,
    readBoundedFd: (...args: Parameters<typeof orig.readBoundedFd>) => {
      hook.fdReads += 1;
      return orig.readBoundedFd(...args);
    },
  };
});
// Extraction de texte appelée par `textOf` du service : `adapterFor(nom).read(chemin)`.
vi.mock('../../src/backend/modules/documents/adapters', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/modules/documents/adapters')>();
  return {
    ...orig,
    adapterFor: (fileName: string) => {
      const adapter = orig.adapterFor(fileName);
      return Object.create(adapter, {
        read: {
          value: (file: string) => {
            hook.texts.push(file);
            const before = hook.beforeText;
            hook.beforeText = null;
            before?.();
            return adapter.read(file);
          },
        },
      }) as typeof adapter;
    },
  };
});

const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const REAL_PLACE = { realpath: COPY_PLACE.realpath, platform: COPY_PLACE.platform };
const REAL_IO = { read: documentCopyIo.read, write: documentCopyIo.write };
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
/** Un lien physique (`linkSync`) ne se crée pas partout (volumes sans lien physique, droits). */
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
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';
const IGNORE_PHYSIQUE = hardLinkRefusal ? ` — ignoré : ce poste refuse de créer un lien physique (${hardLinkRefusal})` : '';
const IGNORE_HORS_WINDOWS = process.platform !== 'win32' ? ' — ignoré : propre à Windows, joué à la troisième recette Windows' : '';
const IGNORE_WINDOWS = process.platform === 'win32' ? ' — ignoré : les droits POSIX d’un fichier ne s’appliquent pas sous Windows' : '';

/** Textes exacts des refus (ceux des modèles, mot pour mot). */
const LINK_IN_PATH = (name: string): string =>
  `Le fichier choisi est un lien, ou se trouve dans un dossier qui est un lien (« ${name} ») : Project OS ne le suit pas et n’a rien importé. Choisissez le fichier à son emplacement réel.`;
const OTHER_NAME = 'Le fichier choisi a un autre nom ailleurs sur le disque (lien physique) : Project OS n’a rien importé. Retirez l’autre nom ou choisissez une copie du fichier, puis réessayez.';
const CHANGED = 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.';
const NOT_A_FILE = 'Le chemin indiqué n’est pas un fichier.';
const NOT_READ = 'Fichier introuvable ou illisible.';

const MIO = 1024 * 1024;

let env: TestEnv;
let app: BackendApp;
let workspace: string;
let projectId: string;
let outside: string;
let privateTmp: string;
let restoreTmp: () => void = () => {};
/** Octets écrits par la copie en flux depuis `arm` (temporaire `.import-…`, copie privée, copie de travail). */
let written = 0;
const io = {
  beforeRead: null as (() => void) | null,
  /** Après chaque bloc lu (`n` octets ; 0 : fin du fichier). */
  afterRead: null as ((n: number) => void) | null,
  onWrite: null as ((fd: number) => void) | null,
};
const savedEnv = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };

const rejected = (run: Promise<unknown>): Promise<PosError | null> => run.then(() => null, (e: unknown) => e as PosError);
const versionShas = (): string[] => app.requireSession().db.all<{ sha256: string }>('SELECT sha256 FROM document_versions ORDER BY rowid').map((r) => r.sha256);
const fileSha = (path: string): string => sha256(readFileSync(path));
const found = async (word: string): Promise<number> => (await app.call('documents.search', { projectId, query: word })).length;
const add = (sourcePath: string, title = 'Pièce'): Promise<DocumentDetail> => app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath, title });
const addVersion = (documentId: string, sourcePath: string): Promise<DocumentDetail> => app.call('documents.importVersion', { documentId, sourcePath });
const mk = (dir: string): string => {
  mkdirSync(dir, { recursive: true });
  return dir;
};
/** Restes d'un import : temporaires `.import-…` sous les dossiers de l'espace et des documents, copies privées du système. */
function leftovers(extra: string[] = []): string[] {
  const rest: string[] = [];
  for (const dir of [join(workspace, 'files'), ...extra]) {
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir, { recursive: true }) as string[]) if (basename(name).startsWith('.import-')) rest.push(name);
  }
  for (const name of readdirSync(privateTmp)) if (name.startsWith('project-os-import-document-')) rest.push(name);
  return rest;
}
/** Ouvertures en création exclusive d'un temporaire de l'import (dossier des documents ou copie privée du système). */
const stagingOpens = (): string[] => hook.exclusive.filter((path) => basename(path).startsWith('.import-') || path.startsWith(privateTmp));

/** Fichier d'essai du format de `name`, qui porte le mot `word` (cherchable pour un `.docx`, un `.odt` ou un `.doc` simulé). */
function make(path: string, word: string): string {
  const name = path.toLowerCase();
  if (name.endsWith('.docx') || name.endsWith('.doc')) writeDocx(path, paragraphe(`Contenu ${word}`), `Entête ${word}`);
  else if (name.endsWith('.odt')) writeOdt(path, { content: contentXml(tp(`Contenu ${word}`)) });
  else if (name.endsWith('.pdf')) writeFileSync(path, Buffer.concat([makePdf(1), Buffer.from(`\n% ${word}\n`)]));
  else writeFileSync(path, `Contenu ${word}\n`);
  return path;
}
/** Fichier de `size` octets, sans le tenir en mémoire (creux), avec un en-tête propre à `word`. */
function makeLarge(path: string, size: number, word: string): string {
  const fd = openSync(path, 'w');
  try {
    ftruncateSync(fd, size);
  } finally {
    closeSync(fd);
  }
  const head = openSync(path, 'r+');
  try {
    writeFileSync(head, `gros ${word}`);
  } finally {
    closeSync(head);
  }
  return path;
}

/** Surveille `paths` et remet les comptes à zéro : à appeler juste avant le geste éprouvé. */
function arm(...paths: string[]): void {
  hook.watch = paths;
  hook.opens = 0;
  hook.exclusive = [];
  hook.fdReads = 0;
  hook.texts = [];
  written = 0;
}

interface Avant { docs: number; shas: string[] }
const snapshot = async (): Promise<Avant> => ({ docs: (await app.call('documents.list', { projectId })).length, shas: versionShas() });
/** Rien n'est entré : aucun document ni version, aucune version à l'empreinte du fichier visé, son mot introuvable, aucun reste. */
async function nothingImported(avant: Avant, secret?: { path: string; word?: string }, extraRoots: string[] = []): Promise<void> {
  expect((await app.call('documents.list', { projectId })).length).toBe(avant.docs);
  expect(versionShas()).toEqual(avant.shas);
  if (secret) {
    expect(versionShas()).not.toContain(fileSha(secret.path));
    if (secret.word) expect(await found(secret.word)).toBe(0);
  }
  expect(leftovers(extraRoots)).toEqual([]);
}
/** Refus venu de la marche ou du contrôle d'avant l'usage : aucun octet écrit, aucun temporaire ouvert. */
function nothingWritten(): void {
  expect(written).toBe(0);
  expect(stagingOpens()).toEqual([]);
}

/** Lecteur OneNote doublé : compte ses appels, rend le texte des octets reçus. */
function fakeReader() {
  return vi.spyOn(one, 'readOne').mockImplementation(async (source) => ({
    content: { ...source, text: `Page 1\n${source.bytes.subarray(0, 200).toString()}`, note: 'Lecteur doublé : stockage seulement.' },
    paragraphs: [source.bytes.subarray(0, 200).toString()],
    one: { fidelity: 'F1', pages: [{ index: 0, level: 0, paragraphStart: 0, paragraphCount: 1 }], losses: [] },
  }));
}

/** Les trois racines d'une source « sous la racine » : chaque fonction rend un dossier de dépôt sous la racine. */
const ROOTS: [string, () => Promise<{ depot: string; extra: string[] }>][] = [
  ['sous le « Dossier des documents »', async () => ({ depot: mk(join(workspace, 'files', 'documents', 'depot')), extra: [] })],
  ['sous le dossier de l’Espace de travail', async () => ({ depot: mk(join(workspace, 'depot')), extra: [] })],
  [
    'sous un « Dossier des documents » réglé hors de l’espace',
    async () => {
      const shared = mk(join(env.root, 'partage'));
      await app.call('documents.setFolder', { folderPath: shared });
      return { depot: mk(join(shared, 'depot')), extra: [shared] };
    },
  ],
];
const depotDocuments = (): string => mk(join(workspace, 'files', 'documents', 'depot'));

async function setUp(flag: number): Promise<void> {
  NO_FOLLOW_OPEN.flag = flag;
  env = testEnv();
  // Dossier temporaire du système propre à l'essai : les copies privées de l'import (`project-os-import-document-*`) y sont comptées.
  privateTmp = mk(join(env.root, 'tmp-systeme'));
  restoreTmp = redirectTmp(privateTmp);
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  delete process.env['FAKE_CONVERTER_MODE'];
  resetConverterCache();
  app = env.makeApp();
  workspace = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: workspace, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet des pièces', methodKey: 'builtin.simple' })).id;
  outside = mk(join(env.root, 'ailleurs'));
  documentCopyIo.read = (fd, buffer) => {
    const before = io.beforeRead;
    io.beforeRead = null;
    before?.();
    const n = REAL_IO.read(fd, buffer);
    io.afterRead?.(n);
    return n;
  };
  documentCopyIo.write = (fd, buffer, length) => {
    const first = io.onWrite;
    io.onWrite = null;
    first?.(fd);
    const n = REAL_IO.write(fd, buffer, length);
    written += n;
    return n;
  };
  arm();
}
function tearDown(): void {
  hook.watch = [];
  hook.beforeOpen = null;
  hook.afterOpen = null;
  hook.openError = null;
  hook.afterBigLstat = null;
  hook.beforeText = null;
  io.beforeRead = null;
  io.afterRead = null;
  io.onWrite = null;
  documentCopyIo.read = REAL_IO.read;
  documentCopyIo.write = REAL_IO.write;
  vi.restoreAllMocks();
  NO_FOLLOW_OPEN.flag = REAL_FLAG;
  COPY_PLACE.realpath = REAL_PLACE.realpath;
  COPY_PLACE.platform = REAL_PLACE.platform;
  restoreTmp();
  restoreTmp = () => {};
  if (savedEnv.converter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = savedEnv.converter;
  if (savedEnv.mode === undefined) delete process.env['FAKE_CONVERTER_MODE'];
  else process.env['FAKE_CONVERTER_MODE'] = savedEnv.mode;
  resetConverterCache();
  env.cleanup();
}

/** Dossier `dir` déplacé à `moved` (hors de la racine) et remplacé par un lien vers lui. */
function linkDir(dir: string, moved: string): void {
  renameSync(dir, moved);
  symlinkSync(moved, dir, 'dir');
}

describe.each(PLATFORMS)('import d’un document sans lien — %s', (_label, flag) => {
  beforeEach(() => setUp(flag));
  afterEach(tearDown);

  /* ------------------------------------------------------------------ A. Lien de fichier */

  describe.each(ROOTS)('A. lien de fichier %s', (_where, root) => {
    for (const ext of ['.docx', '.pdf', '.txt']) {
      it.skipIf(linkRefusal !== null)(`${ext} remplacé par un lien vers un fichier hors de l’espace : importFile et importVersion refusés (CONFLICT), rien n’entre, chemin jamais ouvert${IGNORE}`, async () => {
        const { depot, extra } = await root();
        const secret = make(join(outside, `secret${ext}`), 'motsecret');
        const existing = await add(make(join(outside, `sain${ext}`), 'motsain'), 'Déjà là');
        const link = join(depot, `piece${ext}`);
        symlinkSync(secret, link);
        const avant = await snapshot();
        for (const run of [() => add(link), () => addVersion(existing.item.id, link)]) {
          arm(link);
          const e = await rejected(run());
          expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH(`piece${ext}`) });
          expect(hook.opens).toBe(0);
          nothingWritten();
          await nothingImported(avant, { path: secret, word: 'motsecret' }, extra);
        }
      });
    }
  });

  /* ------------------------------------------------------------------ B. Dossier lien */

  describe('B. dossier lien', () => {
    it.skipIf(linkRefusal !== null)(`dossier sous la racine lié vers l’extérieur : refus (CONFLICT), chemin choisi ouvert 0 fois, 0 octet écrit${IGNORE}`, async () => {
      const depot = depotDocuments();
      const dossier = mk(join(depot, 'sous'));
      const file = make(join(dossier, 'piece.docx'), 'motsecret');
      const existing = await add(make(join(outside, 'sain.docx'), 'motsain'), 'Déjà là');
      linkDir(dossier, join(outside, 'sous-vise'));
      const avant = await snapshot();
      for (const run of [() => add(file), () => addVersion(existing.item.id, file)]) {
        arm(file);
        const e = await rejected(run());
        expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('sous') });
        expect(hook.opens).toBe(0);
        nothingWritten();
        await nothingImported(avant, { path: join(outside, 'sous-vise', 'piece.docx'), word: 'motsecret' });
      }
    });

    it.skipIf(linkRefusal !== null)(`(1) dossier remplacé par un lien juste avant l’ouverture du chemin choisi, laissé : refus par la marche d’avant l’usage, 0 octet écrit, aucun temporaire ouvert${IGNORE}`, async () => {
      const depot = depotDocuments();
      const dossier = mk(join(depot, 'sous'));
      const file = make(join(dossier, 'piece.docx'), 'motsain');
      const faux = mk(join(outside, 'faux'));
      const secret = make(join(faux, 'piece.docx'), 'motsecret');
      const avant = await snapshot();
      arm(file);
      hook.beforeOpen = () => {
        renameSync(dossier, `${dossier}.vrai`);
        symlinkSync(faux, dossier, 'dir');
      };
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('sous') });
      // Une ouverture avec `O_NOFOLLOW` ; sans lui, l'ouverture émulée relève deux fois un fichier qui a changé entre-temps.
      expect(hook.opens).toBeGreaterThan(0);
      nothingWritten();
      await nothingImported(avant, { path: secret, word: 'motsecret' });
    });

    // Le dossier devient un lien vers lui-même déplacé : le chemin désigne toujours le nœud ouvert (le relevé final dirait « même
    // nœud »). Seule la marche refaite avant ce relevé voit le lien ; il est retiré juste après le relevé final du chemin.
    it.skipIf(linkRefusal !== null)(`(2) dossier remplacé par un lien pendant la copie, rétabli juste après le relevé final : refus par la marche refaite avant ce relevé, temporaire retiré${IGNORE}`, async (ctx) => {
      const depot = depotDocuments();
      const dossier = mk(join(depot, 'sous'));
      const file = make(join(dossier, 'piece.docx'), 'motsain');
      const avant = await snapshot();
      arm(file);
      // Sous Windows, renommer un dossier qui contient un fichier ouvert peut être refusé (troisième recette, D-238 : le produit
      // rendait alors « Fichier introuvable ou illisible », le refus venant de ce geste de l'essai) : la course ne se joue pas
      // ici, l'essai se saute avec la raison observée ; ailleurs, toute erreur du geste reste une erreur.
      let refusWindows: string | null = null;
      io.beforeRead = () => {
        try {
          renameSync(dossier, `${dossier}.vrai`);
        } catch (err) {
          const code = (err as NodeJS.ErrnoException).code;
          if (process.platform !== 'win32' || (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY')) throw err;
          refusWindows = `Windows refuse de renommer un dossier qui contient un fichier ouvert (${code}) : la course ne peut pas être jouée ici`;
          throw err;
        }
        symlinkSync(`${dossier}.vrai`, dossier, 'dir');
        hook.afterBigLstat = () => {
          unlinkSync(dossier);
          renameSync(`${dossier}.vrai`, dossier);
        };
      };
      const e = await rejected(add(file));
      if (refusWindows !== null) ctx.skip(refusWindows);
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('sous') });
      expect(hook.opens).toBe(1);
      await nothingImported(avant);
    });

    it.skipIf(linkRefusal !== null)(`(3) chemin « lien/../x » : normalisé une fois, le fichier au-delà du lien n’est jamais lu${IGNORE}`, async () => {
      const depot = depotDocuments();
      const loin = mk(join(outside, 'loin', 'dossier'));
      const secret = make(join(outside, 'loin', 'piece.docx'), 'motsecret');
      const sain = make(join(depot, 'piece.docx'), 'motsain');
      symlinkSync(loin, join(depot, 'lien'), 'dir');
      const raw = `${join(depot, 'lien')}${sep}..${sep}piece.docx`;
      arm(raw, secret);
      const d = await add(raw);
      expect(d.versions[0]!.sha256).toBe(fileSha(sain));
      expect(versionShas()).not.toContain(fileSha(secret));
      expect(hook.opens).toBe(0);
      expect(await found('motsecret')).toBe(0);
      expect(await found('motsain')).toBe(1);
      expect(leftovers()).toEqual([]);
    });
  });

  /* ------------------------------------------------------------------ C. Lien physique */

  describe('C. lien physique', () => {
    it.skipIf(hardLinkRefusal !== null)(`second nom d’un fichier hors de l’espace : importFile et importVersion refusés avant toute écriture (0 octet)${IGNORE_PHYSIQUE}`, async () => {
      const depot = depotDocuments();
      const secret = make(join(outside, 'secret.docx'), 'motsecret');
      const existing = await add(make(join(outside, 'sain.docx'), 'motsain'), 'Déjà là');
      const file = join(depot, 'piece.docx');
      linkSync(secret, file);
      const avant = await snapshot();
      for (const run of [() => add(file), () => addVersion(existing.item.id, file)]) {
        arm(file);
        const e = await rejected(run());
        expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME });
        nothingWritten();
        await nothingImported(avant, { path: secret, word: 'motsecret' });
      }
    });

    // Le chemin choisi est un second nom d'un fichier hors de l'espace ; ce nom est retiré juste après l'ouverture : le descripteur
    // n'a plus qu'un nom, mais le chemin ne désigne plus le nœud ouvert. Seul le contrôle d'avant l'usage le voit avant toute écriture.
    it.skipIf(hardLinkRefusal !== null)(`second nom d’un fichier hors de l’espace, nom de l’espace retiré à l’ouverture : refus, 0 octet écrit, aucun temporaire ouvert${IGNORE_PHYSIQUE}`, async () => {
      const depot = depotDocuments();
      const secret = make(join(outside, 'secret.docx'), 'motsecret');
      const file = join(depot, 'piece.docx');
      linkSync(secret, file);
      const avant = await snapshot();
      arm(file);
      hook.afterOpen = () => unlinkSync(file);
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'UNSUPPORTED', message: CHANGED });
      expect(hook.opens).toBe(1);
      nothingWritten();
      await nothingImported(avant, { path: secret, word: 'motsecret' });
    });

    it.skipIf(hardLinkRefusal !== null)(`second nom posé à l’ouverture (juste après openSync) : refus (CONFLICT), 0 octet écrit${IGNORE_PHYSIQUE}`, async () => {
      const depot = depotDocuments();
      const file = make(join(depot, 'piece.docx'), 'motsain');
      const avant = await snapshot();
      arm(file);
      hook.afterOpen = () => linkSync(file, join(outside, 'autre-nom.docx'));
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME });
      nothingWritten();
      await nothingImported(avant);
    });

    it.skipIf(hardLinkRefusal !== null)(`second nom posé pendant la copie : refus (CONFLICT), temporaire retiré${IGNORE_PHYSIQUE}`, async () => {
      const depot = depotDocuments();
      const file = make(join(depot, 'piece.docx'), 'motsain');
      const avant = await snapshot();
      arm(file);
      io.beforeRead = () => linkSync(file, join(outside, 'autre-nom.docx'));
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME });
      expect(written).toBeGreaterThan(0);
      await nothingImported(avant);
    });
  });

  /* ------------------------------------------------------------------ D. Échange de nom pendant la copie */

  describe('D. échange de nom', () => {
    const swapIn = (file: string, secret: string): void => {
      unlinkSync(file);
      linkSync(secret, file);
    };
    for (const [quoi, avantCopie, apresCopie, refus] of [
      ['second nom posé au chemin pendant la copie', swapIn, null, { code: 'CONFLICT', message: OTHER_NAME }],
      ['second nom posé avant la copie, nom retiré juste après', swapIn, (file: string) => unlinkSync(file), { code: 'UNSUPPORTED', message: CHANGED }],
      ['second nom posé avant la copie, nom remplacé par un autre fichier juste après', swapIn, (file: string) => renameSync(make(join(outside, 'autre.docx'), 'motautre'), file), { code: 'UNSUPPORTED', message: CHANGED }],
      [
        'nœud d’origine écarté, second nom posé, puis nœud d’origine remis avant la fin',
        (file: string, secret: string) => {
          renameSync(file, `${file}.ecarte`);
          linkSync(secret, file);
        },
        (file: string) => {
          unlinkSync(file);
          renameSync(`${file}.ecarte`, file);
        },
        null,
      ],
    ] as const) {
      it.skipIf(hardLinkRefusal !== null)(`${quoi} : ${refus ? 'refus' : 'le fichier contrôlé est importé'}, chemin ouvert une seule fois, aucune version ne porte les octets visés${IGNORE_PHYSIQUE}`, async () => {
        const depot = depotDocuments();
        const secret = make(join(outside, 'secret.docx'), 'motsecret');
        const file = make(join(depot, 'piece.docx'), 'motsain');
        const origine = fileSha(file);
        const avant = await snapshot();
        arm(file);
        io.beforeRead = () => avantCopie(file, secret);
        if (apresCopie) {
          io.afterRead = (n) => {
            if (n !== 0) return;
            io.afterRead = null;
            apresCopie(file);
          };
        }
        const e = await rejected(add(file));
        expect(hook.opens).toBe(1);
        if (refus) {
          expect(e).toMatchObject(refus);
          await nothingImported(avant, { path: secret, word: 'motsecret' });
        } else {
          expect(e).toBeNull();
          expect(versionShas()).toEqual([...avant.shas, origine]);
          expect(await found('motsecret')).toBe(0);
          expect(leftovers()).toEqual([]);
        }
      });
    }
  });

  it('D2. date du fichier changée au dernier bloc, taille inchangée : refus « a changé » (UNSUPPORTED), temporaire retiré', async () => {
    const depot = depotDocuments();
    const file = make(join(depot, 'piece.docx'), 'motsain');
    const avant = await snapshot();
    arm(file);
    io.afterRead = (n) => {
      if (n !== 0) return;
      io.afterRead = null;
      utimesSync(file, new Date('2001-02-03T04:05:06Z'), new Date('2001-02-03T04:05:06Z'));
    };
    const e = await rejected(add(file));
    expect(e).toMatchObject({ code: 'UNSUPPORTED', message: CHANGED });
    expect(written).toBeGreaterThan(0);
    await nothingImported(avant);
  });

  /* ------------------------------------------------------------------ G. Hors de la racine, inchangé */

  describe('G. hors de la racine : un lien n’est plus suivi (SEC-N11, D-425, remplace le point 17 (d))', () => {
    it.skipIf(linkRefusal !== null)(`un lien hors des racines vers un .docx est refusé (VALIDATION, message clair), rien n’est lu ni importé${IGNORE}`, async () => {
      const vrai = make(join(outside, 'vrai.docx'), 'motsuivi');
      const link = join(env.root, 'lien.docx');
      symlinkSync(vrai, link);
      const avant = await snapshot();
      const e = await rejected(add(link));
      expect(e).toMatchObject({ code: 'VALIDATION', message: LINK_REFUSAL(link) });
      await nothingImported(avant, { path: vrai, word: 'motsuivi' });
    });

    it.skipIf(linkRefusal !== null)(`un .one lié hors des racines est refusé avant le lecteur (VALIDATION, message du lien)${IGNORE}`, async () => {
      const reader = fakeReader();
      const vrai = join(outside, 'vrai.one');
      writeFileSync(vrai, 'carnet hors racine');
      const link = join(env.root, 'lien.one');
      symlinkSync(vrai, link);
      const avant = await snapshot();
      const e = await rejected(add(link));
      expect(e).toMatchObject({ code: 'VALIDATION', message: LINK_REFUSAL(link) });
      expect(reader).not.toHaveBeenCalled();
      await nothingImported(avant);
    });
  });

  /* ------------------------------------------------------------------ G2. Sous la racine par le chemin réel */

  describe('G2. sous la racine par le chemin réel', () => {
    /** « Dossier des documents » réglé par un lien ; rend le dossier de dépôt atteint par le chemin réel. */
    async function folderByLink(): Promise<{ reel: string; depot: string }> {
      const reel = mk(join(env.root, 'partage-reel'));
      const viaLien = join(env.root, 'partage-lien');
      symlinkSync(reel, viaLien, 'dir');
      await app.call('documents.setFolder', { folderPath: viaLien });
      return { reel, depot: mk(join(reel, 'depot')) };
    }

    it.skipIf(linkRefusal !== null)(`dossier réglé par un lien, fichier choisi par le chemin réel, dossier lié dessous : refus (CONFLICT), rien n’entre${IGNORE}`, async () => {
      const { reel, depot } = await folderByLink();
      const dossier = mk(join(depot, 'sous'));
      const file = make(join(dossier, 'piece.docx'), 'motsecret');
      linkDir(dossier, join(outside, 'sous-vise'));
      const avant = await snapshot();
      arm(file);
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('sous') });
      expect(hook.opens).toBe(0);
      nothingWritten();
      await nothingImported(avant, { path: join(outside, 'sous-vise', 'piece.docx'), word: 'motsecret' }, [reel]);
    });

    it.skipIf(linkRefusal !== null)(`dossier réglé par un lien, fichier choisi par le chemin réel, le fichier lui-même est un lien : refus (CONFLICT), rien n’entre${IGNORE}`, async () => {
      const { reel, depot } = await folderByLink();
      const secret = make(join(outside, 'secret.docx'), 'motsecret');
      const file = join(depot, 'piece.docx');
      symlinkSync(secret, file);
      const avant = await snapshot();
      arm(file);
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('piece.docx') });
      nothingWritten();
      await nothingImported(avant, { path: secret, word: 'motsecret' }, [reel]);
    });

    // S7 (revue adverse A, M2) : le lien final vise un autre fichier **sous la racine**. Résoudre le dernier élément en gardant l'ancre
    // (chemin réel du fichier, lui-même sous la racine) suivrait le lien : le fichier lui-même n'est jamais résolu, la marche le refuse.
    it.skipIf(linkRefusal !== null)(`(S7) dossier réglé par un lien, fichier choisi par le chemin réel, lien final vers un autre fichier sous la racine : refus (CONFLICT), rien n’entre, aucun des deux chemins ouvert${IGNORE}`, async () => {
      const { reel, depot } = await folderByLink();
      const autre = make(join(depot, 'autre.docx'), 'motautre');
      const file = join(depot, 'piece.docx');
      symlinkSync(autre, file);
      const viaLien = join(env.root, 'partage-lien', 'depot');
      const avant = await snapshot();
      arm(file, autre, join(viaLien, 'piece.docx'), join(viaLien, 'autre.docx'));
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('piece.docx') });
      expect(hook.opens).toBe(0);
      nothingWritten();
      await nothingImported(avant, { path: autre, word: 'motautre' }, [reel]);
    });

    it.skipIf(linkRefusal !== null)(`dossier réglé par un lien, fichier sain choisi par le chemin réel : importé${IGNORE}`, async () => {
      const { reel, depot } = await folderByLink();
      const file = make(join(depot, 'piece.docx'), 'motsain');
      const d = await add(file);
      expect(d.versions[0]!.sha256).toBe(fileSha(file));
      expect(await found('motsain')).toBe(1);
      expect(leftovers([reel])).toEqual([]);
    });

    // Les modèles sont renforcés de la même façon (`storeTemplateFile` marche et lit le chemin contrôlé de `chosenRootPlace`).
    it.skipIf(linkRefusal !== null)(`modèle : dossier réglé par un lien, fichier choisi par le chemin réel, le fichier lui-même est un lien : refus (CONFLICT), aucun modèle créé${IGNORE}`, async () => {
      const { depot } = await folderByLink();
      const secret = make(join(outside, 'secret.docx'), 'motsecret');
      const file = join(depot, 'modele.docx');
      symlinkSync(secret, file);
      const e = await rejected(app.call('documents.importTemplate', { sourcePath: file, name: 'Modèle', metadata: 'keep' }));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('modele.docx') });
      expect(await app.call('documents.listTemplates', {})).toEqual([]);
    });

    it.skipIf(linkRefusal !== null)(`lien hors de la racine qui mène sous elle, fichier sain : importé${IGNORE}`, async () => {
      const depot = depotDocuments();
      const file = make(join(depot, 'piece.docx'), 'motsain');
      const entree = join(outside, 'entree');
      symlinkSync(depot, entree, 'dir');
      const d = await add(join(entree, 'piece.docx'));
      expect(d.versions[0]!.sha256).toBe(fileSha(file));
      expect(await found('motsain')).toBe(1);
      expect(leftovers()).toEqual([]);
    });

    it.skipIf(linkRefusal !== null || hardLinkRefusal !== null)(`lien hors de la racine qui mène sous elle, fichier à un second nom hors de l’espace : refus (CONFLICT), rien n’entre${IGNORE}${IGNORE_PHYSIQUE}`, async () => {
      const depot = depotDocuments();
      const secret = make(join(outside, 'secret.docx'), 'motsecret');
      linkSync(secret, join(depot, 'piece.docx'));
      const entree = join(outside, 'entree');
      symlinkSync(depot, entree, 'dir');
      const avant = await snapshot();
      arm(join(entree, 'piece.docx'), join(depot, 'piece.docx'));
      const e = await rejected(add(join(entree, 'piece.docx')));
      expect(e).toMatchObject({ code: 'CONFLICT', message: OTHER_NAME });
      nothingWritten();
      await nothingImported(avant, { path: secret, word: 'motsecret' });
    });
  });

  /* ------------------------------------------------------------------ H. Décision (d) du point 17 */

  it('H. dossier sous la racine dont le chemin réel ne se relève pas : le fichier dessous est importé (la source choisie reste hors de la règle du disque sans lettre)', async () => {
    const depot = depotDocuments();
    const dossier = mk(join(depot, 'volume-sans-lettre'));
    const file = make(join(dossier, 'piece.docx'), 'motsain');
    COPY_PLACE.realpath = (path) => {
      if (path.includes('volume-sans-lettre')) throw Object.assign(new Error('EINVAL: chemin réel illisible (essai)'), { code: 'EINVAL' });
      return REAL_PLACE.realpath(path);
    };
    const d = await add(file);
    expect(d.versions[0]!.sha256).toBe(fileSha(file));
    expect(await found('motsain')).toBe(1);
  });

  /* ------------------------------------------------------------------ I. Chaînes d'avant le service */

  describe('I. chaînes d’avant le service (anciens formats, publications, OneNote)', () => {
    const PUB = join(__dirname, '../fixtures/formats/tiers/apache-poi/demonstration.pub');

    for (const [quoi, place] of [
      ['.doc lié sous la racine', (depot: string, secret: string): { file: string; name: string } => {
        symlinkSync(secret, join(depot, 'piece.doc'));
        return { file: join(depot, 'piece.doc'), name: 'piece.doc' };
      }],
      ['.doc sous un dossier lié', (depot: string, secret: string): { file: string; name: string } => {
        symlinkSync(join(secret, '..'), join(depot, 'sous'), 'dir');
        return { file: join(depot, 'sous', basename(secret)), name: 'sous' };
      }],
    ] as const) {
      it.skipIf(linkRefusal !== null)(`${quoi} : importFile et importVersion refusés (CONFLICT) avant le convertisseur, jamais lancé${IGNORE}`, async () => {
        const depot = depotDocuments();
        const existing = await add(make(join(outside, 'sain.doc'), 'motsain'), 'Déjà là');
        const secret = make(join(mk(join(outside, 'vise')), 'piece.doc'), 'motsecret');
        const { file, name } = place(depot, secret);
        const avant = await snapshot();
        const spawned = vi.spyOn(converterProcess, 'spawn');
        for (const run of [() => add(file), () => addVersion(existing.item.id, file)]) {
          arm(file);
          const e = await rejected(run());
          expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH(name) });
          expect(spawned).not.toHaveBeenCalled();
          expect(hook.opens).toBe(0);
          nothingWritten();
          await nothingImported(avant, { path: secret, word: 'motsecret' });
        }
      });
    }

    it.skipIf(linkRefusal !== null)(`.pub lié sous la racine : refus (CONFLICT) avant toute lecture de la publication, convertisseur jamais lancé${IGNORE}`, async () => {
      const depot = depotDocuments();
      const secret = join(outside, 'secret.pub');
      copyFileSync(PUB, secret);
      const file = join(depot, 'piece.pub');
      symlinkSync(secret, file);
      const avant = await snapshot();
      const spawned = vi.spyOn(converterProcess, 'spawn');
      arm(file);
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('piece.pub') });
      expect(spawned).not.toHaveBeenCalled();
      nothingWritten();
      await nothingImported(avant, { path: secret });
    });

    for (const [quoi, place, refus, skip] of [
      ['sous un dossier lié', (depot: string, secret: string): string => {
        symlinkSync(join(secret, '..'), join(depot, 'sous'), 'dir');
        return join(depot, 'sous', basename(secret));
      }, { code: 'CONFLICT', message: LINK_IN_PATH('sous') }, linkRefusal],
      ['avec un second nom hors de l’espace', (depot: string, secret: string): string => {
        linkSync(secret, join(depot, 'carnet.one'));
        return join(depot, 'carnet.one');
      }, { code: 'CONFLICT', message: OTHER_NAME }, hardLinkRefusal],
      ['remplacé par un lien de fichier', (depot: string, secret: string): string => {
        symlinkSync(secret, join(depot, 'carnet.one'));
        return join(depot, 'carnet.one');
      }, { code: 'CONFLICT', message: LINK_IN_PATH('carnet.one') }, linkRefusal],
    ] as const) {
      it.skipIf(skip !== null)(`.one de 16 Mio au plus ${quoi} : importFile et importVersion refusés (CONFLICT), lecteur jamais lancé${skip ? ` — ignoré : ce poste refuse de créer ce lien (${skip})` : ''}`, async () => {
        const reader = fakeReader();
        const depot = depotDocuments();
        const sain = join(outside, 'sain.one');
        writeFileSync(sain, 'carnet sain');
        const existing = await add(sain, 'Déjà là');
        reader.mockClear();
        const secret = join(mk(join(outside, 'vise')), 'carnet.one');
        writeFileSync(secret, 'carnet motsecret');
        const file = place(depot, secret);
        const avant = await snapshot();
        for (const run of [() => add(file), () => addVersion(existing.item.id, file)]) {
          arm(file);
          const e = await rejected(run());
          expect(e).toMatchObject(refus);
          expect(reader).not.toHaveBeenCalled();
          nothingWritten();
          await nothingImported(avant, { path: secret, word: 'motsecret' });
        }
      });
    }

    for (const [quoi, place, refus, skip] of [
      ['sous un dossier lié', (depot: string, secret: string): string => {
        symlinkSync(join(secret, '..'), join(depot, 'sous'), 'dir');
        return join(depot, 'sous', basename(secret));
      }, { code: 'CONFLICT', message: LINK_IN_PATH('sous') }, linkRefusal],
      ['avec un second nom hors de l’espace', (depot: string, secret: string): string => {
        linkSync(secret, join(depot, 'carnet.one'));
        return join(depot, 'carnet.one');
      }, { code: 'CONFLICT', message: OTHER_NAME }, hardLinkRefusal],
    ] as const) {
      it.skipIf(skip !== null)(`.one de plus de 16 Mio ${quoi} : refus (CONFLICT), rien de rangé, lecteur jamais lancé${skip ? ` — ignoré : ce poste refuse de créer ce lien (${skip})` : ''}`, async () => {
        const reader = fakeReader();
        const depot = depotDocuments();
        const secret = makeLarge(join(mk(join(outside, 'vise')), 'carnet.one'), 17 * MIO, 'motsecret');
        const file = place(depot, secret);
        const avant = await snapshot();
        arm(file);
        const e = await rejected(add(file));
        expect(e).toMatchObject(refus);
        expect(reader).not.toHaveBeenCalled();
        nothingWritten();
        await nothingImported(avant, { path: secret });
      }, 60_000);
    }
  });

  /* ------------------------------------------------------------------ J. Lecture unique et texte de recherche */

  it('J. source sous la racine remplacée par un autre fichier au premier appel de l’extraction de texte : le texte rangé est celui des octets copiés', async () => {
    const depot = depotDocuments();
    const file = make(join(depot, 'piece.docx'), 'motcopie');
    const origine = fileSha(file);
    const remplacant = make(join(outside, 'remplacant.docx'), 'motremplacant');
    arm(file);
    hook.beforeText = () => renameSync(remplacant, file);
    const d = await add(file);
    expect(hook.texts.length).toBeGreaterThan(0);
    expect(hook.texts).not.toContain(file);
    expect(d.versions[0]!.sha256).toBe(origine);
    expect(await found('motremplacant')).toBe(0);
    expect(await found('motcopie')).toBe(1);
    expect(leftovers()).toEqual([]);
  });

  /* ------------------------------------------------------------------ K. Non-régression */

  describe('K. fichiers sains sous la racine', () => {
    for (const [name, cherchable] of [['piece.docx', true], ['piece.odt', true], ['piece.pdf', false], ['piece.txt', false]] as const) {
      it(`${name} : importFile et importVersion, empreinte égale${cherchable ? ', texte trouvé' : ''}, chemin ouvert une fois, lecture bornée du descripteur jamais employée`, async () => {
        const depot = depotDocuments();
        const file = make(join(depot, name), 'motsain');
        arm(file);
        const d = await add(file);
        expect(d.versions[0]!.sha256).toBe(fileSha(file));
        expect(d.versions[0]!.size).toBe(statSync(file).size);
        expect(readFileSync(d.versions[0]!.absolutePath).equals(readFileSync(file))).toBe(true);
        expect(hook.opens).toBe(1);
        expect(hook.fdReads).toBe(0);
        if (cherchable) expect(await found('motsain')).toBe(1);
        const suite = make(join(depot, `suite-${name}`), 'motsuite');
        arm(suite);
        const d2 = await addVersion(d.item.id, suite);
        expect(d2.versions.map((v) => v.sha256)).toContain(fileSha(suite));
        expect(hook.opens).toBe(1);
        expect(hook.fdReads).toBe(0);
        if (cherchable) expect(await found('motsuite')).toBe(1);
        expect(leftovers()).toEqual([]);
      });
    }

    it('fichier de plusieurs Mio : importé en flux, empreinte égale, chemin ouvert une fois', async () => {
      const depot = depotDocuments();
      const file = makeLarge(join(depot, 'volumineux.txt'), 5 * MIO + 123, 'motgros');
      arm(file);
      const d = await add(file);
      expect(d.versions[0]!.size).toBe(5 * MIO + 123);
      expect(d.versions[0]!.sha256).toBe(fileSha(file));
      expect(hook.opens).toBe(1);
      expect(hook.fdReads).toBe(0);
      expect(leftovers()).toEqual([]);
    });

    it('droits de la version publiée et de la copie de travail : les mêmes que pour un fichier choisi hors de la racine', async () => {
      const depot = depotDocuments();
      const dedans = await add(make(join(depot, 'piece.docx'), 'motdedans'), 'Dedans');
      const dehors = await add(make(join(outside, 'piece.docx'), 'motdehors'), 'Dehors');
      const mode = (path: string): number => statSync(path).mode & 0o777;
      expect(mode(dedans.versions[0]!.absolutePath)).toBe(mode(dehors.versions[0]!.absolutePath));
      expect(mode(dedans.workingPath!)).toBe(mode(dehors.workingPath!));
      if (process.platform !== 'win32') expect(mode(dedans.versions[0]!.absolutePath)).toBe(0o444);
    });

    it.skipIf(process.platform === 'win32')(`temporaire de la copie contrôlée créé en 0o600 (relevé au premier bloc écrit)${IGNORE_WINDOWS}`, async () => {
      const depot = depotDocuments();
      const file = make(join(depot, 'piece.docx'), 'motsain');
      let mode = -1;
      arm(file);
      io.onWrite = (fd) => {
        mode = fstatSync(fd).mode & 0o777;
      };
      await add(file);
      expect(mode).toBe(0o600);
    });

    it('.doc sain sous la racine (convertisseur présent) : même nom et même note que pour le même fichier choisi hors de la racine', async () => {
      const depot = depotDocuments();
      // Le même fichier, copié (deux paquets écrits à deux instants n'auraient pas les mêmes octets : dates des entrées).
      const source = make(join(depot, 'note.doc'), 'motancien');
      copyFileSync(source, join(outside, 'note.doc'));
      const dedans = await add(source, 'Dedans');
      const dehors = await add(join(outside, 'note.doc'), 'Dehors');
      expect(dedans.versions[0]!.fileName.endsWith('.docx')).toBe(true);
      expect(dehors.versions[0]!.fileName.endsWith('.docx')).toBe(true);
      expect(dedans.versions[0]!.note).toBe(dehors.versions[0]!.note);
      expect(dedans.versions[0]!.note).toMatch(/note\.doc/);
      expect(dedans.versions[0]!.sha256).toBe(dehors.versions[0]!.sha256);
      expect(await found('motancien')).toBe(2);
      expect(leftovers()).toEqual([]);
    });

    it('.one sain de 16 Mio au plus sous la racine : même texte que pour le même fichier choisi hors de la racine, lecteur lancé une fois', async () => {
      const reader = fakeReader();
      const depot = depotDocuments();
      const file = join(depot, 'carnet.one');
      writeFileSync(file, 'carnet motcarnet');
      copyFileSync(file, join(outside, 'carnet.one'));
      arm(file);
      const dedans = await add(file, 'Dedans');
      expect(reader).toHaveBeenCalledTimes(1);
      expect(hook.opens).toBe(1);
      const dehors = await add(join(outside, 'carnet.one'), 'Dehors');
      const text = (id: string) => app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE id = ?', id)!.content_text;
      expect(text(dedans.versions[0]!.id)).toBe(text(dehors.versions[0]!.id));
      expect(dedans.versions[0]!.sha256).toBe(fileSha(file));
      expect(dedans.versions[0]!.note).toBe(dehors.versions[0]!.note);
      expect(await found('motcarnet')).toBe(2);
      const suite = join(depot, 'suite.one');
      writeFileSync(suite, 'carnet motsuite');
      const v2 = await addVersion(dedans.item.id, suite);
      expect(v2.versions.map((v) => v.sha256)).toContain(fileSha(suite));
      expect(leftovers()).toEqual([]);
    });

    it.skipIf(linkRefusal !== null)(`« Dossier des documents » réglé par un lien : fichier ordinaire dessous importé, jamais un faux refus${IGNORE}`, async () => {
      const reel = mk(join(env.root, 'Partage Été'));
      const viaLien = join(env.root, 'partage-lien');
      symlinkSync(reel, viaLien, 'dir');
      await app.call('documents.setFolder', { folderPath: viaLien });
      const file = make(join(mk(join(viaLien, 'depot')), 'piece.docx'), 'motsain');
      const d = await add(file);
      expect(d.versions[0]!.sha256).toBe(fileSha(file));
      expect(await found('motsain')).toBe(1);
    });

    it('version gardée au dossier de récupération (sous le dossier de l’espace, un seul nom) : importée comme nouvelle version', async () => {
      const d = await add(make(join(outside, 'piece.docx'), 'motsain'), 'Pièce');
      const kept = make(join(mk(join(workspace, 'files', 'recovery', d.item.id)), 'piece.docx'), 'motgarde');
      const d2 = await addVersion(d.item.id, kept);
      expect(d2.versions.map((v) => v.sha256)).toContain(fileSha(kept));
      expect(await found('motgarde')).toBe(1);
    });

    it.skipIf(linkRefusal !== null)(`import de plusieurs fichiers : un fichier lié est refusé, les suivants sont importés${IGNORE}`, async () => {
      const depot = depotDocuments();
      const secret = make(join(outside, 'secret.docx'), 'motsecret');
      symlinkSync(secret, join(depot, 'b.docx'));
      const files = [make(join(depot, 'a.docx'), 'mota'), join(depot, 'b.docx'), make(join(depot, 'c.docx'), 'motc'), make(join(depot, 'd.txt'), 'motd')];
      const outcomes: string[] = [];
      for (const file of files) outcomes.push(await add(file, basename(file).slice(0, 1)).then(() => 'importé', (e: PosError) => e.code));
      expect(outcomes).toEqual(['importé', 'CONFLICT', 'importé', 'importé']);
      expect((await app.call('documents.list', { projectId })).length).toBe(3);
      expect(versionShas()).not.toContain(fileSha(secret));
      expect(await found('motsecret')).toBe(0);
      expect(leftovers()).toEqual([]);
    });
  });

  /* ------------------------------------------------------------------ K2. Fichier illisible sous la racine */

  describe('K2. fichier illisible sous la racine', () => {
    for (const code of ['EACCES', 'EBUSY']) {
      for (const name of ['piece.docx', 'piece.txt']) {
        it(`${name}, ouverture qui lève ${code} : NOT_FOUND « Fichier introuvable ou illisible. », jamais une erreur interne`, async () => {
          const depot = depotDocuments();
          const file = make(join(depot, name), 'motsain');
          const avant = await snapshot();
          arm(file);
          hook.openError = code;
          const e = await rejected(add(file));
          expect(e).toMatchObject({ code: 'NOT_FOUND', message: NOT_READ });
          nothingWritten();
          await nothingImported(avant);
        });
      }

      it(`.doc, ouverture qui lève ${code} : NOT_FOUND « Fichier introuvable ou illisible. », convertisseur jamais lancé, jamais un second essai par le chemin choisi`, async () => {
        const depot = depotDocuments();
        const file = make(join(depot, 'note.doc'), 'motsain');
        const avant = await snapshot();
        const spawned = vi.spyOn(converterProcess, 'spawn');
        arm(file);
        hook.openError = code;
        const e = await rejected(add(file));
        expect(e).toMatchObject({ code: 'NOT_FOUND', message: NOT_READ });
        expect(spawned).not.toHaveBeenCalled();
        expect(hook.opens).toBe(1);
        nothingWritten();
        await nothingImported(avant, { path: file, word: 'motsain' });
      });

      it(`.one de 16 Mio au plus, ouverture qui lève ${code} : NOT_FOUND « Fichier introuvable ou illisible. », lecteur jamais lancé`, async () => {
        const reader = fakeReader();
        const depot = depotDocuments();
        const file = join(depot, 'carnet.one');
        writeFileSync(file, 'carnet motsain');
        const avant = await snapshot();
        arm(file);
        hook.openError = code;
        const e = await rejected(add(file));
        expect(e).toMatchObject({ code: 'NOT_FOUND', message: NOT_READ });
        expect(reader).not.toHaveBeenCalled();
        nothingWritten();
        await nothingImported(avant, { path: file, word: 'motsain' });
      });

      it(`modèle sous la racine, ouverture qui lève ${code} : code STORAGE et cause dite (FSE-03, audit du 21/12/2026), rien d’importé`, async () => {
        const depot = depotDocuments();
        const file = make(join(depot, 'modele.docx'), 'motmodele');
        arm(file);
        hook.openError = code;
        const e = await rejected(app.call('documents.importTemplate', { sourcePath: file, name: 'Modèle', metadata: 'keep' }));
        expect(e).toMatchObject({ code: 'STORAGE', details: { systemCode: code } });
        expect(e!.message).toContain(code === 'EBUSY' ? 'autre programme' : 'refusé l’accès');
        expect(e!.message).not.toContain('modele.docx');
        expect(await app.call('documents.listTemplates', {})).toEqual([]);
      });
    }

    it('fichier absent sous la racine : NOT_FOUND ; dossier : VALIDATION « Le chemin indiqué n’est pas un fichier. »', async () => {
      const depot = depotDocuments();
      const avant = await snapshot();
      expect(await rejected(add(join(depot, 'absent.docx')))).toMatchObject({ code: 'NOT_FOUND', message: NOT_READ });
      expect(await rejected(add(mk(join(depot, 'dossier.docx'))))).toMatchObject({ code: 'VALIDATION', message: NOT_A_FILE });
      await nothingImported(avant);
    });

    it('.doc et .one absents sous la racine : NOT_FOUND « Fichier introuvable ou illisible. », convertisseur et lecteur jamais lancés', async () => {
      const reader = fakeReader();
      const depot = depotDocuments();
      const avant = await snapshot();
      const spawned = vi.spyOn(converterProcess, 'spawn');
      expect(await rejected(add(join(depot, 'absent.doc')))).toMatchObject({ code: 'NOT_FOUND', message: NOT_READ });
      expect(await rejected(add(join(depot, 'absent.one')))).toMatchObject({ code: 'NOT_FOUND', message: NOT_READ });
      expect(spawned).not.toHaveBeenCalled();
      expect(reader).not.toHaveBeenCalled();
      await nothingImported(avant);
    });
  });
});

/* -------------------------------------------------------------------- E. Windows simulé */

describe('E. Windows simulé (NO_FOLLOW_OPEN.flag = 0 et COPY_PLACE.platform = « win32 »)', () => {
  beforeEach(async () => {
    await setUp(0);
    COPY_PLACE.platform = 'win32';
  });
  afterEach(tearDown);

  it.skipIf(linkRefusal !== null)(`lien de fichier sous la racine : importFile et importVersion refusés (CONFLICT), chemin jamais ouvert${IGNORE}`, async () => {
    const depot = depotDocuments();
    const secret = make(join(outside, 'secret.docx'), 'motsecret');
    const existing = await add(make(join(outside, 'sain.docx'), 'motsain'), 'Déjà là');
    const link = join(depot, 'piece.docx');
    symlinkSync(secret, link);
    const avant = await snapshot();
    for (const run of [() => add(link), () => addVersion(existing.item.id, link)]) {
      arm(link);
      const e = await rejected(run());
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('piece.docx') });
      expect(hook.opens).toBe(0);
      nothingWritten();
      await nothingImported(avant, { path: secret, word: 'motsecret' });
    }
  });

  it.skipIf(linkRefusal !== null)(`dossier lié sous la racine : refus (CONFLICT), chemin jamais ouvert${IGNORE}`, async () => {
    const depot = depotDocuments();
    const dossier = mk(join(depot, 'sous'));
    const file = make(join(dossier, 'piece.docx'), 'motsecret');
    linkDir(dossier, join(outside, 'sous-vise'));
    const avant = await snapshot();
    arm(file);
    const e = await rejected(add(file));
    expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('sous') });
    expect(hook.opens).toBe(0);
    nothingWritten();
    await nothingImported(avant, { path: join(outside, 'sous-vise', 'piece.docx'), word: 'motsecret' });
  });

  it('jonction simulée (dossier que Node ne voit pas comme un lien, chemin réel ailleurs) : refus (CONFLICT), chemin jamais ouvert', async () => {
    const depot = depotDocuments();
    const dossier = mk(join(depot, 'jonction'));
    const file = make(join(dossier, 'piece.docx'), 'motsecret');
    COPY_PLACE.realpath = (path) => (path.endsWith(`${sep}jonction`) ? join(REAL_PLACE.realpath(outside), 'cible') : REAL_PLACE.realpath(path));
    const avant = await snapshot();
    arm(file);
    const e = await rejected(add(file));
    expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('jonction') });
    expect(hook.opens).toBe(0);
    nothingWritten();
    await nothingImported(avant, { path: file, word: 'motsecret' });
  });

  it('cas sain, relevé de Windows (chemin réel d’une autre casse) : importé, jamais un faux refus', async () => {
    const depot = depotDocuments();
    const file = make(join(mk(join(depot, 'Dossier Mixte')), 'piece.docx'), 'motsain');
    COPY_PLACE.realpath = (path) => REAL_PLACE.realpath(path).toUpperCase();
    const d = await add(file);
    expect(d.versions[0]!.sha256).toBe(fileSha(file));
    expect(await found('motsain')).toBe(1);
  });

  it('cas sain, relevé de macOS (chemin réel en forme décomposée, NFD) : importé, jamais un faux refus', async () => {
    COPY_PLACE.platform = 'darwin';
    const depot = depotDocuments();
    const file = make(join(mk(join(depot, 'Été à Exempleville'.normalize('NFC'))), 'piece.docx'), 'motsain');
    COPY_PLACE.realpath = (path) => REAL_PLACE.realpath(path).normalize('NFD');
    const d = await add(file);
    expect(d.versions[0]!.sha256).toBe(fileSha(file));
    expect(await found('motsain')).toBe(1);
  });

  // Le fichier est choisi par un chemin que le texte ne place pas sous la racine ; son dossier parent a pour chemin réel un dossier
  // de la racine, la racine y étant écrite dans une autre casse (relevé simulé : autre écriture du même dossier). La marche, l'ouverture
  // et les relevés portent sur la racine suivie du chemin relatif réel : le fichier qui s'y trouve est un lien, refusé.
  for (const [platform, sousLaRacine] of [['win32', true], ['linux', false]] as const) {
    it.skipIf(linkRefusal !== null)(`sous la racine par le chemin réel, racine relevée dans une autre casse, plate-forme « ${platform} » : ${sousLaRacine ? 'tenu pour sous la racine, lien refusé (CONFLICT)' : 'une autre casse est un autre dossier, importé comme avant'}${IGNORE}`, async () => {
      COPY_PLACE.platform = platform;
      const depot = depotDocuments();
      const dossier = mk(join(depot, 'sous'));
      const secret = make(join(outside, 'secret.docx'), 'motsecret');
      symlinkSync(secret, join(dossier, 'piece.docx'));
      const autre = mk(join(outside, 'autre-ecriture'));
      const chosen = make(join(autre, 'piece.docx'), 'motsain');
      const racine = REAL_PLACE.realpath(join(workspace, 'files', 'documents'));
      COPY_PLACE.realpath = (path) => (path === autre ? join(racine.toUpperCase(), 'depot', 'sous') : REAL_PLACE.realpath(path));
      const avant = await snapshot();
      arm(chosen, join(dossier, 'piece.docx'));
      const e = await rejected(add(chosen));
      if (sousLaRacine) {
        expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('piece.docx') });
        expect(hook.opens).toBe(0);
        nothingWritten();
        await nothingImported(avant, { path: secret, word: 'motsecret' });
      } else {
        expect(e).toBeNull();
        expect(versionShas()).toEqual([...avant.shas, fileSha(chosen)]);
        expect(await found('motsecret')).toBe(0);
      }
    });
  }
});

/* -------------------------------------------------------------------- Réglages de `withChosenSource` */

/**
 * Réglages écrits pour l'étape b de D234-CHANGEMENT-DOSSIER (arrêtés par ORCH, D-234) : `walk`, `refusal`, usage asynchrone et
 * `verify`, plus `openFailure` et `afterUse`. La méthode est privée : elle est appelée ici telle que l'étape b l'appellera, depuis
 * le service (signature figée au commit relu de la tranche).
 */
describe('réglages de la lecture contrôlée (withChosenSource)', () => {
  beforeEach(() => setUp(REAL_FLAG));
  afterEach(tearDown);

  type Why = ChosenSourceRefusal;
  class Refus extends Error {
    constructor(readonly why: Why, readonly path: string) {
      super(`refus ${why}`);
    }
  }
  const controlled = () => {
    const service = app.requireSession().service('documents', (s) => new DocumentService(s)) as unknown as {
      withChosenSource<R>(chosenPath: string, use: ChosenSourceUse<R>, opts?: ChosenSourceOptions<R>): R;
      chosenSourceLink(path: string): string | null;
    };
    return service;
  };
  const refusal = (why: Why, path: string): Refus => new Refus(why, path);
  const isOpen = (fd: number): boolean => {
    try {
      fstatSync(fd);
      return true;
    } catch {
      return false;
    }
  };

  it('usage synchrone : valeur rendue, relevé d’avant l’usage remis à l’usage, descripteur ouvert pendant l’usage puis fermé', () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    let seen = -1;
    const value = controlled().withChosenSource(file, (fd, held) => {
      seen = fd;
      expect(isOpen(fd)).toBe(true);
      expect(held.size).toBe(BigInt(statSync(file).size));
      return 'lu';
    });
    expect(value).toBe('lu');
    expect(isOpen(seen)).toBe(false);
  });

  it('usage asynchrone : les contrôles d’après et la fermeture s’enchaînent sur la promesse rendue', async () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    let seen = -1;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pending = controlled().withChosenSource(file, async (fd) => {
      seen = fd;
      await gate;
      return 'lu';
    });
    expect(pending).toBeInstanceOf(Promise);
    // L'usage n'a pas fini : le descripteur reste ouvert, rien n'est encore contrôlé après.
    expect(isOpen(seen)).toBe(true);
    release();
    expect(await pending).toBe('lu');
    expect(isOpen(seen)).toBe(false);
  });

  it.skipIf(hardLinkRefusal !== null)(`usage asynchrone, second nom posé pendant l’attente : refus « names » par l’erreur du réglage refusal, descripteur fermé${IGNORE_PHYSIQUE}`, async () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    let seen = -1;
    const pending = controlled().withChosenSource(
      file,
      async (fd) => {
        seen = fd;
        await Promise.resolve();
        linkSync(file, join(outside, 'autre-nom.txt'));
        return 'lu';
      },
      { refusal },
    );
    const e = await pending.then(() => null, (error: unknown) => error);
    expect(e).toBeInstanceOf(Refus);
    expect(e).toMatchObject({ why: 'names', path: file });
    expect(isOpen(seen)).toBe(false);
  });

  it('usage asynchrone qui échoue : l’erreur de l’usage est rendue telle quelle, descripteur fermé', async () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    let seen = -1;
    const failure = new Error('échec de l’usage (essai)');
    const e = await controlled()
      .withChosenSource(file, async (fd) => {
        seen = fd;
        await Promise.resolve();
        throw failure;
      })
      .then(() => null, (error: unknown) => error);
    expect(e).toBe(failure);
    expect(isOpen(seen)).toBe(false);
  });

  it.skipIf(hardLinkRefusal !== null)(`verify() remis à l’usage : fait les contrôles d’après une fois, jamais refaits ; un écart d’avant verify() est refusé par lui${IGNORE_PHYSIQUE}`, () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    const walks: string[] = [];
    const service = controlled();
    const walk = (path: string): string | null => {
      walks.push(path);
      return service.chosenSourceLink(path);
    };
    // Contrôles faits par verify() avant la « publication » : un second nom posé ensuite n'est plus relevé (rien n'est refait).
    const value = service.withChosenSource(
      file,
      (_fd, _held, verify) => {
        expect(walks).toHaveLength(1);
        verify();
        expect(walks).toHaveLength(3);
        verify();
        expect(walks).toHaveLength(3);
        linkSync(file, join(outside, 'apres-verify.txt'));
        return 'publié';
      },
      { walk, refusal },
    );
    expect(value).toBe('publié');
    expect(walks).toEqual([file, file, file]);
    unlinkSync(join(outside, 'apres-verify.txt'));
    // Second nom posé avant verify() : verify() lève le refus, l'usage ne publie pas.
    let published = false;
    const run = () =>
      service.withChosenSource(
        file,
        (_fd, _held, verify) => {
          linkSync(file, join(outside, 'avant-verify.txt'));
          verify();
          published = true;
          return 'publié';
        },
        { refusal },
      );
    expect(run).toThrow(Refus);
    expect(published).toBe(false);
  });

  // Décision d'ORCH (revue adverse B, m3) : dès que l'usage a appelé verify(), qu'elle ait réussi ou levé, les contrôles d'après sont
  // tenus pour faits. Un usage qui attrape le refus et rend une valeur (rien publié) n'essuie pas un second refus à la sortie.
  for (const [quoi, afterUse] of [['sans afterUse', undefined], ['afterUse vrai', () => true], ['afterUse faux', () => false]] as const) {
    it(`verify() qui lève dans l’usage, refus attrapé, valeur rendue (${quoi}) : aucun second relevé, la valeur est rendue telle quelle`, () => {
      const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
      const linked = join(depotDocuments(), 'element-lie');
      const walks: string[] = [];
      const refusals: Why[] = [];
      let caught: unknown = null;
      let again: unknown = 'non rappelée';
      const value = controlled().withChosenSource(
        file,
        (_fd, _held, verify) => {
          expect(walks).toHaveLength(1);
          try {
            verify();
          } catch (error) {
            caught = error;
          }
          // Un second appel ne refait rien non plus : ni relevé, ni refus.
          try {
            verify();
            again = 'sans effet';
          } catch (error) {
            again = error;
          }
          return 'rien publié';
        },
        {
          // La marche trouve un élément lié à partir de son deuxième appel (le premier des contrôles d'après), et le trouverait encore.
          walk: (path) => {
            walks.push(path);
            return walks.length >= 2 ? linked : null;
          },
          refusal: (why, path) => {
            refusals.push(why);
            return new Refus(why, path);
          },
          ...(afterUse ? { afterUse } : {}),
        },
      );
      expect(value).toBe('rien publié');
      expect(caught).toMatchObject({ why: 'link', path: linked });
      expect(again).toBe('sans effet');
      // Une marche avant l'usage, une dans verify() : aucune de plus à la sortie ; un seul refus fabriqué.
      expect(walks).toEqual([file, file]);
      expect(refusals).toEqual(['link']);
    });
  }

  it('walk : marche du réglage appelée avant l’usage puis deux fois après ; un élément lié rendu : refus « link » sur cet élément, usage jamais appelé', () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    const walks: string[] = [];
    let used = 0;
    expect(
      controlled().withChosenSource(
        file,
        () => {
          used += 1;
          return walks.length;
        },
        {
          walk: (path) => {
            walks.push(path);
            return null;
          },
        },
      ),
    ).toBe(1);
    expect(walks).toEqual([file, file, file]);
    const linked = join(depotDocuments(), 'element-lie');
    let e: unknown = null;
    try {
      controlled().withChosenSource(file, () => (used += 1), { walk: () => linked, refusal });
    } catch (error) {
      e = error;
    }
    expect(e).toBeInstanceOf(Refus);
    expect(e).toMatchObject({ why: 'link', path: linked });
    expect(used).toBe(1);
  });

  it('refusal : « changed » quand la date du fichier change pendant l’usage ; sans le réglage, les textes des modèles', () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    const touch = () => {
      utimesSync(file, new Date('2001-02-03T04:05:06Z'), new Date('2001-02-03T04:05:06Z'));
      return 'lu';
    };
    let e: unknown = null;
    try {
      controlled().withChosenSource(file, touch, { refusal });
    } catch (error) {
      e = error;
    }
    expect(e).toMatchObject({ why: 'changed', path: file });
    utimesSync(file, new Date('2002-02-03T04:05:06Z'), new Date('2002-02-03T04:05:06Z'));
    expect(() => controlled().withChosenSource(file, touch)).toThrow(CHANGED);
  });

  it.skipIf(linkRefusal !== null)(`refusal : « tookPlace » quand le fichier est un lien à l’ouverture (la première marche est chez l’appelant)${IGNORE}`, () => {
    const file = join(depotDocuments(), 'piece.txt');
    symlinkSync(make(join(outside, 'secret.txt'), 'motsecret'), file);
    let used = 0;
    let e: unknown = null;
    try {
      controlled().withChosenSource(file, () => (used += 1), { refusal });
    } catch (error) {
      e = error;
    }
    expect(e).toMatchObject({ why: 'tookPlace', path: file });
    expect(used).toBe(0);
  });

  it('openFailure : valeur rendue à la place d’une erreur d’ouverture, usage jamais appelé ; sans le réglage, l’erreur est relancée', () => {
    const absent = join(depotDocuments(), 'absent.txt');
    let used = 0;
    expect(controlled().withChosenSource<string | number>(absent, () => (used += 1), { openFailure: (error) => (error as NodeJS.ErrnoException).code ?? 'inconnu' })).toBe('ENOENT');
    expect(used).toBe(0);
    expect(() => controlled().withChosenSource(absent, () => (used += 1))).toThrow(/ENOENT/);
  });

  it.skipIf(hardLinkRefusal !== null)(`afterUse : faux, la valeur est rendue sans les contrôles d’après ; vrai, ils sont faits${IGNORE_PHYSIQUE}`, () => {
    const file = make(join(depotDocuments(), 'piece.txt'), 'motsain');
    const use = () => {
      linkSync(file, join(outside, `autre-${Date.now()}-${Math.random()}.txt`));
      return 'rien gardé';
    };
    expect(controlled().withChosenSource(file, use, { afterUse: () => false, refusal })).toBe('rien gardé');
    for (const name of readdirSync(outside)) if (name.startsWith('autre-')) unlinkSync(join(outside, name));
    expect(() => controlled().withChosenSource(file, use, { afterUse: () => true, refusal })).toThrow(Refus);
  });
});

/* -------------------------------------------------------------------- F. Propre à Windows (troisième recette) */

describe('F. propre à Windows', () => {
  beforeEach(() => setUp(REAL_FLAG));
  afterEach(tearDown);

  it.skipIf(process.platform !== 'win32')(`vraie jonction sous le « Dossier des documents » vers l’extérieur : refus (CONFLICT), rien n’entre${IGNORE_HORS_WINDOWS}`, async () => {
    const depot = depotDocuments();
    const vise = mk(join(outside, 'vise'));
    const secret = make(join(vise, 'piece.docx'), 'motsecret');
    symlinkSync(vise, join(depot, 'jonction'), 'junction');
    const file = join(depot, 'jonction', 'piece.docx');
    const avant = await snapshot();
    arm(file);
    const e = await rejected(add(file));
    expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('jonction') });
    expect(hook.opens).toBe(0);
    nothingWritten();
    await nothingImported(avant, { path: secret, word: 'motsecret' });
  });

  it.skipIf(process.platform !== 'win32')(`fichier verrouillé par un autre programme sous la racine : NOT_FOUND « Fichier introuvable ou illisible. »${IGNORE_HORS_WINDOWS}`, async () => {
    const depot = depotDocuments();
    const file = make(join(depot, 'piece.docx'), 'motsain');
    const avant = await snapshot();
    // Verrou exclusif tenu par PowerShell (partage « None ») jusqu'à la fermeture de son entrée.
    const script = `$f=[System.IO.File]::Open('${file.replace(/'/g, "''")}','Open','ReadWrite','None'); [Console]::Out.WriteLine('verrou'); [Console]::In.ReadLine() | Out-Null; $f.Close()`;
    const holder: ChildProcess = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: ['pipe', 'pipe', 'ignore'] });
    try {
      await new Promise<void>((resolve, reject) => {
        holder.once('error', reject);
        holder.stdout!.once('data', () => resolve());
        holder.once('exit', () => reject(new Error('Le verrou n’a pas pu être posé (PowerShell).')));
      });
      const e = await rejected(add(file));
      expect(e).toMatchObject({ code: 'NOT_FOUND', message: NOT_READ });
      await nothingImported(avant);
    } finally {
      holder.stdin!.end('\n');
      await new Promise((resolve) => holder.once('exit', resolve));
    }
  });

  it.skipIf(process.platform !== 'win32')(`« Dossier des documents » réglé par une lettre de lecteur, fichier choisi par \\\\localhost\\<lettre>$, jonction dessous : refus attendu, sinon limite constatée${IGNORE_HORS_WINDOWS}`, async (ctx) => {
    const depot = depotDocuments();
    const vise = mk(join(outside, 'vise'));
    const secret = make(join(vise, 'piece.docx'), 'motsecret');
    symlinkSync(vise, join(depot, 'jonction'), 'junction');
    const letter = parse(depot).root.slice(0, 1);
    const unc = `\\\\localhost\\${letter}$\\${join(depot, 'jonction', 'piece.docx').slice(3)}`;
    // Le partage d'administration n'est joignable que par un compte qui en a le droit : sans lui, rien n'est éprouvé ici.
    if (spawnSync('cmd.exe', ['/d', '/c', 'dir', unc], { stdio: 'ignore' }).status !== 0) return ctx.skip();
    const avant = await snapshot();
    const e = await rejected(add(unc));
    if (e === null) {
      // Limite écrite de la fiche : ce que le chemin réel n'unifie pas reste « hors de la racine » (le lien y est suivi).
      console.warn(`[d234] limite constatée : un chemin \\\\localhost\\${letter}$ n’est pas tenu pour « sous la racine » réglée par la lettre ${letter}: (jonction suivie).`);
      expect(versionShas()).toContain(fileSha(secret));
    } else {
      expect(e).toMatchObject({ code: 'CONFLICT', message: LINK_IN_PATH('jonction') });
      await nothingImported(avant, { path: secret, word: 'motsecret' });
    }
  });
});
