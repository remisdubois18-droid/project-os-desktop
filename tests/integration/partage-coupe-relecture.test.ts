/**
 * Constats de la relecture de `partage-coupe` : par la porte de l'écran (`invoke`), un dossier muet et une opération en plusieurs étapes en
 * même temps ; aucun appel synchrone au partage pour les projets partagés ; aller et retour d'un projet dont les documents sont dans un
 * dossier commun muet.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));

import type { BackendApp } from '../../src/backend/app/backend-app';
import { sharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere } from '../../src/backend/shared/runner';
import { PROJECT_FILE_LIMITS } from '../../src/core/contracts/project-file';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { partage as fs, retablirPartage } from '../helpers/partage-coupe';
import { PartageMuet } from '../helpers/partage-muet';

const rules = { ...SHARED_FOLDER_RULES };
let env: TestEnv;
let app: BackendApp;
let serveur: string;
let commun: string;
let muet: PartageMuet;
let project: string;

beforeEach(async () => {
  env = testEnv();
  serveur = join(env.root, 'serveur');
  commun = join(env.root, 'commun');
  mkdirSync(join(serveur, 'École'), { recursive: true });
  mkdirSync(commun);
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  project = (await app.call('projects.create', { name: 'École', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  muet?.retour();
  retablirPartage();
  env.cleanup();
  sharedFolders.useProgram(launchHere);
  Object.assign(SHARED_FOLDER_RULES, rules);
});

const surveille = (racine: string) => sharedFolders.useProgram((muet = new PartageMuet(racine)).launch);
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const duree = async (work: () => Promise<unknown>) => {
  const debut = Date.now();
  await work();
  return Date.now() - debut;
};
const lot = async () => ((await app.invoke('batch.begin', undefined)) as { ok: true; data: { id: string } }).data.id;

describe('écran et opération en plusieurs étapes', () => {
  it('une lecture qui n’attend qu’un instant un dossier muet reprend sa place avant de continuer : elle attend la fin de l’opération', async () => {
    await app.call('projectfolder.move', { projectId: project, folderPath: join(serveur, 'École') });
    const { meeting } = await app.call('meetings.schedule', { projectId: project, title: 'Point', date: '2026-12-22' });
    surveille(serveur);
    muet.muet = true;
    Object.assign(SHARED_FOLDER_RULES, { reachableForMs: 0, unreachableForMs: 0, probeMs: 400, glanceMs: 50, beforeBatchMs: 10 });
    await app.call('projectfolder.state', { projectId: project, retry: true });
    let revenue = false;
    const lecture = app.invoke('meetings.get', { meetingId: meeting.id }).then((r) => ((revenue = true), r));
    const ouvert = await lot();
    expect(revenue).toBe(false);
    await pause(200);
    expect(revenue).toBe(false);
    await app.invoke('batch.abort', { id: ouvert });
    expect(await lecture).toMatchObject({ ok: true });
  });

  it('« Ramener » attend le compte rendu en cours de copie sans retenir les autres écrans', async () => {
    await app.call('projectfolder.move', { projectId: project, folderPath: join(serveur, 'École') });
    const { meeting } = await app.call('meetings.schedule', { projectId: project, title: 'Point', date: '2026-12-22' });
    surveille(join(serveur, 'École', 'Comptes rendus'));
    muet.muet = true;
    Object.assign(SHARED_FOLDER_RULES, { chunkMs: 1_500, beforeBatchMs: 10 });
    await app.call('meetings.generateMinutes', { meetingId: meeting.id });
    await app.call('meetings.publishMinutes', { meetingId: meeting.id });
    await vi.waitFor(() => expect(muet.gestes.length).toBeGreaterThan(0));
    const ramene = app.invoke('projectfolder.bringBack', { projectId: project });
    await pause(50);
    expect(await duree(async () => app.invoke('batch.abort', { id: await lot() }))).toBeLessThan(500);
    expect(await duree(() => app.invoke('projects.list', undefined))).toBeLessThan(500);
    muet.retour();
    await ramene;
  });
});

describe('projets partagés', () => {
  const preparer = async (reglage = commun) => {
    await app.call('documents.setFolder', { folderPath: reglage });
    const depot = await app.call('projectfile.deposit', { projectId: project, plain: true });
    return join(depot.folderPath, depot.fileName);
  };

  it('déposer, lister, contrôler : aucun appel direct au partage', async () => {
    await app.call('documents.setFolder', { folderPath: commun });
    Object.assign(fs, { racine: commun, appels: [], directs: [] });
    const depot = await app.call('projectfile.deposit', { projectId: project, plain: true });
    await app.call('projectfile.deposit', { projectId: project, plain: true });
    await app.call('projectfile.list', {});
    await app.call('projectfile.inspect', { filePath: join(depot.folderPath, depot.fileName) });
    expect(fs.appels.length).toBeGreaterThan(0);
    expect(fs.directs).toEqual([]);
  });

  it('serveur muet : contrôler un fichier dit « ne répond pas », les autres écrans répondent', async () => {
    const path = await preparer();
    surveille(commun);
    muet.muet = true;
    Object.assign(SHARED_FOLDER_RULES, { chunkMs: 800, probeMs: 800, beforeBatchMs: 10 });
    const lu = app.invoke('projectfile.inspect', { filePath: path });
    expect(await duree(() => app.invoke('projects.list', undefined))).toBeLessThan(500);
    expect(await lu).toMatchObject({ ok: false, error: { message: expect.stringContaining('ne répond pas') } });
  });

  it('fichier trop gros, fichier à la racine d’un dossier commun atteint par un lien : dits comme ailleurs', async () => {
    const lien = join(env.root, 'lien-commun');
    symlinkSync(commun, lien, 'junction');
    const path = await preparer(lien);
    const racine = join(commun, 'recu.posprojet');
    writeFileSync(racine, readFileSync(path));
    expect(await app.call('projectfile.inspect', { filePath: join(lien, 'recu.posprojet') })).toMatchObject({ project: { id: project } });
    const gros = join(commun, 'gros.posprojet');
    writeFileSync(gros, Buffer.alloc(PROJECT_FILE_LIMITS.fileBytes + 1));
    await expect(app.call('projectfile.inspect', { filePath: join(lien, 'gros.posprojet') })).rejects.toThrow('dépasse la taille');
  });
});

describe('documents dans un dossier commun, projet rangé dans son dossier', () => {
  const importer = async () => {
    await app.call('documents.setFolder', { folderPath: commun });
    const source = join(env.root, 'note.txt');
    writeFileSync(source, 'première rédaction');
    await app.call('documents.importFile', { projectId: project, typeKey: 'note', title: 'Note', sourcePath: source });
  };
  const fichiers = (dir: string) => (readdirSync(dir, { recursive: true, withFileTypes: true }) as { isFile(): boolean; name: string }[]).filter((e) => e.isFile()).map((e) => e.name);

  it('aller, retour : le document suit, à sa place dans le dossier commun, sans provisoire ni passage oublié', async () => {
    await importer();
    const avant = fichiers(commun);
    await app.call('projectfolder.move', { projectId: project, folderPath: join(serveur, 'École') });
    const [nom] = readdirSync(join(serveur, 'École', 'Documents'));
    expect(readFileSync(join(serveur, 'École', 'Documents', nom!), 'utf8')).toBe('première rédaction');
    writeFileSync(join(serveur, 'École', 'Documents', nom!), 'seconde rédaction, plus longue');
    await app.call('projectfolder.bringBack', { projectId: project });
    expect(fichiers(commun).filter((n) => avant.includes(n))).toEqual(expect.arrayContaining(avant));
    expect(fichiers(commun).some((n) => n.includes('project-os-tmp'))).toBe(false);
    const { directory } = app.currentInfo()!;
    expect(existsSync(join(directory, '.passage'))).toBe(false);
    const contenus = (readdirSync(commun, { recursive: true, withFileTypes: true }) as { isFile(): boolean; name: string; parentPath: string }[]).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'));
    expect(contenus).toContain('seconde rédaction, plus longue');
  });

  it('dossier commun muet pendant l’aller : refus à temps, les autres écrans répondent, rien n’a bougé ; au retour le geste se reprend', async () => {
    await importer();
    surveille(commun);
    muet.muet = true;
    Object.assign(SHARED_FOLDER_RULES, { chunkMs: 800, unreachableForMs: 0, beforeBatchMs: 10 });
    const deplace = app.invoke('projectfolder.move', { projectId: project, folderPath: join(serveur, 'École') });
    await vi.waitFor(() => expect(muet.gestes.length).toBeGreaterThan(0));
    expect(await duree(async () => app.invoke('batch.abort', { id: await lot() }))).toBeLessThan(500);
    expect(await duree(() => app.invoke('projects.list', undefined))).toBeLessThan(500);
    expect(await deplace).toMatchObject({ ok: false, error: { message: expect.stringContaining('ne répond pas') } });
    expect(readdirSync(join(serveur, 'École', 'Documents'))).toEqual([]);
    muet.retour();
    await app.call('projectfolder.resume', { projectId: project });
    expect(readdirSync(join(serveur, 'École', 'Documents'))).toHaveLength(1);
  });
});
