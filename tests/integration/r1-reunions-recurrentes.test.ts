/**
 * Chantier R1 (audit du 18/12/2026, D-478) — réunions récurrentes : série planifiée d'un geste (toutes les séances créées d'avance,
 * dans une transaction), séances modifiables une à une, série modifiable (réglage passé aux séances à venir qui avaient encore la
 * valeur de la série) et arrêtable (séances à venir à la corbeille, restaurables). Heures d'horloge gardées de part et d'autre d'un
 * changement d'heure, quel que soit le fuseau du poste.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

const PARIS = 'Europe/Paris';
const zoneBefore = process.env.TZ;
let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  process.env.TZ = PARIS;
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => {
  env.cleanup();
  if (zoneBefore === undefined) delete process.env.TZ;
  else process.env.TZ = zoneBefore;
});

const hours = { start: '10:00', end: '11:00', timeZone: PARIS };
const weekly = (extra: Record<string, unknown> = {}) =>
  app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2027-10-12', hours, repeat: { rhythm: 'weekly', count: 4 }, ...extra } as never);
const dates = (s: { sessions: Array<{ date: string | null }> }) => s.sessions.map((x) => x.date);

describe('planifier une réunion qui se répète', () => {
  it('crée toutes les séances d’avance, à la même heure de part et d’autre du changement d’heure (31 octobre 2027)', async () => {
    const first = await weekly();
    expect(first.date).toBe('2027-10-12');
    expect(first.series).toMatchObject({ rhythm: 'weekly', rhythmLabel: 'chaque mardi', position: 1, count: 4, untilDate: '2027-11-02', stopped: false });
    const series = await app.call('meetings.series', { seriesId: first.series!.id });
    expect(dates(series)).toEqual(['2027-10-12', '2027-10-19', '2027-10-26', '2027-11-02']);
    expect(series.sessions.every((s) => s.hours?.start === '10:00' && s.hours.timeZone === PARIS)).toBe(true);
    const list = await app.call('meetings.list', { projectId });
    expect(list).toHaveLength(4);
    expect(list.map((m) => m.series?.position)).toEqual([1, 2, 3, 4]);
    // Chaque séance est une réunion ordinaire, avec son ordre du jour de départ et sa propre référence.
    expect(new Set(list.map((m) => m.item.ref)).size).toBe(4);
  });

  it('même calcul quel que soit le fuseau du poste (Auckland, New York)', async () => {
    for (const tz of ['Pacific/Auckland', 'America/New_York']) {
      process.env.TZ = tz;
      const s = await app.call('meetings.series', { seriesId: (await weekly({ title: `Point ${tz}` })).series!.id });
      expect(dates(s)).toEqual(['2027-10-12', '2027-10-19', '2027-10-26', '2027-11-02']);
    }
  });

  it('chaque mois le 31 : dernier jour des mois courts ; chaque mois le dernier vendredi', async () => {
    const day = await app.call('meetings.schedule', { projectId, title: 'Clôture mensuelle', date: '2027-01-31', repeat: { rhythm: 'monthly_day', until: '2027-05-31' } } as never);
    expect(dates(await app.call('meetings.series', { seriesId: day.series!.id }))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    const last = await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2027-01-29', repeat: { rhythm: 'monthly_weekday', count: 3 } } as never);
    expect(last.series!.rhythmLabel).toBe('chaque mois, le dernier vendredi');
    expect(dates(await app.call('meetings.series', { seriesId: last.series!.id }))).toEqual(['2027-01-29', '2027-02-26', '2027-03-26']);
  });

  it('refuse en le disant une série d’une seule séance, trop longue, ou sans date : rien n’est créé', async () => {
    await expect(app.call('meetings.schedule', { projectId, title: 'X', date: '2027-10-12', repeat: { rhythm: 'weekly', until: '2027-10-13' } } as never)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('au moins deux séances') });
    await expect(app.call('meetings.schedule', { projectId, title: 'X', date: '2027-10-12', repeat: { rhythm: 'weekly', until: '2029-10-14' } } as never)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('au plus 60') });
    await expect(app.call('meetings.schedule', { projectId, title: 'X', repeat: { rhythm: 'weekly', count: 3 } } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.schedule', { projectId, title: 'X', date: '2027-10-12', hours: { start: '11:00', end: '10:00', timeZone: PARIS }, repeat: { rhythm: 'weekly', count: 3 } } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('meetings.list', { projectId })).toHaveLength(0);
  });
});

describe('modifier une séance, puis la série', () => {
  it('une séance déplacée ou modifiée garde son réglage ; la série change les autres séances à venir', async () => {
    const first = await weekly();
    const seriesId = first.series!.id;
    const [s1, s2, s3, s4] = (await app.call('meetings.series', { seriesId })).sessions;
    // Exception : la 3e séance passe à 14 h, la 2e est déplacée au mercredi.
    await app.call('meetings.setAccess', { meetingId: s3!.meetingId, hours: { start: '14:00', end: '15:00', timeZone: PARIS } });
    const item2 = await app.call('items.get', { id: s2!.meetingId });
    await app.call('items.update', { id: item2.id, rev: item2.rev, fields: { date_reunion: '2027-10-20' } });
    // La série passe à 9 h et change de titre, à partir du 14 octobre (la 1re séance est passée).
    const r = await app.call('meetings.updateSeries', { seriesId, from: '2027-10-13', title: 'COPIL', hours: { start: '09:00', end: '10:00', timeZone: PARIS } });
    expect(r.outcome).toEqual({ updated: 3, added: 0, removed: 0 });
    const by = new Map(r.sessions.map((s) => [s.meetingId, s]));
    expect(by.get(s1!.meetingId)).toMatchObject({ title: 'Comité de pilotage', hours: { start: '10:00' } });
    expect(by.get(s2!.meetingId)).toMatchObject({ title: 'COPIL', date: '2027-10-20', hours: { start: '09:00' } });
    expect(by.get(s3!.meetingId)).toMatchObject({ title: 'COPIL', hours: { start: '14:00' } });
    expect(by.get(s4!.meetingId)).toMatchObject({ title: 'COPIL', hours: { start: '09:00' } });
    expect(r).toMatchObject({ title: 'COPIL', hours: { start: '09:00' } });
    const journal = await app.call('history.list', { projectId, limit: 200 });
    expect(journal.some((e) => e.action === 'meetings.series_changed')).toBe(true);
  });

  it('fin repoussée : séances ajoutées avec les réglages de la série ; fin rapprochée : séances à venir à la corbeille', async () => {
    const seriesId = (await weekly()).series!.id;
    const longer = await app.call('meetings.updateSeries', { seriesId, from: '2027-09-30', until: '2027-11-16' });
    expect(longer.outcome).toEqual({ updated: 0, added: 2, removed: 0 });
    expect(dates(longer)).toEqual(['2027-10-12', '2027-10-19', '2027-10-26', '2027-11-02', '2027-11-09', '2027-11-16']);
    expect(longer.sessions.at(-1)!.hours?.start).toBe('10:00');
    const shorter = await app.call('meetings.updateSeries', { seriesId, from: '2027-09-30', until: '2027-10-26' });
    expect(shorter.outcome.removed).toBe(3);
    expect(dates(shorter)).toEqual(['2027-10-12', '2027-10-19', '2027-10-26']);
    expect(await app.call('meetings.list', { projectId })).toHaveLength(3);
  });

  it('séance retirée seule (corbeille) : la série continue sans elle et ne la recrée pas', async () => {
    const seriesId = (await weekly()).series!.id;
    const s2 = (await app.call('meetings.series', { seriesId })).sessions[1]!;
    const item = await app.call('items.get', { id: s2.meetingId });
    await app.call('items.delete', { id: item.id, rev: item.rev });
    const after = await app.call('meetings.updateSeries', { seriesId, from: '2027-09-30', until: '2027-11-09' });
    expect(dates(after)).toEqual(['2027-10-12', '2027-10-26', '2027-11-02', '2027-11-09']);
    expect((await app.call('meetings.get', { meetingId: after.sessions[1]!.meetingId })).series).toMatchObject({ position: 2, count: 4 });
  });
});

describe('arrêter la série', () => {
  it('séances ouvertes après la date du jour à la corbeille ; tenues et passées gardées ; restaurables ; plus de modification', async () => {
    const seriesId = (await weekly()).series!.id;
    const [s1] = (await app.call('meetings.series', { seriesId })).sessions;
    const stopped = await app.call('meetings.stopSeries', { seriesId, from: '2027-10-19' });
    expect(stopped.outcome.removed).toBe(2);
    expect(stopped.stoppedAt).not.toBeNull();
    expect(dates(stopped)).toEqual(['2027-10-12', '2027-10-19']);
    expect(stopped.sessions[0]!.meetingId).toBe(s1!.meetingId);
    // Deuxième clic : rien ne change.
    expect((await app.call('meetings.stopSeries', { seriesId, from: '2027-10-19' })).outcome.removed).toBe(0);
    await expect(app.call('meetings.updateSeries', { seriesId, from: '2027-10-19', title: 'Autre' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('arrêtée') });
    // La corbeille garde les séances retirées : on peut en reprendre une.
    const trashed = (await app.call('items.list', { projectId, includeDeleted: true } as never)).filter((i) => i.deletedAt);
    expect(trashed).toHaveLength(2);
    await app.call('items.restore', { id: trashed[0]!.id, rev: trashed[0]!.rev });
    expect((await app.call('meetings.series', { seriesId })).sessions).toHaveLength(3);
    const journal = await app.call('history.list', { projectId, limit: 200 });
    expect(journal.find((e) => e.action === 'meetings.series_stopped')).toBeTruthy();
  });
});

describe('corrections de la relecture', () => {
  it('fin rapprochée : jugée sur la date réelle d’une séance déplacée', async () => {
    const seriesId = (await weekly()).series!.id;
    const [, , s3, s4] = (await app.call('meetings.series', { seriesId })).sessions;
    // La 4e séance est avancée avant la nouvelle fin, la 3e reportée après.
    for (const [s, date] of [[s4!, '2027-10-18'], [s3!, '2027-11-10']] as const) {
      const it = await app.call('items.get', { id: s.meetingId });
      await app.call('items.update', { id: it.id, rev: it.rev, fields: { date_reunion: date } });
    }
    const r = await app.call('meetings.updateSeries', { seriesId, from: '2027-10-01', until: '2027-10-19' });
    expect(r.outcome.removed).toBe(1);
    expect(r.sessions.map((x) => x.meetingId)).toContain(s4!.meetingId);
    expect(r.sessions.map((x) => x.meetingId)).not.toContain(s3!.meetingId);
  });

  it('fin rapprochée puis repoussée : les séances mises à la corbeille sont reprises, sans doublon', async () => {
    const seriesId = (await weekly()).series!.id;
    const ids = (await app.call('meetings.series', { seriesId })).sessions.map((x) => x.meetingId);
    await app.call('meetings.updateSeries', { seriesId, from: '2027-10-01', until: '2027-10-19' });
    const again = await app.call('meetings.updateSeries', { seriesId, from: '2027-10-01', until: '2027-11-09' });
    expect(again.outcome).toEqual({ updated: 0, added: 3, removed: 0 });
    expect(dates(again)).toEqual(['2027-10-12', '2027-10-19', '2027-10-26', '2027-11-02', '2027-11-09']);
    expect(again.sessions.slice(0, 4).map((x) => x.meetingId)).toEqual(ids);
    expect((await app.call('items.list', { projectId, includeDeleted: true } as never)).filter((i) => i.deletedAt)).toHaveLength(0);
  });

  it('une date « aujourd’hui » ancienne ne touche aucune séance passée', async () => {
    const past = await app.call('meetings.schedule', { projectId, title: 'Ancien point', date: '2026-01-06', repeat: { rhythm: 'weekly', until: '2027-02-23' } } as never);
    const r = await app.call('meetings.stopSeries', { seriesId: past.series!.id, from: '2025-01-01' });
    // Seules les séances après la veille de la date de la partie locale partent ; janvier 2026 reste.
    expect(r.sessions[0]!.date).toBe('2026-01-06');
    expect(r.sessions.every((x) => (x.date ?? '') <= new Date().toISOString().slice(0, 10))).toBe(true);
  });

  it('séances effacées définitivement : la série sans plus aucune séance est effacée aussi (D-326)', async () => {
    const seriesId = (await weekly()).series!.id;
    const live = await app.call('meetings.series', { seriesId });
    for (const x of live.sessions) {
      const it = await app.call('items.get', { id: x.meetingId });
      await app.call('items.delete', { id: it.id, rev: it.rev });
    }
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: live.sessions[0]!.meetingId }] });
    expect((await app.call('meetings.series', { seriesId })).sessions).toHaveLength(0);
    await app.call('trash.empty', { projectId });
    await expect(app.call('meetings.series', { seriesId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
