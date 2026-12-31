/**
 * D-1475 : un agenda relié dans les deux sens n'est contacté qu'après avoir été choisi sur ce poste, comme les autres
 * connexions (D-1200). Un agenda présent dans une base ouverte sur un autre ordinateur — absent des réglages de ce poste —
 * est laissé de côté : son serveur n'est ni analysé ni surveillé, et la surveillance ne le marque pas en panne. Preuve
 * contre un serveur CalDAV simulé local (aucun identifiant réel), par le journal des requêtes reçues.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AgendaConnection } from '../../src/core/contracts/api/connectors-agenda';
import { LOOK_EVERY_MS, lookOnce } from '../../src/backend/modules/connectors/health/watch';
import { connectorsModule } from '../../src/backend/modules/connectors';
import type { ModuleContext } from '../../src/backend/modules/types';
import { startAgendaCaldav, type AgendaCaldav } from '../helpers/simulated/agenda-caldav';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let dav: AgendaCaldav;
let store: MemorySecretStore;
let now: number;
const settings = { include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90 };

beforeEach(async () => {
  dav = await startAgendaCaldav();
  env = testEnv();
  store = new MemorySecretStore();
  now = Date.parse('2026-11-02T08:00:00.000Z');
  app = env.makeApp({ secrets: store, clock: () => new Date(now) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  await app.call('workspace.close').catch(() => undefined);
  env.cleanup();
  await dav.close();
});

const context = () => (app as unknown as { contexts: Map<unknown, ModuleContext> }).contexts.get(connectorsModule)!;
const look = () => {
  now += LOOK_EVERY_MS + 1000;
  return lookOnce(app.currentSession!, context());
};
const connect = (): Promise<AgendaConnection> =>
  app.call('connectors.agendaCreate', { projectId, provider: 'caldav', server: { url: dav.url, auth: 'basic', username: dav.username }, secret: dav.password, calendarId: dav.calendar, label: 'Agenda commun', ...settings } as never);
/** Comme si la base avait été ouverte sur un autre ordinateur : aucune connexion n'est « choisie sur ce poste ». */
const openedElsewhere = () => app.settings.update((d) => void (d.connectorPlaces = {}));

describe('contact d’un agenda réservé au poste qui l’a choisi', () => {
  it('analyse un agenda choisi ici ; refuse le même, pas choisi sur ce poste, sans contacter le serveur', async () => {
    const c = await connect();
    dav.log.length = 0;
    // Choisi ici (créé sur ce poste) : l'analyse joint le serveur.
    await expect(app.call('connectors.agendaAnalyse', { id: c.id })).resolves.toBeTruthy();
    expect(dav.log.length).toBeGreaterThan(0);

    // Même agenda, mais la base vient d'un autre ordinateur : refus, et le serveur n'est pas joint.
    dav.log.length = 0;
    openedElsewhere();
    await expect(app.call('connectors.agendaAnalyse', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'connectorOtherStation' } });
    expect(dav.log.length).toBe(0);
  });

  it('la surveillance relit un agenda choisi ici, et laisse celui qui ne l’est pas sans le contacter ni le marquer en panne', async () => {
    const c = await connect();
    await app.call('connectors.healthWatch', { family: 'agenda', id: c.id, watch: true });
    dav.log.length = 0;
    await look();
    expect(dav.log.length).toBeGreaterThan(0);

    // Base d'un autre ordinateur : la surveillance laisse l'agenda, sans contact ni panne.
    openedElsewhere();
    dav.log.length = 0;
    await look();
    expect(dav.log.length).toBe(0);
    const health = await app.call('connectors.health', { projectId });
    const row = health.find((h) => h.id === c.id)!;
    expect(row.lastError).toBeNull();

    // Choisi de nouveau ici (enregistré par une modification) : la surveillance le relit.
    await app.call('connectors.agendaUpdate', { id: c.id, rev: c.rev, label: 'Agenda commun', ...settings });
    dav.log.length = 0;
    await look();
    expect(dav.log.length).toBeGreaterThan(0);
  });

  it('enregistrer de nouveau l’agenda sur ce poste le rend de nouveau analysable', async () => {
    const c = await connect();
    openedElsewhere();
    await expect(app.call('connectors.agendaAnalyse', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'connectorOtherStation' } });
    // La personne rouvre l'agenda et l'enregistre : il est de nouveau choisi sur ce poste.
    await app.call('connectors.agendaUpdate', { id: c.id, rev: c.rev, label: 'Agenda commun', ...settings });
    dav.log.length = 0;
    await expect(app.call('connectors.agendaAnalyse', { id: c.id })).resolves.toBeTruthy();
    expect(dav.log.length).toBeGreaterThan(0);
  });
});
