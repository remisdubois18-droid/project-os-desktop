/**
 * D235-MODELE-ANCIEN-FORMAT (UC-23, UC-24, UC-42) — décision du propriétaire, section D-226, point 8, option (a) (aucune copie lue à
 * travers un lien) ; annoncée en section D-234, point 11. Un modèle importé dans un ancien format (`.doc`, `.xls`, `.ppt`… :
 * `documents.importTemplate`, `documents.importTemplateVersion`) et l'inspection d'un fichier avant l'import d'un modèle
 * (`documents.inspectFile`, tous formats ; choix d'ORCH, réversible) ne lisent plus à travers un lien, une jonction hors de sa place
 * ni un second nom quand la source est choisie sous le « Dossier des documents » ou le dossier de l'espace. Ailleurs, rien ne change.
 *
 * Défaut reproduit sur la base (`c1fe62ec`) : la conversion copiait la source par son chemin (`copyFileSync`, qui suit les liens) ;
 * le contenu d'un fichier hors de l'espace entrait comme modèle ou version de modèle ; l'inspection rendait ses emplacements et ses
 * métadonnées identifiantes.
 *
 * Par le répartiteur réel (`app.call`). Crochets, jamais lus d'une variable d'environnement : `vi.mock` de `node:fs` pour `openSync`
 * (avant et après la première ouverture du chemin choisi, compte de ses ouvertures, ouvertures en création exclusive), `vi.mock` du
 * module du convertisseur, qui enveloppe `convertFile` (chemin reçu noté, rappel `beforeConvert` appelé une fois),
 * `documentCopyIo.read` (après un bloc lu), `NO_FOLLOW_OPEN.flag`, `COPY_PLACE.platform`, espion sur `converterProcess.spawn`. Convertisseur d'essai : variable existante du
 * produit `PROJECT_OS_CONVERTER` et aide `writeFakeConverter` (il recopie un fichier OOXML renommé : jamais une conversion réelle).
 * Aides reprises de `d234-import-document-sans-lien.test.ts`, qui n'est pas modifié. Non éprouvé sous Windows (troisième recette).
 */
import { constants, copyFileSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentsResults, TemplateDetail } from '../../src/core/contracts/api/documents';
import type { PosError } from '../../src/core/contracts/errors';
import { CONVERTER_ENV, converterProcess, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { COPY_PLACE, documentCopyIo } from '../../src/backend/modules/documents/service';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import { IDENTIFYING_PROPS, noteBody, p as paragraphe, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { redirectTmp } from '../fixtures/formats/private-tmp';
import { testEnv, type TestEnv } from '../helpers/backend';
import { banc, montage, nettoyer, rows } from './doc-versions-montage';

const hook = vi.hoisted(() => ({
  /** Chemins surveillés (le chemin choisi, parfois le fichier visé) : leurs ouvertures en lecture sont comptées. */
  watch: [] as string[],
  opens: 0,
  /** Chemins ouverts en création exclusive (`'wx'`) : copie privée de la source choisie, entre autres. */
  exclusive: [] as string[],
  /** Appelés une fois, juste avant et juste après la première ouverture d'un chemin surveillé. */
  beforeOpen: null as (() => void) | null,
  afterOpen: null as (() => void) | null,
  /** Code de l'erreur levée à l'ouverture d'un chemin surveillé (fichier verrouillé, droits). */
  openError: null as string | null,
  /** Chemins reçus par `convertFile` ; rappel appelé une fois, juste avant la première conversion. */
  converted: [] as string[],
  beforeConvert: null as (() => void) | null,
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
  return { ...orig, openSync, default: { ...orig, openSync } };
});
// `convertFile` enveloppée : le chemin que la conversion reçoit est noté ; le reste du module (détection, lancement) est celui du produit.
vi.mock('../../src/backend/modules/documents/converter', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/modules/documents/converter')>();
  return {
    ...orig,
    convertFile: (...args: Parameters<typeof orig.convertFile>) => {
      hook.converted.push(args[1]);
      const before = hook.beforeConvert;
      hook.beforeConvert = null;
      before?.();
      return orig.convertFile(...args);
    },
  };
});

const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const REAL_PLACE = { realpath: COPY_PLACE.realpath, platform: COPY_PLACE.platform };
const REAL_READ = documentCopyIo.read;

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

/** Textes exacts des refus (ceux des modèles, mot pour mot). */
const LINK_IN_PATH = (name: string): string =>
  `Le fichier choisi est un lien, ou se trouve dans un dossier qui est un lien (« ${name} ») : Project OS ne le suit pas et n’a rien importé. Choisissez le fichier à son emplacement réel.`;
const OTHER_NAME = 'Le fichier choisi a un autre nom ailleurs sur le disque (lien physique) : Project OS n’a rien importé. Retirez l’autre nom ou choisissez une copie du fichier, puis réessayez.';
const NOT_READ = 'Fichier introuvable ou illisible.';
const CHANGED = 'Le fichier a changé pendant la lecture : rien n’a été importé. Réessayez.';
const LINK_TOOK_PLACE = 'Un lien a pris la place du fichier pendant l’opération : Project OS ne le suit pas et n’a rien écrit. Réessayez.';
const NOT_A_FILE = 'Le chemin indiqué n’est pas un fichier.';
const CONVERTED_FROM = (name: string): string => `Converti depuis « ${name} » par LibreOffice 24.8.0.1 : relisez la mise en forme.`;
/** Préfixe du dossier privé de la copie contrôlée (`withChosenSourceCopy`, genre « import »). */
const PRIVATE_COPY = 'project-os-import-document-';

/** Anciens formats simulés : un fichier OOXML du corpus renommé (le convertisseur simulé le recopie), comme `formats-binaires`. */
const FAMILIES = { doc: 'texte/note.docx', xls: 'tableur/note.xlsx', ppt: 'presentation/note.pptx' } as const;
type Family = keyof typeof FAMILIES;
const bindings = NOTE_BINDINGS as unknown as Binding[];

let env: TestEnv;
let app: BackendApp;
let workspace: string;
let outside: string;
let privateTmp: string;
let restoreTmp: () => void = () => {};
const savedEnv = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };

type Inspection = DocumentsResults['documents.inspectFile'];
const rejected = (run: Promise<unknown>): Promise<PosError | null> => run.then(() => null, (e: unknown) => e as PosError);
const fileSha = (path: string): string => sha256(readFileSync(path));
const mk = (dir: string): string => {
  mkdirSync(dir, { recursive: true });
  return dir;
};
const versionRows = (): { template_id: string; version: number; status: string; relative_path: string; sha256: string }[] =>
  rows(app, 'SELECT template_id, version, status, relative_path, sha256 FROM document_template_versions ORDER BY rowid');
const versionShas = (): string[] => versionRows().map((r) => r.sha256);
const count = (table: 'events' | 'sync_ops'): number => rows<{ n: number }>(app, `SELECT COUNT(*) AS n FROM ${table}`)[0]!.n;
const inspect = (sourcePath: string): Promise<Inspection> => app.call('documents.inspectFile', { sourcePath });
const lastVersion = (t: TemplateDetail) => t.versions[t.versions.length - 1]!;
const depotDocuments = (): string => mk(join(workspace, 'files', 'documents', 'depot'));
const depotEspace = (): string => mk(join(workspace, 'depot'));

/** Ancien format simulé de la famille `family`, octets du corpus. */
function legacy(path: string, family: Family): string {
  copyFileSync(join(CORPUS_DIR, FAMILIES[family]), path);
  return path;
}
/** `.doc` (ou `.docx`) simulé qui porte le mot `word` : octets propres à ce mot, emplacement `{{reference}}`. */
const withWord = (path: string, word: string): string => writeDocx(path, noteBody(), `Référence {{reference}} ${word}`);

/** Modèle déjà là, publié, importé hors des racines : la version suivante peut être importée (même format après conversion). */
async function published(family: Family = 'doc', name = 'Déjà là'): Promise<string> {
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, FAMILIES[family]), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return t.id;
}

/** Les deux gestes de la tranche : un modèle nouveau, puis une version du modèle `templateId`. */
type Gesture = readonly [string, (sourcePath: string) => Promise<TemplateDetail>];
const gestures = (templateId: string): Gesture[] => [
  ['importTemplate', (sourcePath) => app.call('documents.importTemplate', { sourcePath, name: 'Modèle', description: 'Décrit', metadata: 'keep' })],
  ['importTemplateVersion', (sourcePath) => app.call('documents.importTemplateVersion', { templateId, sourcePath, note: 'Relu' })],
];

/** Surveille `paths` et remet les comptes à zéro : à appeler juste avant le geste éprouvé. */
function arm(...paths: string[]): void {
  hook.watch = paths;
  hook.opens = 0;
  hook.exclusive = [];
  hook.converted = [];
}
/** Restes dans le dossier temporaire du système : copie privée, fichier converti, dossier de la conversion, dossier du modèle. */
const leftovers = (): string[] => readdirSync(privateTmp).filter((name) => name.startsWith('project-os-'));
/** Copies privées créées depuis `arm` (ouvertures en création exclusive sous un dossier `project-os-import-document-…`). */
const privateCopies = (): string[] => hook.exclusive.filter((path) => path.startsWith(join(privateTmp, PRIVATE_COPY)));

interface Avant { templates: string; versions: string; events: number; ops: number }
const snapshot = async (): Promise<Avant> => ({ templates: JSON.stringify(await app.call('documents.listTemplates', {})), versions: JSON.stringify(versionRows()), events: count('events'), ops: count('sync_ops') });
/** Rien n'est entré : modèles et versions inchangés, aucune opération, aucune version à l'empreinte du fichier visé, aucun reste. */
async function nothingKept(avant: Avant, secret?: string): Promise<void> {
  expect(await snapshot()).toEqual(avant);
  if (secret) expect(versionShas()).not.toContain(fileSha(secret));
  expect(leftovers()).toEqual([]);
}

interface Refus { code: string; message: string }
/**
 * Joue les deux gestes sur `file` et attend le même refus : convertisseur jamais lancé (ni `spawn`, ni `convertFile`), rien d'entré.
 * `opens` : ouvertures attendues du chemin choisi ; `prepare` : montage rejoué avant chaque geste.
 */
async function bothRefused(file: string, templateId: string, refus: Refus, opts: { secret?: string; opens?: number; prepare?: () => void; watch?: string[] } = {}): Promise<void> {
  const avant = await snapshot();
  const spawned = vi.spyOn(converterProcess, 'spawn');
  for (const [name, run] of gestures(templateId)) {
    arm(file, ...(opts.watch ?? []));
    opts.prepare?.();
    const e = await rejected(run(file));
    expect(e, name).toMatchObject(refus);
    if (opts.opens !== undefined) expect(hook.opens, name).toBe(opts.opens);
    expect(spawned, name).not.toHaveBeenCalled();
    expect(hook.converted, name).toEqual([]);
    await nothingKept(avant, opts.secret);
  }
}
/** Inspection refusée : même refus que l'import, avant toute inspection et tout lancement du convertisseur ; rien n'est rendu. */
async function inspectionRefused(file: string, refus: Refus, opts: { opens?: number; watch?: string[] } = {}): Promise<PosError> {
  const avant = await snapshot();
  const spawned = vi.spyOn(converterProcess, 'spawn');
  arm(file, ...(opts.watch ?? []));
  const e = await rejected(inspect(file));
  expect(e).toMatchObject(refus);
  if (opts.opens !== undefined) expect(hook.opens).toBe(opts.opens);
  expect(spawned).not.toHaveBeenCalled();
  expect(hook.converted).toEqual([]);
  await nothingKept(avant);
  return e!;
}

function useConverter(root: string): void {
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(root, 'conv-')));
  delete process.env['FAKE_CONVERTER_MODE'];
  resetConverterCache();
}
function resetHooks(): void {
  hook.watch = [];
  hook.beforeOpen = null;
  hook.afterOpen = null;
  hook.openError = null;
  hook.beforeConvert = null;
  documentCopyIo.read = REAL_READ;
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
}

async function setUp(flag: number): Promise<void> {
  NO_FOLLOW_OPEN.flag = flag;
  env = testEnv();
  // Dossier temporaire du système propre à l'essai : les dossiers de travail (`project-os-*`) y sont comptés.
  privateTmp = mk(join(env.root, 'tmp-systeme'));
  restoreTmp = redirectTmp(privateTmp);
  useConverter(env.root);
  app = env.makeApp();
  workspace = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: workspace, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  outside = mk(join(env.root, 'ailleurs'));
  arm();
}
function tearDown(): void {
  resetHooks();
  env.cleanup();
}

/* -------------------------------------------------------------------- Cas joués deux fois (ce poste, puis Windows simulé : G1) */

/** A1 : `.doc` sous `files/documents`, lien de fichier vers un `.doc` hors de l'espace. */
async function a1(): Promise<void> {
  const id = await published('doc');
  const secret = withWord(join(outside, 'secret.doc'), 'motsecret');
  const link = join(depotDocuments(), 'piece.doc');
  symlinkSync(secret, link);
  await bothRefused(link, id, { code: 'CONFLICT', message: LINK_IN_PATH('piece.doc') }, { secret, opens: 0, watch: [secret] });
}
/** A2 : `.xls` sous un dossier lié (dossier sous `files/documents` → dossier hors de l'espace). */
async function a2(): Promise<void> {
  const id = await published('xls');
  const secret = legacy(join(mk(join(outside, 'vise')), 'classeur.xls'), 'xls');
  const depot = depotDocuments();
  symlinkSync(join(outside, 'vise'), join(depot, 'sous'), 'dir');
  const file = join(depot, 'sous', 'classeur.xls');
  await bothRefused(file, id, { code: 'CONFLICT', message: LINK_IN_PATH('sous') }, { secret, opens: 0, watch: [secret] });
}
/** I1 : inspection d'un `.docx` lié sous `files/documents` ; le fichier visé, hors de l'espace, porte des métadonnées identifiantes. */
async function i1(): Promise<void> {
  const secret = writeDocx(join(outside, 'secret.docx'), noteBody(), 'Référence {{reference}}', IDENTIFYING_PROPS);
  // Témoin : inspecté par son vrai chemin (hors des racines), ce fichier rend bien des métadonnées identifiantes.
  expect((await inspect(secret)).identifying.length).toBeGreaterThan(0);
  const link = join(depotDocuments(), 'piece.docx');
  symlinkSync(secret, link);
  const e = await inspectionRefused(link, { code: 'CONFLICT', message: LINK_IN_PATH('piece.docx') }, { opens: 0, watch: [secret] });
  expect(JSON.stringify({ message: e.message, details: e.details })).not.toMatch(/Camille|Dominique|Exemple SA|Alex Petit/u);
}

describe('modèle dans un ancien format et inspection, sans lien', () => {
  beforeEach(() => setUp(REAL_FLAG));
  afterEach(tearDown);

  /* ------------------------------------------------------------------ A. Lien de fichier, dossier lié */

  describe('A. lien de fichier et dossier lié sous une racine', () => {
    it.skipIf(linkRefusal !== null)(`A1. .doc sous le « Dossier des documents », lien vers un .doc hors de l’espace : importTemplate et importTemplateVersion refusés (CONFLICT), convertisseur jamais lancé${IGNORE}`, a1);

    it.skipIf(linkRefusal !== null)(`A2. .xls sous un dossier lié vers l’extérieur : refus (CONFLICT, nom du dossier), convertisseur jamais lancé${IGNORE}`, a2);

    it.skipIf(linkRefusal !== null)(`A3. PIECE.PPT (extension en majuscules), lien sous le dossier de l’espace : refus (CONFLICT), convertisseur jamais lancé${IGNORE}`, async () => {
      const id = await published('ppt');
      const secret = legacy(join(outside, 'secret.ppt'), 'ppt');
      const link = join(depotEspace(), 'PIECE.PPT');
      symlinkSync(secret, link);
      await bothRefused(link, id, { code: 'CONFLICT', message: LINK_IN_PATH('PIECE.PPT') }, { secret, opens: 0, watch: [secret] });
    });

    it.skipIf(linkRefusal !== null)(`A4. « Dossier des documents » réglé par un lien, .doc choisi par le chemin réel, dossier lié dessous : refus (CONFLICT)${IGNORE}`, async () => {
      const reel = mk(join(env.root, 'partage-reel'));
      const viaLien = join(env.root, 'partage-lien');
      symlinkSync(reel, viaLien, 'dir');
      await app.call('documents.setFolder', { folderPath: viaLien });
      const id = await published('doc');
      const secret = withWord(join(mk(join(outside, 'sous-vise')), 'piece.doc'), 'motsecret');
      const depot = mk(join(reel, 'depot'));
      symlinkSync(join(outside, 'sous-vise'), join(depot, 'sous'), 'dir');
      const file = join(depot, 'sous', 'piece.doc');
      await bothRefused(file, id, { code: 'CONFLICT', message: LINK_IN_PATH('sous') }, { secret, opens: 0, watch: [secret] });
    });

    it.skipIf(linkRefusal !== null)(`A5. .doc sain sous la racine, remplacé par un lien entre la marche et l’ouverture : refus (CONFLICT, « Un lien a pris la place du fichier… »), convertisseur jamais lancé${IGNORE}`, async () => {
      const id = await published('doc');
      const secret = withWord(join(outside, 'secret.doc'), 'motsecret');
      const file = join(depotDocuments(), 'piece.doc');
      let poses = 0;
      await bothRefused(file, id, { code: 'CONFLICT', message: LINK_TOOK_PLACE }, {
        secret,
        opens: 1,
        prepare: () => {
          if (poses > 0) unlinkSync(file);
          withWord(file, 'motsain');
          hook.beforeOpen = () => {
            unlinkSync(file);
            symlinkSync(secret, file);
            poses += 1;
          };
        },
      });
      expect(poses).toBe(2);
    });
  });

  /* ------------------------------------------------------------------ B. Second nom */

  describe('B. second nom (lien physique)', () => {
    it.skipIf(hardLinkRefusal !== null)(`B1. .doc sous la racine, second nom d’un fichier hors de l’espace : refus (CONFLICT, texte du second nom), convertisseur jamais lancé${IGNORE_PHYSIQUE}`, async () => {
      const id = await published('doc');
      const secret = withWord(join(outside, 'secret.doc'), 'motsecret');
      const file = join(depotDocuments(), 'piece.doc');
      linkSync(secret, file);
      await bothRefused(file, id, { code: 'CONFLICT', message: OTHER_NAME }, { secret, opens: 1 });
    });

    it.skipIf(hardLinkRefusal !== null)(`B2. second nom posé juste après l’ouverture du chemin choisi : refus (CONFLICT, texte du second nom), convertisseur jamais lancé${IGNORE_PHYSIQUE}`, async () => {
      const id = await published('doc');
      const file = withWord(join(depotDocuments(), 'piece.doc'), 'motsain');
      const autreNom = join(outside, 'autre-nom.doc');
      let poses = 0;
      await bothRefused(file, id, { code: 'CONFLICT', message: OTHER_NAME }, {
        secret: file,
        opens: 1,
        prepare: () => {
          if (poses > 0) unlinkSync(autreNom);
          hook.afterOpen = () => {
            linkSync(file, autreNom);
            poses += 1;
          };
        },
      });
      expect(poses).toBe(2);
    });
  });

  /* ------------------------------------------------------------------ C. Ouverture impossible */

  describe('C. ouverture impossible sous la racine', () => {
    for (const code of ['EACCES', 'EBUSY']) {
      it(`C1. .doc sous la racine, ouverture qui lève ${code} : NOT_FOUND « Fichier introuvable ou illisible. », convertisseur jamais lancé, jamais un second essai par le chemin choisi`, async () => {
        const id = await published('doc');
        const file = withWord(join(depotDocuments(), 'note.doc'), 'motsain');
        await bothRefused(file, id, { code: 'NOT_FOUND', message: NOT_READ }, { secret: file, opens: 1, prepare: () => { hook.openError = code; } });
      });
    }

    it('C2. dossier nommé « dossier.doc » sous la racine : VALIDATION « Le chemin indiqué n’est pas un fichier. » ; .doc absent : NOT_FOUND ; convertisseur jamais lancé (imports et inspection)', async () => {
      const id = await published('doc');
      const depot = depotDocuments();
      const dossier = mk(join(depot, 'dossier.doc'));
      const absent = join(depot, 'absent.doc');
      await bothRefused(dossier, id, { code: 'VALIDATION', message: NOT_A_FILE }, { opens: 0 });
      await bothRefused(absent, id, { code: 'NOT_FOUND', message: NOT_READ }, { opens: 0 });
      await inspectionRefused(dossier, { code: 'VALIDATION', message: NOT_A_FILE }, { opens: 0 });
      await inspectionRefused(absent, { code: 'NOT_FOUND', message: NOT_READ }, { opens: 0 });
    });

    it('C3. .doc sous la racine dont la date change pendant la copie contrôlée : UNSUPPORTED « Le fichier a changé pendant la lecture… », convertisseur jamais lancé', async () => {
      const id = await published('doc');
      const file = withWord(join(depotDocuments(), 'note.doc'), 'motsain');
      let changes = 0;
      await bothRefused(file, id, { code: 'UNSUPPORTED', message: CHANGED }, {
        secret: file,
        opens: 1,
        prepare: () => {
          documentCopyIo.read = (fd, buffer) => {
            const n = REAL_READ(fd, buffer);
            // Fin du fichier : sa date change, sa taille reste la même.
            if (n === 0) {
              changes += 1;
              utimesSync(file, new Date(`200${changes}-02-03T04:05:06Z`), new Date(`200${changes}-02-03T04:05:06Z`));
            }
            return n;
          };
        },
      });
      expect(changes).toBe(2);
    });

    for (const code of ['EACCES', 'EBUSY']) {
      it(`F1. .docx sous la racine (modèle ordinaire), ouverture qui lève ${code} : toujours « Erreur interne inattendue » (frontière : rien ne change pour les formats ordinaires)`, async () => {
        const id = await published('doc');
        const file = withWord(join(depotDocuments(), 'modele.docx'), 'motmodele');
        const avant = await snapshot();
        for (const [name, run] of gestures(id)) {
          arm(file);
          hook.openError = code;
          const e = await rejected(run(file));
          expect(e, name).toMatchObject({ code: 'INTERNAL' });
          expect(e!.message, name).toContain('Erreur interne inattendue');
          // Aucune copie privée : un format ordinaire ne passe pas par `withChosenSourceCopy`.
          expect(privateCopies(), name).toEqual([]);
          expect(await snapshot()).toEqual(avant);
        }
      });
    }
  });

  /* ------------------------------------------------------------------ D. Hors racine inchangé, cas sain */

  describe('D. hors des racines, rien ne change ; cas sain sous une racine', () => {
    it.skipIf(linkRefusal !== null)(`D1. lien .doc hors des racines vers un fichier sain : importé comme avant (lien suivi), note de conversion, aucune copie privée${IGNORE}`, async () => {
      const id = await published('doc');
      const vrai = withWord(join(outside, 'vrai.doc'), 'motvrai');
      const lien = join(env.root, 'x.doc');
      symlinkSync(vrai, lien);
      const [[, importTemplate], [, importVersion]] = gestures(id) as [Gesture, Gesture];
      arm(lien);
      const t = await importTemplate(lien);
      expect(t.format).toBe('docx');
      expect(t.description).toBe(`Décrit\n${CONVERTED_FROM('x.doc')}`);
      expect(t.versions[0]!.fileName).toBe('x.docx');
      expect(t.versions[0]!.sha256).toBe(fileSha(vrai));
      // `withChosenSourceCopy` sans copie : la conversion reçoit le chemin choisi, aucune ouverture en création d'une copie privée.
      expect(hook.converted).toEqual([lien]);
      expect(privateCopies()).toEqual([]);
      expect(hook.opens).toBe(0);
      arm(lien);
      const v = await importVersion(lien);
      expect(lastVersion(v).version).toBe(2);
      expect(lastVersion(v).note).toBe(`Relu\n${CONVERTED_FROM('x.doc')}`);
      expect(lastVersion(v).sha256).toBe(fileSha(vrai));
      expect(hook.converted).toEqual([lien]);
      expect(privateCopies()).toEqual([]);
      expect(leftovers()).toEqual([]);
    });

    it('D2. .doc sain sous la racine et le même fichier, copié, hors de la racine : même modèle et même version (format, nom, empreinte, description, note) ; chemin choisi ouvert une seule fois ; aucun reste', async () => {
      const dedans = withWord(join(depotDocuments(), 'note.doc'), 'motsain');
      const dehors = join(outside, 'note.doc');
      copyFileSync(dedans, dehors);
      const vu = (t: TemplateDetail) => {
        const v = lastVersion(t);
        return { format: t.format, description: t.description, version: v.version, fileName: v.fileName, sha256: v.sha256, size: v.size, note: v.note, slots: v.slots };
      };
      const idDedans = await published('doc', 'Dedans');
      const idDehors = await published('doc', 'Dehors');
      const [nouveauDedans, versionDedans] = gestures(idDedans).map(([, run]) => run);
      const [nouveauDehors, versionDehors] = gestures(idDehors).map(([, run]) => run);
      for (const [name, sousRacine, horsRacine] of [['importTemplate', nouveauDedans!, nouveauDehors!], ['importTemplateVersion', versionDedans!, versionDehors!]] as const) {
        arm(dedans);
        const a = await sousRacine(dedans);
        // Sous la racine : une seule ouverture du chemin choisi (la copie contrôlée), la conversion reçoit la copie privée.
        expect(hook.opens, name).toBe(1);
        expect(privateCopies(), name).toHaveLength(1);
        arm(dehors);
        const b = await horsRacine(dehors);
        expect(privateCopies(), name).toEqual([]);
        expect(vu(a), name).toEqual(vu(b));
        expect(vu(a), name).toMatchObject({ format: 'docx', fileName: 'note.docx', sha256: fileSha(dedans) });
        expect(name === 'importTemplate' ? a.description : lastVersion(a).note, name).toBe(`${name === 'importTemplate' ? 'Décrit' : 'Relu'}\n${CONVERTED_FROM('note.doc')}`);
        expect(leftovers(), name).toEqual([]);
      }
    });
  });

  /* ------------------------------------------------------------------ E. La conversion ne reçoit que la copie contrôlée */

  describe('E. le convertisseur ne reçoit que la copie contrôlée', () => {
    it('E1. .doc sain sous la racine : `convertFile` reçoit un chemin du dossier privé de la copie, jamais le chemin choisi ni un chemin sous une racine', async () => {
      const file = withWord(join(depotDocuments(), 'note.doc'), 'motsain');
      for (const [name, run] of gestures(await published('doc'))) {
        arm(file);
        await run(file);
        expect(hook.converted, name).toHaveLength(1);
        const recu = hook.converted[0]!;
        expect(recu, name).not.toBe(file);
        expect(recu.startsWith(join(privateTmp, PRIVATE_COPY)), `${name} : ${recu}`).toBe(true);
        expect(recu.startsWith(`${workspace}${sep}`), name).toBe(false);
        expect(recu.endsWith(`${sep}note.doc`), name).toBe(true);
        expect(leftovers(), name).toEqual([]);
      }
    });

    it('E2. .doc sain sous la racine, remplacé par un autre fichier juste avant la conversion : le modèle rangé porte l’empreinte des octets d’origine, jamais ceux du remplaçant', async () => {
      const origine = withWord(join(outside, 'origine.doc'), 'motorigine');
      const remplacant = withWord(join(outside, 'remplacant.doc'), 'motautre');
      const file = join(depotDocuments(), 'note.doc');
      for (const [name, run] of gestures(await published('doc'))) {
        copyFileSync(origine, file);
        const autre = join(outside, 'autre.doc');
        copyFileSync(remplacant, autre);
        arm(file);
        hook.beforeConvert = () => renameSync(autre, file);
        const v = lastVersion(await run(file));
        expect(hook.beforeConvert, name).toBeNull();
        expect(fileSha(file), name).toBe(fileSha(remplacant));
        expect(v.sha256, name).toBe(fileSha(origine));
        expect(versionShas(), name).not.toContain(fileSha(remplacant));
        expect(leftovers(), name).toEqual([]);
      }
    });

    it('E3. inspection d’un .doc sain sous la racine, remplacé juste avant la conversion : les emplacements rendus sont ceux du fichier d’origine', async () => {
      const origine = withWord(join(outside, 'origine.doc'), 'motorigine');
      const attendu = await inspect(origine);
      expect(attendu.slots.map((s) => s.slot)).toContain('objectif');
      const file = join(depotDocuments(), 'origine.doc');
      copyFileSync(origine, file);
      const autre = writeDocx(join(outside, 'autre.doc'), paragraphe('Seulement {{remplacant}}'), 'Sans emplacement');
      arm(file);
      hook.beforeConvert = () => renameSync(autre, file);
      const rendu = await inspect(file);
      expect(hook.beforeConvert).toBeNull();
      expect(rendu.slots.map((s) => s.slot)).not.toContain('remplacant');
      expect(rendu).toEqual(attendu);
      expect(leftovers()).toEqual([]);
    });
  });

  /* ------------------------------------------------------------------ I. Inspection avant l'import d'un modèle */

  describe('I. inspection d’un fichier avant l’import d’un modèle (tous formats)', () => {
    it.skipIf(linkRefusal !== null)(`I1. .docx lié sous le « Dossier des documents » : refus (CONFLICT, texte du lien), rien du fichier visé n’est rendu, aucun des deux chemins ouvert${IGNORE}`, i1);

    it.skipIf(linkRefusal !== null)(`I2. .odt sous un dossier lié du dossier de l’espace : refus (CONFLICT, nom du dossier)${IGNORE}`, async () => {
      const secret = join(mk(join(outside, 'vise')), 'note.odt');
      copyFileSync(join(CORPUS_DIR, 'texte/note.odt'), secret);
      expect((await inspect(secret)).format).toBe('odt');
      const depot = depotEspace();
      symlinkSync(join(outside, 'vise'), join(depot, 'sous'), 'dir');
      await inspectionRefused(join(depot, 'sous', 'note.odt'), { code: 'CONFLICT', message: LINK_IN_PATH('sous') }, { opens: 0, watch: [secret] });
    });

    it.skipIf(linkRefusal !== null)(`I3. .doc lié sous la racine : refus (CONFLICT), convertisseur jamais lancé${IGNORE}`, async () => {
      const secret = withWord(join(outside, 'secret.doc'), 'motsecret');
      const link = join(depotDocuments(), 'piece.doc');
      symlinkSync(secret, link);
      await inspectionRefused(link, { code: 'CONFLICT', message: LINK_IN_PATH('piece.doc') }, { opens: 0, watch: [secret] });
    });

    it.skipIf(hardLinkRefusal !== null)(`I4. second nom (lien physique) d’un .docx hors de l’espace : refus (CONFLICT, texte du second nom)${IGNORE_PHYSIQUE}`, async () => {
      const secret = writeDocx(join(outside, 'secret.docx'), noteBody(), 'Référence {{reference}}', IDENTIFYING_PROPS);
      const file = join(depotDocuments(), 'piece.docx');
      linkSync(secret, file);
      const e = await inspectionRefused(file, { code: 'CONFLICT', message: OTHER_NAME }, { opens: 1 });
      expect(JSON.stringify({ message: e.message, details: e.details })).not.toMatch(/Camille|Dominique|Exemple SA|Alex Petit/u);
    });

    for (const ext of ['.docx', '.doc']) {
      it(`I5. ${ext} sain sous la racine, comparé au même fichier hors de la racine : même inspection ; chemin choisi ouvert une seule fois ; aucun reste`, async () => {
        const dedans = writeDocx(join(depotDocuments(), `note${ext}`), noteBody(), 'Référence {{reference}}', IDENTIFYING_PROPS);
        const dehors = join(outside, `note${ext}`);
        copyFileSync(dedans, dehors);
        arm(dedans);
        const a = await inspect(dedans);
        expect(hook.opens).toBe(1);
        expect(privateCopies()).toHaveLength(1);
        if (ext === '.doc') expect(hook.converted[0]!.startsWith(join(privateTmp, PRIVATE_COPY))).toBe(true);
        arm(dehors);
        const b = await inspect(dehors);
        expect(privateCopies()).toEqual([]);
        expect(a).toEqual(b);
        expect(a.format).toBe('docx');
        expect(a.slots.length).toBeGreaterThan(0);
        expect(a.identifying.length).toBeGreaterThan(0);
        expect(a.activeContent).toEqual([]);
        expect(a.convertedFrom).toBe(ext === '.doc' ? CONVERTED_FROM('note.doc') : undefined);
        expect(leftovers()).toEqual([]);
      });
    }

    it.skipIf(linkRefusal !== null)(`I6. lien .docx hors des racines : inspection du fichier visé, comme avant (lien suivi), aucune copie privée${IGNORE}`, async () => {
      const vrai = writeDocx(join(outside, 'vrai.docx'), noteBody(), 'Référence {{reference}}', IDENTIFYING_PROPS);
      const lien = join(env.root, 'lien.docx');
      symlinkSync(vrai, lien);
      arm(lien);
      const rendu = await inspect(lien);
      expect(rendu.format).toBe('docx');
      expect(rendu.identifying.length).toBeGreaterThan(0);
      expect(rendu).toEqual(await inspect(vrai));
      expect(privateCopies()).toEqual([]);
      expect(leftovers()).toEqual([]);
    });
  });
});

/* -------------------------------------------------------------------- G1. Windows simulé */

describe('G1. Windows simulé (NO_FOLLOW_OPEN.flag = 0 et COPY_PLACE.platform = « win32 »)', () => {
  beforeEach(async () => {
    await setUp(0);
    COPY_PLACE.platform = 'win32';
  });
  afterEach(tearDown);

  it.skipIf(linkRefusal !== null)(`A1. .doc lié sous le « Dossier des documents » : importTemplate et importTemplateVersion refusés (CONFLICT), convertisseur jamais lancé${IGNORE}`, a1);
  it.skipIf(linkRefusal !== null)(`A2. .xls sous un dossier lié vers l’extérieur : refus (CONFLICT), convertisseur jamais lancé${IGNORE}`, a2);
  it.skipIf(linkRefusal !== null)(`I1. inspection d’un .docx lié sous le « Dossier des documents » : refus (CONFLICT), rien du fichier visé n’est rendu${IGNORE}`, i1);
});

/* -------------------------------------------------------------------- H. Le point d'abord */

describe('H. nouvelle version d’un modèle dans un espace partagé : la connexion au point est exigée avant toute lecture de la source', () => {
  afterEach(async () => {
    resetHooks();
    await nettoyer();
  });

  it('point injoignable, .doc sain sous la racine : refus du point (CONFLICT), chemin choisi jamais ouvert, aucune copie privée, convertisseur jamais lancé', async () => {
    const { a, templateId, dirA } = await montage();
    useConverter(banc.env.root);
    privateTmp = mk(join(banc.env.root, 'tmp-systeme'));
    restoreTmp = redirectTmp(privateTmp);
    const versions = (): number => rows<{ n: number }>(a, 'SELECT COUNT(*) AS n FROM document_template_versions WHERE template_id = ?', templateId)[0]!.n;
    const file = withWord(join(mk(join(dirA, 'files', 'documents', 'depot')), 'note-v2.doc'), 'motsain');
    // Témoin, point joignable : le même geste aboutit, par la copie contrôlée (une ouverture du chemin choisi, une copie privée).
    arm(file);
    await a.call('documents.importTemplateVersion', { templateId, sourcePath: file });
    expect(hook.opens).toBe(1);
    expect(privateCopies()).toHaveLength(1);
    expect(versions()).toBe(2);
    // Le point disparaît (poste hors ligne), même montage que `doc-modeles-deux-postes` (D-SD-15 B).
    banc.server!.closeAllConnections?.();
    await new Promise<void>((r) => banc.server!.close(() => r()));
    banc.server = null;
    const spawned = vi.spyOn(converterProcess, 'spawn');
    arm(file);
    const e = await rejected(a.call('documents.importTemplateVersion', { templateId, sourcePath: file }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/connect.*point/i) });
    expect(hook.opens).toBe(0);
    expect(privateCopies()).toEqual([]);
    expect(hook.converted).toEqual([]);
    expect(spawned).not.toHaveBeenCalled();
    expect(versions()).toBe(2);
    expect(leftovers()).toEqual([]);
  }, 120_000);
});
