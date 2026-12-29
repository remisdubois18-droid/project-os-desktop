/** D-820 à D-822 : réserver plusieurs dates en une fois, réservation qui suit sa réunion, conflits de la personne. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ApiParams } from '../../src/core/contracts/api';
import { simpleMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projet: string;
let salle: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Essai' });
  projet = (await app.call('projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' })).id;
  salle = (await app.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' })).id;
});
afterEach(() => env.cleanup());

const a = (jour: string, de = '09:00', fin = '10:00', itemId: string | null = null) => ({ startAt: `${jour}T${de}`, endAt: `${jour}T${fin}`, itemId });
const mardis = ['2031-01-07', '2031-01-14', '2031-01-21', '2031-01-28'];
const serie = (p: Partial<ApiParams<'bookings.saveSeries'>> = {}) => app.call('bookings.saveSeries', { thingId: salle, quantity: 1, label: 'Point', projectId: null, slots: mardis.map((j) => a(j)), ifTaken: 'ask', ...p });
const seule = (jour: string, de?: string, fin?: string, itemId: string | null = null, anyway = false) => app.call('bookings.save', { thingId: salle, quantity: 1, label: 'Seule', projectId: itemId ? projet : null, ...a(jour, de, fin, itemId), anyway });
const toutes = async () => (await app.call('bookings.list', {})).map((b) => [b.label, b.startAt, b.endAt.slice(11)]);
const jours = async (label: string) => (await toutes()).filter(([l]) => l === label).map(([, d]) => d!.slice(0, 10));

describe('D-820, plusieurs dates en une fois', () => {
  it('réserve tout, lie les dates, et annule celle-ci avec les suivantes', async () => {
    const { saved } = await serie();
    expect(saved).toHaveLength(4);
    expect(new Set(saved!.map((b) => b.seriesId)).size).toBe(1);
    expect(saved![0]!.seriesId).not.toBeNull();
    const parties = await app.call('bookings.cancelSeries', { id: saved![2]!.id });
    expect(parties.map((b) => b.startAt.slice(0, 10))).toEqual(mardis.slice(2));
    expect(await jours('Point')).toEqual(mardis.slice(0, 2));
    // « Annuler » les remet dans leur série.
    for (const b of parties) await app.call('bookings.save', { thingId: b.thingId, ...a(b.startAt.slice(0, 10)), quantity: 1, label: b.label, projectId: null, restoring: true, seriesId: b.seriesId });
    expect(await app.call('bookings.list', { seriesId: saved![0]!.seriesId! })).toHaveLength(4);
  });
  it('des dates prises : rien n’est écrit, puis les libres seulement, ou toutes', async () => {
    await seule(mardis[1]!, '09:30', '11:00');
    const refus = await serie();
    expect(refus).toMatchObject({ saved: null, taken: [{ startAt: `${mardis[1]}T09:00`, free: 0, clashes: [{ label: 'Seule' }] }] });
    expect(await jours('Point')).toEqual([]);
    expect((await serie({ ifTaken: 'skip' })).saved).toHaveLength(3);
    expect(await jours('Point')).toEqual([mardis[0], mardis[2], mardis[3]]);
    expect(await serie({ ifTaken: 'skip' })).toMatchObject({ saved: null });
    const forcees = (await serie({ ifTaken: 'anyway' })).saved!;
    expect(forcees.every((b) => b.clash)).toBe(true);
  });
  it('dit ce qui est libre à toutes les dates, et refuse des dates qui se chevauchent', async () => {
    await seule(mardis[2]!);
    const [premiere, ...autres] = mardis.map((j) => ({ startAt: `${j}T09:00`, endAt: `${j}T10:00` }));
    expect(await app.call('bookings.free', premiere!)).toEqual([{ thingId: salle, free: 1 }]);
    expect(await app.call('bookings.free', { ...premiere!, also: autres })).toEqual([{ thingId: salle, free: 0 }]);
    await expect(serie({ slots: [a(mardis[0]!), a(mardis[0]!, '09:30', '11:00')] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(serie({ slots: [a(mardis[0]!)] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const ailleurs = (await app.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: 'builtin.simple' })).id;
    const tache = await app.call('items.create', { projectId: ailleurs, typeKey: 'action', title: 'Atelier' });
    await expect(serie({ projectId: projet, slots: [a(mardis[0]!), a(mardis[1]!, '09:00', '10:00', tache.id)] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await jours('Point')).toEqual([]);
  });
});

const heures = (start: string, end: string) => ({ start, end, timeZone: 'Europe/Paris' });
const reunion = async (date: string, plus = {}) => (await app.call('meetings.schedule', { projectId: projet, title: 'Point', date, hours: heures('09:00', '10:00'), fields: {}, ...plus })).meeting;
const dater = async (id: string, date: string, undo = false) => {
  const item = await app.call('items.get', { id });
  return app.call('items.update', { id, rev: item.rev, fields: { date_reunion: date }, ...(undo ? { undo: true } : {}) });
};

describe('D-821, la réservation suit sa réunion', () => {
  it('jour puis heures ; le Journal le dit, l’écran l’apprend une fois, « Annuler » ramène tout', async () => {
    const r = await reunion(mardis[0]!);
    await seule(mardis[0]!, '08:45', '10:00', r.id);
    await dater(r.id, mardis[1]!);
    expect(await toutes()).toEqual([['Seule', `${mardis[1]}T08:45`, '10:00']]);
    expect(await app.call('bookings.takeMoved', {})).toMatchObject([{ startAt: `${mardis[1]}T08:45`, clash: false }]);
    expect(await app.call('bookings.takeMoved', {})).toEqual([]);
    await app.call('meetings.setAccess', { meetingId: r.id, hours: heures('14:00', '15:30') });
    expect(await toutes()).toEqual([['Seule', `${mardis[1]}T13:45`, '15:30']]);
    await app.call('bookings.takeMoved', {});
    await dater(r.id, mardis[0]!, true);
    expect(await toutes()).toEqual([['Seule', `${mardis[0]}T13:45`, '15:30']]);
    expect(await app.call('bookings.takeMoved', {})).toEqual([]);
    expect((await app.call('history.list', { projectId: projet })).filter((e) => e.entityKind === 'booking').map((e) => e.action)).toEqual(['booking.moved', 'booking.moved', 'booking.moved', 'booking.created']);
  });
  it('« Annuler » laisse à sa date la salle prise la veille pour préparer', async () => {
    const r = await reunion(mardis[0]!);
    await seule(mardis[0]!, '09:00', '10:00', r.id);
    await seule('2031-01-06', '18:00', '19:00', r.id);
    await dater(r.id, '2031-01-06');
    expect((await toutes()).map(([, d]) => d)).toEqual(['2031-01-06T09:00', '2031-01-06T18:00']);
    await dater(r.id, mardis[0]!, true);
    expect((await toutes()).map(([, d]) => d)).toEqual(['2031-01-06T18:00', `${mardis[0]}T09:00`]);
    await dater(r.id, '2031-01-06', true);
    expect((await toutes()).map(([, d]) => d)).toEqual(['2031-01-06T09:00', '2031-01-06T18:00']);
  });
  it('un changement de statut qui pose la date emmène aussi la salle', async () => {
    const { key, version, definition } = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: simpleMethod.version }, key: 'essai.report', name: 'Report' });
    const flux = definition.workflows.find((w) => w.key === definition.objectTypes.find((t) => t.key === 'reunion')!.workflow)!;
    const vers = flux.states.find((e) => e.key !== flux.initial)!.key;
    flux.transitions = [{ from: '*', to: vers, set: [{ field: 'date_reunion', to: 'value', value: mardis[1]! }] }];
    await app.call('methods.updateDraft', { key, version, definition });
    await app.call('methods.publish', { key, version });
    projet = (await app.call('projects.create', { name: 'Report', code: 'REP', methodKey: key })).id;
    const r = await reunion(mardis[0]!);
    await seule(mardis[0]!, '09:00', '10:00', r.id);
    const item = await app.call('items.get', { id: r.id });
    const apres = await app.call('items.transition', { id: r.id, rev: item.rev, to: vers, comment: 'Essai' });
    expect(apres.fields.date_reunion).toBe(mardis[1]);
    expect(await jours('Seule')).toEqual([mardis[1]]);
  });
  it('une réunion annulée libère ses salles à venir, une seule fois dites ; « Garder » les remet', async () => {
    const r = await reunion(mardis[0]!);
    await seule('2020-01-07', '09:00', '10:00', r.id);
    await seule(mardis[0]!, '09:00', '10:00', r.id);
    await seule(mardis[1]!);
    const tache = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Atelier' });
    await seule(mardis[2]!, '09:00', '10:00', tache.id);
    const item = await app.call('items.get', { id: r.id });
    await app.call('items.transition', { id: r.id, rev: item.rev, to: 'annulee', comment: 'Report' });
    expect(await jours('Seule')).toEqual(['2020-01-07', mardis[1], mardis[2]]);
    const [b, ...reste] = await app.call('bookings.takeReleased', {});
    expect([b!.startAt, reste]).toEqual([`${mardis[0]}T09:00`, []]);
    expect(await app.call('bookings.takeReleased', {})).toEqual([]);
    await app.call('bookings.save', { thingId: salle, startAt: b!.startAt, endAt: b!.endAt, quantity: 1, label: b!.label, projectId: projet, itemId: r.id, restoring: true, cancelledId: b!.id });
    expect(await jours('Seule')).toEqual(['2020-01-07', ...mardis.slice(0, 3)]);
  });
  it('une annulation de réunion défaite en entier ne se dit pas, ni seule ni avec la suivante', async () => {
    const defaite = async (date: string) => {
      const r = await reunion(date);
      const { saved } = await seule(date, '09:00', '10:00', r.id);
      const { rev } = await app.call('items.get', { id: r.id });
      const { id: lot } = await app.call('batch.begin', {});
      expect((await app.invoke('items.transition', { id: r.id, rev, to: 'annulee', comment: 'Report' }, { batch: lot })).ok).toBe(true);
      await app.invoke('batch.abort', { id: lot }, { batch: lot });
      return { r, rev, id: saved!.id };
    };
    const une = await defaite(mardis[0]!);
    const deux = await defaite(mardis[1]!);
    expect(await jours('Seule')).toEqual(mardis.slice(0, 2));
    await app.call('bookings.cancel', { id: une.id });
    await app.call('items.transition', { id: deux.r.id, rev: deux.rev, to: 'annulee', comment: 'Report' });
    expect((await app.call('bookings.takeReleased', {})).map((b) => b.id)).toEqual([deux.id]);
  });
  it('une tâche, une autre date, une réservation d’un autre jour ne bougent pas', async () => {
    const r = await reunion(mardis[0]!);
    await seule('2031-01-06', '18:00', '19:00', r.id);
    const tache = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Atelier', fields: { echeance: mardis[2]! } });
    await seule(mardis[2]!, '09:00', '10:00', tache.id);
    await dater(r.id, mardis[1]!);
    await app.call('items.update', { id: tache.id, rev: tache.rev, fields: { echeance: mardis[3]! } });
    expect((await toutes()).map(([, d]) => d)).toEqual(['2031-01-06T18:00', `${mardis[2]}T09:00`]);
    expect(await app.call('bookings.takeMoved', {})).toEqual([]);
  });
  it('une série décalée emmène les réservations de chaque réunion, et dit le conflit', async () => {
    const r = await reunion(mardis[0]!, { repeat: { unit: 'week', interval: 1, count: 4 } });
    const { series } = await app.call('meetings.get', { meetingId: r.id });
    await serie({ projectId: projet, slots: series!.meetings.map((m) => a(m.date!, '09:00', '10:00', m.id)) });
    await seule('2031-01-15');
    await app.call('meetings.updateFollowing', { meetingId: r.id, shiftDays: 1 });
    expect(await jours('Point')).toEqual([mardis[0], '2031-01-15', '2031-01-22', '2031-01-29']);
    const dites = await app.call('bookings.takeMoved', {});
    expect(dites.map((b) => b.clash)).toEqual([true, false, false]);
  });
});

describe('D-822, conflits', () => {
  it('rend les réservations à venir en conflit, avec celles qui les gênent', async () => {
    await seule('2020-01-07');
    await seule('2020-01-07', '09:00', '10:00', null, true);
    expect(await app.call('bookings.conflicts', {})).toEqual([]);
    const r = await reunion(mardis[0]!);
    await seule(mardis[0]!, '09:00', '10:00', r.id);
    await seule(mardis[1]!, '09:30', '10:30');
    await dater(r.id, mardis[1]!);
    const conflits = await app.call('bookings.conflicts', {});
    expect(conflits.map((c) => [c.booking.startAt, c.others.map((o) => o.startAt)])).toEqual([[`${mardis[1]}T09:00`, [`${mardis[1]}T09:30`]], [`${mardis[1]}T09:30`, [`${mardis[1]}T09:00`]]]);
    await app.call('bookings.cancel', { id: conflits[1]!.booking.id });
    expect(await app.call('bookings.conflicts', {})).toEqual([]);
  });
});
