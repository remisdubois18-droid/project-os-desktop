/**
 * Une connexion n'est contactée qu'après avoir été choisie sur ce poste (D-1200, SEC-N11 étendu aux connecteurs).
 *
 * Sur le modèle des dossiers de projet (D-485) et des pages de suivi (D-1082) : le fichier d'échange ou le serveur d'une
 * connexion n'est lu, essayé, écrit ni surveillé que si la personne l'a choisi sur ce poste (création, modification, secret).
 * Une connexion présente dans une base ouverte sur un autre ordinateur — absente des réglages de ce poste — est laissée de
 * côté, sans aucun contact. Preuve contre un serveur WebDAV simulé local (aucun identifiant réel), par le journal des requêtes
 * reçues (`dav.log`).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { LOOK_EVERY_MS, lookOnce } from '../../src/backend/modules/connectors/health/watch';
import { connectorsModule } from '../../src/backend/modules/connectors';
import type { ModuleContext } from '../../src/backend/modules/types';
import { startSimulatedWebdav, type SimulatedWebdav } from '../helpers/simulated/webdav-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'mot-de-passe-application-SIMULE';
const PATH = '/dav/equipe/suivi.csv';
const CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Référence',
  fields: [
    { target: 'title', column: 'Titre', master: 'project' },
    { target: 'state', column: 'Statut', master: 'file' },
  ],
};

let dav: SimulatedWebdav;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let now: number;

beforeEach(async () => {
  dav = await startSimulatedWebdav({ auth: `basic:alice:${PASSWORD}` });
  dav.put(PATH, CSV_BOM + csvLines([['Référence', 'Titre', 'Statut']]));
  env = testEnv();
  now = Date.parse('2026-11-02T08:00:00.000Z');
  app = env.makeApp({ clock: () => new Date(now) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  await app.call('workspace.close').catch(() => undefined);
  env.cleanup();
  await dav.close();
});

const context = () => (app as unknown as { contexts: Map<unknown, ModuleContext> }).contexts.get(connectorsModule)!;
/** Un passage de la surveillance, une demi-heure plus tard. */
const look = () => {
  now += LOOK_EVERY_MS + 1000;
  return lookOnce(app.currentSession!, context());
};
const connectWebdav = async () => {
  const c = await app.call('connectors.create', {
    projectId,
    kind: 'spreadsheet',
    label: 'Suivi sur le serveur',
    remote: { kind: 'webdav', url: `${dav.url}${PATH}`, auth: 'basic', username: 'alice' },
    spreadsheet: CONFIG,
  });
  return app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
};
/** Comme si la base avait été ouverte sur un autre ordinateur : aucune connexion n'est « choisie sur ce poste ». */
const openedElsewhere = () => app.settings.update((d) => void (d.connectorPlaces = {}));
const getsOf = (path = PATH) => dav.log.filter((l) => l.method === 'GET' && l.path === path).length;

describe('contact d’une connexion réservé au poste qui l’a choisie', () => {
  it('lit une connexion réseau choisie ici ; refuse la même, pas choisie sur ce poste, sans contacter le serveur', async () => {
    const c = await connectWebdav();
    dav.log.length = 0;
    // Choisie ici (créée + secret saisi sur ce poste) : l'analyse joint le serveur.
    await expect(app.call('connectors.analyse', { id: c.id })).resolves.toBeTruthy();
    expect(getsOf()).toBeGreaterThan(0);

    // Même connexion, mais la base vient d'un autre ordinateur : refus, et le serveur n'est pas joint.
    dav.log.length = 0;
    openedElsewhere();
    await expect(app.call('connectors.analyse', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'connectorOtherStation' } });
    await expect(app.call('connectors.testRemote', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'connectorOtherStation' } });
    expect(dav.log.length).toBe(0);
  });

  it('enregistrer de nouveau la connexion sur ce poste la rend de nouveau utilisable', async () => {
    const c = await connectWebdav();
    openedElsewhere();
    await expect(app.call('connectors.analyse', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // La personne rouvre la connexion et l'enregistre : elle est de nouveau choisie sur ce poste.
    await app.call('connectors.update', { id: c.id, rev: c.rev, label: 'Suivi sur le serveur' });
    dav.log.length = 0;
    await expect(app.call('connectors.analyse', { id: c.id })).resolves.toBeTruthy();
    expect(getsOf()).toBeGreaterThan(0);
  });

  it('la surveillance relit une connexion choisie ici, et laisse celle qui ne l’est pas sans la marquer en panne', async () => {
    const c = await connectWebdav();
    // Surveillée : le relevé de départ joint le serveur tout de suite.
    await app.call('connectors.healthWatch', { family: 'connection', id: c.id, watch: true });
    expect(getsOf()).toBeGreaterThan(0);

    // Base d'un autre ordinateur : la surveillance la laisse, sans contact ni panne.
    openedElsewhere();
    dav.log.length = 0;
    await look();
    expect(dav.log.length).toBe(0);
    const health = await app.call('connectors.health', { projectId });
    const row = health.find((h) => h.id === c.id)!;
    expect(row.lastError).toBeNull();
    // La personne le sait, et sait quoi faire (D-1271).
    const todo = 'Pas encore enregistrée sur cet ordinateur : vérifiez son adresse dans « Modifier », puis enregistrez-la.';
    expect(row).toMatchObject({ state: 'blocked', todo: `${todo} Les changements ne sont plus annoncés d’ici là.` });
    expect(await app.call('connectors.healthChanges', {})).toMatchObject([{ id: c.id, stopped: todo }]);

    // Choisie de nouveau ici : la surveillance la relit.
    await app.call('connectors.update', { id: c.id, rev: c.rev, label: 'Suivi sur le serveur' });
    dav.log.length = 0;
    await look();
    expect(getsOf()).toBeGreaterThan(0);
    expect(await app.call('connectors.healthChanges', {})).toEqual([]);
  });

  it('un fichier local d’une connexion pas choisie ici n’est pas touché', async () => {
    const file = join(env.root, 'hors-espace', 'suivi.csv');
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi local', filePath: file, spreadsheet: CONFIG });
    openedElsewhere();
    // Refus avant toute lecture : le refus « choisie ailleurs » l'emporte sur « fichier introuvable ».
    await expect(app.call('connectors.analyse', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'connectorOtherStation' } });
  });

  it('les réglages du renvoi vers l’outil d’une connexion pas choisie ici ne joignent pas son serveur', async () => {
    // Le renvoi lit les choix possibles côté outil en le joignant : même garde par poste, avant tout contact.
    const c = await connectWebdav();
    dav.log.length = 0;
    openedElsewhere();
    await expect(app.call('connectors.writebackOptions', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'connectorOtherStation' } });
    expect(dav.log.length).toBe(0);
  });
});
