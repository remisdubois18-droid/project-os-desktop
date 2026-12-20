/**
 * Mandat D-288, tranche heures (L2bis-A4) — heures de début et de fin d'une réunion, gardées avec le fuseau du poste, reprises
 * par l'agenda exporté : fichier ICS (réunion déplacée deux fois : même UID, SEQUENCE 0, 1, 2, aucun doublon) et CalDAV simulé
 * (même ressource réécrite sous condition). Refus d'une fin avant le début : rien d'écrit. Fuseau du poste lu, jamais supposé.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { parseIcs, unfoldIcs } from '../../src/core/connectors/ics';
import { MEETING_HOURS_ORDER_REFUSAL } from '../../src/core/contracts/api/meetings';
import { startSimulatedCaldav, type SimulatedCaldav } from '../helpers/simulated/caldav-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const PARIS = 'Europe/Paris';
const zoneBefore = process.env.TZ;
let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  process.env.TZ = PARIS; // fuseau du poste simulé (essai seulement ; le produit lit celui du système)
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

const schedule = (extra: Record<string, unknown> = {}) => app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-10-20', ...extra });
const setHours = (meetingId: string, hours: { start: string; end: string } | null) => app.call('meetings.setAccess', { meetingId, hours: hours && { ...hours, timeZone: PARIS } });
const journal = async () => (await app.call('history.list', { projectId, limit: 200 })).filter((e) => e.action === 'meetings.access_changed');

describe('heures de la réunion', () => {
  it('posées à la planification, avec le fuseau du poste ; lues par la réunion et par la liste', async () => {
    const m = await schedule({ hours: { start: '14:00', end: '15:30', timeZone: PARIS } });
    expect(m.hours).toEqual({ start: '14:00', end: '15:30', timeZone: PARIS });
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).hours).toEqual({ start: '14:00', end: '15:30', timeZone: PARIS });
    const list = await app.call('meetings.list', { projectId });
    expect(list[0]!.hours).toEqual({ start: '14:00', end: '15:30', timeZone: PARIS });
    // Sans heures : journée entière, comme avant.
    const sans = await schedule({ title: 'Point d’étape' });
    expect(sans.hours).toBeNull();
  });

  it('fin avant ou égale au début refusée, en le disant : aucune réunion créée, aucune heure changée', async () => {
    const before = (await app.call('meetings.list', { projectId })).length;
    await expect(schedule({ hours: { start: '15:00', end: '14:00', timeZone: PARIS } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('meetings.list', { projectId })).toHaveLength(before);
    const m = await schedule({ hours: { start: '14:00', end: '15:00', timeZone: PARIS } });
    const err = await setHours(m.meeting.id, { start: '16:00', end: '16:00' }).catch((e) => e);
    expect(err).toMatchObject({ code: 'VALIDATION' });
    expect(JSON.stringify(err.details ?? err.message)).toContain(MEETING_HOURS_ORDER_REFUSAL);
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).hours).toEqual({ start: '14:00', end: '15:00', timeZone: PARIS });
  });

  it('changées, gardées sans `hours`, retirées par `null` ; l’horaire au Journal', async () => {
    const m = await schedule();
    expect((await setHours(m.meeting.id, { start: '09:00', end: '10:00' })).hours).toEqual({ start: '09:00', end: '10:00', timeZone: PARIS });
    const kept = await app.call('meetings.setAccess', { meetingId: m.meeting.id, modality: 'room', accessLink: null });
    expect(kept).toMatchObject({ modality: 'room', hours: { start: '09:00', end: '10:00', timeZone: PARIS } });
    expect((await setHours(m.meeting.id, null)).hours).toBeUndefined();
    expect((await app.call('meetings.get', { meetingId: m.meeting.id })).hours).toBeNull();
    const summaries = JSON.stringify(await journal());
    expect(summaries).toContain('Horaire : 09 h 00 – 10 h 00');
    expect(summaries).toContain('Horaire : Journée entière');
  });

  it('fuseau envoyé par l’écran du poste d’origine, gardé tel quel ; fuseau inconnu refusé à l’origine, rien d’écrit', async () => {
    process.env.TZ = 'America/New_York'; // la partie locale ne lit pas son propre fuseau : celui de l'écran voyage avec les heures
    const m = await schedule({ hours: { start: '10:00', end: '11:00', timeZone: PARIS } });
    expect(m.hours!.timeZone).toBe(PARIS);
    const before = (await app.call('meetings.list', { projectId })).length;
    await expect(schedule({ hours: { start: '10:00', end: '11:00', timeZone: 'Inconnu/Nulle_Part' } })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Fuseau horaire inconnu') });
    expect(await app.call('meetings.list', { projectId })).toHaveLength(before);
  });

  it('écran de l’horaire : n’envoie que les heures ; modalité et lien gardés, même changés depuis par un autre geste', async () => {
    const LINK = 'https://teams.example.invalid/l/meetup-join/copil';
    const m = await schedule({ modality: 'remote', accessLink: LINK });
    // Un autre geste change la modalité après l'ouverture de l'écran de l'horaire : l'horaire ne la remet pas.
    await app.call('meetings.setAccess', { meetingId: m.meeting.id, modality: 'hybrid', accessLink: LINK });
    expect(await setHours(m.meeting.id, { start: '09:00', end: '10:00' })).toEqual({ modality: 'hybrid', accessLink: LINK, hours: { start: '09:00', end: '10:00', timeZone: PARIS } });
    const last = (await journal())[0]!;
    expect(JSON.stringify(last)).toContain('Horaire : 09 h 00 – 10 h 00');
    expect(JSON.stringify(last)).not.toContain('En salle ou à distance :');
  });
});

describe('agenda ICS exporté', () => {
  it('réunion déplacée deux fois (jour puis heures) : même UID, SEQUENCE 0, 1, 2, un seul événement, heures et fuseau', async () => {
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'agenda.ics');
    const m = await schedule({ hours: { start: '14:00', end: '15:00', timeZone: PARIS } });
    const c = await app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda', filePath: file, calendar: { calendarName: 'Refonte', include: { actions: true, milestones: true, meetings: true } } });
    const exportNow = async () => {
      const a = await app.call('connectors.analyse', { id: c.id });
      expect(a.problems).toEqual([]);
      await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
      return parseIcs(readFileSync(file, 'utf8'));
    };
    const uid = `${m.meeting.id}@project-os`;
    let read = await exportNow();
    expect(read.events.filter((e) => e.uid === uid)).toEqual([expect.objectContaining({ sequence: 0, date: '2026-10-20', time: '14:00', timeZone: PARIS, endTime: '15:00' })]);
    expect(unfoldIcs(readFileSync(file, 'utf8'))).toEqual(expect.arrayContaining(['DTSTART;TZID=Europe/Paris:20261020T140000', 'DTEND;TZID=Europe/Paris:20261020T150000', 'BEGIN:VTIMEZONE']));

    const item = await app.call('items.get', { id: m.meeting.id });
    await app.call('items.update', { id: item.id, rev: item.rev, fields: { date_reunion: '2026-10-22' } });
    read = await exportNow();
    expect(read.events.filter((e) => e.uid === uid)).toEqual([expect.objectContaining({ sequence: 1, date: '2026-10-22', time: '14:00' })]);

    await setHours(m.meeting.id, { start: '16:00', end: '17:30' });
    const a = await app.call('connectors.analyse', { id: c.id });
    expect(a.rows.find((r) => r.itemId === m.meeting.id)).toMatchObject({ status: 'update', changes: [{ label: 'Date', base: '22/10/2026, 14 h 00 – 15 h 00 (Europe/Paris)', result: '22/10/2026, 16 h 00 – 17 h 30 (Europe/Paris)' }] });
    read = await exportNow();
    expect(read.events.filter((e) => e.uid === uid)).toEqual([expect.objectContaining({ sequence: 2, date: '2026-10-22', time: '16:00', endTime: '17:30' })]);
    expect(read.events).toHaveLength(1);
    expect((await app.call('connectors.analyse', { id: c.id })).nothingToDo).toBe(true);
  });
});

describe('agenda CalDAV (serveur simulé)', () => {
  const PASSWORD = 'mot-de-passe-application-CALDAV-SIMULE';
  const COLL = '/cal/equipe/projet/';
  let cal: SimulatedCaldav;
  beforeAll(async () => {
    cal = await startSimulatedCaldav();
  });
  afterAll(() => cal.close());

  it('heures publiées ; heures changées : même ressource réécrite (If-Match), même UID, SEQUENCE 1, aucun doublon', async () => {
    cal.resources.clear();
    cal.log.length = 0;
    cal.set({ auth: `basic:alice:${PASSWORD}`, failNext: {}, noEtag: false, plainCollections: [], hooks: {}, extraHrefs: [] });
    const m = await schedule({ hours: { start: '14:00', end: '15:00', timeZone: PARIS } });
    let c = await app.call('connectors.create', {
      projectId,
      kind: 'calendar',
      label: 'Agenda CalDAV',
      remote: { kind: 'caldav', url: `${cal.url}${COLL}`, auth: 'basic', username: 'alice' },
      calendar: { calendarName: 'Projet', include: { actions: true, milestones: true, meetings: true } },
    });
    c = await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
    const publish = async () => {
      const a = await app.call('connectors.analyse', { id: c.id });
      expect(a.problems).toEqual([]);
      return app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    };
    await publish();
    const owned = () => [...cal.resources.keys()].filter((k) => k.includes('project-os'));
    expect(owned()).toHaveLength(1);
    const path = owned()[0]!;
    const first = parseIcs(cal.text(path)!);
    expect(first.problems).toEqual([]);
    expect(first.events[0]).toMatchObject({ uid: `${m.meeting.id}@project-os`, time: '14:00', timeZone: PARIS, endTime: '15:00', sequence: 0 });
    expect(cal.text(path)).toContain('BEGIN:VTIMEZONE');

    await setHours(m.meeting.id, { start: '15:00', end: '16:00' });
    cal.log.length = 0;
    await publish();
    expect(owned()).toEqual([path]);
    const writes = cal.log.filter((l) => l.method === 'PUT' || l.method === 'DELETE');
    expect(writes).toHaveLength(1);
    expect(writes[0]!.headers['if-match']).toBeTruthy();
    expect(parseIcs(cal.text(path)!).events[0]).toMatchObject({ uid: `${m.meeting.id}@project-os`, time: '15:00', endTime: '16:00', sequence: 1 });
  });
});
