/**
 * Serveur muet qui ne revient jamais (D-490), sans réseau : tout ce qui n'est pas sur ce serveur répond en moins d'une seconde, et
 * l'application se ferme. Les accès encore directs (documents : ouvrir, écrire) sont l'objet des ordres 3 et 4, pas de cet essai.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { sharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere } from '../../src/backend/shared/runner';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { PartageMuet } from '../helpers/partage-muet';

const rules = { ...SHARED_FOLDER_RULES };
let env: TestEnv;
let app: BackendApp;
let partage: PartageMuet;
let project: string;
let other: string;

beforeEach(async () => {
  env = testEnv();
  const serveur = join(env.root, 'serveur');
  mkdirSync(join(serveur, 'École'), { recursive: true });
  partage = new PartageMuet(serveur);
  sharedFolders.useProgram(partage.launch);
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  project = (await app.call('projects.create', { name: 'École', methodKey: NOTE_METHOD_KEY })).id;
  other = (await app.call('projects.create', { name: 'Piscine', methodKey: NOTE_METHOD_KEY })).id;
  await app.call('projectfolder.move', { projectId: project, folderPath: join(serveur, 'École') });
  await new Promise((done) => setTimeout(done, 100));
});
afterEach(() => {
  partage.retour();
  env.cleanup();
  sharedFolders.useProgram(launchHere);
  Object.assign(SHARED_FOLDER_RULES, rules);
});

const rapide = async <T>(geste: string, work: () => Promise<T>): Promise<T> => {
  const debut = Date.now();
  const r = await work();
  expect(Date.now() - debut, geste).toBeLessThan(1_000);
  return r;
};

it('liste des projets, notes d’une réunion, fiche d’un autre projet : tout de suite, pendant que le dossier attend', async () => {
  Object.assign(SHARED_FOLDER_RULES, { reachableForMs: 0 });
  partage.muet = true;
  const attend = app.call('projectfolder.state', { projectId: project, retry: true });
  await rapide('liste des projets', () => app.call('projects.list'));
  for (const projectId of [other, project]) {
    const { meeting } = await rapide('nouvelle réunion', () => app.call('meetings.schedule', { projectId, title: 'Point', date: '2026-12-22' }));
    const lu = await rapide('notes', () => app.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Prises pendant la coupure' }));
    expect(lu.meeting.id).toBe(meeting.id);
    await rapide('projet', () => app.call('projects.get', { id: projectId }));
  }
  sharedFolders.stopAll();
  expect(await attend).toMatchObject({ status: 'unreachable' });
});

it('fermeture de l’application : sans attendre le serveur', async () => {
  Object.assign(SHARED_FOLDER_RULES, { reachableForMs: 0 });
  partage.muet = true;
  const attend = app.call('projectfolder.state', { projectId: project, retry: true }).catch(() => null);
  await rapide('fermer l’Espace de travail', () => app.call('workspace.close'));
  await rapide('quitter', async () => app.dispose());
  sharedFolders.stopAll();
  await attend;
});

it('clé d’un projet : le serveur se tait à chaque étape, l’application répond, la clé attend puis se pose', async () => {
  const keys = projectKeysOf(app.requireSession());
  const cles = () => partage.gestes.filter((g) => ['readSmallFile', 'writeSmallFile'].includes(g));
  // Silence dès la lecture, puis à l'écriture seulement.
  for (const muetA of ['readSmallFile', 'writeSmallFile'] as const) {
    Object.assign(SHARED_FOLDER_RULES, { gestureMs: 300, unreachableForMs: 0, reachableForMs: 0 });
    partage.gestes.length = 0;
    partage.muetA = muetA;
    const attend = keys.ensure(project);
    await rapide('liste des projets', () => app.call('projects.list'));
    expect(await attend).toEqual({ state: 'waiting', cause: 'noAnswer' });
    expect(cles().at(-1)).toBe(muetA);
    expect(keys.pending()).toMatchObject([{ projectId: project, refusal: null }]);
    partage.muetA = null;
    partage.retour();
    await new Promise((done) => setTimeout(done, 20));
  }
  expect(await keys.ensure(project)).toEqual({ state: 'placed' });
  expect(keys.pending()).toEqual([]);
});

it('clé d’un projet : programme arrêté de lui-même, la demande est gardée ; pose coupée au milieu, reprise', async () => {
  const keys = projectKeysOf(app.requireSession());
  sharedFolders.useProgram(() => {
    throw new Error('ne se lance pas');
  });
  expect(await keys.ensure(project)).toEqual({ state: 'waiting', cause: 'notChecked' });
  expect(keys.pending()).toMatchObject([{ projectId: project }]);
  sharedFolders.useProgram(partage.launch);
  await keys.placePending();
  expect(keys.pending()).toEqual([]);

  const dossier = join(env.root, 'serveur', 'École', '.project-os');
  const cle = join(dossier, readdirSync(dossier).find((n) => n.startsWith('cle-'))!);
  const entier = readFileSync(cle);
  for (const reste of [0, 300]) {
    writeFileSync(cle, entier.subarray(0, reste));
    expect(await keys.ensure(project)).toEqual({ state: 'placed' });
    expect(readFileSync(cle).equals(entier)).toBe(true);
  }
  // Un autre contenu, plus court, n'est pas le nôtre.
  writeFileSync(cle, 'autre');
  expect(await keys.ensure(project)).toEqual({ state: 'refused', refusal: 'damaged' });
});
