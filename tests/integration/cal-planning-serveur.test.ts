/**
 * CAL-h (D-132 (2), D-136 Q1, Q2 (1), D-158, D-170, D-175) — le **serveur** décide : `planning.workdays` lit lui-même les jours de travail (`workcal/read.ts`) ;
 * l'écran ne calcule jamais les jours d'une personne et un calendrier qu'il enverrait est refusé par le contrat strict. Vrai module, dates écrites en dur.
 * Les jours de l'équipe sont posés par `workcal.setTeam` **sans** `rhythms` (rythme de base) : aucune assertion ne dépend d'une date « à partir du ».
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let alpha: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const action = (title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId: alpha, typeKey: 'action', title, fields });
const span = (from: string, to: string = from) => ({ from, to, part: 'day' as const });
const team = (over: Record<string, unknown> = {}) => app.call('workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], ...over } as never);
const away = (name: string, off: ReturnType<typeof span>[]) => app.call('workcal.setPerson', { account: null, name, rhythms: [], off, worked: [] });
const WIN = { from: '2026-08-01', to: '2026-08-31' };
const days = (over: Record<string, unknown> = {}) => app.call('planning.workdays', { projectId: alpha, viewKey: 'planning', ...WIN, ...over } as never);
const dbDump = () => JSON.stringify(app.requireSession().db.all('SELECT * FROM events ORDER BY seq'));

describe('CAL-h : planning.workdays compte avec les calendriers lus par le serveur', () => {
  it('Claire (sans compte), responsable d’un élément du 2026-08-10 au 2026-08-14 : l’absence du jeudi 13, notée par workcal.setPerson, apparaît ; celle du 20, hors de toute période, n’apparaît pas', async () => {
    await team();
    const a = await action('Recette', { responsable: 'Claire', debut: '2026-08-10', echeance: '2026-08-14' });
    await away('Claire', [span('2026-08-13'), span('2026-08-20')]);
    const r = await days();
    expect(r).toMatchObject({ projectId: alpha, from: '2026-08-01', to: '2026-08-31' });
    expect(r.rows).toEqual([{ itemId: a.id, calendar: { kind: 'person', name: 'Claire' }, assignee: 'Claire', from: '2026-08-10', to: '2026-08-14' }]);
    expect(r.calendars).toEqual([{ key: { kind: 'person', name: 'Claire' }, origin: 'person', off: [span('2026-08-13')] }]);
    expect(JSON.stringify(r)).not.toContain('2026-08-20');
  });
  it('élément sans responsable : clé « équipe » ; « Bob », sans jours notés : équipe, avec le nom rendu', async () => {
    await team({ closed: [span('2026-08-12')] });
    await action('Sans responsable', { debut: '2026-08-10', echeance: '2026-08-14' });
    await action('Prestataire', { responsable: 'Bob', debut: '2026-08-10', echeance: '2026-08-14' });
    const r = await days();
    expect(r.calendars.map((c) => c.key)).toEqual([{ kind: 'team' }]);
    expect(r.rows.map((x) => [x.calendar, x.assignee])).toEqual([[{ kind: 'team' }, null], [{ kind: 'team' }, 'Bob']]);
    expect(r.calendars[0]!.off).toEqual([span('2026-08-12')]);
  });
  it('rien de réglé : origine « default » (lundi à vendredi, fériés d’office) ; équipe réglée : « team »', async () => {
    await action('A', { debut: '2026-08-10', echeance: '2026-08-14' });
    expect((await days()).calendars[0]!.origin).toBe('default');
    await team();
    expect((await days()).calendars[0]!.origin).toBe('team');
  });
  it('une personne sans compte nommée « Équipe », absente un jour où l’équipe travaille, responsable d’un élément ; un élément sans responsable sur la même période : deux calendriers, et son jour n’est que sur sa ligne', async () => {
    await team({ rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null }, holidaysOff: [2030, 2031, 2032].flatMap((year) => frenchHolidays(2000).map((h) => ({ year, key: h.key }))) });
    await away('Équipe', [span('2031-03-13')]);
    const x = await action('De « Équipe »', { responsable: 'Équipe', debut: '2031-03-10', echeance: '2031-03-16' });
    const y = await action('Sans responsable', { debut: '2031-03-10', echeance: '2031-03-16' });
    const r = await days({ from: '2031-03-01', to: '2031-03-31' });
    expect(r.calendars.map((c) => c.key)).toEqual([{ kind: 'team' }, { kind: 'person', name: 'Équipe' }]);
    expect(r.calendars[0]!.off).toEqual([]);
    expect(r.calendars[1]!.off).toEqual([span('2031-03-13')]);
    expect(r.rows.find((w) => w.itemId === x.id)!.calendar).toEqual({ kind: 'person', name: 'Équipe' });
    expect(r.rows.find((w) => w.itemId === y.id)!.calendar).toEqual({ kind: 'team' });
  });
  it('un rythme d’équipe daté d’aujourd’hui (setTeam avec rhythms) ne change aucune plage d’un jour passé ; une fermeture posée après coup sur une date passée change ce jour (comportement figé, À DIRE)', async () => {
    await team();
    await action('A', { debut: '2026-08-03', echeance: '2026-08-14' });
    const before = (await days()).calendars[0]!.off;
    expect(before).toEqual([span('2026-08-08', '2026-08-09')]);
    await team({ rhythms: [{ from: '2026-08-10', rhythm: { weeks: [[1, 2, 3, 4].map((day) => ({ day, part: 'day' as const }))], anchor: null } }] });
    const after = (await days()).calendars[0]!.off;
    expect(after.filter((s) => s.to < '2026-08-10')).toEqual(before.filter((s) => s.to < '2026-08-10'));
    expect(after).toEqual([span('2026-08-08', '2026-08-09'), span('2026-08-14')]);
    await team({ rhythms: [], closed: [span('2026-08-05')] });
    expect((await days()).calendars[0]!.off).toContainEqual(span('2026-08-05'));
  });
  it('contrat strict refusé : un calendrier envoyé par l’écran, une fenêtre de plus de 1 200 jours, une fin avant le début, une vue qui n’est pas un Planning, un projet inconnu', async () => {
    await expect(days({ calendars: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(days({ team: { rhythm: null } })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(days({ from: '2026-01-01', to: '2029-04-15' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(days({ from: '2026-08-31', to: '2026-08-01' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(days({ viewKey: 'kanban' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(days({ viewKey: 'inconnue' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(days({ from: '2026-8-1' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(days({ projectId: 'inconnu' })).rejects.toBeTruthy();
    await expect(days({ from: '2026-01-01', to: '2029-04-14' })).resolves.toMatchObject({ rows: [] });
  });
  it('une date qui n’existe pas (30 février, 31 avril) est refusée par le contrat (VALIDATION, phrase simple), jamais une erreur interne', async () => {
    await action('A', { debut: '2026-08-10', echeance: '2026-08-14' });
    for (const [over, path] of [[{ from: '2026-02-30', to: '2026-03-05' }, 'from'], [{ from: '2026-04-01', to: '2026-04-31' }, 'to']] as const) {
      const e = (await days(over).then(
        () => null,
        (err: unknown) => err,
      )) as { code?: string; message?: string; details?: { path: string; message: string }[] } | null;
      expect(e).toMatchObject({ code: 'VALIDATION' });
      expect(e!.details).toEqual([{ path, message: expect.stringMatching(/^Cette date n’existe pas/) }]);
      expect(JSON.stringify(e)).not.toMatch(/RangeError|planning\.workdays|Fenêtre du planning invalide|isIsoDate/);
    }
  });
  it('une date fautive ne reçoit qu’un seul message, sur son champ (D-179) : forme fausse, ou date qui n’existe pas avant une fin plus tôt', async () => {
    const fail = (over: Record<string, string>) => days(over).then(() => null, (err: unknown) => err) as Promise<{ code?: string; details?: { path: string; message: string }[] } | null>;
    const forme = await fail({ from: '2026-8-1' });
    expect(forme).toMatchObject({ code: 'VALIDATION' });
    expect(forme!.details).toEqual([{ path: 'from', message: 'Date attendue au format AAAA-MM-JJ.' }]);
    const inexistante = await fail({ from: '2026-02-30', to: '2026-03-01' });
    expect(inexistante).toMatchObject({ code: 'VALIDATION' });
    expect(inexistante!.details).toEqual([{ path: 'from', message: expect.stringMatching(/^Cette date n’existe pas/) }]);
  });
  it('une fenêtre des années 0000 à 0099, que le noyau ne sait pas compter, est refusée par le contrat (VALIDATION), jamais une erreur interne ; l’an 1999 reste lu', async () => {
    for (const over of [{ from: '0000-01-01', to: '0000-01-31' }, { from: '0050-03-01', to: '0050-03-31' }, { from: '0099-12-01', to: '0099-12-31' }]) {
      await expect(days(over)).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(days({ from: '1999-12-01', to: '2000-01-31' })).resolves.toMatchObject({ rows: [] });
  });
  it('élément à la corbeille : absent ; seuls les éléments des types de la vue sont lus', async () => {
    const a = await action('A', { debut: '2026-08-10', echeance: '2026-08-14' });
    expect((await days()).rows).toHaveLength(1);
    await app.call('items.delete', { id: a.id, rev: a.rev });
    expect((await days()).rows).toEqual([]);
    await app.call('items.create', { projectId: alpha, typeKey: 'reunion', title: 'Réunion', fields: { date_reunion: '2026-08-11' } });
    expect((await days()).rows).toEqual([]);
  });
  it('lire n’écrit rien : aucun événement, et l’empreinte du journal est identique', async () => {
    await team();
    await action('A', { responsable: 'Claire', debut: '2026-08-10', echeance: '2026-08-14' });
    await away('Claire', [span('2026-08-13')]);
    const before = dbDump();
    await days();
    await days({ from: '2026-08-10', to: '2026-08-14' });
    expect(dbDump()).toBe(before);
  });
  it('la méthode est au catalogue (groupe « Objets », nature lecture, cible projet), jamais « toujours permise »', async () => {
    const entry = (await app.call('access.catalog')).capabilities.find((e) => e.method === 'planning.workdays')!;
    expect(entry).toMatchObject({ group: 'items', nature: 'read', status: 'precise' });
  });
});
