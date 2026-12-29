/**
 * L'application entière, dossier des documents et dossier d'un projet sur un serveur où tout accès direct échoue (D-490) : seul le programme
 * à part y touche. Tout nouvel écran qui se sert d'un fichier de ces dossiers s'ajoute ici.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import { launchHere } from '../../src/backend/shared/runner';
import { sharedFolders } from '../../src/backend/shared/folders';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { zoneMarkIo } from '../../src/backend/util/zone-mark';
import type { ApiMethod, ApiParams, ApiResult } from '../../src/core/contracts/api';
import { CREATED_FORMATS, type Binding } from '../../src/core/contracts/api/documents';
import { GUARDED_PATH_PARAMS } from '../../src/core/contracts/path-access';
import { DEFAULT_CHARTER } from '../../src/core/documents/charter';
import { starterContent } from '../../src/core/documents/template-starters';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { fermerPartie, MOT_DE_PASSE, partieServie, retirerPartie } from '../helpers/partie-servie';

const NOTE = join(CORPUS_DIR, 'texte', 'note.odt');
const plateforme = zoneMarkIo.platform;
let s: Awaited<ReturnType<typeof partieServie>>;
let serveur: string;
let documents: string;
let dossierProjet: string;

beforeEach(async () => {
  s = await partieServie();
  serveur = s.outside;
  documents = join(serveur, 'documents');
  dossierProjet = join(serveur, 'projet');
  for (const d of [documents, dossierProjet]) mkdirSync(d);
  TEST_SERVERS.push(serveur);
  Object.assign(partage, { racine: serveur, directsRefuses: true });
});
afterEach(async () => {
  zoneMarkIo.platform = plateforme;
  TEST_SERVERS.length = 0;
  retablirPartage();
  await s.client.shutdown();
  fermerPartie();
  sharedFolders.useProgram(launchHere);
});
afterAll(retirerPartie);

/** L'appel de l'écran réussit, et la partie locale n'a rien touché elle-même. */
async function ecran<M extends ApiMethod>(method: M, params: ApiParams<M>): Promise<ApiResult<M>> {
  s.dialogs.confirm = true;
  for (const [cle, access] of Object.entries(GUARDED_PATH_PARAMS[method] ?? {})) {
    const path = (params as Record<string, unknown> | undefined)?.[cle];
    if (typeof path === 'string') await s.invoke('shell.confirmPath', { path, access });
  }
  const r = await s.invoke(method, params);
  expect(partage.directs, method).toEqual([]);
  expect(r.ok, `${method} : ${JSON.stringify(r).slice(0, 400)}`).toBe(true);
  return (r as { data: ApiResult<M> }).data;
}

const recu = (name: string, contenu: string | Uint8Array = 'contenu') => {
  const dir = join(s.root, 'recu');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), contenu);
  return join(dir, name);
};
const fichiersDe = (dossier: string) => (readdirSync(dossier, { recursive: true, withFileTypes: true }) as { name: string; isFile(): boolean }[]).filter((e) => e.isFile()).map((e) => e.name);

/** Un projet, un modèle publié, un élément et une réunion. */
async function projet() {
  await ecran('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await ecran('projects.create', { name: 'École', code: 'ECO', methodKey: NOTE_METHOD_KEY })).id;
  const modele = await ecran('documents.importTemplate', { sourcePath: NOTE, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const versionId = modele.versions[0]!.id;
  await ecran('documents.setBindings', { versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await ecran('documents.publishTemplateVersion', { versionId });
  await ecran('documents.saveCharter', { charter: DEFAULT_CHARTER, rev: 0 });
  for (const format of CREATED_FORMATS) {
    const ecrit = await ecran('documents.createTemplate', { format, name: `Écrit ${format}`, ...starterContent(format, 'vide', 'Écrit', null) });
    const lu = await ecran('documents.readTemplateContent', { versionId: ecrit.versions[0]!.id });
    const contenu = lu.design ? { design: { ...lu.design, accent: '2E7D32' } as typeof lu.design } : { blocks: [{ kind: 'text' as const, text: 'Autre texte' }] };
    const garde = await ecran('documents.saveTemplateContent', { versionId: lu.versionId, baseSha256: lu.sha256, ...contenu, bindings: [] });
    await ecran('documents.applyCharter', { versionId: garde.versionId, baseSha256: garde.sha256 });
  }
  const itemId = (await ecran('items.create', { projectId, typeKey: 'action', title: 'Choisir le lieu' })).id;
  const meetingId = (await ecran('meetings.schedule', { projectId, title: 'Revue', date: '2026-10-10' })).meeting.id;
  return { projectId, templateId: modele.id, versionId, itemId, meetingId };
}

/** Tout ce qu'une personne fait d'un document. */
async function vieDUnDocument({ projectId, templateId }: Awaited<ReturnType<typeof projet>>) {
  const documentId = (await ecran('documents.generate', { projectId, templateId, title: 'Compte rendu' })).document.item.id;
  await ecran('documents.importVersion', { documentId, sourcePath: NOTE, note: 'V2' });
  const autre = await ecran('documents.importFile', { projectId, typeKey: 'note', sourcePath: NOTE, title: 'Reçu' });
  await ecran('documents.list', { projectId });
  const { versions } = await ecran('documents.get', { documentId });
  await ecran('documents.previewFile', { documentId });
  await ecran('documents.viewVersion', { documentId });
  await ecran('documents.versionChanges', { documentId, versionId: versions[1]!.id });
  await ecran('documents.syncExternal', { documentId });
  await ecran('documents.pathToOpen', { documentId });
  await ecran('documents.divergences', { documentId });
  await ecran('documents.search', { projectId, query: 'note' });
  await ecran('documents.citing', { projectId, itemId: documentId });
  await ecran('documents.setCommon', { documentId, common: true });
  await ecran('documents.commons', {});
  await ecran('search.run', { query: 'note' });
  await ecran('projects.columnValues', { projectId, keys: ['documents.review'] });
  await ecran('documents.setArchived', { documentId, archived: true });
  return { documentId, autre: autre.item.id };
}

async function effacer(projectId: string, id: string) {
  const { rev } = await ecran('items.get', { id });
  await ecran('items.delete', { id, rev });
  await ecran('trash.purge', { projectId, targets: [{ kind: 'item', id }] });
}

describe('aucun accès direct', () => {
  it('dossier des documents', async () => {
    const p = await projet();
    await ecran('documents.checkFolder', { folderPath: documents });
    await ecran('documents.setFolder', { folderPath: documents });
    await ecran('documents.getFolder', {});
    const { documentId } = await vieDUnDocument(p);
    // Sauvegardes et dossier exporté : les documents sont lus sur le serveur, et le fichier y est posé.
    const sauvegarde = join(serveur, 'espace.posbackup');
    await ecran('backup.create', { destination: sauvegarde, password: MOT_DE_PASSE });
    expect((await ecran('backup.inspect', { path: sauvegarde, password: MOT_DE_PASSE })).sharedDocuments).toBeGreaterThan(0);
    const restauree = await ecran('backup.restore', { path: sauvegarde, password: MOT_DE_PASSE, directory: join(s.root, 'workspaces', 'Restauré') });
    expect(restauree.documents).toMatchObject({ problems: 0 });
    expect(restauree.documents!.present).toBeGreaterThan(0);
    const rejeu = await ecran('backup.diagnoseDocuments', undefined);
    expect(rejeu).toMatchObject({ folder: 'reachable', documents: { problems: 0, present: restauree.documents!.present } });
    const exporte = await ecran('backup.exportProjectDossier', { projectId: p.projectId, destination: join(serveur, 'École.posdossier'), password: MOT_DE_PASSE });
    expect(exporte.counts).toMatchObject({ missing: 0, altered: 0, unverified: 0 });
    expect(exporte.counts.pieces).toBeGreaterThan(0);
    expect(await ecran('backup.verifyProjectDossier', { path: join(serveur, 'École.posdossier'), password: MOT_DE_PASSE })).toMatchObject({ total: 0 });
    await ecran('backup.checkDirectory', { path: serveur });
    await ecran('backup.copiesBefore', {});
    await ecran('documents.exportTemplateFile', { versionId: p.versionId, targetPath: join(serveur, 'modele.odt') });
    await ecran('documents.copyTemplate', { templateId: p.templateId, name: 'Copie' });
    expect(fichiersDe(documents).length).toBeGreaterThan(5);
    await effacer(p.projectId, documentId);
    // Fichier du projet : déposé dans le dossier partagé, lu là, fabriqué ailleurs sur le serveur.
    const depot = await ecran('projectfile.deposit', { projectId: p.projectId, plain: true });
    await ecran('projectfile.list', {});
    await ecran('projectfile.inspect', { filePath: join(depot.folderPath, depot.fileName) });
    await ecran('projectfile.build', { projectId: p.projectId, plain: true, filePath: join(serveur, 'École.posprojet') });
    await ecran('projectfile.inspect', { filePath: join(serveur, 'École.posprojet') });
    await ecran('projectfile.give', { projectId: p.projectId, plain: true });
    // L'Espace de travail se ferme et se rouvre.
    const { directory } = await ecran('workspace.current', undefined).then((w) => w!);
    await ecran('workspace.close', undefined);
    await ecran('workspace.open', { directory, password: MOT_DE_PASSE });
    await ecran('documents.list', { projectId: p.projectId });
    await ecran('documents.setFolder', { folderPath: null });
  });

  it('dossier d’un projet', async () => {
    const p = await projet();
    await ecran('cardfile.add', { itemId: p.itemId, sourcePath: recu('plan.txt') });
    await ecran('projectfolder.check', { projectId: p.projectId, folderPath: dossierProjet });
    await ecran('projectfolder.move', { projectId: p.projectId, folderPath: dossierProjet });
    const { documentId } = await vieDUnDocument(p);
    const piece = (await ecran('cardfile.add', { itemId: p.itemId, sourcePath: recu('devis.txt') })).files.at(-1)!;
    const jointe = await ecran('meetings.addAttachment', { meetingId: p.meetingId, sourcePath: recu('ordre.pdf', makePdf(1)) });
    expect([piece.state, jointe.file.state]).toEqual(['available', 'available']);
    expect((await ecran('cardfile.list', { itemId: p.itemId })).files.map((f) => f.state)).toEqual(['available', 'available']);
    // Contenu gardé dans l'Espace de travail absent : la pièce est lue dans le dossier du projet.
    rmSync(join(s.app().requireSession().info.directory, 'files', '.contents'), { recursive: true });
    await ecran('meetings.slideDeck', { id: jointe.id });
    expect((await ecran('meetings.get', { meetingId: p.meetingId })).attachments[0]!.file.state).toBe('available');
    await ecran('meetings.updateNotes', { meetingId: p.meetingId, generalNotes: 'Décidé.' });
    await ecran('meetings.generateMinutes', { meetingId: p.meetingId });
    await ecran('meetings.publishMinutes', { meetingId: p.meetingId });
    await ecran('projectfolder.state', { projectId: p.projectId });
    await ecran('projectfolder.issues', { projectId: p.projectId });
    // Sous Windows : ouvrir une pièce lui pose la marque « venu d'Internet ».
    zoneMarkIo.platform = 'win32';
    await ecran('documents.prepareFileOpen', { path: piece.absolutePath! });
    zoneMarkIo.platform = plateforme;
    await ecran('projectfile.build', { projectId: p.projectId, plain: true, filePath: join(serveur, 'École.posprojet') });
    await ecran('meetings.removeAttachment', { id: jointe.id });
    await ecran('cardfile.remove', { id: piece.id });
    await effacer(p.projectId, documentId);
    await ecran('projectfolder.bringBack', { projectId: p.projectId });
  });
});
