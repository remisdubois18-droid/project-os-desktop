/**
 * D234-CHANGEMENT-DOSSIER (UC-02, UC-42 ; fonction touchée : réglage « Dossier des documents » de P4B, UC-25 et UC-27) —
 * changer le « Dossier des documents » sans jamais lire ni écrire à travers un lien.
 *
 * Étape a : seulement les cas qui passent par l'API publique (application réelle, `documents.setFolder`, liens réels,
 * aucun import de `FOLDER_CHANGE`). Les cas marqués « [attend l’étape b] » sont **rouges** tant que `changeFolder`
 * n'a pas été réécrit (étape b de la fiche) : ils ne sont rouges que par leurs assertions, jamais rendus verts
 * artificiellement. Les témoins de la conduite d'aujourd'hui (14, 15, 16, 25, 27) sont verts avant et après.
 * Les cas qui passent par `FOLDER_CHANGE`, `COPY_PLACE` ou `NO_FOLLOW_OPEN` (9, 10 b, 18 à 23) sont écrits à l'étape b.
 *
 * Un fichier ou un dossier témoin **hors** des deux racines n'est jamais lu ni écrit : son contenu n'apparaît nulle part
 * dans le nouveau dossier, et un dossier témoin reste vide. Liens réels sous Linux ; ignorés avec la raison dans le titre
 * là où ce poste refuse un lien, ou sous le superutilisateur pour les cas de droits.
 */
import {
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
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { AppSettingsStore } from '../../src/backend/app/settings';
import type { Binding, DocumentsFolderRefusal } from '../../src/core/contracts/api/documents';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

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
const RED = '[attend l’étape b] ';
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const SECRET = 'CONTENU-TEMOIN-HORS-DES-RACINES';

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
      for (const root of [A, B, dir, outside]) expect(t.includes(root)).toBe(false);
    }
  }
}
const generate = async (title: string) => {
  const g = await app.call('documents.generate', { projectId, templateId, title });
  return { id: g.document.item.id, version: g.version.relativePath, working: g.document.workingPath!, title };
};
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
  it.skipIf(NO_LINK)(`${RED}(1) une version remplacée par un lien de fichier : rien n’en est lu, listée, réglage gardé, le reste copié${IGNORE}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    unlinkSync(v1);
    symlinkSync(join(outside, 'secret.txt'), v1);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true });
    expect(f?.details?.refusedCount).toBeGreaterThanOrEqual(1);
    expect(await currentFolder()).toBe(A);
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(readFileSync(inRoot(B, d2.version)).equals(readFileSync(inRoot(A, d2.version)))).toBe(true);
    expectNoSecretIn(B);
  });

  it.skipIf(NO_LINK)(`${RED}(2) même cas, puis « Changer quand même » : changement fait, refus et manquants dits, trace sans chemin ni titre${IGNORE}`, async () => {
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

  it.skipIf(NO_LINK)(`${RED}(3) le dossier d’un document remplacé par un lien vers un dossier hors des racines : rien lu au-delà, listé, le reste copié${IGNORE}`, async () => {
    await intoA();
    const folder = join(A, d1.id);
    const away = join(outside, 'dossier-du-document');
    renameSync(folder, away);
    writeFileSync(join(away, 'versions', 'piege.txt'), SECRET);
    symlinkSync(away, folder, 'dir');
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true });
    expect(existsSync(join(B, d1.id))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expectNoSecretIn(B);
  });

  it.skipIf(NO_LINK)(`${RED}(4) « modeles » remplacé par un lien : les modèles listés, rien lu${IGNORE}`, async () => {
    await intoA();
    const away = join(outside, 'modeles-ailleurs');
    renameSync(join(A, 'modeles'), away);
    symlinkSync(away, join(A, 'modeles'), 'dir');
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true });
    expect(existsSync(inRoot(B, templateRel))).toBe(false);
    expect(existsSync(join(B, 'modeles'))).toBe(false);
    expect(existsSync(inRoot(B, d1.version))).toBe(true);
  });

  it(`${RED}(5) un fichier à second nom (lien physique hors des racines) : « otherName », rien copié`, async () => {
    await intoA();
    linkSync(inRoot(A, d1.version), join(outside, 'second-nom.docx'));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'otherName', holdsRecorded: true });
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
  });

  it.skipIf(NO_RIGHTS)(`${RED}(10 a) un fichier sans droit de lecture dès le départ : listé « illisible », les autres copiés${IGNORE_RIGHTS}`, async () => {
    await intoA();
    const v1 = inRoot(A, d1.version);
    withoutRights(v1, 0o000);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`${RED}(11) un élément refusé qui ne contient rien d’enregistré : changement sans confirmation, élément listé${IGNORE}`, async () => {
    await intoA();
    symlinkSync(join(outside, 'secret.txt'), join(A, d1.id, 'versions', 'piece-jointe.docx'));
    const r = await setFolder(B);
    expect(r.folder).toBe(B);
    expectRefused(r.refused, { side: 'old', cause: 'link', holdsRecorded: false });
    expect(r.refusedCount).toBe(1);
    expect(r.missing).toBe(0);
    expectNoSecretIn(B);
  });

  it.skipIf(NO_LINK)(`${RED}(12) recommencer après correction : déjà copiés « déjà présents à l’identique », le reste copié, le réglage change${IGNORE}`, async () => {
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

  it.skipIf(NO_LINK)(`${RED}(13) retour dans l’espace avec une version refusée absente de l’espace : VALIDATION avec la liste ; acceptRefused sans effet${IGNORE}`, async () => {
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

  it.skipIf(NO_RIGHTS)(`${RED}(28) le dossier d’un document sans droit de lecture : refusé, listé avec holdsRecorded d’après la base, le reste copié${IGNORE_RIGHTS}`, async () => {
    await intoA();
    withoutRights(join(A, d1.id), 0o300);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'unreadable', holdsRecorded: true });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });
});

describe('D234 — côté nouveau dossier (API publique)', () => {
  it.skipIf(NO_LINK)(`${RED}(6) le dossier d’un document connu est un lien vers un dossier témoin : rien n’est créé ni écrit à travers${IGNORE}`, async () => {
    await intoA();
    symlinkSync(join(outside, 'temoin-dossier'), join(B, d1.id), 'dir');
    const f = await failureOf(setFolder(B));
    expect(readdirSync(join(outside, 'temoin-dossier'))).toEqual([]);
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'link', holdsRecorded: true });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`${RED}(7) la cible est un lien de fichier (mort, puis vers un fichier témoin) : jamais « déjà présente », jamais lue ni remplacée, listée${IGNORE}`, async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    mkdirSync(join(target, '..'), { recursive: true });
    // Lien mort.
    symlinkSync(join(outside, 'absent.docx'), target);
    let f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'link', holdsRecorded: true });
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

  it(`${RED}(8) la cible a un second nom : refusée, jamais « déjà présente »`, async () => {
    await intoA();
    const target = inRoot(B, d1.version);
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, readFileSync(inRoot(A, d1.version)));
    linkSync(target, join(outside, 'second-nom-cible.docx'));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'otherName', holdsRecorded: true });
    expect(await currentFolder()).toBe(A);
  });

  it(`${RED}(26) le dossier d’un document est un fichier ordinaire là où un dossier est attendu : refusé, listé, le reste copié`, async () => {
    await intoA();
    writeFileSync(join(B, d1.id), 'pas un dossier');
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'new', cause: 'notRegular', holdsRecorded: true });
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(readFileSync(join(B, d1.id), 'utf8')).toBe('pas un dossier');
    expect(await currentFolder()).toBe(A);
  });

  it.skipIf(NO_LINK)(`${RED}(17) après « Changer quand même » avec un lien de dossier côté nouveau : même dossier sans copie ; retour à l’ancien lisible ; après correction, les manquants copiés${IGNORE}`, async () => {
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
    // Retour à l'ancien dossier : ses fichiers y sont restés, les documents sont lisibles.
    const back = await setFolder(A);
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
  it.skipIf(NO_LINK)(`${RED}(24 a) espace → B avec « Changer quand même » (B/<id> est un lien), puis retour dans l’espace : sans confirmation${IGNORE}`, async () => {
    symlinkSync(join(outside, 'temoin-dossier'), join(B, d1.id), 'dir');
    const r = await setFolder(B, true);
    expect(r.folder).toBe(B);
    expectRefused(r.refused, { side: 'new', cause: 'link' });
    expect(readdirSync(join(outside, 'temoin-dossier'))).toEqual([]);
    const back = await setFolder(null);
    expect(back.folder).toBeNull();
    expect((await app.call('documents.get', { documentId: d1.id })).versions[0]!.intact).toBe(true);
  });

  /** B (en usage) dont le dossier d'un document est devenu un lien ; A contient déjà les fichiers de ce dossier. */
  async function bWithLinkAndAFilled(): Promise<void> {
    await setFolder(B);
    cpSync(B, A, { recursive: true });
    const away = join(outside, 'b-dossier-du-document');
    renameSync(join(B, d1.id), away);
    symlinkSync(away, join(B, d1.id), 'dir');
  }

  it.skipIf(NO_LINK)(`${RED}(24 b) B → A, A contient déjà au même contenu les fichiers de l’élément refusé : changement sans acceptRefused${IGNORE}`, async () => {
    await bWithLinkAndAFilled();
    const r = await setFolder(A);
    expect(r.folder).toBe(A);
    expectRefused(r.refused, { side: 'old', cause: 'link', holdsRecorded: false });
  });

  it.skipIf(NO_LINK)(`${RED}(24 c) même cas, une version de A d’un autre contenu que la base : CONFLICT, holdsRecorded${IGNORE}`, async () => {
    await bWithLinkAndAFilled();
    const inA = inRoot(A, d1.version);
    chmodSync(inA, 0o644);
    writeFileSync(inA, 'autre contenu');
    const f = await failureOf(setFolder(A));
    expect(f?.code).toBe('CONFLICT');
    expectRefused(f?.details?.refused, { side: 'old', cause: 'link', holdsRecorded: true });
    expect(await currentFolder()).toBe(B);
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
