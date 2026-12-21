/**
 * Chantier R2 (audit du 18/12/2026, D-480) — suite des réunions récurrentes, sur le service réel :
 * - série **sans fin** : séances créées par tranches (horizon de trois mois), complétées à l'ouverture, jamais dans le passé ;
 *   arrêtée d'un geste ; une série finie devient sans fin et inversement ;
 * - **reprise** des participants et de l'ordre du jour d'une séance à la suivante, de proche en proche, arrêtée par une séance
 *   préparée ou changée à la main ; la présence n'est jamais reprise ;
 * - **changement de rythme** : aperçu puis application identiques ; séances passées et modifiées à la main gardées, séances à venir
 *   non modifiées recalculées, exception d'une séance respectée ;
 * - séances **retirées ou déplacées** à la création (invitation récurrente), refus dits ;
 * - **agenda** exporté : chaque séance à part, ou la série comme une règle de répétition (fichier ICS et CalDAV simulé), relu comme
 *   une invitation qui redonne la même série.
 * La date du jour est fixée (horloge simulée) ; le fuseau du poste est Paris.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { parseIcs, unfoldIcs } from '../../src/core/connectors/ics';
import { readInvitation } from '../../src/core/meetings/invitation';
import { startSimulatedCaldav, type SimulatedCaldav } from '../helpers/simulated/caldav-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const PARIS = 'Europe/Paris';
const zoneBefore = process.env.TZ;
let env: TestEnv;
let app: BackendApp;
let projectId: string;

/** Lundi 4 janvier 2027, 9 h à Paris. */
const T0 = new Date('2027-01-04T08:00:00.000Z');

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
const journal = async () => (await app.call('history.list', { projectId, limit: 500 })).map((e) => e.action);
const move = async (meetingId: string, date: string) => {
  const it = await app.call('items.get', { id: meetingId });
  await app.call('items.update', { id: it.id, rev: it.rev, fields: { date_reunion: date } });
};
const people = async (meetingId: string) => (await app.call('meetings.get', { meetingId })).participants.map((p) => [p.name, p.attendance]);
const points = async (meetingId: string) => (await app.call('meetings.get', { meetingId })).agenda.map((a) => a.title);

describe('série sans fin', () => {
  it('créée jusqu’à trois mois devant ; complétée à l’ouverture, par tranches, jamais dans le passé', async () => {
    const first = await schedule({ endless: true });
    expect(first.series).toMatchObject({ endless: true, count: 14, position: 1, untilDate: '2027-04-05', rhythmLabel: 'chaque lundi' });
    const s = await series(first.series!.id);
    expect(s).toMatchObject({ endless: true, untilDate: '2027-04-05' });
    expect(s.sessions.at(-1)).toMatchObject({ date: '2027-04-05', hours: { start: '10:00' } });
    // Même jour : rien à créer.
    expect(await app.call('meetings.extendSeries', { projectId, from: '2027-01-04' })).toEqual({ added: 0 });
    // Six semaines plus tard : six séances de plus (12 avril … 17 mai), à la même heure après le changement d'heure.
    vi.setSystemTime(new Date('2027-02-15T08:00:00.000Z'));
    expect(await app.call('meetings.extendSeries', { projectId, from: '2027-02-15' })).toEqual({ added: 6 });
    const later = await series(first.series!.id);
    expect(later.untilDate).toBe('2027-05-17');
    expect(later.sessions.at(-1)).toMatchObject({ date: '2027-05-17', hours: { start: '10:00', timeZone: PARIS } });
    expect(await journal()).toContain('meetings.series_extended');
    // Un an sans ouvrir : seules les séances à venir sont créées, jusqu'à l'horizon (aucune séance inventée dans le passé).
    vi.setSystemTime(new Date('2028-01-10T08:00:00.000Z'));
    const r = await app.call('meetings.extendSeries', { projectId, from: '2028-01-10' });
    const year = await series(first.series!.id);
    expect(year.sessions.filter((x) => (x.date ?? '') > '2027-05-17').map((x) => x.date)[0]).toBe('2028-01-10');
    expect(r.added).toBe(year.sessions.filter((x) => (x.date ?? '') > '2027-05-17').length);
    expect(year.untilDate).toBe('2028-04-10');
    // Une date du jour envoyée trop loin dans le futur ne crée pas de séances d'avance au-delà de l'horizon.
    expect(await app.call('meetings.extendSeries', { projectId, from: '2031-01-01' })).toEqual({ added: 0 });
  });

  it('arrêtée d’un geste : plus de séance créée ; série finie rendue sans fin, puis finie de nouveau', async () => {
    const first = await schedule({ count: 3 });
    const seriesId = first.series!.id;
    const endless = await app.call('meetings.updateSeries', { seriesId, from: '2027-01-04', endless: true });
    expect(endless).toMatchObject({ endless: true, untilDate: '2027-04-05', outcome: { added: 11 } });
    const finite = await app.call('meetings.updateSeries', { seriesId, from: '2027-01-04', until: '2027-02-01' });
    expect(finite).toMatchObject({ endless: false, untilDate: '2027-02-01', outcome: { removed: 9 } });
    await expect(app.call('meetings.updateSeries', { seriesId, from: '2027-01-04', until: '2027-02-08', endless: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('meetings.updateSeries', { seriesId, from: '2027-01-04', endless: true });
    const stopped = await app.call('meetings.stopSeries', { seriesId, from: '2027-01-04' });
    expect(stopped).toMatchObject({ endless: false });
    expect(dates(stopped)).toEqual(['2027-01-04']);
    vi.setSystemTime(new Date('2027-03-01T08:00:00.000Z'));
    expect(await app.call('meetings.extendSeries', { projectId, from: '2027-03-01' })).toEqual({ added: 0 });
  });

  it('les séries de R1 restent valables (fin connue, rien de repris)', async () => {
    const first = await schedule({ count: 4 });
    expect(await series(first.series!.id)).toMatchObject({ endless: false, carryOver: false, anchorDate: '2027-01-04', untilDate: '2027-01-25' });
    expect(await app.call('meetings.extendSeries', { projectId, from: '2027-01-04' })).toEqual({ added: 0 });
  });
});

describe('participants et ordre du jour repris d’une séance à la suivante', () => {
  it('de proche en proche ; la présence ne passe pas ; une séance changée à la main arrête la reprise, les suivantes la suivent', async () => {
    const first = await schedule({ count: 4, carryOver: true });
    const [s1, s2, s3, s4] = (await series(first.series!.id)).sessions.map((x) => x.meetingId);
    const alice = await app.call('meetings.addParticipant', { meetingId: s1!, name: 'Alice', role: 'Cheffe de projet' });
    await app.call('meetings.addParticipant', { meetingId: s1!, name: 'Bob' });
    await app.call('meetings.addAgendaPoint', { meetingId: s1!, title: 'Tour de table' });
    for (const id of [s2!, s3!, s4!]) {
      expect(await people(id)).toEqual([['Alice', 'unknown'], ['Bob', 'unknown']]);
      expect(await points(id)).toContain('Tour de table');
    }
    // La présence de la première séance reste à elle.
    await app.call('meetings.updateParticipant', { id: alice.id, attendance: 'present' });
    expect(await people(s2!)).toEqual([['Alice', 'unknown'], ['Bob', 'unknown']]);
    // La 3e séance est changée à la main : la 4e la suit, elle.
    await app.call('meetings.addParticipant', { meetingId: s3!, name: 'Chloé' });
    expect(await people(s4!)).toEqual([['Alice', 'unknown'], ['Bob', 'unknown'], ['Chloé', 'unknown']]);
    // Un nouveau changement de la 1re passe à la 2e, s'arrête à la 3e (changée à la main) ; la 4e garde ce qu'elle tient de la 3e.
    const bob = (await app.call('meetings.get', { meetingId: s1! })).participants.find((p) => p.name === 'Bob')!;
    await app.call('meetings.removeParticipant', { id: bob.id });
    expect(await people(s2!)).toEqual([['Alice', 'unknown']]);
    expect(await people(s3!)).toEqual([['Alice', 'unknown'], ['Bob', 'unknown'], ['Chloé', 'unknown']]);
    expect(await people(s4!)).toEqual([['Alice', 'unknown'], ['Bob', 'unknown'], ['Chloé', 'unknown']]);
    expect(await journal()).toContain('meetings.series_carried');
  });

  it('une séance préparée (notes d’un point) n’est jamais écrasée ; un point qui cite un élément est repris avec son lien', async () => {
    const first = await schedule({ count: 3, carryOver: true });
    const [s1, s2, s3] = (await series(first.series!.id)).sessions.map((x) => x.meetingId);
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Valider le budget', fields: {} });
    await app.call('meetings.addAgendaPoint', { meetingId: s1!, itemId: action.id });
    const point = (await app.call('meetings.get', { meetingId: s2! })).agenda.find((a) => a.itemId === action.id)!;
    expect(point.title).toContain('Valider le budget');
    expect((await app.call('links.list', { projectId, itemId: s3! } as never)).some((l: { toId: string }) => l.toId === action.id)).toBe(true);
    await app.call('meetings.updateAgendaPoint', { id: point.id, notes: 'Préparé à l’avance' });
    await app.call('meetings.addAgendaPoint', { meetingId: s1!, title: 'Divers' });
    expect(await points(s2!)).not.toContain('Divers');
    expect((await app.call('meetings.get', { meetingId: s2! })).agenda.find((a) => a.id === point.id)?.notes).toBe('Préparé à l’avance');
    expect(await points(s3!)).not.toContain('Divers');
  });

  it('sans la case : rien n’est repris ; séances ajoutées plus tard : elles partent de la séance précédente quand la case est cochée', async () => {
    const first = await schedule({ count: 2 });
    const seriesId = first.series!.id;
    const [s1, s2] = (await series(seriesId)).sessions.map((x) => x.meetingId);
    await app.call('meetings.addParticipant', { meetingId: s1!, name: 'Alice' });
    expect(await people(s2!)).toEqual([]);
    await app.call('meetings.addParticipant', { meetingId: s2!, name: 'Denis' });
    const more = await app.call('meetings.updateSeries', { seriesId, from: '2027-01-04', until: '2027-01-25', carryOver: true });
    expect(more).toMatchObject({ carryOver: true, outcome: { added: 2 } });
    for (const x of more.sessions.slice(2)) expect(await people(x.meetingId)).toEqual([['Denis', 'unknown']]);
  });
});

describe('relecture R2 : cas limites du service', () => {
  it('série sans fin de plus de 60 séances : elle se finit toujours ; jamais deux séances pour une même date prévue', async () => {
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    for (const day of ['2027-04-05', '2027-07-05', '2027-10-04', '2028-01-03', '2028-04-03']) {
      vi.setSystemTime(new Date(`${day}T08:00:00.000Z`));
      await app.call('meetings.extendSeries', { projectId, from: day });
    }
    expect((await series(seriesId)).sessions.length).toBeGreaterThan(60);
    const ended = await app.call('meetings.updateSeries', { seriesId, from: '2028-04-03', until: '2028-05-01' });
    expect(ended).toMatchObject({ endless: false, untilDate: '2028-05-01' });
    // Séance annulée, fin rapprochée avant elle, puis série rendue sans fin : la séance annulée garde sa date, aucune autre n'y naît.
    vi.setSystemTime(T0);
    const other = await schedule({ count: 6 }, { title: 'Comité' });
    const otherId = other.series!.id;
    const s5 = (await series(otherId)).sessions[4]!;
    const it5 = await app.call('items.get', { id: s5.meetingId });
    await app.call('items.transition', { id: it5.id, rev: it5.rev, to: 'annulee' });
    await app.call('meetings.updateSeries', { seriesId: otherId, from: '2027-01-04', until: '2027-01-25' });
    const again = await app.call('meetings.updateSeries', { seriesId: otherId, from: '2027-01-04', endless: true });
    const on = again.sessions.filter((x) => x.date === '2027-02-01');
    expect(on).toHaveLength(1);
    expect(on[0]!.category).toBe('cancelled');
  });

  it('un point marqué incertain rend la séance préparée : la reprise ne l’écrase pas', async () => {
    const first = await schedule({ count: 2, carryOver: true });
    const [s1, s2] = (await series(first.series!.id)).sessions.map((x) => x.meetingId);
    const p = await app.call('meetings.addAgendaPoint', { meetingId: s2!, title: 'Budget' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, uncertain: true });
    await app.call('meetings.addAgendaPoint', { meetingId: s1!, title: 'Divers' });
    const agenda = (await app.call('meetings.get', { meetingId: s2! })).agenda;
    expect(agenda.map((a) => [a.title, a.uncertain])).toContainEqual(['Budget', true]);
    expect(agenda.map((a) => a.title)).not.toContain('Divers');
  });

  it('séance prévue après le changement de rythme mais déplacée avant : elle ne bouge pas (R3 : datée avant le changement)', async () => {
    const first = await schedule({ count: 6 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    await move(ids[3]!, '2027-01-13'); // prévue le 25 janvier, avancée au 13
    const plan = await app.call('meetings.planSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'biweekly', start: '2027-01-25' });
    // R3 (D-481) : seules les séances datées à partir du changement bougent, dans l'ordre ; aucune séance n'est créée en double.
    expect(plan.moved.map((m) => [m.session.meetingId, m.from, m.to])).toEqual([[ids[4], '2027-02-01', '2027-01-25']]);
    expect(plan.kept.map((x) => x.meetingId)).toEqual([ids[5]]);
    expect(plan.added).toEqual([]);
    const r = await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'biweekly', start: '2027-01-25' });
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-11', '2027-01-13', '2027-01-18', '2027-01-25', '2027-02-08']);
  });
});

describe('export anonymisé', () => {
  it('l’empreinte de ce qu’une séance a reçu (noms, adresses) n’en sort pas ; elle reste dans l’export en clair', async () => {
    const first = await schedule({ count: 2, carryOver: true });
    const [s1] = (await series(first.series!.id)).sessions.map((x) => x.meetingId);
    await app.call('meetings.addParticipant', { meetingId: s1!, name: 'Marie Martin', email: 'marie.martin@exemple.test' });
    const exporter = async (anonymize: boolean) => {
      const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}.json`);
      await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const doc = JSON.parse(readFileSync(dest, 'utf8')) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
      return doc.tables.find((t) => t.name === 'meeting_details')!.rows.map((r) => r.carry_sig ?? null);
    };
    expect((await exporter(false)).every((x) => typeof x === 'string')).toBe(true);
    expect((await exporter(true)).every((x) => x === null)).toBe(true);
  });
});

describe('changer le rythme d’une série en cours', () => {
  it('aperçu puis application identiques : passées gardées, à venir déplacées dans l’ordre (R3), exception respectée', async () => {
    vi.setSystemTime(new Date('2027-01-11T08:00:00.000Z'));
    const first = await schedule({ count: 8 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    // 18 janvier déplacée au 19 (changée à la main) ; 1er février préparée (notes) ; 8 février retirée seule (corbeille).
    await move(ids[2]!, '2027-01-19');
    await app.call('meetings.updateNotes', { meetingId: ids[4]!, generalNotes: 'Ordre du jour envoyé' });
    const s6 = await app.call('items.get', { id: ids[5]! });
    await app.call('items.delete', { id: s6.id, rev: s6.rev });
    const params = { seriesId, from: '2027-01-11', rhythm: 'biweekly' as const, start: '2027-01-11' };
    const plan = await app.call('meetings.planSeriesRhythm', params);
    expect(plan).toMatchObject({ rhythmLabel: 'un lundi sur deux', start: '2027-01-11', untilDate: '2027-02-22', added: [], skipped: ['2027-02-08'], sameDay: [] });
    // R3 (D-481) : dans l'ordre, chaque séance ouverte prend la date suivante du nouveau rythme (11, 25 janvier, 22 février).
    expect(plan.kept.map((x) => x.meetingId)).toEqual([ids[1]]);
    expect(plan.moved.map((m) => [m.session.meetingId, m.from, m.to])).toEqual([
      [ids[2], '2027-01-19', '2027-01-25'],
      [ids[3], '2027-01-25', '2027-02-22'],
    ]);
    // Plus de date pour les suivantes : la séance préparée garde la sienne (dit), celles encore telles que créées vont à la corbeille.
    expect(plan.noDate.map((x) => x.meetingId)).toEqual([ids[4]]);
    expect(plan.removed.map((x) => x.date)).toEqual(['2027-02-15', '2027-02-22']);
    // L'aperçu n'a rien écrit.
    expect((await series(seriesId)).sessions).toHaveLength(7);
    const r = await app.call('meetings.changeSeriesRhythm', params);
    expect(r.outcome).toEqual({ updated: 0, added: 0, removed: 2, moved: 2 });
    expect(r).toMatchObject({ rhythm: 'biweekly', anchorDate: '2027-01-11', firstDate: '2027-01-04', rhythmLabel: 'un lundi sur deux' });
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-11', '2027-01-25', '2027-02-01', '2027-02-22']);
    expect((await app.call('meetings.get', { meetingId: ids[4]! })).generalNotes).toBe('Ordre du jour envoyé');
    expect(await journal()).toContain('meetings.series_rhythm_changed');
  });

  it('un autre jour : séances créées au nouveau jour, avec les réglages de la série ; la fin se juge depuis le changement', async () => {
    const first = await schedule({ count: 6 });
    const seriesId = first.series!.id;
    const r = await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'weekly', start: '2027-01-20' });
    // La séance du 18 janvier, avant le changement, reste au lundi ; celles d'après sont déplacées au mercredi (R3, D-481).
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-20', '2027-01-27', '2027-02-03']);
    expect(r.outcome).toEqual({ updated: 0, added: 0, removed: 0, moved: 3 });
    expect(r.sessions.at(-1)).toMatchObject({ hours: { start: '10:00' }, title: 'Point d’équipe' });
    // Fin repoussée après le changement : depuis le mercredi, une seule séance suffirait.
    const longer = await app.call('meetings.updateSeries', { seriesId, from: '2027-01-04', until: '2027-02-17' });
    expect(dates(longer).slice(-2)).toEqual(['2027-02-10', '2027-02-17']);
    // Rien n'est allé à la corbeille : les séances ont été déplacées, pas recréées.
    const trashed = (await app.call('items.list', { projectId, includeDeleted: true } as never)).filter((i: { deletedAt: string | null }) => i.deletedAt);
    expect(trashed).toHaveLength(0);
  });

  it('série sans fin : nouvel horizon depuis le changement ; refus dits', async () => {
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    const r = await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'monthly_weekday', start: '2027-01-25' });
    // R3 (D-481) : une série jusqu'à la fermeture du projet garde une date pour chacune de ses onze séances à venir (elle s'allonge).
    expect(r).toMatchObject({ endless: true, rhythmLabel: 'chaque mois, le dernier lundi', untilDate: '2027-11-29' });
    expect(dates(r)).toEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-22', '2027-03-29', '2027-04-26', '2027-05-31', '2027-06-28', '2027-07-26', '2027-08-30', '2027-09-27', '2027-10-25', '2027-11-29']);
    await expect(app.call('meetings.planSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'weekly', start: '2027-01-01' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('avant aujourd’hui') });
    await expect(app.call('meetings.planSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'monthly_weekday', start: '2027-01-25' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('déjà le rythme') });
    const finite = await schedule({ count: 3 });
    await expect(app.call('meetings.planSeriesRhythm', { seriesId: finite.series!.id, from: '2027-01-04', rhythm: 'biweekly', start: '2027-02-01' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('au plus tard') });
    await app.call('meetings.stopSeries', { seriesId, from: '2027-01-04' });
    await expect(app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'weekly', start: '2027-02-01' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('arrêtée') });
  });
});

describe('séances retirées ou déplacées à la création (invitation récurrente)', () => {
  it('ni créées ni recréées ; déplacées à leur jour ; refus dits, rien de créé', async () => {
    const first = await schedule({ count: 5, skip: ['2027-01-18'], moves: [{ date: '2027-01-25', to: '2027-01-26' }] });
    const s = await series(first.series!.id);
    expect(dates(s)).toEqual(['2027-01-04', '2027-01-11', '2027-01-26', '2027-02-01']);
    expect(first.series).toMatchObject({ count: 4 });
    await expect(schedule({ count: 3, skip: ['2027-01-05'] })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas une séance prévue') });
    await expect(schedule({ count: 2, skip: ['2027-01-04', '2027-01-11'] })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Toutes les séances') });
    await expect(schedule({ count: 3, skip: ['2027-01-11'], moves: [{ date: '2027-01-11', to: '2027-01-12' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('meetings.list', { projectId })).toHaveLength(4);
    // Sans fin : la création va jusqu'à la dernière exception.
    const far = await schedule({ endless: true, skip: ['2027-06-07'] }, { title: 'Comité' });
    expect((await series(far.series!.id)).untilDate).toBe('2027-06-07');
  });
});

describe('agenda exporté', () => {
  const exportFile = async (meetingSeries?: 'rule' | 'sessions') => {
    mkdirSync(join(env.root, 'echange'), { recursive: true });
    const file = join(env.root, 'echange', 'agenda.ics');
    const c = await app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda', filePath: file, calendar: { calendarName: 'Refonte', include: { actions: false, milestones: false, meetings: true }, ...(meetingSeries ? { meetingSeries } : {}) } });
    const run = async () => {
      const a = await app.call('connectors.analyse', { id: c.id });
      expect(a.problems).toEqual([]);
      await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
      return readFileSync(file, 'utf8');
    };
    return { c, file, run };
  };

  it('chaque séance à part (comme avant) ou la série comme une règle de répétition, exceptions comprises ; relue comme une invitation', async () => {
    const first = await schedule({ count: 6 });
    const seriesId = first.series!.id;
    const ids = (await series(seriesId)).sessions.map((x) => x.meetingId);
    await move(ids[2]!, '2027-01-19');
    const s4 = await app.call('items.get', { id: ids[3]! });
    await app.call('items.delete', { id: s4.id, rev: s4.rev });
    const { c, run } = await exportFile('rule');
    const text = await run();
    const lines = unfoldIcs(text);
    expect(lines).toEqual(expect.arrayContaining([`UID:${seriesId}-serie@project-os`, 'RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270208T090000Z', 'EXDATE;TZID=Europe/Paris:20270125T100000', 'RECURRENCE-ID;TZID=Europe/Paris:20270118T100000']));
    const parsed = parseIcs(text);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]!.overrides?.map((o) => [o.date, o.time])).toEqual([['2027-01-19', '10:00']]);
    expect((await app.call('connectors.analyse', { id: c.id })).nothingToDo).toBe(true);
    // Relu comme une invitation : la même série, avec ses exceptions.
    const back = readInvitation(text, undefined, { timeZone: PARIS });
    expect(back.ok && back.invitation.repeat).toEqual({
      rhythm: 'weekly',
      end: { kind: 'until', until: '2027-02-08' },
      skip: ['2027-01-25'],
      moves: [{ date: '2027-01-18', to: '2027-01-19' }],
      // R3 (D-481) : les heures de la série exportée sont relues dans les champs d'heure.
      hours: { start: '10:00', end: '11:00', timeZone: PARIS, sessions: [] },
    });
    // Retour à « chaque séance à part » : la série disparaît du fichier, ses cinq séances y sont.
    await app.call('connectors.update', { id: c.id, rev: c.rev, calendar: { calendarName: 'Refonte', include: { actions: false, milestones: false, meetings: true }, meetingSeries: 'sessions' } } as never);
    const a = await app.call('connectors.analyse', { id: c.id });
    expect(a.rows.filter((r) => r.status === 'remove')).toHaveLength(1);
    await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    expect(parseIcs(readFileSync(join(env.root, 'echange', 'agenda.ics'), 'utf8')).events).toHaveLength(5);
  });

  it('série sans fin : règle sans date de fin ; séances d’avant un changement de rythme : rendez-vous à part', async () => {
    const first = await schedule({ endless: true });
    const seriesId = first.series!.id;
    await app.call('meetings.changeSeriesRhythm', { seriesId, from: '2027-01-04', rhythm: 'biweekly', start: '2027-01-18' });
    const { run } = await exportFile('rule');
    const parsed = parseIcs(await run());
    const main = parsed.events.find((e) => e.uid === `${seriesId}-serie@project-os`)!;
    expect(main.rrules).toEqual(['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO']);
    expect(main.date).toBe('2027-01-18');
    expect(parsed.events.filter((e) => e.uid !== main.uid).map((e) => e.date)).toEqual(['2027-01-04', '2027-01-11']);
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

  it('la série et sa séance déplacée voyagent dans une seule ressource ; une nouvelle exception la réécrit, sans doublon', async () => {
    vi.useRealTimers();
    cal.resources.clear();
    cal.log.length = 0;
    cal.set({ auth: `basic:alice:${PASSWORD}`, failNext: {}, noEtag: false, plainCollections: [], hooks: {}, extraHrefs: [] });
    const first = await schedule({ count: 4 });
    const ids = (await series(first.series!.id)).sessions.map((x) => x.meetingId);
    await move(ids[1]!, '2027-01-12');
    let c = await app.call('connectors.create', {
      projectId,
      kind: 'calendar',
      label: 'Agenda CalDAV',
      remote: { kind: 'caldav', url: `${cal.url}${COLL}`, auth: 'basic', username: 'alice' },
      calendar: { calendarName: 'Projet', include: { actions: false, milestones: false, meetings: true }, meetingSeries: 'rule' },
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
    const read = parseIcs(cal.text(owned()[0]!)!);
    expect(read.events).toHaveLength(1);
    expect(read.events[0]!.overrides).toHaveLength(1);
    const s3 = await app.call('items.get', { id: ids[2]! });
    await app.call('items.delete', { id: s3.id, rev: s3.rev });
    cal.log.length = 0;
    await publish();
    expect(owned()).toHaveLength(1);
    expect(cal.log.filter((l) => l.method === 'PUT' || l.method === 'DELETE')).toHaveLength(1);
    expect(parseIcs(cal.text(owned()[0]!)!).events[0]!.exdates?.map((x) => x.date)).toEqual(['2027-01-18']);
    expect((await app.call('connectors.analyse', { id: c.id })).nothingToDo).toBe(true);
  });
});
