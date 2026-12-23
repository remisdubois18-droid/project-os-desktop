/**
 * Projet, ou document, effacé définitivement pendant qu'une écriture coupée attend au carnet (D-490, D-379) : son contenu ne revient jamais
 * dans le dossier, et ne reste pas non plus sur ce poste.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere } from '../../src/backend/shared/runner';
import { unlinkSync } from '../../src/backend/util/fs';
import { SET_ASIDE_DIR } from '../../src/backend/workspace/orphan-files';
import { PENDING_WRITES_DIR, pendingWritesOf } from '../../src/backend/workspace/pending-writes';
import { onShares, SHARE_RUN_HOOKS } from '../../src/backend/workspace/share-run';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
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

const refus = (p: Promise<unknown>): Promise<any> => p.then(() => null, (e: unknown) => e);
const produire = async () => (await app.call('documents.generate', { projectId, templateId, title: 'Doc' })).document;
/** Fichiers du carnet, par ligne : la ligne elle-même, et les contenus gardés avec elle. */
const gardes = () => readdirSync(join(ws, PENDING_WRITES_DIR)).map((id) => readdirSync(join(ws, PENDING_WRITES_DIR, id)).sort());
const regler = () => pendingWritesOf(app.requireSession()).settle(true);
const retour = () => {
  Object.assign(partage, { muetA: null, faitQuandMeme: false });
  partage.retour();
};
const effacer = {
  async projet() {
    await app.call('projects.delete', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev });
    await app.call('trash.purgeProject', { projectId, confirmName: 'P' });
  },
  async document(id: string) {
    await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id }] });
  },
};
/** Copie de travail au contenu que la base ne connaît pas, remplacée par une écriture coupée. */
async function remplacementCoupe(faitQuandMeme: boolean) {
  const doc = await produire();
  writeFileSync(doc.workingPath!, 'travail de Marie');
  Object.assign(partage, { muetA: 'publish', faitQuandMeme });
  expect(await refus(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: NOTE, note: 'V2' }))).not.toBeNull();
  expect(gardes()).toEqual([expect.arrayContaining(['ligne', expect.stringMatching(/^ancien-/)])]);
  return doc;
}

it.each([
  ['projet', true],
  ['projet', false],
  ['document', true],
] as const)('%s effacé définitivement, remplacement fait quand même : %s : contenu parti du poste tout de suite, jamais remis dans le dossier', async (quoi, fait) => {
  const doc = await remplacementCoupe(fait);
  if (quoi === 'projet') await effacer.projet();
  else await effacer.document(doc.item.id);
  // Le dossier ne répond toujours pas.
  await vi.waitFor(() => expect(gardes()).toEqual([['ligne']]));
  retour();
  rmSync(doc.workingPath!, { force: true });
  await regler();
  expect(existsSync(doc.workingPath!)).toBe(false);
  expect(readdirSync(join(ws, PENDING_WRITES_DIR))).toEqual([]);
  expect(existsSync(join(ws, SET_ASIDE_DIR))).toBe(false);
  expect(app.requireSession().db.all("SELECT 1 AS x FROM events WHERE action = 'shared_write_left'")).toEqual([]);
});

it('retrait coupé, puis projet effacé : le fichier retiré ne revient pas', async () => {
  const doc = await produire();
  const s = app.requireSession();
  Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
  const retrait = onShares(s, () => {
    unlinkSync(doc.workingPath!);
    s.record({ projectId, entityKind: 'item', entityId: doc.item.id, action: 'updated' });
  });
  expect(await refus(Promise.resolve(retrait))).not.toBeNull();
  await vi.waitFor(() => expect(existsSync(doc.workingPath!)).toBe(false));
  await effacer.projet();
  retour();
  await regler();
  expect(existsSync(doc.workingPath!)).toBe(false);
  expect(readdirSync(join(ws, PENDING_WRITES_DIR))).toEqual([]);
});

it('application arrêtée juste après l’effacement : le contenu part à l’ouverture suivante', async () => {
  await remplacementCoupe(false);
  const soon = vi.spyOn(pendingWritesOf(app.requireSession()), 'eraseSoon').mockReturnValue(undefined);
  await effacer.projet();
  expect(soon).toHaveBeenCalled();
  expect(gardes()[0]).toHaveLength(2);
  await app.call('workspace.close', {});
  await app.call('workspace.open', { directory: ws });
  expect(gardes()).toEqual([['ligne']]);
  retour();
});

it('document encore là, un autre effacé : l’ancien contenu revient', async () => {
  const autre = await produire();
  const doc = await remplacementCoupe(true);
  await effacer.document(autre.item.id);
  retour();
  await regler();
  expect(readFileSync(doc.workingPath!, 'utf8')).toBe('travail de Marie');
});

it('contenu mis de côté après une coupure : il part avec le projet', async () => {
  const doc = await remplacementCoupe(true);
  retour();
  writeFileSync(doc.workingPath!, 'encore autre chose');
  await regler();
  const misDeCote = () => readdirSync(join(ws, SET_ASIDE_DIR), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  expect(misDeCote()).toHaveLength(1);
  await effacer.projet();
  await vi.waitFor(() => expect(misDeCote()).toEqual([]));
});

it('écriture locale impossible pendant l’effacement : rien ne s’arrête, l’Espace de travail s’ouvre, et le contenu part ensuite', async () => {
  await remplacementCoupe(false);
  const [id] = readdirSync(join(ws, PENDING_WRITES_DIR));
  // Disque plein, ou antivirus : la ligne ne peut pas être réécrite.
  const gene = join(ws, PENDING_WRITES_DIR, id!, 'ligne.neuf');
  mkdirSync(gene);
  const perdues = vi.fn();
  process.on('uncaughtException', perdues);
  try {
    await effacer.projet();
    await new Promise((fin) => setTimeout(fin, 50));
    await app.call('workspace.close', {});
    await app.call('workspace.open', { directory: ws });
  } finally {
    process.off('uncaughtException', perdues);
  }
  expect(perdues).not.toHaveBeenCalled();
  rmSync(gene, { recursive: true });
  await regler();
  expect(gardes()).toEqual([['ligne']]);
  retour();
  await vi.waitFor(async () => {
    await regler();
    expect(readdirSync(join(ws, PENDING_WRITES_DIR))).toEqual([]);
  });
});

it('projet effacé pendant que le dossier est débranché : le fichier jamais enregistré y est retiré au retour', async () => {
  Object.assign(partage, { muetA: 'publish', faitQuandMeme: true });
  const avant = readdirSync(shared, { recursive: true }).length;
  expect(await refus(app.call('documents.generate', { projectId, templateId, title: 'Secret' }))).not.toBeNull();
  retour();
  const ailleurs = `${shared}-ailleurs`;
  renameSync(shared, ailleurs);
  await effacer.projet();
  await app.call('documents.setFolder', { folderPath: null, acceptRefused: true }).catch(() => undefined);
  await regler();
  expect(readdirSync(join(ws, PENDING_WRITES_DIR))).toHaveLength(1);
  renameSync(ailleurs, shared);
  await regler();
  expect(readdirSync(shared, { recursive: true })).toHaveLength(avant);
  expect(readdirSync(join(ws, PENDING_WRITES_DIR))).toEqual([]);
});

it('projet effacé pendant le règlement de sa ligne : aucun contenu mis de côté, rien au Journal', async () => {
  const doc = await remplacementCoupe(true);
  retour();
  writeFileSync(doc.workingPath!, 'encore autre chose');
  Object.assign(SHARED_FOLDER_RULES, { chunkMs: 2_000, probeMs: 2_000 });
  partage.delaiMs = 300;
  partage.gestes.length = 0;
  const reglement = regler();
  await vi.waitFor(() => expect(partage.gestes).toContain('undo'));
  await effacer.projet();
  await reglement;
  partage.delaiMs = 0;
  await regler();
  expect(existsSync(join(ws, SET_ASIDE_DIR)) ? readdirSync(join(ws, SET_ASIDE_DIR)) : []).toEqual([]);
  const { db } = app.requireSession();
  expect(db.all('SELECT 1 AS x FROM project_folder_asides')).toEqual([]);
  expect(db.all("SELECT 1 AS x FROM events WHERE action = 'shared_write_left'")).toEqual([]);
});

it('phrase du Journal qui nomme un document : effacée avec lui', async () => {
  const doc = await remplacementCoupe(true);
  retour();
  writeFileSync(doc.workingPath!, 'encore autre chose');
  await regler();
  const phrase = () => app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE action = 'shared_write_left'")!.data;
  expect(phrase()).toContain('Doc');
  await effacer.projet();
  expect(phrase()).not.toContain('Doc');
});
