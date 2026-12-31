/** D-565 et D-566 par l'API réelle : plan des points, série, reprise des points, suites, corbeille des suivantes. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const hours = { start: '10:00', end: '11:00', timeZone: 'Europe/Paris' };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const weekly = (count = 4) => app.call('meetings.schedule', { projectId, title: 'Point d’équipe', date: '2027-01-05', hours, modality: 'remote', repeat: { unit: 'week', interval: 1, count } });
const get = (meetingId: string) => app.call('meetings.get', { meetingId });
const hold = async (id: string) => app.call('items.transition', { id, rev: (await get(id)).meeting.rev, to: 'tenue' });

describe('plan des points (D-565)', () => {
  it('garde durée, intervenant et but, les inscrit au Journal et au compte rendu, et les fige une fois la réunion tenue', async () => {
    const m = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' });
    const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Budget', durationMin: 20, presenter: ' Camille ', purpose: 'decide' });
    expect(p).toMatchObject({ durationMin: 20, presenter: 'Camille', purpose: 'decide', outcome: null });
    await app.call('meetings.updateAgendaPoint', { id: p.id, durationMin: 25, presenter: null });
    expect((await get(m.meeting.id)).agenda[0]).toMatchObject({ durationMin: 25, presenter: null, purpose: 'decide' });
    const [last] = await app.call('history.list', { entityId: m.meeting.id });
    expect(last!.action).toBe('meetings.agenda_updated');
    await expect(app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'X', durationMin: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    expect(draft.sourceChanged).toBeFalsy();
    await app.call('meetings.updateAgendaPoint', { id: p.id, outcome: 'postponed' });
    expect((await get(m.meeting.id)).minutesDraft!.sourceChanged).toBe(true);
    expect((await app.call('meetings.generateMinutes', { meetingId: m.meeting.id })).sections.find((s) => s.kind === 'facts')!.body).toBe('1. Budget — point reporté');
    await hold(m.meeting.id);
    await expect(app.call('meetings.updateAgendaPoint', { id: p.id, durationMin: 5 })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect((await app.call('meetings.updateAgendaPoint', { id: p.id, outcome: 'done' })).outcome).toBe('done');
  });

  it('range tous les points d’un geste, et refuse une liste périmée', async () => {
    const m = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' });
    const ids: string[] = [];
    for (const title of ['A', 'B', 'C']) ids.push((await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title })).id);
    const order = [ids[2]!, ids[0]!, ids[1]!];
    expect((await app.call('meetings.reorderAgenda', { meetingId: m.meeting.id, ids: order })).map((p) => p.title)).toEqual(['C', 'A', 'B']);
    await expect(app.call('meetings.reorderAgenda', { meetingId: m.meeting.id, ids: ids.slice(1) })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('meetings.reorderAgenda', { meetingId: m.meeting.id, ids: [ids[0]!, ids[0]!, ids[1]!] })).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});

describe('réunions qui se répètent (D-566)', () => {
  it('numéro du titre (D-1407) : avance à la création et à la prolongation, sur demande ; repris, chaque réunion garde le sien', async () => {
    const titles = async (id: string) => Promise.all((await get(id)).series!.meetings.map(async (m) => (await get(m.id)).meeting.title));
    const schedule = (title: string, numbered?: true) =>
      app.call('meetings.schedule', { projectId, title, date: '2027-01-05', repeat: { unit: 'week', interval: 1, count: 3, ...(numbered ? { numbered } : {}) } });
    const lot = await schedule('Lot n°3');
    expect(await titles(lot.meeting.id)).toEqual(['Lot n°3', 'Lot n°3', 'Lot n°3']);
    const first = await schedule('Chantier n°1', true);
    expect(await titles(first.meeting.id)).toEqual(['Chantier n°1', 'Chantier n°2', 'Chantier n°3']);
    await app.call('meetings.repeat', { meetingId: first.series!.meetings[2]!.id, repeat: { unit: 'week', interval: 1, count: 2, numbered: true } });
    expect((await titles(first.meeting.id)).at(-1)).toBe('Chantier n°4');

    // Titre corrigé, puis repris : le numéro de chacune ne bouge pas.
    await app.call('items.update', { id: first.meeting.id, rev: (await get(first.meeting.id)).meeting.rev, title: 'Réunion de chantier n°1' });
    await app.call('meetings.updateFollowing', { meetingId: first.meeting.id, title: true });
    expect(await titles(first.meeting.id)).toEqual([1, 2, 3, 4].map((n) => `Réunion de chantier n°${n}`));
    // Ancienne série où toutes portent le même numéro : il suit celui de la réunion ouverte, ou reprend à la suite.
    await app.call('meetings.updateFollowing', { meetingId: lot.meeting.id, title: true });
    expect(await titles(lot.meeting.id)).toEqual(['Lot n°3', 'Lot n°3', 'Lot n°3']);
    await app.call('meetings.updateFollowing', { meetingId: lot.meeting.id, title: true, numbered: true });
    expect(await titles(lot.meeting.id)).toEqual(['Lot n°3', 'Lot n°4', 'Lot n°5']);
  });

  it('crée toute la série avec heures et modalité ; chaque réunion est une réunion ordinaire', async () => {
    const first = await weekly();
    expect(first.series).toMatchObject({ unit: 'week', interval: 1 });
    expect(first.series!.meetings.map((m) => m.date)).toEqual(['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26']);
    const list = await app.call('meetings.list', { projectId });
    expect(new Set(list.map((m) => m.seriesId))).toEqual(new Set([first.series!.id]));
    const third = await get(first.series!.meetings[2]!.id);
    expect(third).toMatchObject({ hours, modality: 'remote' });
    expect(third.meeting.title).toBe('Point d’équipe');
  });

  it('ne crée rien si la série est refusée', async () => {
    await expect(app.call('meetings.schedule', { projectId, title: 'X', date: '2027-01-05', repeat: { unit: 'week', interval: 1, until: '2027-01-06' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.schedule', { projectId, title: 'X', repeat: { unit: 'week', interval: 1, count: 3 } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('meetings.list', { projectId })).toHaveLength(0);
  });

  it('répète une réunion existante : participants et points repris, sans présence ni notes ; prolonge depuis la dernière', async () => {
    const m = await app.call('meetings.schedule', { projectId, title: 'Suivi', date: '2027-01-05' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Camille', role: 'Pilote', attendance: 'present' });
    const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Tour de table', durationMin: 10 });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'Tout va bien' });
    const r = await app.call('meetings.repeat', { meetingId: m.meeting.id, repeat: { unit: 'month', interval: 1, count: 3 } });
    expect(r.created).toBe(2);
    const next = await get(r.detail.series!.meetings[1]!.id);
    expect(next.participants).toMatchObject([{ name: 'Camille', role: 'Pilote', attendance: 'unknown' }]);
    expect(next.agenda).toMatchObject([{ title: 'Tour de table', durationMin: 10, notes: '', outcome: null }]);
    await expect(app.call('meetings.repeat', { meetingId: m.meeting.id, repeat: { unit: 'week', interval: 1, count: 3 } })).rejects.toMatchObject({ code: 'CONFLICT' });
    const more = await app.call('meetings.repeat', { meetingId: r.detail.series!.meetings[2]!.id, repeat: { unit: 'month', interval: 1, count: 2 } });
    expect(more.detail.series!.meetings).toHaveLength(4);
  });

  it('reporte les changements sur les suivantes à tenir seulement', async () => {
    const s = (await weekly()).series!.meetings;
    await app.call('meetings.addAgendaPoint', { meetingId: s[1]!.id, title: 'Nouveau point', durationMin: 15 });
    await app.call('meetings.setAccess', { meetingId: s[1]!.id, hours: { ...hours, start: '09:00', end: '09:30' } });
    await hold(s[3]!.id);
    expect(await app.call('meetings.updateFollowing', { meetingId: s[1]!.id, hours: true, agenda: true, shiftDays: 1 })).toEqual({ updated: 1 });
    const third = await get(s[2]!.id);
    expect(third).toMatchObject({ date: '2027-01-20', hours: { start: '09:00', end: '09:30' } });
    expect(third.agenda.map((p) => p.title)).toContain('Nouveau point');
    expect((await get(s[0]!.id)).hours).toEqual(hours);
    expect((await get(s[3]!.id)).date).toBe('2027-01-26');
    await expect(app.call('meetings.updateFollowing', { meetingId: s[1]!.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('met les suivantes à la corbeille, sauf celles où l’on a écrit', async () => {
    const s = (await weekly()).series!.meetings;
    await app.call('meetings.updateNotes', { meetingId: s[2]!.id, generalNotes: 'Déjà une note' });
    expect(await app.call('meetings.removeFollowing', { meetingId: s[0]!.id })).toEqual({ removed: 2, kept: 1 });
    expect((await get(s[0]!.id)).series!.meetings.map((m) => m.id)).toEqual([s[0]!.id, s[2]!.id]);
  });
});

it('export anonymisé : l’ancien intervenant d’un point ne reste pas dans le Journal', async () => {
  const m = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' });
  const p = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Budget', presenter: 'Octave Lemarchand' });
  await app.call('meetings.updateAgendaPoint', { id: p.id, presenter: 'Paul Durand' });
  const destination = join(env.workspacesDir, 'export.json');
  await app.call('backup.exportData', { destination, plain: true, privacy: { anonymizeOthers: true } });
  const raw = readFileSync(destination, 'utf8');
  expect(raw).not.toContain('Lemarchand');
  expect(raw).not.toContain('Durand');
});

describe('d’une réunion à l’autre (D-566)', () => {
  it('propose les points non traités de la réunion précédente de la série, et les reprend une seule fois', async () => {
    const s = (await weekly(2)).series!.meetings;
    const other = await app.call('meetings.schedule', { projectId, title: 'Autre', date: '2027-01-08' });
    await app.call('meetings.addAgendaPoint', { meetingId: other.meeting.id, title: 'Ailleurs' });
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Appeler' });
    const a = await app.call('meetings.addAgendaPoint', { meetingId: s[0]!.id, title: 'Fait' });
    const b = await app.call('meetings.addAgendaPoint', { meetingId: s[0]!.id, itemId: action.id, durationMin: 10 });
    expect((await app.call('meetings.preparation', { meetingId: s[1]!.id })).carry).toBeNull();
    await app.call('meetings.updateAgendaPoint', { id: a.id, outcome: 'done' });
    const { carry } = await app.call('meetings.preparation', { meetingId: s[1]!.id });
    expect(carry).toMatchObject({ meeting: { id: s[0]!.id }, points: [{ id: b.id, outcome: null }] });
    const taken = await app.call('meetings.carryOver', { meetingId: s[1]!.id, pointIds: [b.id] });
    expect(taken.at(-1)).toMatchObject({ itemId: action.id, durationMin: 10, carriedFrom: b.id });
    expect((await get(s[0]!.id)).agenda.find((p) => p.id === b.id)!.outcome).toBe('postponed');
    expect(await app.call('meetings.carryOver', { meetingId: s[1]!.id, pointIds: [b.id] })).toHaveLength(taken.length);
    expect((await app.call('meetings.preparation', { meetingId: s[1]!.id })).carry).toBeNull();
    await expect(app.call('meetings.carryOver', { meetingId: s[0]!.id, pointIds: [b.id] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('ne double pas un point libre déjà présent sous le même intitulé', async () => {
    const s = (await weekly(2)).series!.meetings;
    const a = await app.call('meetings.addAgendaPoint', { meetingId: s[0]!.id, title: 'Tour de table' });
    await app.call('meetings.addAgendaPoint', { meetingId: s[0]!.id, title: 'Budget', durationMin: 15 });
    await app.call('meetings.updateFollowing', { meetingId: s[0]!.id, agenda: true });
    const before = (await get(s[1]!.id)).agenda;
    expect(before.map((p) => p.title)).toContain('Budget');
    await app.call('meetings.updateAgendaPoint', { id: a.id, outcome: 'done' });
    const { carry } = await app.call('meetings.preparation', { meetingId: s[1]!.id });
    const after = await app.call('meetings.carryOver', { meetingId: s[1]!.id, pointIds: carry!.points.map((p) => p.id) });
    expect(after).toHaveLength(before.length);
    expect(after.filter((p) => p.carriedFrom).map((p) => p.title)).toEqual(['Budget']);
  });

  it('prolonge une série mensuelle selon sa première date, et refuse un décalage qui passerait avant la réunion', async () => {
    const m = await app.call('meetings.schedule', { projectId, title: 'Mensuel', date: '2027-01-31', repeat: { unit: 'month', interval: 1, count: 2 } });
    const last = m.series!.meetings.at(-1)!;
    expect(last.date).toBe('2027-02-28');
    const { detail } = await app.call('meetings.repeat', { meetingId: last.id, repeat: { unit: 'month', interval: 1, count: 3 } });
    expect(detail.series!.meetings.map((x) => x.date)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
    await expect(app.call('meetings.updateFollowing', { meetingId: last.id, shiftDays: -40 })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await get(last.id)).series!.meetings.at(-1)!.date).toBe('2027-04-30');
  });

  it('garde la durée de deux points de même intitulé, et une réunion où un point est traité', async () => {
    const s = (await weekly(3)).series!.meetings;
    for (const durationMin of [10, 20]) await app.call('meetings.addAgendaPoint', { meetingId: s[0]!.id, title: 'Divers', durationMin });
    for (let i = 0; i < 2; i++) await app.call('meetings.updateFollowing', { meetingId: s[0]!.id, agenda: true });
    const copy = (await get(s[1]!.id)).agenda.filter((p) => p.title === 'Divers');
    expect(copy.map((p) => p.durationMin)).toEqual([10, 20]);
    await app.call('meetings.updateAgendaPoint', { id: copy[0]!.id, outcome: 'done' });
    expect(await app.call('meetings.removeFollowing', { meetingId: s[0]!.id })).toEqual({ removed: 1, kept: 1 });
  });

  it('ne périme pas le compte rendu en préparation de la réunion d’origine', async () => {
    const s = (await weekly(2)).series!.meetings;
    const a = await app.call('meetings.addAgendaPoint', { meetingId: s[0]!.id, title: 'Vu' });
    const b = await app.call('meetings.addAgendaPoint', { meetingId: s[0]!.id, title: 'Reste' });
    await app.call('meetings.updateAgendaPoint', { id: a.id, outcome: 'done' });
    await app.call('meetings.generateMinutes', { meetingId: s[0]!.id });
    await app.call('meetings.carryOver', { meetingId: s[1]!.id, pointIds: [b.id] });
    expect((await get(s[0]!.id)).minutesDraft).toMatchObject({ sourceChanged: false });
  });

  it('réunit les suites de toutes les réunions, avec leur origine', async () => {
    const m = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' });
    expect(await app.call('meetings.followUps', { projectId })).toEqual([]);
    const made = await app.call('meetings.createProposal', { meetingId: m.meeting.id, targetTypeKey: 'action', title: 'Commander', fields: { echeance: '2027-01-10' } } as never);
    await app.call('meetings.acceptProposal', { id: (made as { proposal: { id: string } }).proposal.id } as never);
    expect(await app.call('meetings.followUps', { projectId })).toMatchObject([{ title: 'Commander', due: '2027-01-10', meeting: { id: m.meeting.id, ref: m.meeting.ref } }]);
  });
});
