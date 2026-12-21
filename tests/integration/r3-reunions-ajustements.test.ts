/**
 * Chantier R3 (audit du 18/12/2026, D-481) — réunions récurrentes, ajustements, sur le service réel (horloge simulée, poste à Paris) :
 * - série **jusqu'à la fermeture du projet** (série « sans fin ») : séances au moins jusqu'à la date de fin prévue du projet (champ
 *   `date_fin` de sa fiche) ; date vide : trois mois ; date repoussée ou dépassée : les suivantes se créent toutes seules à
 *   l'ouverture (de l'application : sans projet ; ou du projet) ; jamais plus de 60 séances d'un coup ; arrêt à la fermeture du projet ;
 * - **changement de rythme** : les séances à venir sont déplacées en gardant tout ce qui y a été saisi ; aperçu « déplacée du … au … » ;
 *   séance préparée sans date possible et deux séances le même jour : dits, rien de perdu ;
 * - **heures d'une invitation récurrente** posées sur chaque séance (`repeat.hours`), refus dits.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { parseIcs, unfoldIcs } from '../../src/core/connectors/ics';
import { readInvitation } from '../../src/core/meetings/invitation';
import { testEnv, type TestEnv } from '../helpers/backend';

const PARIS = 'Europe/Paris';
const zoneBefore = process.env.TZ;
let env: TestEnv;
let app: BackendApp;
let projectId: string;

/** Lundi 4 janvier 2027, 9 h à Paris. */
const T0 = new Date('2027-01-04T08:00:00.000Z');
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00.000Z`));

beforeEach(async () => {
  process.env.TZ = PARIS;
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => {
  env.cleanup();
  vi.useRealTimers();
  if (zoneBefore === undefined) delete process.env.TZ;
  else process.env.TZ = zoneBefore;
});

const hours = { start: '10:00', end: '11:00', timeZone: PARIS };
const schedule = (repeat: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  app.call('meetings.schedule', { projectId, title: 'Point d’équipe', date: '2027-01-04', hours, repeat: { rhythm: 'weekly', ...repeat }, ...extra } as never);
const series = (seriesId: string) => app.call('meetings.series', { seriesId });
const dates = (s: { sessions: Array<{ date: string | null }> }) => s.sessions.map((x) => x.date);
const plannedEnd = async (date: string | null, id = projectId) => {
  const p = (await app.call('projects.get', { id })).project;
  await app.call('projects.update', { id, rev: p.rev, fields: { date_fin: date } });
};
const move = async (meetingId: string, date: string) => {
  const it = await app.call('items.get', { id: meetingId });
  await app.call('items.update', { id: it.id, rev: it.rev, fields: { date_reunion: date } });
};

describe('série jusqu’à la fermeture du projet', () => {
  it('date de fin prévue vide : trois mois d’avance, comme avant ; la série le dit', async () => {
    const first = await schedule({ endless: true });
    const s = await series(first.series!.id);
    expect(s).toMatchObject({ endless: true, untilDate: '2027-04-05', projectEnd: null, projectClosed: false });
    expect(s.sessions).toHaveLength(14);
  });

  it('séances jusqu’à la date de fin prévue ; date repoussée puis dépassée : les suivantes se créent toutes seules à l’ouverture', async () => {
    await plannedEnd('2027-09-27');
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    let s = await series(seriesId);
    expect(s).toMatchObject({ untilDate: '2027-09-27', projectEnd: '2027-09-27' });
    expect(s.sessions).toHaveLength(39);
    // Date repoussée : à l'ouverture suivante (même jour), les séances jusqu'à la nouvelle date sont créées, sans rien demander.
    await plannedEnd('2027-12-27');
    expect(await app.call('meetings.extendSeries', { projectId, from: '2027-01-04' })).toEqual({ added: 13 });
    s = await series(seriesId);
    expect(s.untilDate).toBe('2027-12-27');
    // Date dépassée, projet toujours ouvert : la série n'est jamais à court, trois mois devant la date du jour.
    at('2028-02-07');
    const r = await app.call('meetings.extendSeries', { from: '2028-02-07' });
    s = await series(seriesId);
    expect(r.added).toBeGreaterThan(0);
    expect(s.untilDate).toBe('2028-05-08');
    // Aucune séance inventée entre la fin prévue et la date du jour (projet non ouvert entre-temps).
    expect(dates(s).filter((d) => d! > '2027-12-27' && d! < '2028-02-07')).toEqual([]);
    expect(s.sessions.at(-1)).toMatchObject({ date: '2028-05-08', hours: { start: '10:00', timeZone: PARIS } });
  });

  it('date de fin prévue lointaine : jamais plus de 60 séances d’un coup ; les tranches suivantes viennent à chaque ouverture', async () => {
    await plannedEnd('2031-12-31');
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    let s = await series(seriesId);
    expect(s.sessions).toHaveLength(60);
    expect(s.untilDate).toBe(s.sessions.at(-1)!.date);
    expect((await app.call('meetings.extendSeries', { projectId, from: '2027-01-04' })).added).toBe(60);
    s = await series(seriesId);
    expect(s.sessions).toHaveLength(120);
    // Une séance par semaine, sans trou ni doublon.
    const days = dates(s);
    expect(new Set(days).size).toBe(120);
    expect(days.at(-1)).toBe('2029-04-16');
  });

  it('création automatique à l’ouverture de l’application : tous les projets de l’espace, sauf ceux qui sont fermés', async () => {
    const other = (await app.call('projects.create', { name: 'Déménagement', methodKey: 'builtin.simple' })).id;
    const a = await schedule({ endless: true });
    const b = await app.call('meetings.schedule', { projectId: other, title: 'Comité', date: '2027-01-05', repeat: { rhythm: 'biweekly', endless: true } } as never);
    at('2027-03-01');
    const r = await app.call('meetings.extendSeries', { from: '2027-03-01' });
    expect(r.added).toBe(8 + 4);
    expect((await series(a.series!.id)).untilDate).toBe('2027-05-31');
    expect((await series(b.series!.id)).untilDate).toBe('2027-05-25');
    expect(await app.call('meetings.extendSeries', { from: '2027-03-01' })).toEqual({ added: 0 });
  });

  it('arrêt à la fermeture du projet : plus aucune séance créée, la série le dit ; projet rouvert : elle reprend', async () => {
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    const p = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.close', { id: projectId, rev: p.rev, kind: 'approved', comment: 'Projet terminé' });
    at('2027-03-01');
    expect(await app.call('meetings.extendSeries', { from: '2027-03-01' })).toEqual({ added: 0 });
    expect(await app.call('meetings.extendSeries', { projectId, from: '2027-03-01' })).toEqual({ added: 0 });
    const closed = await series(seriesId);
    expect(closed).toMatchObject({ untilDate: '2027-04-05', projectClosed: true });
    // Les séances déjà créées restent (rien n'est effacé) ; la série reprend si le projet est rouvert.
    expect(closed.sessions).toHaveLength(14);
    const again = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.reopen', { id: projectId, rev: again.rev, reason: 'Phase de garantie' });
    expect((await app.call('meetings.extendSeries', { projectId, from: '2027-03-01' })).added).toBe(8);
  });

  it('série finie rendue « jusqu’à la fermeture du projet » : jusqu’à la date de fin prévue', async () => {
    await plannedEnd('2027-06-28');
    const first = await schedule({ count: 4 });
    const r = await app.call('meetings.updateSeries', { seriesId: first.series!.id, from: '2027-01-04', endless: true });
    expect(r).toMatchObject({ endless: true, untilDate: '2027-06-28', projectEnd: '2027-06-28' });
    expect(r.sessions).toHaveLength(26);
  });
});

describe('changer le rythme : on recalcule les dates, on ne touche à rien d’autre', () => {
  it('séances à venir déplacées avec tout ce qui y a été saisi ; séances passées immobiles ; aperçu « du … au … »', async () => {
    const first = await schedule({ count: 6 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    // Saisies sur la 3e séance (18 janvier) : participant, point, notes, heures propres ; la 4e est « en cours ».
    await app.call('meetings.addParticipant', { meetingId: ids[2]!, name: 'Alice Durand', role: 'Pilote' });
    await app.call('meetings.addAgendaPoint', { meetingId: ids[2]!, title: 'Budget 2027' });
    await app.call('meetings.updateNotes', { meetingId: ids[2]!, generalNotes: 'Préparer les chiffres' });
    await app.call('meetings.setAccess', { meetingId: ids[2]!, hours: { start: '14:00', end: '15:00', timeZone: PARIS } });
    const before = await app.call('meetings.get', { meetingId: ids[2]! });
    at('2027-01-11');
    const params = { seriesId, from: '2027-01-11', rhythm: 'weekly' as const, start: '2027-01-13' };
    const plan = await app.call('meetings.planSeriesRhythm', params);
    expect(plan.moved.map((m) => [m.session.meetingId, m.from, m.to])).toEqual([
      [ids[2], '2027-01-18', '2027-01-13'],
      [ids[3], '2027-01-25', '2027-01-20'],
      [ids[4], '2027-02-01', '2027-01-27'],
      [ids[5], '2027-02-08', '2027-02-03'],
    ]);
    expect(plan).toMatchObject({ kept: [], noDate: [], removed: [], added: [], sameDay: [], staying: [] });
    const r = await app.call('meetings.changeSeriesRhythm', params);
    expect(r.outcome).toEqual({ updated: 0, added: 0, removed: 0, moved: 4 });
    // Les deux premières (passées) n'ont pas bougé.
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-11', '2027-01-13', '2027-01-20', '2027-01-27', '2027-02-03']);
    expect(r.sessions.map((x) => x.meetingId)).toEqual(ids);
    const after = await app.call('meetings.get', { meetingId: ids[2]! });
    expect(after.date).toBe('2027-01-13');
    expect(after.participants.map((p) => [p.name, p.role])).toEqual(before.participants.map((p) => [p.name, p.role]));
    expect(after.agenda.map((a) => a.title)).toEqual(before.agenda.map((a) => a.title));
    expect(after.generalNotes).toBe('Préparer les chiffres');
    expect(after.hours).toEqual({ start: '14:00', end: '15:00', timeZone: PARIS });
    expect(after.meeting.state).toBe(before.meeting.state);
    expect(after.meeting.title).toBe(before.meeting.title);
    // Journal : chaque déplacement est gardé.
    const ev = (await app.call('history.list', { projectId, limit: 200 })).find((e) => e.action === 'meetings.series_rhythm_changed');
    expect(JSON.stringify(ev)).toContain('2027-01-18');
  });

  it('séance préparée sans date possible : elle garde la sienne, dite ; deux séances le même jour : dites ; rien de perdu', async () => {
    const first = await schedule({ count: 6 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    // Dernière séance (8 février) préparée ; passage au mois : 4 janvier → 4 février … seules deux dates avant la fin.
    await app.call('meetings.updateNotes', { meetingId: ids[5]!, generalNotes: 'Bilan du lot 1' });
    const params = { seriesId, from: '2027-01-04', rhythm: 'monthly_day' as const, start: '2027-01-08' };
    const plan = await app.call('meetings.planSeriesRhythm', params);
    expect(plan.moved.map((m) => [m.session.meetingId, m.to])).toEqual([
      [ids[1], '2027-01-08'],
      [ids[2], '2027-02-08'],
    ]);
    expect(plan.noDate.map((x) => x.meetingId)).toEqual([ids[5]]);
    expect(plan.removed.map((x) => x.meetingId)).toEqual([ids[3], ids[4]]);
    // La séance préparée reste le 8 février, jour où une autre séance est déplacée : c'est dit, rien n'est perdu.
    expect(plan.sameDay).toEqual([{ date: '2027-02-08', refs: [expect.any(String), expect.any(String)] }]);
    const r = await app.call('meetings.changeSeriesRhythm', params);
    expect(r.outcome).toMatchObject({ moved: 2, removed: 2 });
    expect((await app.call('meetings.get', { meetingId: ids[5]! })).generalNotes).toBe('Bilan du lot 1');
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-08', '2027-02-08', '2027-02-08']);
  });

  it('séance annulée ou tenue après le changement : elle ne bouge pas et son jour n’accueille aucune autre séance', async () => {
    const first = await schedule({ count: 5 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    const it3 = await app.call('items.get', { id: ids[3]! });
    await app.call('items.transition', { id: it3.id, rev: it3.rev, to: 'annulee' });
    // Toutes les deux semaines depuis le 11, jusqu'au 1er février (fin de la série) : 11 et 25 janvier ; le 25, la séance annulée
    // reste et garde son jour ; plus aucune date pour les séances du 18 janvier et du 1er février (encore telles que créées).
    const plan = await app.call('meetings.planSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'biweekly', start: '2027-01-11' });
    expect(plan.staying.map((x) => x.meetingId)).toEqual([ids[3]]);
    expect(plan.kept.map((x) => x.meetingId)).toEqual([ids[1]]);
    expect(plan.moved).toEqual([]);
    expect(plan.removed.map((x) => x.meetingId)).toEqual([ids[2], ids[4]]);
    expect(plan.sameDay).toEqual([]);
    const r = await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'biweekly', start: '2027-01-11' });
    expect(r.sessions.map((x) => [x.date, x.category])).toEqual([
      ['2027-01-04', 'todo'],
      ['2027-01-11', 'todo'],
      ['2027-01-25', 'cancelled'],
    ]);
  });

  it('séance déplacée à la main : déplacée elle aussi, avec ce qu’on y a saisi', async () => {
    const first = await schedule({ count: 4 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    await move(ids[2]!, '2027-01-19');
    const r = await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'weekly', start: '2027-01-15' });
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-11', '2027-01-15', '2027-01-22']);
    expect(r.sessions[2]!.meetingId).toBe(ids[2]);
  });
});

describe('changer le rythme : agenda exporté sans doublon', () => {
  it('séance préparée gardée à sa date et séance avancée à la main : rendez-vous à part, jamais deux fois la même séance prévue', async () => {
    const first = await schedule({ count: 6 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    await app.call('meetings.updateNotes', { meetingId: ids[5]!, generalNotes: 'Bilan du lot 1' });
    await move(ids[1]!, '2027-01-06'); // prévue le 11 janvier, avancée au 6 (avant le changement)
    await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'monthly_day', start: '2027-01-08' });
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'agenda.ics');
    const c = await app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda', filePath: file, calendar: { calendarName: 'Refonte', include: { actions: false, milestones: false, meetings: true }, meetingSeries: 'rule' } });
    const a = await app.call('connectors.analyse', { id: c.id });
    expect(a.problems).toEqual([]);
    await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    const text = readFileSync(file, 'utf8');
    const ids2 = unfoldIcs(text).filter((l) => l.startsWith('RECURRENCE-ID'));
    expect(new Set(ids2).size).toBe(ids2.length);
    const parsed = parseIcs(text);
    expect(parsed.problems.filter((p) => p.includes('double'))).toEqual([]);
    // Toutes les séances vivantes sont dans l'agenda : la série (règle) et les séances à part (6 janvier, 8 février préparée).
    const starts = parsed.events.flatMap((e) => [e.date, ...(e.overrides ?? []).map((o) => o.date)]);
    expect(starts).toEqual(expect.arrayContaining(['2027-01-04', '2027-01-06', '2027-01-08', '2027-02-08']));
  });
});

describe('relecture R3 : cas limites', () => {
  it('série jusqu’à la fermeture, date de fin prévue lointaine : le rythme se change (jamais refusé pour sa longueur), par tranche', async () => {
    await plannedEnd('2029-12-31');
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    const params = { seriesId, from: '2027-01-04', rhythm: 'biweekly' as const, start: '2027-01-11' };
    const plan = await app.call('meetings.planSeriesRhythm', params);
    expect(plan.removed).toEqual([]);
    expect(plan.noDate).toEqual([]);
    expect(plan.moved.length + plan.kept.length).toBe(59);
    expect(plan.added.length).toBeLessThanOrEqual(60);
    const r = await app.call('meetings.changeSeriesRhythm', params);
    expect(r.outcome.added).toBe(plan.added.length);
    expect(r.untilDate).toBe(plan.untilDate);
    expect(new Set(dates(r)).size).toBe(r.sessions.length);
  });

  it('rythme moins serré d’une série jusqu’à la fermeture : chaque séance à venir garde une date, aucune à la corbeille', async () => {
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    const r = await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'biweekly', start: '2027-01-11' });
    expect(r.outcome).toEqual({ updated: 0, added: 0, removed: 0, moved: 12 });
    expect(r.sessions).toHaveLength(14);
    expect(r.untilDate).toBe('2027-06-28');
  });

  it('séance avancée avant le changement : aucune autre séance ne partage sa date prévue ; aperçu et application identiques', async () => {
    const first = await schedule({ count: 6 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    await move(ids[2]!, '2027-01-14'); // prévue le 18 janvier, avancée au 14
    const params = { seriesId, from: '2027-01-04', rhythm: 'biweekly' as const, start: '2027-01-18' };
    const plan = await app.call('meetings.planSeriesRhythm', params);
    // Nouvelles dates : 18 janvier et 1er février. La séance avancée au 14 ne bouge pas et ne garde pas le 18 comme date prévue.
    expect(plan.moved.map((m) => [m.session.meetingId, m.to])).toEqual([[ids[3], '2027-01-18']]);
    expect(plan.kept.map((x) => x.meetingId)).toEqual([ids[4]]);
    const r = await app.call('meetings.changeSeriesRhythm', params);
    expect(r.outcome.added).toBe(plan.added.length);
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'agenda.ics');
    const c = await app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda', filePath: file, calendar: { calendarName: 'Refonte', include: { actions: false, milestones: false, meetings: true }, meetingSeries: 'rule' } });
    const a = await app.call('connectors.analyse', { id: c.id });
    await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    const text = readFileSync(file, 'utf8');
    const rid = unfoldIcs(text).filter((l) => l.startsWith('RECURRENCE-ID'));
    expect(new Set(rid).size).toBe(rid.length);
    // Séances d'avant le changement à part ; la série (18 janvier, 1er février) comme une règle, sans date retirée.
    const starts = parseIcs(text).events.flatMap((e) => [e.date, ...(e.overrides ?? []).map((o) => o.date)]);
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-11', '2027-01-14', '2027-01-18', '2027-02-01']);
    expect(starts).toEqual(expect.arrayContaining(['2027-01-04', '2027-01-11', '2027-01-14', '2027-01-18']));
    expect(unfoldIcs(text).filter((l) => l.startsWith('EXDATE'))).toEqual([]);
    expect(unfoldIcs(text).some((l) => l.startsWith('RRULE:FREQ=WEEKLY;INTERVAL=2'))).toBe(true);
  });
});

describe('heures d’une invitation récurrente', () => {
  it('séance aux heures propres créée avec elles ; refus dits ; l’invitation relue donne les heures de chaque séance', async () => {
    const first = await schedule({ count: 4, hours: [{ date: '2027-01-18', hours: { start: '15:00', end: '16:30', timeZone: PARIS } }, { date: '2027-01-25', hours: null }] });
    const s = await series(first.series!.id);
    expect(s.sessions.map((x) => x.hours)).toEqual([hours, hours, { start: '15:00', end: '16:30', timeZone: PARIS }, null]);
    await expect(schedule({ count: 3, hours: [{ date: '2027-01-05', hours }] })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas une séance prévue') });
    await expect(schedule({ count: 3, skip: ['2027-01-11'], hours: [{ date: '2027-01-11', hours }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(schedule({ count: 3, hours: [{ date: '2027-01-11', hours: { start: '10:00', end: '11:00', timeZone: 'Pas/Un_Fuseau' } }] })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Fuseau') });
    expect((await app.call('meetings.list', { projectId })).length).toBe(4);
  });

  it('du fichier à la série : heures de New York gardées dans leur fuseau, séance modifiée à d’autres heures', async () => {
    const text = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:serie@partenaire.example.invalid',
      'SUMMARY:Comité transatlantique',
      'DTSTART;TZID=America/New_York:20270105T090000',
      'DTEND;TZID=America/New_York:20270105T100000',
      'RRULE:FREQ=WEEKLY;COUNT=12',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:serie@partenaire.example.invalid',
      'SUMMARY:Comité transatlantique',
      'RECURRENCE-ID;TZID=America/New_York:20270119T090000',
      'DTSTART;TZID=America/New_York:20270119T113000',
      'DTEND;TZID=America/New_York:20270119T123000',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
    const read = readInvitation(text, undefined, { timeZone: PARIS });
    if (!read.ok) throw new Error(read.refusal);
    const inv = read.invitation;
    const h = inv.repeat!.hours!;
    expect(h).toEqual({ start: '09:00', end: '10:00', timeZone: 'America/New_York', sessions: [{ date: '2027-01-19', hours: { start: '11:30', end: '12:30', timeZone: 'America/New_York' } }] });
    const created = await app.call('meetings.schedule', {
      projectId,
      title: inv.title,
      date: inv.date,
      hours: { start: h.start, end: h.end!, timeZone: h.timeZone },
      repeat: { rhythm: inv.repeat!.rhythm, count: 12, hours: h.sessions },
    } as never);
    const s = await series(created.series!.id);
    expect(s.hours).toEqual({ start: '09:00', end: '10:00', timeZone: 'America/New_York' });
    // Après le changement d'heure américain (14 mars 2027), toujours 9 h à New York.
    expect(s.sessions.find((x) => x.date === '2027-03-23')!.hours).toEqual({ start: '09:00', end: '10:00', timeZone: 'America/New_York' });
    expect(s.sessions.find((x) => x.date === '2027-01-19')!.hours).toEqual({ start: '11:30', end: '12:30', timeZone: 'America/New_York' });
  });
});
