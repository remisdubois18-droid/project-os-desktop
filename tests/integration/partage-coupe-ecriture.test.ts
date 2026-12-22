/**
 * Écriture d'un document sur un dossier partagé qui se coupe (D-490, ordre 3) : à chaque étape, la base et le dossier disent la même chose
 * une fois le dossier revenu. Un fichier que la base n'a pas retenu part, un fichier remplacé retrouve son ancien contenu, et ce que
 * quelqu'un a modifié entre-temps n'est jamais touché.
 */
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sharedFolders } from '../../src/backend/shared/folders';
import type { GestureName } from '../../src/backend/shared/gestures';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere } from '../../src/backend/shared/runner';
import { PENDING_WRITES_DIR, pendingWritesOf } from '../../src/backend/workspace/pending-writes';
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
  expect(Object.keys(contenu()).filter((f) => !connus.has(f) && !f.startsWith('modeles/')), etape).toEqual([]);
}
const retour = async () => {
  partage.muetA = null;
  partage.faitQuandMeme = false;
  partage.retour();
  await pendingWritesOf(app.requireSession()).settle(true);
  await app.call('documents.getFolder', {}); // « Contrôler le dossier »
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
  const t = await app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  await app.call('documents.setFolder', { folderPath: shared });
  partage = new PartageMuet(shared);
  sharedFolders.useProgram(partage.launch);
  Object.assign(SHARED_FOLDER_RULES, { chunkMs: 150, probeMs: 150, unreachableForMs: 0 });
});
afterEach(() => {
  delete SHARE_RUN_HOOKS.step;
  partage.retour();
  env.cleanup();
  sharedFolders.useProgram(launchHere);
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
      rmSync(vers, { recursive: true, force: true });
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
    Object.assign(SHARED_FOLDER_RULES, { batchMs: 300, chunkMs: 30_000, probeMs: 5_000 });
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
    Object.assign(SHARED_FOLDER_RULES, { batchMs: 150 });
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
