/**
 * D-1486 (UC-39) : un agenda surveillé qui ne se lit plus (supprimé, plus partagé, trop plein) est dit en échec, et « Rappels » le dit.
 * Serveurs simulés de ce poste, aucun compte réel.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { connectorsModule } from '../../src/backend/modules/connectors';
import { LOOK_EVERY_MS, lookOnce } from '../../src/backend/modules/connectors/health/watch';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { ConnectionHealth } from '../../src/core/contracts/api/connectors-sante';
import { startSimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startAgendaCaldav, vevent } from '../helpers/simulated/agenda-caldav';
import { attachAgendaGraph, GRAPH_CALENDAR } from '../helpers/simulated/agenda-graph';
import { startSimulatedGoogle } from '../helpers/simulated/google-server';

const GONE = 'Agenda supprimé ou plus partagé : demandez-le à nouveau, ou choisissez-en un autre.';
const FULL = 'Trop d’événements à lire : réduisez la période dans les réglages de l’agenda.';
const CLOSED = 'Lecture refusée : demandez à nouveau l’accès à cet agenda.';
const SETTINGS = { include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90 };

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let now: number;

beforeEach(async () => {
  env = testEnv();
  now = Date.parse('2026-11-02T08:00:00.000Z');
  app = env.makeApp({ secrets: new MemorySecretStore(), clock: () => new Date(now) });
  app.registerHandlers({ 'shell.openExternal': () => Promise.resolve({ opened: true }) }, { override: true });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  await app.call('workspace.close').catch(() => undefined);
  env.cleanup();
});

/** Un passage de la surveillance, une demi-heure plus tard. */
const look = () => {
  now += LOOK_EVERY_MS + 1000;
  return lookOnce(app.currentSession!, (app as unknown as { contexts: Map<unknown, ModuleContext> }).contexts.get(connectorsModule)!);
};
const health = async (id: string): Promise<ConnectionHealth> => (await app.call('connectors.health')).find((h) => h.id === id)!;
const stopped = async () => (await app.call('connectors.healthChanges')).map((c) => c.stopped);
const watch = (id: string, on = true) => app.call('connectors.healthWatch', { family: 'agenda', id, watch: on });
const connected = async (state: () => Promise<string>) => {
  for (let i = 0; i < 300 && (await state()) !== 'connected'; i++) await new Promise((r) => setTimeout(r, 10));
};

describe('agenda surveillé qui ne se lit plus (D-1486)', () => {
  it('sur un serveur : supprimé, fermé ou trop plein : en échec, dit dans « Rappels », toujours relu, et l’avis part de lui-même', async () => {
    const dav = await startAgendaCaldav();
    try {
      const c = await app.call('connectors.agendaCreate', { projectId, provider: 'caldav', server: { url: dav.url, auth: 'basic', username: dav.username }, secret: dav.password, calendarId: dav.calendar, label: 'Agenda commun', ...SETTINGS });
      await watch(c.id);
      await look();
      expect(await stopped()).toEqual([]);

      for (const [set, todo] of [[{ lost: 'gone' }, GONE], [{ lost: 'full' }, FULL], [{ status: 404 }, GONE], [{ status: 410 }, GONE], [{ status: 403 }, CLOSED]] as const) {
        Object.assign(dav.options, set);
        await look();
        expect(await health(c.id)).toMatchObject({ state: 'failed', watch: true, todo: `${todo} Les changements ne sont plus annoncés d’ici là.` });
        expect(await stopped()).toEqual([todo]);
        // Un partage peut être rendu : la surveillance continue.
        const before = dav.log.length;
        await look();
        expect(dav.log.length).toBeGreaterThan(before);
        // « Vérifier » rend l'état, au lieu d'une erreur sous un tableau « En ordre ».
        expect(await app.call('connectors.healthCheck', { family: 'agenda', id: c.id })).toMatchObject({ state: 'failed' });
        Object.assign(dav.options, { lost: null, status: null });
        await look();
        expect((await health(c.id)).state).toBe('ok');
        expect(await stopped()).toEqual([]);
      }

      // Panne passagère : dite dans le tableau, pas dans « Rappels ».
      dav.options.status = 503;
      await look();
      expect((await health(c.id)).state).toBe('failed');
      expect(await stopped()).toEqual([]);

      // Un changement fait pendant l'absence est annoncé au retour ; « Ne plus surveiller » écarte l'avis.
      dav.options.status = 404;
      await look();
      dav.put('neuf.ics', vevent({ uid: 'neuf', summary: 'Atelier', start: ':20261110T090000Z', end: ':20261110T100000Z' }));
      dav.options.status = null;
      await look();
      expect(await app.call('connectors.healthChanges')).toMatchObject([{ id: c.id, count: 1, stopped: null }]);
      dav.options.lost = 'gone';
      await look();
      await watch(c.id, false);
      expect(await stopped()).toEqual([]);
      // Nouveaux réglages : l'avis attend la lecture suivante.
      await watch(c.id);
      expect(await stopped()).toEqual([GONE]);
      const now2 = (await app.call('connectors.agendaConnections')).find((x) => x.id === c.id)!;
      await app.call('connectors.agendaUpdate', { id: c.id, rev: now2.rev, label: now2.label, include: now2.include, proposeNew: true, backDays: 7, aheadDays: 30 });
      expect(await stopped()).toEqual([]);
    } finally {
      await dav.close();
    }
  });

  it('Google : supprimé, accès retiré ou coupé par l’organisation', async () => {
    const sim = await startSimulatedGoogle();
    process.env.POS_GOOGLE_AUTH_BASE = sim.url;
    process.env.POS_GOOGLE_API_BASE = sim.url;
    try {
      const team = 'equipe@group.calendar.google.com';
      sim.calendars = [{ id: team, summary: 'Équipe', accessRole: 'owner' }] as never;
      sim.events.set(team, []);
      const a = await app.call('connectors.googleCreate', { label: 'Compte', clientId: sim.clientId, uses: { agenda: 'write', drive: 'none' }, clientSecret: sim.clientSecret });
      const p = await app.call('connectors.googleConnect', { id: a.id });
      await sim.approve(p.pending!.authorizationUrl);
      await connected(async () => (await app.call('connectors.googleAccounts'))[0]!.state);
      const c = await app.call('connectors.agendaCreate', { projectId, provider: 'google', accountId: a.id, calendarId: team, label: 'Agenda commun', ...SETTINGS });
      await watch(c.id);
      await look();
      for (const [status, reason, todo] of [[404, 'notFound', GONE], [403, 'forbidden', CLOSED], [403, 'accessNotConfigured', CLOSED]] as const) {
        sim.fail = { match: `GET /calendar/v3/calendars/${encodeURIComponent(team)}/events`, status, reason };
        await look();
        expect(sim.fail).toBeNull();
        expect((await health(c.id)).state).toBe('failed');
        expect(await stopped()).toEqual([todo]);
      }
      await look();
      expect(await stopped()).toEqual([]);
      // Retiré de la liste des agendas de la personne.
      sim.calendars = [{ id: 'autre@group.calendar.google.com', summary: 'Autre', accessRole: 'owner' }] as never;
      await look();
      expect(await stopped()).toEqual([GONE]);
    } finally {
      delete process.env.POS_GOOGLE_AUTH_BASE;
      delete process.env.POS_GOOGLE_API_BASE;
      await sim.close();
    }
  });

  it('Outlook : supprimé, ou partage retiré ; un compte à reconnecter garde son propre avis', async () => {
    const m365 = await startSimulatedM365();
    try {
      m365.reset();
      attachAgendaGraph(m365);
      const a = await app.call('connectors.m365Create', { label: 'Compte', clientId: m365.clientId, tenant: m365.tenant, uses: { invitation: false, mail: false, agenda: true }, authority: m365.authority, graph: m365.graph });
      const p = await app.call('connectors.m365Connect', { id: a.id });
      await m365.approve(p.pending!.authorizationUrl);
      await connected(async () => (await app.call('connectors.m365Accounts'))[0]!.state);
      const c = await app.call('connectors.agendaCreate', { projectId, provider: 'microsoft', accountId: a.id, calendarId: GRAPH_CALENDAR, label: 'Outlook', ...SETTINGS });
      await watch(c.id);
      await look();
      const real = m365.route!;
      for (const [status, code, todo] of [[404, 'ErrorItemNotFound', GONE], [403, 'ErrorAccessDenied', CLOSED]] as const) {
        m365.route = (m, u, h, b) => (u.pathname.includes('/calendars/') ? { status, body: { error: { code, message: 'essai' } } } : real(m, u, h, b));
        await look();
        expect((await health(c.id)).state).toBe('failed');
        expect(await stopped()).toEqual([todo]);
        m365.route = real;
        await look();
        expect(await stopped()).toEqual([]);
      }
      await app.call('connectors.m365Disconnect', { id: a.id });
      await look();
      expect(await stopped()).toEqual([expect.stringContaining('Reconnectez le compte')]);
    } finally {
      await m365.close();
    }
  });
});
