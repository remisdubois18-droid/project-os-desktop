/**
 * Écriture d'un document sur un dossier partagé qui se coupe (D-490, ordre 3) : à chaque étape, la base et le dossier disent la même chose
 * une fois le dossier revenu. Un fichier que la base n'a pas retenu part, un fichier remplacé retrouve son ancien contenu, et ce que
 * quelqu'un a modifié entre-temps n'est jamais touché.
 */
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sharedFolders } from '../../src/backend/shared/folders';
import type { GestureName } from '../../src/backend/shared/gestures';
import { FOLDER_ID } from '../../src/backend/shared/inspect';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { PENDING_WRITES_DIR, PENDING_WRITES_RULES, pendingWritesOf, type PendingLine } from '../../src/backend/workspace/pending-writes';
import { DIGEST_REUSE } from '../../src/backend/modules/documents/service-support';
import { SET_ASIDE_DIR } from '../../src/backend/workspace/orphan-files';
import { SHARE_RUN_HOOKS } from '../../src/backend/workspace/share-run';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import { PartageMuet } from '../helpers/partage-muet';

const NOTE = join(CORPUS_DIR, 'texte', 'note.odt');
const rules = { ...SHARED_FOLDER_RULES };
let env: TestEnv;
let app: BackendApp;
let ws: string;
let shared: string;
let projectId: string;
let templateId: string;
let partage: PartageMuet;

const refus = (p: Promise<unknown>): Promise<any> => p.then(() => null, (e: unknown) => e);
/** Fichiers du partage : nom et contenu. */
const contenu = (): Record<string, string> =>
  Object.fromEntries(
    (readdirSync(shared, { recursive: true, withFileTypes: true }))
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name))
      .sort()
      .map((p) => [relative(shared, p), readFileSync(p).toString('base64')]),
  );
const dossiers = (): string[] => readdirSync(shared, { recursive: true, withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => relative(shared, join(e.parentPath, e.name))).sort();
const carnet = (): string[] => (existsSync(join(ws, PENDING_WRITES_DIR)) ? readdirSync(join(ws, PENDING_WRITES_DIR)) : []);
const documents = () => app.call('documents.list', { projectId });
const produire = (title = 'Doc') => app.call('documents.generate', { projectId, templateId, title });
const nouvelleVersion = (documentId: string) => app.call('documents.importVersion', { documentId, sourcePath: NOTE, note: 'V2' });
/** Chaque version que la base connaît est là, intacte ; le partage ne porte rien d'autre que ce qu'elle connaît. */
async function daccord(etape: string): Promise<void> {
  const connus = new Set<string>();
  for (const d of await documents()) {
    const detail = await app.call('documents.get', { documentId: d.item.id });
    expect(detail.versions.every((v) => v.intact), etape).toBe(true);
    expect(detail.workingCopy, etape).toBe('unchanged');
    for (const v of detail.versions) connus.add(relative(shared, v.absolutePath));
    if (detail.workingPath) connus.add(relative(shared, detail.workingPath));
  }
  expect(Object.keys(contenu()).filter((f) => !connus.has(f) && !/^modeles[\\/]/.test(f)), etape).toEqual([]);
}
const regler = () => pendingWritesOf(app.requireSession()).settle(true);
const retour = async () => {
  partage.muetA = null;
  partage.faitQuandMeme = false;
  await partage.revenu();
  await pendingWritesOf(app.requireSession()).settle(true);
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'ws');
  shared = join(env.root, 'partage');
  mkdirSync(shared);
  await app.call('workspace.create', { directory: ws, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  // Modèle rangé dans le dossier commun : il se relit à chaque document neuf.
  await app.call('documents.setFolder', { folderPath: shared });
  const t = await app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  partage = new PartageMuet(shared);
  sharedFolders.useProgram(partage.launch);
  partage.attenteCourte(150);
  Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
});
afterEach(() => {
  delete SHARE_RUN_HOOKS.step;
  partage.retire();
  env.cleanup();
  Object.assign(SHARED_FOLDER_RULES, rules);
});

describe('serveur muet pendant l’enregistrement', () => {
  const gestes: GestureName[] = ['lookAtLevels', 'readWhole', 'stage', 'publish'];
  const cas = gestes.flatMap((g) => [false, true].map((fait) => [g, fait] as const));

  it.each(cas)('nouveau document, « %s » sans réponse (fait quand même : %s) : dit, puis rien de trop au retour', async (muetA, faitQuandMeme) => {
    await produire('Témoin');
    const avant = contenu();
    const places = dossiers();
    Object.assign(partage, { muetA, faitQuandMeme });
    const e = await refus(produire());
    expect(e?.message).toMatch(/injoignable|ne répond/);
    await retour();
    expect(await documents()).toHaveLength(1);
    expect(contenu()).toEqual(avant);
    expect(dossiers()).toEqual(places);
    expect(carnet()).toEqual([]);
    await produire();
    await daccord('après');
  });

  it.each(cas)('nouvelle version, « %s » sans réponse (fait quand même : %s) : l’ancien contenu revient', async (muetA, faitQuandMeme) => {
    const { item } = (await produire()).document;
    const avant = contenu();
    Object.assign(partage, { muetA, faitQuandMeme });
    expect((await refus(nouvelleVersion(item.id)))?.message).toMatch(/injoignable|ne répond/);
    await retour();
    expect(contenu()).toEqual(avant);
    await daccord('retour');
    await nouvelleVersion(item.id);
    expect((await app.call('documents.get', { documentId: item.id })).versions).toHaveLength(2);
    await daccord('après');
  });
});

describe('application arrêtée net pendant l’enregistrement', () => {
  /** Ce que le disque porterait si l'application s'arrêtait à cette étape. */
  async function arretA(etape: string, geste: () => Promise<unknown>): Promise<void> {
    const copie = join(env.root, 'copie');
    SHARE_RUN_HOOKS.step = (step) => {
      if (step !== etape || existsSync(copie)) return;
      cpSync(ws, join(copie, 'ws'), { recursive: true, filter: (p) => !/lock/i.test(relative(ws, p)) });
      cpSync(shared, join(copie, 'partage'), { recursive: true, preserveTimestamps: true });
    };
    await geste();
    delete SHARE_RUN_HOOKS.step;
    await app.call('workspace.close', {});
    for (const [de, vers] of [['ws', ws], ['partage', shared]] as const) {
      // Le dossier lui-même reste : recréé, ce ne serait plus celui où l'écriture a commencé.
      for (const nom of readdirSync(vers)) rmSync(join(vers, nom), { recursive: true, force: true });
      cpSync(join(copie, de), vers, { recursive: true, preserveTimestamps: true });
    }
    await app.call('workspace.open', { directory: ws });
    await vi.waitFor(() => expect(carnet()).toEqual([]), { timeout: 5_000 });
  }

  it.each([['noted', 1], ['staged', 1], ['published', 1], ['committed', 2]] as const)('après « %s » : %i document(s), et rien d’autre dans le dossier', async (etape, attendus) => {
    await produire('Témoin');
    await arretA(etape, () => produire());
    expect(await documents()).toHaveLength(attendus);
    await daccord(etape);
  });

  it.each([['noted', 1], ['staged', 1], ['published', 1], ['committed', 2]] as const)('nouvelle version, après « %s » : %i version(s), copie de travail en accord', async (etape, attendues) => {
    const { item } = (await produire()).document;
    const avant = contenu();
    await arretA(etape, () => nouvelleVersion(item.id));
    expect((await app.call('documents.get', { documentId: item.id })).versions).toHaveLength(attendues);
    if (attendues === 1) expect(contenu()).toEqual(avant);
    await daccord(etape);
  });
});

it('fichier modifié par quelqu’un avant le retour : laissé tel quel, et dit au Journal', async () => {
  const doc = (await produire()).document;
  Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
  await refus(nouvelleVersion(doc.item.id));
  appendFileSync(doc.workingPath!, 'ajout de Marie');
  const garde = readFileSync(doc.workingPath!);
  await retour();
  expect(readFileSync(doc.workingPath!).equals(garde)).toBe(true);
  const [ligne] = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'shared_write_left'");
  expect(JSON.parse(ligne!.data).summary).toMatch(/laissé tel quel/);
  expect(carnet()).toEqual([]);
});

describe('opération en plusieurs étapes', () => {
  type Appel = (method: string, params?: unknown) => Promise<any>;
  const serie = async (options = {}) => {
    const lot = await lotOf<Appel>(app, options);
    return lot(async (call) => {
      for (let i = 1; i <= 5; i++) await call('documents.generate', { projectId, templateId, title: `Série ${i}` });
    });
  };

  it('cinq documents sur un serveur lent : tous enregistrés, alors que l’ensemble dure plus que le silence toléré', async () => {
    // Une soixantaine de gestes à 60 ms. Le silence toléré reste vingt fois plus long qu'un geste : une machine chargée n'est pas un serveur muet.
    Object.assign(SHARED_FOLDER_RULES, { batchMs: 1_200, chunkMs: 30_000, probeMs: 5_000 });
    partage.delaiMs = 60;
    const debut = Date.now();
    await serie();
    expect(Date.now() - debut).toBeGreaterThan(SHARED_FOLDER_RULES.batchMs * 2);
    partage.delaiMs = 0;
    expect(await documents()).toHaveLength(5);
    await vi.waitFor(() => expect(carnet()).toEqual([]));
    await daccord('série');
  });

  it('annulée après le dernier document : aucun fichier n’en reste', async () => {
    const doc = (await produire('Témoin')).document;
    const avant = contenu();
    const places = dossiers();
    await expect(serie({ cut: true })).rejects.toThrow(/Coupure simulée/);
    await vi.waitFor(() => expect(carnet()).toEqual([]));
    expect(await documents()).toHaveLength(1);
    expect(contenu()).toEqual(avant);
    expect(dossiers()).toEqual(places);
    // Le même document, écrit deux fois dans l'opération : la dernière écriture est défaite d'abord.
    const lot = await lotOf<Appel>(app, { cut: true });
    await expect(
      lot(async (call) => {
        for (let i = 0; i < 2; i++) await call('documents.importVersion', { documentId: doc.item.id, sourcePath: NOTE, note: `V${i + 2}` });
      }),
    ).rejects.toThrow(/Coupure simulée/);
    await vi.waitFor(() => expect(carnet()).toEqual([]));
    expect(contenu()).toEqual(avant);
    await daccord('annulée');
  });

  it('serveur muet au troisième document : tout est annulé, et le dossier est remis comme avant à son retour', async () => {
    const avant = contenu();
    let n = 0;
    SHARE_RUN_HOOKS.step = (step) => {
      if (step === 'staged' && ++n === 3) partage.muet = true;
    };
    await expect(serie()).rejects.toThrow(/injoignable|ne répond|annulé/);
    delete SHARE_RUN_HOOKS.step;
    expect(await documents()).toHaveLength(0);
    await retour();
    await vi.waitFor(() => expect(carnet()).toEqual([]));
    expect(contenu()).toEqual(avant);
  });
});

it('carnet : ni nom ni contenu en clair, et les droits du fichier remplacé reviennent avec lui', async () => {
  const doc = (await produire('Budget confidentiel')).document;
  const droits = statSync(doc.workingPath!).mode & 0o777;
  Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
  await refus(nouvelleVersion(doc.item.id));
  const [ligne] = carnet();
  for (const nom of readdirSync(join(ws, PENDING_WRITES_DIR, ligne!))) {
    const octets = readFileSync(join(ws, PENDING_WRITES_DIR, ligne!, nom));
    for (const clair of ['Budget', 'confidentiel', 'mimetype', 'odt']) expect(octets.includes(clair), nom).toBe(false);
  }
  await retour();
  expect(statSync(doc.workingPath!).mode & 0o777).toBe(droits);
});

it('copie de travail modifiée par quelqu’un juste avant d’être remplacée : jamais écrasée sans être gardée', async () => {
  const doc = (await produire()).document;
  let garde: Buffer | null = null;
  SHARE_RUN_HOOKS.step = (step) => {
    if (step !== 'staged' || garde !== null) return;
    appendFileSync(doc.workingPath!, 'ajout de Marie');
    garde = readFileSync(doc.workingPath!);
  };
  await refus(nouvelleVersion(doc.item.id));
  delete SHARE_RUN_HOOKS.step;
  expect(Object.values(contenu())).toContain(garde!.toString('base64'));
  expect(carnet()).toEqual([]);
  expect(Object.keys(contenu()).filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);
});

it('modèle importé dans un dossier qui se tait : dit, puis ni modèle ni fichier au retour', async () => {
  const avant = contenu();
  const importer = () => app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Autre', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
  expect((await refus(importer()))?.message).toMatch(/injoignable|ne répond/);
  await retour();
  expect(contenu()).toEqual(avant);
  expect(await app.call('documents.listTemplates', {})).toHaveLength(1);
  await importer();
  expect(Object.keys(contenu())).toHaveLength(Object.keys(avant).length + 1);
});

describe('réglage du carnet', () => {
  const absent = () => `${shared}-ailleurs`;
  /** Coupe `geste` après son arrivée sur le partage, puis rouvre l'Espace de travail pendant que le dossier n'est pas là. */
  async function rouvertSansDossier(geste: () => Promise<unknown>, vide: boolean): Promise<void> {
    Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
    expect(await refus(geste())).not.toBeNull();
    partage.muetA = null;
    partage.faitQuandMeme = false;
    await partage.revenu();
    await app.call('workspace.close', {});
    renameSync(shared, absent());
    // Point de montage vide, ou lecteur relié à un autre partage.
    if (vide) mkdirSync(shared);
    await app.call('workspace.open', { directory: ws });
    await regler();
    expect(carnet()).toHaveLength(1);
    if (vide) rmSync(shared, { recursive: true });
    renameSync(absent(), shared);
    await regler();
  }

  it.each([['absent', false], ['vide', true]] as const)('dossier %s à la réouverture : rien n’est oublié, tout est remis à son retour', async (_nom, vide) => {
    const doc = (await produire()).document;
    const avant = contenu();
    await rouvertSansDossier(() => nouvelleVersion(doc.item.id), vide);
    expect(contenu()).toEqual(avant);
    expect(carnet()).toEqual([]);
    await rouvertSansDossier(() => produire('Autre'), vide);
    expect(contenu()).toEqual(avant);
    expect(carnet()).toEqual([]);
    await daccord('retour');
  });

  it('ancienne copie du serveur un moment à la même place : rien n’y est touché, et le vrai dossier est remis comme avant', async () => {
    const doc = (await produire()).document;
    const avant = contenu();
    Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
    await refus(nouvelleVersion(doc.item.id));
    Object.assign(partage, { muetA: null, faitQuandMeme: false });
    await partage.revenu();
    renameSync(shared, absent());
    cpSync(absent(), shared, { recursive: true, preserveTimestamps: true });
    writeFileSync(doc.workingPath!, 'copie ancienne');
    const miroir = contenu();
    await regler();
    expect(contenu()).toEqual(miroir);
    expect(carnet()).toHaveLength(1);
    rmSync(shared, { recursive: true });
    renameSync(absent(), shared);
    await regler();
    expect(contenu()).toEqual(avant);
    expect(carnet()).toEqual([]);
    expect(misDeCote()).toEqual([]);
  });


  /** Version coupée après son arrivée ; au retour, la date de création du dossier n'est plus celle qui a été notée. */
  async function dateQuiBouge(): Promise<string> {
    const doc = (await produire()).document;
    Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
    await refus(nouvelleVersion(doc.item.id));
    Object.assign(partage, { muetA: null, faitQuandMeme: false });
    await partage.revenu();
    const { lines } = pendingWritesOf(app.requireSession()) as unknown as { lines: Map<string, PendingLine> };
    for (const line of lines.values()) line.root = { ...line.root, born: '1' };
    await regler();
    return doc.item.id;
  }

  it('Samba sans « store dos attributes » : la date de création du dossier a bougé, tout est remis comme avant', async () => {
    const avant = FOLDER_ID.hasSerial;
    FOLDER_ID.hasSerial = true;
    try {
      const documentId = await dateQuiBouge();
      expect(carnet()).toEqual([]);
      await nouvelleVersion(documentId);
      await daccord('retour');
    } finally {
      FOLDER_ID.hasSerial = avant;
    }
  });

  it('dossier impossible à reconnaître : le document se lit, s’ouvre et s’exporte ; une nouvelle version dit pourquoi elle attend', async () => {
    const avant = FOLDER_ID.hasSerial;
    FOLDER_ID.hasSerial = false;
    try {
      const documentId = await dateQuiBouge();
      expect(carnet()).toHaveLength(1);
      const partagé = contenu();
      expect((await app.call('documents.previewFile', { documentId })).paragraphs.join()).toContain('Note');
      expect(existsSync((await app.call('documents.pathToOpen', { documentId })).path)).toBe(true);
      await app.call('documents.exportNative', { documentId, format: 'original', targetPath: join(env.root, 'ailleurs.odt') });
      expect(existsSync(join(env.root, 'ailleurs.odt'))).toBe(true);
      expect((await refus(nouvelleVersion(documentId))).message).toMatch(/n’est pas reconnu.*lire et exporter/);
      expect(contenu()).toEqual(partagé);
      await produire('Un autre');
      // Rien ne retient la personne dans ce dossier : le document part avec sa dernière version enregistrée ou sa copie de travail.
      const neuf = join(env.root, 'neuf');
      mkdirSync(neuf);
      await app.call('documents.setFolder', { folderPath: neuf, acceptRefused: true });
      expect((await app.call('documents.get', { documentId })).versions.every((v) => v.intact)).toBe(true);
      await regler();
      expect(carnet()).toEqual([]);
      await nouvelleVersion(documentId);
    } finally {
      FOLDER_ID.hasSerial = avant;
    }
  });

  it('dossier jamais reconnu, puis version enregistrée de nouveau sous le même nom : un changement de dossier l’emporte', async () => {
    const id = (await produire()).document.item.id;
    partage.muetA = 'publish';
    await refus(nouvelleVersion(id));
    // Un autre dossier est à la même place, avec les mêmes documents.
    cpSync(shared, `${shared}-copie`, { recursive: true });
    renameSync(shared, `${shared}-avant`);
    renameSync(`${shared}-copie`, shared);
    await retour();
    expect(carnet()).toHaveLength(1);
    await nouvelleVersion(id);
    expect(carnet()).toHaveLength(1);
    const versions = (await app.call('documents.get', { documentId: id })).versions;
    expect(versions).toHaveLength(2);
    const ailleurs = join(env.root, 'ailleurs');
    mkdirSync(ailleurs);
    expect(await app.call('documents.setFolder', { folderPath: ailleurs })).toMatchObject({ folder: ailleurs, missing: 0 });
    const ensuite = (await app.call('documents.get', { documentId: id })).versions;
    expect(ensuite.map((v) => [v.fileName, v.intact])).toEqual(versions.map((v) => [v.fileName, true]));
  });

  it('projet déplacé après une coupure : l’enregistrement coupé est réglé d’abord, sinon le déplacement attend', async () => {
    const doc = (await produire()).document;
    const redige = readFileSync(doc.workingPath!);
    Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
    await refus(nouvelleVersion(doc.item.id));
    Object.assign(partage, { muetA: null, faitQuandMeme: false });
    await partage.revenu();
    const dossier = join(env.root, 'projet');
    mkdirSync(dossier);
    const tenu = vi.spyOn(pendingWritesOf(app.requireSession()), 'reachable').mockReturnValue(false);
    expect((await refus(app.call('projectfolder.move', { projectId, folderPath: dossier }))).message).toMatch(/enregistrement coupé attend encore/);
    expect(readdirSync(dossier)).toEqual([]);
    tenu.mockRestore();
    await app.call('projectfolder.move', { projectId, folderPath: dossier });
    expect(carnet()).toEqual([]);
    const { workingPath, workingCopy } = await app.call('documents.get', { documentId: doc.item.id });
    expect(workingPath!.startsWith(dossier)).toBe(true);
    expect(workingCopy).toBe('unchanged');
    expect(readFileSync(workingPath!).equals(redige)).toBe(true);
  });

  it('dossier du document effacé par quelqu’un : la ligne n’attend pas pour rien', async () => {
    const doc = (await produire()).document;
    Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
    await refus(nouvelleVersion(doc.item.id));
    rmSync(join(shared, doc.item.id), { recursive: true });
    await retour();
    expect(carnet()).toEqual([]);
    // L'ancien contenu est celui d'une version enregistrée : rien à mettre de côté.
    expect(misDeCote()).toEqual([]);
  });

  const misDeCote = () => (existsSync(join(ws, SET_ASIDE_DIR)) ? readdirSync(join(ws, SET_ASIDE_DIR), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), 'utf8')) : []);
  /** Copie de travail au contenu que la base ne connaît pas, remplacée par une écriture coupée. */
  async function contenuInconnu(): Promise<string> {
    const doc = (await produire()).document;
    Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
    writeFileSync(doc.workingPath!, 'travail de Marie');
    await refus(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: NOTE, note: 'V2' }));
    partage.muetA = null;
    partage.faitQuandMeme = false;
    await partage.revenu();
    return doc.workingPath!;
  }
  const journal = () => app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'shared_write_left'").map((e) => (JSON.parse(e.data) as { summary: string }).summary);

  it.each(['dossier effacé', 'fichier modifié depuis'])('%s : le travail remplacé, que rien d’autre ne garde, est mis de côté et le Journal dit où', async (cas) => {
    const chemin = await contenuInconnu();
    if (cas === 'dossier effacé') rmSync(join(chemin, '..'), { recursive: true });
    else writeFileSync(chemin, 'encore autre chose');
    await regler();
    expect(carnet()).toEqual([]);
    expect(misDeCote()).toEqual(['travail de Marie']);
    expect(journal()).toEqual([expect.stringContaining(SET_ASIDE_DIR)]);
    if (cas !== 'dossier effacé') expect(readFileSync(chemin, 'utf8')).toBe('encore autre chose');
  });

  it('un autre dossier à la même place depuis plus de trente jours : la ligne se ferme, l’ancien contenu est gardé', async () => {
    const delai = PENDING_WRITES_RULES.otherFolderMs;
    try {
      await contenuInconnu();
      renameSync(shared, absent());
      await regler();
      expect(carnet()).toHaveLength(1);
      mkdirSync(shared);
      await regler();
      expect(carnet()).toHaveLength(1);
      PENDING_WRITES_RULES.otherFolderMs = -1;
      await regler();
      expect(carnet()).toEqual([]);
      expect(misDeCote()).toEqual(['travail de Marie']);
      expect(readdirSync(shared)).toEqual([]);
    } finally {
      PENDING_WRITES_RULES.otherFolderMs = delai;
    }
  });

  it('serveur coupé pendant le réglage : ce n’est pas un fichier tenu par un logiciel', async () => {
    await contenuInconnu();
    Object.assign(partage, { refus: (geste: string) => geste === 'undo', codeRefus: 'ENETUNREACH' });
    await regler();
    expect(carnet()).toHaveLength(1);
    expect(pendingWritesOf(app.requireSession()).stuckOn(() => true)).toBeNull();
    partage.codeRefus = 'EBUSY';
    await regler();
    expect(pendingWritesOf(app.requireSession()).stuckOn(() => true)).not.toBeNull();
  });

  it('réglage en cours : celui qui règle ensuite, ou lit, attend sa fin', async () => {
    const chemin = await contenuInconnu();
    partage.delaiMs = 40;
    void regler();
    await regler();
    expect(carnet()).toEqual([]);
    expect(readFileSync(chemin, 'utf8')).toBe('travail de Marie');
  });

  it('dossier du document remplacé par un lien : rien n’est touché de l’autre côté', async () => {
    const doc = (await produire()).document;
    Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
    await refus(nouvelleVersion(doc.item.id));
    const dehors = join(env.root, 'dehors');
    renameSync(join(shared, doc.item.id), dehors);
    symlinkSync(dehors, join(shared, doc.item.id));
    const lire = () => (readdirSync(dehors, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => [e.name, readFileSync(join(e.parentPath, e.name)).toString('base64')]).sort();
    const avant = lire();
    await regler();
    expect(lire()).toEqual(avant);
  });

  it('deux versions annulées, fichier d’abord tenu par un logiciel : défaites dans l’ordre, même en deux fois', async () => {
    const doc = (await produire()).document;
    const avant = contenu();
    const autre = join(CORPUS_DIR, 'texte', readdirSync(join(CORPUS_DIR, 'texte')).find((f) => f.endsWith('.odt') && f !== 'note.odt')!);
    const lot = await lotOf<(m: string, p: unknown) => Promise<unknown>>(app, { cut: true });
    let refuser = true;
    partage.refus = (geste) => refuser && geste === 'undo';
    await refus(
      lot(async (call) => {
        for (const sourcePath of [NOTE, autre]) await call('documents.importVersion', { documentId: doc.item.id, sourcePath, note: 'V' });
      }),
    );
    await regler();
    expect(carnet()).toHaveLength(2);
    expect((await refus(nouvelleVersion(doc.item.id)))?.message).toMatch(/pas encore remis en ordre/);
    refuser = false;
    await regler();
    expect(contenu()).toEqual(avant);
    expect(carnet()).toEqual([]);
  });

  it('ligne illisible un instant à l’ouverture : le document enregistré n’est jamais retiré', async () => {
    const copie = join(env.root, 'copie');
    SHARE_RUN_HOOKS.step = (step) => {
      if (step === 'committed') cpSync(join(ws, PENDING_WRITES_DIR), copie, { recursive: true });
    };
    const lignes = app.requireSession().db;
    const doc = (await produire()).document;
    delete SHARE_RUN_HOOKS.step;
    // Arrêt juste après la validation : la ligne et sa preuve sont encore là.
    const [id] = readdirSync(copie) as [string];
    lignes.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?)', `ecriture_partagee:${id}`, 'x');
    await app.call('workspace.close', {});
    const ligne = join(ws, PENDING_WRITES_DIR, id, 'ligne');
    cpSync(copie, join(ws, PENDING_WRITES_DIR), { recursive: true });
    const octets = readFileSync(ligne);
    writeFileSync(ligne, 'tenue');
    await app.call('workspace.open', { directory: ws });
    await app.call('workspace.close', {});
    writeFileSync(ligne, octets);
    await app.call('workspace.open', { directory: ws });
    await regler();
    expect(existsSync(doc.workingPath!)).toBe(true);
    await daccord('ouverture');
    expect(carnet()).toEqual([]);
  });

  it('essai manqué pendant une autre opération : la ligne se règle ensuite d’elle-même', async () => {
    const delai = PENDING_WRITES_RULES.retryMs;
    PENDING_WRITES_RULES.retryMs = 50;
    try {
      Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
      await refus(produire());
      partage.muetA = null;
      partage.faitQuandMeme = false;
      const lot = await lotOf<unknown>(app);
      await lot(async () => {
        partage.retour();
        await new Promise((fin) => setTimeout(fin, 150));
      });
      await vi.waitFor(() => expect(carnet()).toEqual([]));
    } finally {
      PENDING_WRITES_RULES.retryMs = delai;
    }
  });
});

describe('lire', () => {
  it('liste déjà lue : un relevé des fichiers, aucun contenu relu', async () => {
    for (let i = 0; i < 4; i++) await produire(`Doc ${i}`);
    await documents();
    // Une empreinte n'est gardée que d'un fichier posé depuis un moment.
    const ancien = new Date(Date.now() - 3_600_000);
    for (const f of Object.keys(contenu())) utimesSync(join(shared, f), ancien, ancien);
    const garde = DIGEST_REUSE.recentChangeMs;
    DIGEST_REUSE.recentChangeMs = -1;
    try {
      await documents();
      partage.gestes.length = 0;
      await documents();
      expect(partage.gestes.filter((g) => g === 'readWhole')).toEqual([]);
      expect(partage.gestes.length).toBeLessThan(6);
    } finally {
      DIGEST_REUSE.recentChangeMs = garde;
    }
  });

  it('pendant qu’un document s’enregistre : la liste attend, et ne dit rien de faux', async () => {
    const doc = (await produire()).document;
    partage.delaiMs = 20;
    let liste: Promise<{ workingCopy: string }> | null = null;
    SHARE_RUN_HOOKS.step = (step) => {
      if (step === 'published') liste ??= app.call('documents.get', { documentId: doc.item.id });
    };
    await nouvelleVersion(doc.item.id);
    delete SHARE_RUN_HOOKS.step;
    expect((await liste!).workingCopy).toBe('unchanged');
  });

  it('un fichier sans réponse parmi plusieurs lus de front : une opération d’un autre écran commence sans attendre', async () => {
    for (const nom of ['a', 'b', 'c', 'd']) await produire(nom);
    await app.call('workspace.close', {});
    await app.call('workspace.open', { directory: ws });
    let lectures = 0;
    Object.assign(SHARED_FOLDER_RULES, { chunkMs: 1_500 });
    partage.muetSi = (geste) => geste === 'readWhole' && ++lectures === 2;
    const liste = app.invoke('documents.list', { projectId });
    await vi.waitFor(() => expect(lectures).toBeGreaterThan(3));
    const debut = performance.now();
    const lot = await lotOf<unknown>(app);
    await lot(async () => undefined);
    expect(performance.now() - debut).toBeLessThan(1_000);
    partage.muetSi = null;
    partage.retour();
    await liste;
  });

  it('Espace de travail fermé pendant un enregistrement : c’est dit, et rien n’en reste à l’ouverture suivante', async () => {
    const avant = contenu();
    let fermeture: Promise<unknown> | null = null;
    SHARE_RUN_HOOKS.step = (step) => {
      if (step === 'staged') fermeture ??= app.requireSession().close() as unknown as Promise<unknown>;
    };
    expect(await refus(produire())).toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    await fermeture;
    delete SHARE_RUN_HOOKS.step;
    await app.call('workspace.close', {}).catch(() => undefined);
    await app.call('workspace.open', { directory: ws });
    await regler();
    expect(contenu()).toEqual(avant);
    expect(carnet()).toEqual([]);
  });

  it.each([0, 15, 30, 45, 60, 90])('fiche lue %s ms avant qu’un document s’enregistre : jamais un état entre les deux', async (ms) => {
    const doc = (await produire()).document;
    partage.delaiMs = 20;
    const fiche = app.call('documents.get', { documentId: doc.item.id });
    await new Promise((fin) => setTimeout(fin, ms));
    const ecrit = nouvelleVersion(doc.item.id);
    expect((await fiche).workingCopy).toBe('unchanged');
    await ecrit;
  });

  it('Espace de travail repris sur un autre poste : le document se lit encore, et rien n’est écrit ici', async () => {
    const doc = (await produire()).document;
    const session = app.requireSession();
    Object.defineProperty(session, 'lockLost', { get: () => true });
    const avant = readdirSync(ws, { recursive: true }).length;
    const vu = await app.call('documents.previewFile', { documentId: doc.item.id });
    expect(vu).toBeTruthy();
    expect(readdirSync(ws, { recursive: true }).length).toBe(avant);
  });
});
