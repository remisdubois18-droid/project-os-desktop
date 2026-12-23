/**
 * D234-CHANGEMENT-DOSSIER (UC-02, UC-42), étape b : essais **Windows réels** du changement du « Dossier des documents », sautés
 * ailleurs (avec leur raison). Ils n'ont jamais tourné : « non éprouvé sous Windows » jusqu'à la troisième recette Windows
 * (point 10 a de D-226 ; ORCH ajoute ce fichier aux fichiers de cette recette, point ouvert à ORCH 5 de la fiche).
 *
 * Hypothèses lues, non éprouvées : une jonction vers un dossier qui a une lettre est vue comme un lien par `lstat` de Node ; une
 * jonction ou un point de montage vers un volume sans lettre n'est pas vue comme un lien, son volume diffère et son chemin réel
 * ne se relève pas (`unletteredMount`, hypothèse de libuv de D-232, point 14). La liste de l'ancien dossier relève donc le genre
 * de chaque élément par `lstat`, jamais par la liste du dossier (qui donnerait pour un lien tout point de reprise).
 *
 * - jonction à la place du dossier d'un document, dans l'ancien dossier puis dans le nouveau : refusée, rien lu ni écrit à travers ;
 * - lien symbolique de fichier à la place d'une version : refusé ; sauté avec sa raison si ce poste refuse de le créer (`EPERM`) ;
 * - lien physique NTFS (second nom hors des racines) : « otherName », rien copié ;
 * - jonction posée à la place d'un dossier déjà relevé, entre la liste et la lecture (`FOLDER_CHANGE.beforeSource`) : refusée ;
 * - disque virtuel attaché sans lettre (`tests/helpers/d233-disque-virtuel.ts`, aide de la session 1c de D233, jamais recopiée ;
 *   avenant D-240 de D233, d'après la quatrième recette : un point de montage a un chemin réel lisible) :
 *   - monté par `mountvol` dans le dossier d'un document du nouveau dossier : **à sa place**, le changement réussit sans refus, les
 *     fichiers du document sont copiés dans le disque ;
 *   - sans point de montage, atteint par une **jonction** vers son volume à la place de ce dossier : refusé seul et sans note avant
 *     le changement ; noté et autorisable après « Changer quand même » ; reconnu au retour, fichiers manquants copiés dans le
 *     disque ; si Windows rend un chemin réel lisible pour cette jonction, l'essai échoue avec le fait observé (jamais sauté).
 *   Sautés avec leur raison (écrite au journal) si le poste ne le permet pas. Ces essais modifient la machine de la recette
 *   (disque virtuel, point de montage, jonction) ;
 * - mesure de durée (choix 17 de la fiche) : nombre de fichiers et durée écrits au journal, sans seuil.
 * Aucune variable d'environnement n'est lue côté produit : `FOLDER_CHANGE` est un réglage d'essai exporté.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { FOLDER_CHANGE } from '../../src/backend/shared/documents-copy';
import type { Binding, DocumentsFolderRefusal } from '../../src/core/contracts/api/documents';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { avecDisqueVirtuel, avecDisqueVirtuelParJonction, sauter } from '../helpers/d233-disque-virtuel';

/** Fichiers en clair sur le disque, comme ceux d'avant D-500 : ce sont leurs protections qui sont essayées ici. */
vi.mock('../../src/backend/workspace/document-contents', async (original) => ({ ...(await original<typeof import('../../src/backend/workspace/document-contents')>()), storesDocuments: () => false }));

const ON_WINDOWS = process.platform === 'win32';
const SECRET = 'CONTENU-TEMOIN-HORS-DES-RACINES';
const sh = (command: string, args: string[]) => spawnSync(command, args, { encoding: 'utf8' });

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let A: string;
let B: string;
let outside: string;
let d1: { id: string; version: string; title: string };
let d2: { id: string; version: string; title: string };
/** Jonctions posées par l'essai : retirées elles-mêmes (jamais leur cible) avant le retrait du dossier d'essai. */
const junctions: string[] = [];

interface Failure {
  code: string;
  details: { refused?: DocumentsFolderRefusal[]; refusedCount?: number; copied?: number } | undefined;
}
async function failureOf(p: Promise<unknown>): Promise<Failure | null> {
  try {
    await p;
    return null;
  } catch (e) {
    const err = e as { code?: string; details?: Failure['details'] };
    return { code: String(err.code), details: err.details };
  }
}
const setFolder = (folderPath: string | null, acceptRefused?: boolean) => app.call('documents.setFolder', acceptRefused === undefined ? { folderPath } : { folderPath, acceptRefused });
const currentFolder = async () => (await app.call('documents.getFolder', {})).folder;
/**
 * Retour vers `folder` depuis un dossier qui contient un disque monté (relecture de D-240) : la racine d'un volume NTFS peut porter
 * des dossiers du système illisibles même pour un administrateur (« System Volume Information ») ; la liste de l'ancien dossier les
 * refuse comme illisibles (limite écrite). Seuls de tels refus (ancien côté, illisible) sont admis, écrits au journal, puis le retour
 * se fait par « Changer quand même » ; tout autre refus fait échouer l'essai.
 */
async function retourVers(folder: string): Promise<void> {
  const f = await failureOf(setFolder(folder));
  if (f === null) {
    expect(await currentFolder()).toBe(folder);
    return;
  }
  const refus = refusedOf(f);
  console.log(`[d234-changement-dossier] retour vers l’ancien dossier : refus ${JSON.stringify(refus)}`);
  expect(f.code).toBe('CONFLICT');
  expect(refus.length).toBeGreaterThan(0);
  expect(refus.filter((r) => !(r.side === 'old' && r.cause === 'unreadable'))).toEqual([]);
  expect((await setFolder(folder, true)).folder).toBe(folder);
}
const inRoot = (root: string, rel: string) => join(root, ...rel.slice('files/documents/'.length).split('/'));
const under = (target: string) => (p: string) => p === target || p.startsWith(`${target}${sep}`);
const junction = (target: string, path: string): void => {
  symlinkSync(target, path, 'junction');
  junctions.push(path);
};
const generate = async (title: string) => {
  const g = await app.call('documents.generate', { projectId, templateId, title });
  return { id: g.document.item.id, version: g.version.relativePath, title };
};
/** Fichiers ordinaires sous `root`, sans suivre de lien ni de jonction. */
function regularFiles(root: string): string[] {
  const out: string[] = [];
  if (!existsSync(root)) return out;
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      const st = lstatSync(p);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(p);
      else if (st.isFile()) out.push(p);
    }
  };
  walk(root);
  return out;
}
const expectNoSecretIn = (root: string) => {
  for (const f of regularFiles(root)) expect(readFileSync(f, 'utf8').includes(SECRET), f).toBe(false);
};
const refusedOf = (f: Failure | null) => f?.details?.refused ?? [];

beforeEach(async () => {
  if (!ON_WINDOWS) return;
  env = testEnv();
  app = env.makeApp();
  A = join(env.root, 'partage-A');
  B = join(env.root, 'partage-B');
  outside = join(env.root, 'hors-des-racines');
  for (const d of [A, B, outside]) mkdirSync(d, { recursive: true });
  writeFileSync(join(outside, 'secret.txt'), SECRET);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  d1 = await generate('Doc un');
  d2 = await generate('Doc deux');
  await setFolder(A);
});
afterEach(() => {
  if (!ON_WINDOWS) return;
  for (const key of ['beforeSource', 'beforeCopy', 'beforeRecheck', 'afterCreate', 'betweenFiles'] as const) delete FOLDER_CHANGE[key];
  for (const path of junctions.splice(0).reverse()) sh('cmd', ['/d', '/c', 'rmdir', path]); // la jonction elle-même, jamais sa cible
  env.cleanup();
});

describe.skipIf(!ON_WINDOWS)('Windows réel : changement du dossier des documents sans lien (non éprouvé sous Windows jusqu’à la troisième recette)', () => {
  it('jonction à la place du dossier d’un document, dans l’ancien dossier : refusée, rien lu au-delà, le reste copié', async () => {
    const folder = join(A, d1.id);
    const away = join(outside, 'dossier-du-document');
    renameSync(folder, away);
    writeFileSync(join(away, 'versions', 'piege.txt'), SECRET);
    junction(away, folder);
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(refusedOf(f)).toEqual(expect.arrayContaining([expect.objectContaining({ side: 'old', cause: 'link', holdsRecorded: true, label: 'Dossier du document « Doc un »' })]));
    expect(existsSync(join(B, d1.id))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expectNoSecretIn(B);
    expect(await currentFolder()).toBe(A);
  });

  it('jonction à la place du dossier d’un document, dans le nouveau dossier : refusée, rien créé ni écrit à travers', async () => {
    const witness = join(outside, 'temoin-dossier');
    mkdirSync(witness);
    junction(witness, join(B, d1.id));
    const f = await failureOf(setFolder(B));
    expect(readdirSync(witness)).toEqual([]);
    expect(f?.code).toBe('CONFLICT');
    expect(refusedOf(f)).toEqual(expect.arrayContaining([expect.objectContaining({ side: 'new', cause: 'link', holdsRecorded: true, label: 'Dossier du document « Doc un »' })]));
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
    expect(await currentFolder()).toBe(A);
  });

  it('lien symbolique de fichier à la place d’une version : refusé, rien n’en est lu (sauté avec sa raison si ce poste refuse de créer le lien)', async (ctx) => {
    const v1 = inRoot(A, d1.version);
    unlinkSync(v1);
    try {
      symlinkSync(join(outside, 'secret.txt'), v1, 'file');
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code !== 'EPERM' && code !== 'EACCES') throw e;
      sauter(ctx, `ce poste refuse de créer un lien symbolique de fichier (${code}) : mode développeur ou droits d’administrateur absents`);
    }
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(refusedOf(f)).toEqual(expect.arrayContaining([expect.objectContaining({ side: 'old', cause: 'link', holdsRecorded: true })]));
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expectNoSecretIn(B);
  });

  it('lien physique NTFS (second nom hors des racines) : « otherName », rien copié', async () => {
    linkSync(inRoot(A, d1.version), join(outside, 'second-nom.docx'));
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(refusedOf(f)).toEqual(expect.arrayContaining([expect.objectContaining({ side: 'old', cause: 'otherName', holdsRecorded: true })]));
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expect(existsSync(inRoot(B, d2.version))).toBe(true);
  });

  it('jonction posée à la place d’un dossier déjà relevé, entre la liste et la lecture : refusée, rien du témoin copié', async () => {
    const folder = join(A, d1.id);
    const v1 = inRoot(A, d1.version);
    const decoy = join(outside, 'dossier-echange');
    const decoyFile = join(decoy, relative(folder, v1));
    mkdirSync(dirname(decoyFile), { recursive: true });
    writeFileSync(decoyFile, SECRET);
    let swaps = 0;
    FOLDER_CHANGE.beforeSource = (source) => {
      if (swaps > 0 || !under(folder)(source)) return;
      swaps += 1;
      renameSync(folder, join(outside, 'dossier-garde'));
      junction(decoy, folder);
    };
    const f = await failureOf(setFolder(B));
    expect(f?.code).toBe('CONFLICT');
    expect(swaps).toBe(1);
    expect(refusedOf(f)).toEqual(expect.arrayContaining([expect.objectContaining({ side: 'old', cause: 'link', holdsRecorded: true, label: 'Dossier du document « Doc un »' })]));
    expect(existsSync(inRoot(B, d1.version))).toBe(false);
    expectNoSecretIn(B);
    expect(await currentFolder()).toBe(A);
  });

  it('disque virtuel sans lettre monté par mountvol dans le dossier d’un document du nouveau dossier (chemin réel lisible) : à sa place, aucun refus, fichiers copiés dans le disque', async (ctx) => {
    const mount = join(B, d1.id);
    mkdirSync(mount);
    await avecDisqueVirtuel(ctx, mount, async (disque) => {
      // Avenant D-240 : le point de montage est à sa place ; le changement réussit sans « Changer quand même », rien n'est à autoriser.
      const f = await failureOf(setFolder(B));
      expect(f, `fait observé : ${disque.releve}`).toBeNull();
      expect(await currentFolder()).toBe(B);
      expect((await app.call('workspace.mounts')).refused).toEqual([]);
      // Les fichiers du document sont copiés dans le disque (volume du disque, pas celui du nouveau dossier), les autres à côté.
      expect(readFileSync(inRoot(B, d1.version)).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
      expect(statSync(inRoot(B, d1.version), { bigint: true }).dev).toBe(statSync(mount, { bigint: true }).dev);
      expect(statSync(inRoot(B, d1.version), { bigint: true }).dev).not.toBe(statSync(B, { bigint: true }).dev);
      expect(existsSync(inRoot(B, d2.version))).toBe(true);
      // Retour dans l'ancien dossier avant le démontage : plus rien n'est lu sur le disque.
      await retourVers(A);
    });
  }, 240_000);

  it('disque virtuel sans lettre ni point de montage, atteint par une jonction vers son volume, à la place du dossier d’un document du nouveau dossier : refusé seul et sans note ; « Changer quand même » : noté, autorisé ; ancien puis nouveau : fichiers copiés dans le disque', async (ctx) => {
    const mount = join(B, d1.id);
    const path = `files/documents/${d1.id}`;
    // Variante sans point de montage de l'aide commune (avenant D-240) : la jonction crée le dossier ; retirée par `rmdir`, toujours.
    await avecDisqueVirtuelParJonction(ctx, mount, async (disque) => {
      // L'hypothèse de libuv, à éprouver ici : si Windows rend un chemin réel lisible, l'essai échoue avec le fait observé (jamais sauté).
      expect(disque.cheminReel, `fait observé, contraire à l’hypothèse « chemin réel illisible » : ${disque.releve}`).toBeNull();
      // a. Avant le changement : refusé seul, rien écrit dans le disque, le reste copié ; la rubrique ne le propose pas.
      const f = await failureOf(setFolder(B));
      expect(f?.code).toBe('CONFLICT');
      expect(refusedOf(f)).toEqual(expect.arrayContaining([expect.objectContaining({ side: 'new', cause: 'unletteredMount', holdsRecorded: true, label: 'Dossier du document « Doc un »' })]));
      expect(existsSync(inRoot(B, d1.version))).toBe(false);
      expect(existsSync(inRoot(B, d2.version))).toBe(true);
      expect((await app.call('workspace.mounts')).refused).toEqual([]);
      // b. « Changer quand même » : le dossier est en usage, la rubrique le montre, l'autorisation réussit.
      expect((await setFolder(B, true)).folder).toBe(B);
      expect((await app.call('workspace.mounts')).refused).toEqual([expect.objectContaining({ place: 'documents', path })]);
      const allowed = await app.call('workspace.allowMount', { place: 'documents', path, acknowledged: true });
      expect(allowed.allowed).toEqual([expect.objectContaining({ place: 'documents', path })]);
      // c. Retour à l'ancien dossier, puis au nouveau : autorisation reconnue, fichiers manquants copiés dans le disque.
      await retourVers(A);
      const r = await setFolder(B);
      expect(r.folder).toBe(B);
      expect(r.missing).toBe(0);
      expect(readFileSync(inRoot(B, d1.version)).equals(readFileSync(inRoot(A, d1.version)))).toBe(true);
      // Retour dans l'ancien dossier avant le retrait de la jonction : plus rien n'est lu sur le disque.
      await retourVers(A);
    });
  }, 240_000);

  it('mesure de durée (sans seuil) : nombre de fichiers et durée du changement écrits au journal', async () => {
    for (let i = 0; i < 10; i += 1) await generate(`Doc de mesure ${i + 1}`);
    const start = process.hrtime.bigint();
    const r = await setFolder(B);
    const ms = Number((process.hrtime.bigint() - start) / 1_000_000n);
    expect(r.folder).toBe(B);
    expect(r.missing).toBe(0);
    expect(r.copied).toBeGreaterThan(0);
    // Mesure demandée par la fiche (choix 17) : écrite au journal de la recette, jamais comparée à un seuil.
    console.log(`D234-CHANGEMENT-DOSSIER, mesure : ${r.copied} fichiers copiés et vérifiés en ${ms} ms (disque local, ${process.platform}).`);
  }, 180_000);
});
