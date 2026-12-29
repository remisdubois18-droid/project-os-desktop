/**
 * D-586 (UC-39) : agenda dans les deux sens, par l'API réelle du backend, contre un serveur CalDAV et un Graph simulés sur la
 * boucle locale. Aucun compte réel. Vérifie : découverte, analyse sans écriture, échange dans les deux sens, conflit,
 * suppression signalée, événement privé, coupures, modification concurrente, secret au coffre seulement, une trace.
 */
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AgendaAnalysis, AgendaConnection } from '../../src/core/contracts/api/connectors-agenda';
import type { AgendaChoices, AgendaRow } from '../../src/core/connectors/agenda/plan';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startAgendaCaldav, vevent, type AgendaCaldav } from '../helpers/simulated/agenda-caldav';
import { GRAPH_CALENDAR, attachAgendaGraph, type AgendaGraph } from '../helpers/simulated/agenda-graph';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let dav: AgendaCaldav;
let store: MemorySecretStore;
const NOW = '2026-11-02T08:00:00.000Z';

beforeEach(async () => {
  dav = await startAgendaCaldav();
  env = testEnv();
  store = new MemorySecretStore();
  app = env.makeApp({ secrets: store, clock: () => new Date(NOW) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  env.cleanup();
  await dav.close();
});

const settings = { include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90 };
const server = () => ({ url: dav.url, auth: 'basic' as const, username: dav.username });
const connect = (over: Record<string, unknown> = {}): Promise<AgendaConnection> =>
  app.call('connectors.agendaCreate', { projectId, provider: 'caldav', server: server(), secret: dav.password, calendarId: dav.calendar, label: 'Agenda commun', ...settings, ...over } as never);
const analyse = (c: AgendaConnection) => app.call('connectors.agendaAnalyse', { id: c.id });
const apply = (a: AgendaAnalysis, choices: AgendaChoices = {}) => app.call('connectors.agendaApply', { id: a.connection.id, fingerprint: a.fingerprint, choices, consent: true });
const meeting = async (title = 'Point projet', hours: { start: string; end: string } | null = { start: '09:00', end: '10:00' }) =>
  (await app.call('meetings.schedule', { projectId, title, date: '2026-11-10', ...(hours ? { hours: { ...hours, timeZone: 'Europe/Paris' } } : {}) })).meeting;
const action = (title: string, due: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { echeance: due } });
const rowOf = (a: AgendaAnalysis, test: (r: AgendaRow) => boolean) => a.rows.find(test)!;
const writes = () => dav.log.filter((l) => l.method === 'PUT' || l.method === 'DELETE');
const nameOf = (id: string) => `${id}@project-os.ics`;

describe('CalDAV', () => {
  it('découvre les agendas ; l’analyse n’écrit rien ; l’envoi crée des événements qui portent leur clé', async () => {
    const calendars = await app.call('connectors.agendaCalendars', { provider: 'caldav', server: server(), secret: dav.password });
    expect(calendars).toEqual([{ id: dav.calendar, label: 'Projets & réunions', writable: true }]);
    const m = await meeting();
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    const a = await analyse(c);
    expect(a.rows.map((r) => [r.kind, r.decision, r.title]).sort()).toEqual([['new_in_project', 'send', 'Point projet'], ['new_in_project', 'send', 'Relire']]);
    expect(writes()).toEqual([]);
    const run = await apply(a);
    expect(run.counts).toEqual({ done: 2, changed: 0, unknown: 0, failed: 0 });
    expect(dav.eventOf(nameOf(m.id))).toMatch(/DTSTART;TZID=Europe\/Paris:20261110T090000/);
    expect(dav.eventOf(nameOf(x.id))).toMatch(/DTSTART;VALUE=DATE:20261112\r\nDTEND;VALUE=DATE:20261113/);
    expect(writes().every((w) => w.ifNoneMatch === '*')).toBe(true);
    // Rien à refaire, une seule trace, aucun titre dans la trace enregistrée.
    expect(await analyse(c)).toMatchObject({ rows: [], unchanged: 2 });
    expect(await app.call('connectors.agendaRuns', { id: c.id })).toHaveLength(1);
    const db = readFileSync(join(env.workspacesDir, 'ws', readdirSync(join(env.workspacesDir, 'ws')).find((f) => f.endsWith('.db') || f.endsWith('.sqlite') || f.endsWith('.sqlite3'))!)).toString('latin1');
    expect(db).not.toContain(dav.password);
  });

  it('reprend date, heures et titre changés dans l’agenda, par les services du noyau', async () => {
    const m = await meeting();
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    dav.put(nameOf(m.id), dav.eventOf(nameOf(m.id)).replace('20261110T090000', '20261111T140000').replace('20261110T100000', '20261111T153000').replace('Point projet', 'Point élargi'));
    dav.put(nameOf(x.id), dav.eventOf(nameOf(x.id)).replace('20261112', '20261116').replace('20261113', '20261117'));
    const a = await analyse(c);
    expect(a.rows.every((r) => r.changes.every((ch) => ch.direction === 'to_project'))).toBe(true);
    expect((await apply(a)).counts.done).toBe(2);
    const d = await app.call('meetings.get', { meetingId: m.id });
    expect([d.meeting.title, d.date, d.hours]).toEqual(['Point élargi', '2026-11-11', { start: '14:00', end: '15:30', timeZone: 'Europe/Paris' }]);
    expect((await app.call('items.get', { id: x.id })).fields.echeance).toBe('2026-11-16');
    expect(await analyse(c)).toMatchObject({ rows: [], unchanged: 2 });
  });

  it('événement au fuseau inconnu : nommé et laissé, les autres sont comparés ; jamais pris pour une suppression', async () => {
    const m = await meeting();
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    dav.put(nameOf(m.id), dav.eventOf(nameOf(m.id)).replace(/BEGIN:VTIMEZONE[\s\S]*END:VTIMEZONE\r\n/, '').replaceAll('TZID=Europe/Paris', 'TZID=Inconnu/Ailleurs'));
    dav.put(nameOf(x.id), dav.eventOf(nameOf(x.id)).replace('Relire', 'Relire vite'));
    dav.put('autre.ics', vevent({ uid: 'autre', summary: 'Comité\u202e', start: ';TZID=Inconnu/Ailleurs:20261113T090000' }));
    const a = await analyse(c);
    expect(a.unread).toMatchObject([{ title: 'Point projet', date: '2026-11-10', reason: expect.stringContaining('Inconnu/Ailleurs') }, { title: 'Comité', date: '2026-11-13' }]);
    expect(a.rows.map((r) => [r.kind, r.title])).toEqual([['linked', 'Relire']]);
    expect((await apply(a)).counts).toMatchObject({ done: 1, failed: 0 });
    expect((await app.call('items.get', { id: x.id })).title).toBe('Relire vite');
    // Hors de la période, l'événement est relu seul : même règle.
    dav.put(nameOf(m.id), dav.eventOf(nameOf(m.id)).replaceAll('20261110', '20270610'));
    expect(await analyse(c)).toMatchObject({ rows: [], unread: [{ title: 'Comité' }, { title: 'Point projet', date: '2027-06-10' }] });
  });

  it('événement étranger illisible, même titre et même jour : l’envoi n’est pas retenu d’office', async () => {
    await meeting('Comité');
    dav.put('autre.ics', vevent({ uid: 'autre', summary: 'Comité', start: ';TZID=Inconnu/Ailleurs:20261110T090000' }));
    expect((await analyse(await connect())).rows).toMatchObject([{ kind: 'new_in_project', decision: 'skip', allowed: ['send', 'skip', 'unfollow'], notes: [expect.stringContaining('doublon')] }]);
  });

  it('conflit : rien sans choix ; « garder Project OS » écrit l’agenda, « prendre l’agenda » écrit le projet', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    dav.put(nameOf(x.id), dav.eventOf(nameOf(x.id)).replace('Relire', 'Relire vite'));
    await app.call('items.update', { id: x.id, rev: x.rev, title: 'Relire bien' });
    let a = await analyse(c);
    expect(a.rows[0]!.changes[0]!.direction).toBe('conflict');
    await expect(apply(a)).rejects.toThrow(/Rien n’est choisi/);
    await apply(a, { conflicts: { [`${a.rows[0]!.id}|title`]: 'project' } });
    expect(dav.eventOf(nameOf(x.id))).toContain('SUMMARY:Relire bien');
    a = await analyse(c);
    expect(a).toMatchObject({ rows: [], unchanged: 1 });
  });

  it('événement supprimé de l’agenda : signalé, l’élément reste ; recréé ou plus suivi au choix', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    dav.resources.clear();
    let a = await analyse(c);
    expect(a.rows).toMatchObject([{ kind: 'missing_in_agenda', decision: 'skip' }]);
    await apply(a, { rows: { [a.rows[0]!.id]: 'recreate' } });
    expect(dav.resources.size).toBe(1);
    dav.resources.clear();
    a = await analyse(c);
    await apply(a, { rows: { [a.rows[0]!.id]: 'unfollow' } });
    expect((await analyse(c)).rows).toMatchObject([{ kind: 'unfollowed', decision: 'skip' }]);
    expect((await app.call('items.get', { id: x.id })).deletedAt).toBeNull();
  });

  it('élément supprimé du projet : l’événement n’est retiré que sur choix', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    await app.call('items.delete', { id: x.id, rev: x.rev });
    const a = await analyse(c);
    expect(a.rows).toMatchObject([{ kind: 'gone_in_project', decision: 'skip' }]);
    expect(dav.resources.size).toBe(1);
    await apply(a, { rows: { [a.rows[0]!.id]: 'remove' } });
    expect(dav.resources.size).toBe(0);
  });

  it('nouvel événement repris comme réunion ; privé : « Occupé », son titre n’entre nulle part', async () => {
    const c = await connect();
    dav.put('a.ics', vevent({ uid: 'a', summary: 'Comité', start: ';TZID=Europe/Paris:20261118T100000', end: ';TZID=Europe/Paris:20261118T110000', extra: ['LOCATION:Salle B'] }));
    dav.put('b.ics', vevent({ uid: 'b', summary: 'Rendez-vous médical', start: ';TZID=Europe/Paris:20261119T100000', end: ';TZID=Europe/Paris:20261119T110000', extra: ['CLASS:PRIVATE'] }));
    const a = await analyse(c);
    expect(JSON.stringify(a)).not.toContain('médical');
    expect(a.rows.map((r) => [r.title, r.decision])).toEqual([['Comité', 'skip'], ['Occupé', 'skip']]);
    await apply(a, { rows: Object.fromEntries(a.rows.map((r) => [r.id, 'create' as const])) });
    const meetings = await app.call('meetings.list', { projectId });
    expect(meetings.map((m) => m.item.title).sort()).toEqual(['Comité', 'Occupé']);
    expect(await analyse(c)).toMatchObject({ rows: [], unchanged: 2 });
    expect(writes()).toEqual([]);
  });

  it('série : lue, jamais modifiée', async () => {
    const c = await connect();
    const text = vevent({ uid: 's', summary: 'Hebdo', start: ':20261103T080000Z', end: ':20261103T090000Z', extra: ['RRULE:FREQ=WEEKLY'] });
    const path = dav.put('s.ics', text);
    const occurrence = (d: string) => vevent({ uid: 's', summary: 'Hebdo', start: `:${d}T080000Z`, end: `:${d}T090000Z`, extra: [`RECURRENCE-ID:${d}T080000Z`] });
    dav.options.expanded.set(path, occurrence('20261103').replace('END:VCALENDAR\r\n', '') + occurrence('20261110').split('\r\n').slice(3).join('\r\n'));
    const a = await analyse(c);
    expect(a.rows).toMatchObject([{ title: 'Hebdo', recurring: true }, { title: 'Hebdo', recurring: true }]);
    await apply(a, { rows: { [a.rows[1]!.id]: 'create' } });
    const m = (await app.call('meetings.list', { projectId }))[0]!.item;
    const item = await app.call('items.get', { id: m.id });
    await app.call('items.update', { id: m.id, rev: item.rev, title: 'Hebdo du 10' });
    const next = rowOf(await analyse(c), (r) => r.itemId === m.id);
    expect(next).toMatchObject({ allowed: ['skip'], changes: [{ field: 'title', direction: 'none', project: 'Hebdo du 10', agenda: 'Hebdo' }] });
    expect(next.notes.join(' ')).toMatch(/série/);
    expect(writes()).toEqual([]);
  });

  it('coupure après l’écriture : issue inconnue dite, les autres aboutissent, l’analyse suivante retrouve l’événement sans doublon', async () => {
    await action('Un', '2026-11-12');
    await action('Deux', '2026-11-13');
    const c = await connect();
    dav.options.cutWrite = 'after';
    const run = await apply(await analyse(c));
    expect(run.lines.map((l) => l.outcome)).toEqual(['unknown', 'done']);
    expect(dav.resources.size).toBe(2);
    const a = await analyse(c);
    expect(a.rows).toMatchObject([{ kind: 'same', decision: 'link' }]);
    await apply(a);
    expect(dav.resources.size).toBe(2);
    expect(await analyse(c)).toMatchObject({ rows: [], unchanged: 2 });
  });

  it('événement modifié pendant l’application : jamais écrasé, dit sur sa ligne', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    await app.call('items.update', { id: x.id, rev: x.rev, title: 'Relire bien' });
    const a = await analyse(c);
    dav.options.beforeWrite = (path) => void dav.put(path, dav.resources.get(path)!.text.replace('SUMMARY:Relire', 'SUMMARY:Autre personne'));
    const run = await apply(a);
    dav.options.beforeWrite = null;
    expect(run.lines).toMatchObject([{ outcome: 'changed' }]);
    expect(dav.eventOf(nameOf(x.id))).toContain('SUMMARY:Autre personne');
    expect((await analyse(c)).rows[0]!.changes[0]!.direction).toBe('conflict');
  });

  it('projet prêté : l’analyse se lit, l’application demande l’accord, puis passe', async () => {
    await meeting();
    const c = await connect();
    const shared = join(env.root, 'partage');
    mkdirSync(shared);
    await app.call('documents.setFolder', { folderPath: shared });
    await app.call('projectfile.give', { projectId, plain: true, to: 'Marie', until: '2026-11-14' } as never);
    const a = await analyse(c);
    expect(a.problem).toBeNull();
    const refusal = await apply(a).then(() => null, (e: { code: string; details: { reason: string; token: string } }) => e);
    expect(refusal).toMatchObject({ code: 'FORBIDDEN', details: { reason: 'lent_confirmation_required' } });
    expect(writes()).toEqual([]);
    await app.call('projectfile.confirmLentWrite', { projectId, token: refusal!.details.token });
    expect((await apply(a)).counts).toMatchObject({ done: 1, failed: 0 });
  });

  it('relié sous un autre profil : ni lu ni écrit, et le mot de passe ne se remplace pas ; se détache', async () => {
    await meeting();
    const c = await connect();
    app.requireSession().db.run("UPDATE connector_agenda_connections SET owner_id = 'autre-profil' WHERE id = ?", c.id);
    const before = dav.log.length;
    await expect(analyse(c)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('connectors.agendaSetSecret', { id: c.id, secret: 'autre' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('connectors.agendaUpdate', { id: c.id, rev: c.rev, label: c.label, ...settings, accountId: 'autre-compte' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(dav.log).toHaveLength(before);
    await app.call('connectors.agendaArchive', { id: c.id, rev: c.rev });
  });

  it('agenda changé après l’analyse : refus entier ; réponse coupée : refusée, jamais une liste plus courte', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    const a = await analyse(c);
    await app.call('items.update', { id: x.id, rev: x.rev, title: 'Relire bien' });
    await expect(apply(a)).rejects.toThrow(/a changé depuis la comparaison/);
    expect(writes()).toEqual([]);
    dav.put('a.ics', vevent({ uid: 'a', summary: 'A', start: ':20261118T100000Z' }));
    dav.options.truncate = true;
    await expect(analyse(c)).rejects.toThrow(/incomplète/);
  });

  it('serveur sans ETag après l’écriture : la suite reste possible', async () => {
    dav.options.putWithoutEtag = true;
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    await app.call('items.update', { id: x.id, rev: x.rev, title: 'Relire bien' });
    expect((await apply(await analyse(c))).counts.done).toBe(1);
    expect(dav.eventOf(nameOf(x.id))).toContain('SUMMARY:Relire bien');
  });

  it('secret : au coffre, jamais ailleurs ni dans un message ; effacé au retrait ; mauvais mot de passe sans fuite', async () => {
    const wrong = connect({ secret: 'autre-motdepasse' });
    await expect(wrong).rejects.toThrow(/accès refusé/);
    await expect(wrong).rejects.not.toThrow(/autre-motdepasse/);
    const c = await connect();
    expect(JSON.stringify([c, await analyse(c), await app.call('history.list', { projectId, limit: 50 } as never)])).not.toContain(dav.password);
    expect(store.keys('connectors/agenda-')).toHaveLength(1);
    await app.call('connectors.agendaArchive', { id: c.id, rev: c.rev });
    expect(store.keys('connectors/agenda-')).toHaveLength(0);
    await expect(analyse(c)).rejects.toThrow(/plus relié/);
  });

  it('même agenda deux fois, ou déjà tenu par un export : refusé, dans les deux sens', async () => {
    const outgoing = { projectId, kind: 'calendar', label: 'Export', remote: { kind: 'caldav', url: `${dav.origin}${dav.calendar}`, auth: 'basic', username: dav.username }, calendar: { direction: 'outgoing', calendarName: 'P', include: { actions: true, milestones: true, meetings: true } } } as never;
    const c = await connect();
    await expect(connect()).rejects.toThrow(/déjà relié/);
    await expect(app.call('connectors.create', outgoing)).rejects.toMatchObject({ details: [{ message: expect.stringMatching(/deux sens/) }] });
    await app.call('connectors.agendaArchive', { id: c.id, rev: c.rev });
    await app.call('connectors.create', outgoing);
    await expect(connect()).rejects.toThrow(/envoie déjà un agenda/);
  });

  it('adresse du serveur seule : la bonne adresse est dite, la redirection jamais suivie', async () => {
    dav.options.wellKnown = '/dav/';
    await expect(app.call('connectors.agendaCalendars', { provider: 'caldav', server: { ...server(), url: dav.origin }, secret: dav.password })).rejects.toThrow(`${dav.origin}/dav/`);
  });

  it('lecture seule : reprise possible, aucun envoi proposé', async () => {
    dav.options.readOnly = true;
    await action('Relire', '2026-11-12');
    const c = await connect();
    expect(await analyse(c)).toMatchObject({ writable: false, rows: [] });
  });

  it('jalon : date reprise dans les deux sens', async () => {
    const phased = (await app.call('projects.create', { name: 'Avec étapes', methodKey: 'builtin.phases' })).id;
    const phase = (await app.call('phases.overview', { projectId: phased })).phases[0]!;
    await app.call('phases.plan', { projectId: phased, phaseKey: phase.key, plannedEnd: '2026-11-20', previousPlannedEnd: phase.plannedEnd });
    const c = await connect({ projectId: phased });
    const a = await analyse(c);
    const milestone = rowOf(a, (r) => r.objectKind === 'milestone' && r.when.includes('20'));
    await apply(a, { rows: Object.fromEntries(a.rows.filter((r) => r !== milestone).map((r) => [r.id, 'skip' as const])) });
    const [path, r] = [...dav.resources][0]!;
    dav.put(path, r.text.replace('20261120', '20261125').replace('20261121', '20261126'));
    const b = await analyse(c);
    await apply(b, { rows: Object.fromEntries(b.rows.filter((x) => x.kind !== 'linked').map((x) => [x.id, 'skip' as const])) });
    expect((await app.call('phases.overview', { projectId: phased })).phases[0]!.plannedEnd).toBe('2026-11-25');
  });
});

describe('agenda relié de nouveau, et écarts qu’on ne peut pas écrire', () => {
  const relink = async (c: AgendaConnection) => {
    const now = (await app.call('connectors.agendaConnections'))[0]!;
    await app.call('connectors.agendaArchive', { id: c.id, rev: now.rev });
    return connect();
  };

  it('événement déplacé hors de la période, agenda relié de nouveau : reconnu à l’envoi, puis comparé, sans doublon', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    dav.put(nameOf(x.id), dav.eventOf(nameOf(x.id)).replace('20261112', '20270901').replace('20261113', '20270902'));
    const again = await relink(c);
    const run = await apply(await analyse(again));
    expect(run.lines).toMatchObject([{ outcome: 'changed', message: expect.stringMatching(/déjà dans l’agenda.*relié/) }]);
    expect(dav.resources.size).toBe(1);
    const a = await analyse(again);
    expect(a.rows).toMatchObject([{ kind: 'linked', changes: [{ field: 'when', direction: 'conflict', project: '12/11/2026', agenda: '01/09/2027' }] }]);
    await apply(a, { conflicts: { [`${a.rows[0]!.id}|when`]: 'agenda' } });
    expect((await app.call('items.get', { id: x.id })).fields.echeance).toBe('2027-09-01');
  });

  it('événement privé et événement de nuit déjà repris en réunions : reliés, jamais envoyés en double', async () => {
    dav.put('nuit.ics', vevent({ uid: 'nuit', summary: 'Bascule de nuit', start: ';TZID=Europe/Paris:20261118T220000', end: ';TZID=Europe/Paris:20261119T020000' }));
    dav.put('prive.ics', vevent({ uid: 'prive', summary: 'Rendez-vous', start: ';TZID=Europe/Paris:20261119T100000', end: ';TZID=Europe/Paris:20261119T110000', extra: ['CLASS:PRIVATE'] }));
    const c = await connect();
    const first = await analyse(c);
    await apply(first, { rows: Object.fromEntries(first.rows.map((r) => [r.id, 'create' as const])) });
    const again = await relink(c);
    const a = await analyse(again);
    expect(a.rows.map((r) => [r.title, r.kind, r.decision]).sort()).toEqual([['Bascule de nuit', 'same', 'link'], ['Occupé', 'same', 'link']]);
    await apply(a);
    expect([writes(), dav.resources.size]).toEqual([[], 2]);
    expect(await analyse(again)).toMatchObject({ rows: [], unchanged: 2 });
  });

  it('événement de nuit repris en réunion : à jour tant que son jour ne bouge pas, puis le nouveau jour est proposé', async () => {
    dav.put('nuit.ics', vevent({ uid: 'nuit', summary: 'Bascule de nuit', start: ';TZID=Europe/Paris:20261118T220000', end: ';TZID=Europe/Paris:20261119T020000' }));
    const c = await connect();
    const first = await analyse(c);
    await apply(first, { rows: { [first.rows[0]!.id]: 'create' } });
    expect(await analyse(c)).toMatchObject({ rows: [], unchanged: 1 });
    dav.put('nuit.ics', vevent({ uid: 'nuit', summary: 'Bascule de nuit', start: ';TZID=Europe/Paris:20261120T220000', end: ';TZID=Europe/Paris:20261121T020000' }));
    const a = await analyse(c);
    expect(a.rows[0]!.changes).toMatchObject([{ field: 'when', direction: 'to_project', agenda: '20/11/2026', options: [] }]);
    await apply(a);
    const m = (await app.call('meetings.list', { projectId }))[0]!.item;
    expect((await app.call('meetings.get', { meetingId: m.id })).date).toBe('2026-11-20');
    // Déplacée dans le projet : l'écart se voit, l'événement n'est pas réécrit.
    const item = await app.call('items.get', { id: m.id });
    await app.call('items.update', { id: m.id, rev: item.rev, fields: { date_reunion: '2026-11-25' } });
    expect((await analyse(c)).rows).toMatchObject([{ decision: 'skip', allowed: ['skip'], changes: [{ direction: 'none', project: '25/11/2026', agenda: '20/11/2026' }] }]);
  });

  it('agenda passé en lecture seule : l’écart est montré avec ses deux valeurs, et rien ne s’applique', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    dav.options.readOnly = true;
    await app.call('items.update', { id: x.id, rev: x.rev, fields: { echeance: '2026-11-25' } });
    const a = await analyse(c);
    expect(a.rows).toMatchObject([{ kind: 'linked', decision: 'skip', allowed: ['skip'], changes: [{ direction: 'none', project: '25/11/2026', agenda: '12/11/2026' }], notes: [expect.stringMatching(/lecture seule/)] }]);
    await expect(apply(a)).rejects.toThrow(/Rien n’est choisi/);
  });

  it('valeur changée dans l’agenda : la personne peut garder celle de Project OS, qui repart dans l’agenda', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    dav.put(nameOf(x.id), dav.eventOf(nameOf(x.id)).replace('20261112', '20261105').replace('20261113', '20261106'));
    const a = await analyse(c);
    await apply(a, { conflicts: { [`${a.rows[0]!.id}|when`]: 'project' } });
    expect(dav.eventOf(nameOf(x.id))).toMatch(/DTSTART;VALUE=DATE:20261112/);
    expect((await app.call('items.get', { id: x.id })).fields.echeance).toBe('2026-11-12');
    expect(await analyse(c)).toMatchObject({ rows: [], unchanged: 1 });
  });

  it('étape retirée de la méthode : son jalon reste proposé au retrait', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await connect();
    await apply(await analyse(c));
    // Lien d'une étape que la méthode n'a plus : même forme que celui d'un jalon envoyé.
    const old = `${projectId}-ancienne@project-os.ics`;
    dav.put(`${projectId}-ancienne@project-os.ics`, dav.eventOf(nameOf(x.id)).replaceAll(x.id, `${projectId}-ancienne`).replace('SUMMARY:Relire', 'SUMMARY:Jalon retiré'));
    const key = app.requireSession().db.get<{ k: string }>('SELECT own_key AS k FROM connector_agenda_links')!.k.replace(x.id, `${projectId}-ancienne`);
    app.requireSession().db.run("INSERT INTO connector_agenda_links (connection_id, own_key, item_id, event_id, event_uid, origin, state, base, updated_at) VALUES (?, ?, NULL, ?, ?, 'project', 'followed', ?, ?)", c.id, key, `${dav.calendar}${encodeURIComponent(old)}`, key, JSON.stringify({ title: 'Jalon : ancienne', when: { date: '2026-11-12' }, place: null }), NOW);
    const a = await analyse(c);
    expect(a.otherProjects).toBe(0);
    expect(rowOf(a, (r) => r.kind === 'gone_in_project')).toMatchObject({ objectKind: 'milestone', title: 'Jalon : ancienne', allowed: ['skip', 'remove', 'unfollow'] });
  });
});

describe('mise à jour longue : où elle en est, et l’arrêt', () => {
  it('l’arrêt laisse finir l’événement en cours ; le bilan dit ce qui n’est pas parti, et la suite repart de là', async () => {
    for (let i = 1; i <= 5; i += 1) await action(`Relire ${i}`, '2026-11-12');
    const c = await connect();
    expect(await app.call('connectors.agendaProgress', { id: c.id })).toBeNull();
    expect(await app.call('connectors.agendaStop', { id: c.id })).toEqual({ stopping: false });
    const seen: unknown[] = [];
    dav.options.beforeWrite = async () => {
      seen.push(await app.call('connectors.agendaProgress', { id: c.id }));
      if (seen.length === 2) expect(await app.call('connectors.agendaStop', { id: c.id })).toEqual({ stopping: true });
    };
    const run = await apply(await analyse(c));
    expect(seen).toEqual([{ done: 0, total: 5, stopping: false }, { done: 1, total: 5, stopping: false }]);
    expect(run.counts).toEqual({ done: 2, changed: 0, unknown: 0, failed: 0, left: 3 });
    expect([run.lines.length, dav.resources.size]).toEqual([2, 2]);
    expect(await app.call('connectors.agendaProgress', { id: c.id })).toBeNull();
    expect((await app.call('connectors.agendaRuns', { id: c.id }))[0]!.counts.left).toBe(3);
    expect(JSON.stringify(app.requireSession().db.all('SELECT * FROM events'))).toContain('arrêté avant 3 autres changements');
    // Demandé pendant la relecture qui précède le premier envoi : rien ne part.
    dav.options.beforeWrite = null;
    const again = await analyse(c);
    const early = apply(again);
    const refused = expect(early).rejects.toThrow(/arrêtée avant le premier changement/);
    await app.call('connectors.agendaStop', { id: c.id });
    await refused;
    expect(dav.resources.size).toBe(2);
    // L'arrêt ne vaut que pour cette fois : la comparaison suivante propose le reste, sans doublon.
    dav.options.beforeWrite = null;
    const rest = await analyse(c);
    expect([rest.rows.length, rest.unchanged]).toEqual([3, 2]);
    expect((await apply(rest)).counts).toEqual({ done: 3, changed: 0, unknown: 0, failed: 0 });
    expect(dav.resources.size).toBe(5);
  });
});

describe('Outlook par Microsoft Graph', () => {
  let m365: SimulatedM365;
  let g: AgendaGraph;
  beforeAll(async () => {
    m365 = await startSimulatedM365();
  });
  afterAll(() => m365.close());
  const account = async (agenda = true) => {
    m365.reset();
    g = attachAgendaGraph(m365);
    const a = await app.call('connectors.m365Create', { label: 'Compte', clientId: m365.clientId, tenant: m365.tenant, uses: { invitation: false, mail: false, agenda }, authority: m365.authority, graph: m365.graph });
    const p = await app.call('connectors.m365Connect', { id: a.id });
    await m365.approve(p.pending!.authorizationUrl);
    for (let i = 0; i < 200; i++) {
      const x = (await app.call('connectors.m365Accounts')).find((y) => y.id === a.id)!;
      if (x.state === 'connected') return x;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('compte non connecté');
  };
  const linkOutlook = async () => connect({ provider: 'microsoft', accountId: (await account()).id, server: undefined, secret: undefined, calendarId: GRAPH_CALENDAR });

  it('compte sans l’usage « agenda » : refusé avant tout échange ; avec : la permission d’écriture est demandée', async () => {
    const without = await account(false);
    expect(without.scopes).toContain('Calendars.Read');
    m365.graphLog.length = 0;
    await expect(app.call('connectors.agendaCalendars', { provider: 'microsoft', accountId: without.id })).rejects.toThrow(/deux sens/);
    expect(m365.graphLog).toEqual([]);
    const c = await account();
    expect(c.scopes).toContain('Calendars.ReadWrite');
  });

  it('un événement sans date n’arrête pas les autres (D-1021) ; celui qui est relié n’est pas dit supprimé', async () => {
    await action('Relire', '2026-11-12');
    const c = await linkOutlook();
    await apply(await analyse(c));
    const id = [...g.events.keys()][0]!;
    g.add({ subject: 'Comité', start: '2026-11-18T10:00', end: '2026-11-18T11:00' });
    g.change(id, { end: null });
    const a = await analyse(c);
    expect(a.unread).toEqual([{ title: 'Relire', date: '2026-11-12', reason: 'Ses dates ne se lisent pas.' }]);
    expect(a.rows.map((r) => [r.kind, r.title])).toEqual([['new_in_agenda', 'Comité']]);
  });

  it('le compte nomme l’agenda qui s’en sert ; un autre compte de la même boîte le reprend, liens gardés', async () => {
    await action('Relire', '2026-11-12');
    const c = await linkOutlook();
    await apply(await analyse(c));
    const usedBy = async (id: string) => (await app.call('connectors.m365Accounts')).find((x) => x.id === id)!.usedBy;
    expect(await usedBy(c.accountId!)).toEqual([{ kind: 'agenda', label: 'Agenda commun', project: { name: 'Refonte intranet', trashed: false } }]);
    const events = g.events;
    const other = await account();
    for (const [id, e] of events) g.events.set(id, e);
    const now = (await app.call('connectors.agendaConnections'))[0]!;
    await app.call('connectors.agendaUpdate', { id: c.id, rev: now.rev, label: now.label, ...settings, accountId: other.id });
    expect([await usedBy(c.accountId!), (await usedBy(other.id)).length]).toEqual([[], 1]);
    expect(await analyse(c)).toMatchObject({ rows: [], unchanged: 1 });
  });

  it('échange dans les deux sens, pages suivies, révision exigée, champs changés seulement', async () => {
    const m = await meeting();
    const x = await action('Relire', '2026-11-12');
    const c = await linkOutlook();
    for (let i = 0; i < 3; i++) g.add({ subject: `Autre ${i}`, start: `2026-11-2${i}T09:00`, end: `2026-11-2${i}T10:00` });
    g.add({ subject: 'Secret', start: '2026-11-24T09:00', end: '2026-11-24T10:00', sensitivity: 'private' });
    let a = await analyse(c);
    expect(a.rows.filter((r) => r.kind === 'new_in_agenda').map((r) => r.title)).toEqual(['Autre 0', 'Autre 1', 'Autre 2', 'Occupé']);
    expect((await apply(a)).counts).toMatchObject({ done: 2, failed: 0 });
    const mine = [...g.events.values()].find((e) => e.subject === 'Point projet')!;
    expect(mine).toMatchObject({ start: { dateTime: '2026-11-10T09:00:00', timeZone: 'Europe/Paris' }, isAllDay: false });
    expect([...g.events.values()].find((e) => e.subject === 'Relire')).toMatchObject({ isAllDay: true, end: { dateTime: '2026-11-13T00:00:00' } });
    expect((await analyse(c)).unchanged).toBe(2);
    g.change(mine.id, { location: { displayName: 'Salle B' }, start: { dateTime: '2026-11-10T11:00:00', timeZone: 'Romance Standard Time' }, end: { dateTime: '2026-11-10T12:00:00', timeZone: 'Romance Standard Time' } });
    await app.call('items.update', { id: x.id, rev: x.rev, title: 'Relire bien' });
    a = await analyse(c);
    m365.graphLog.length = 0;
    await apply(a);
    expect((await app.call('meetings.get', { meetingId: m.id })).hours).toMatchObject({ start: '11:00', end: '12:00' });
    const patch = m365.graphLog.filter((l) => l.method === 'PATCH');
    expect(patch.map((l) => JSON.parse(l.body))).toEqual([{ subject: 'Relire bien' }]);
    expect((await analyse(c)).rows.filter((r) => r.kind !== 'new_in_agenda')).toEqual([]);
  });

  it('agenda relié de nouveau, événement hors de la période : aucun second événement', async () => {
    await action('Relire', '2026-11-12');
    const c = await linkOutlook();
    await apply(await analyse(c));
    const [id] = [...g.events.keys()];
    g.change(id!, { start: { dateTime: '2027-09-01T00:00:00', timeZone: 'Romance Standard Time' }, end: { dateTime: '2027-09-02T00:00:00', timeZone: 'Romance Standard Time' } });
    const now = (await app.call('connectors.agendaConnections'))[0]!;
    await app.call('connectors.agendaArchive', { id: c.id, rev: now.rev });
    const again = await connect({ provider: 'microsoft', accountId: c.accountId, server: undefined, secret: undefined, calendarId: GRAPH_CALENDAR });
    expect((await apply(await analyse(again))).lines).toMatchObject([{ outcome: 'changed' }]);
    expect(g.events.size).toBe(1);
    expect((await analyse(again)).rows).toMatchObject([{ kind: 'linked', changes: [{ direction: 'conflict', agenda: '01/09/2027' }] }]);
  });

  it('écriture coupée : retrouvée par sa clé ; événement changé entre-temps : jamais écrasé ; organisé par un autre : lu seulement', async () => {
    const x = await action('Relire', '2026-11-12');
    const c = await linkOutlook();
    const first = await analyse(c);
    g.cutAfterWrite = true;
    expect((await apply(first)).lines).toMatchObject([{ outcome: 'unknown' }]);
    const found = await analyse(c);
    expect(found.rows).toMatchObject([{ kind: 'same', decision: 'link' }]);
    await apply(found);
    expect(g.events.size).toBe(1);
    await app.call('items.update', { id: x.id, rev: x.rev, title: 'Relire bien' });
    const a = await analyse(c);
    g.beforeWrite = (id) => g.change(id!, { subject: 'Autre personne' });
    expect((await apply(a)).lines).toMatchObject([{ outcome: 'changed' }]);
    g.beforeWrite = null;
    expect([...g.events.values()][0]!.subject).toBe('Autre personne');
    g.change([...g.events.keys()][0]!, { subject: 'Relire', isOrganizer: false });
    expect((await analyse(c)).rows[0]).toMatchObject({ changes: [{ direction: 'none' }], notes: [expect.stringMatching(/ne laisse pas modifier/)] });
  });

  it('page suivante en échec : lecture refusée, jamais une liste plus courte ; aucun jeton dans l’espace', async () => {
    const c = await linkOutlook();
    for (let i = 0; i < 3; i++) g.add({ subject: `Autre ${i}`, start: `2026-11-2${i}T09:00`, end: `2026-11-2${i}T10:00` });
    const route = m365.route!;
    m365.route = (method, u, h, b) => (u.searchParams.has('$skip') ? { status: 503, body: { error: { code: 'ServiceUnavailable', message: 'panne' } } } : route(method, u, h, b));
    await expect(analyse(c)).rejects.toThrow(/503/);
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
    for (const f of files(env.root)) for (const t of m365.issued) expect(readFileSync(f).toString('latin1').includes(t)).toBe(false);
  });
});
