/**
 * Jours de l'équipe dans l'export Microsoft Project (D-1239, PL-05 ; UC-16, UC-21), API réelle : jours fériés, fermeture, jour travaillé quand même
 * et demi-journée du vendredi sont écrits dans le calendrier du fichier. Relu par la lecture de l'import, sans changement.
 *
 * Mai 2027 : samedi 1, jeudi 6 (Ascension), samedi 8, lundi 17 (Pentecôte). Juillet 2027 : mercredi 14.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { mspdiCalendar } from '../../src/core/formats/mspdi-calendar';
import { addDays, dayNumber } from '../../src/core/domain/dates';
import { createWorkCalendar, isWorkday } from '../../src/core/domain/workdays';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet échange', code: 'PE', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const exceptions = (xml: string) =>
  [...xml.matchAll(/<Exception>.*?<FromDate>(.{10}).*?<ToDate>(.{10}).*?<Occurrences>(\d+)<\/Occurrences><Name>(.*?)<\/Name><Type>1<\/Type><DayWorking>([01])/g)].map((m) => m.slice(1, 6).join(' '));

describe('calendrier de l’équipe dans le fichier', () => {
  it('fériés, fermeture et jour travaillé quand même ; la personne suit le calendrier de l’équipe', async () => {
    await app.call('workcal.setTeam', { rhythm: null, closed: [{ from: '2027-05-07', to: '2027-05-07', part: 'day' }, { from: '2027-08-02', to: '2027-08-13', part: 'day' }], worked: [{ from: '2027-05-15', to: '2027-05-15', part: 'day' }], alsaceMoselle: false, holidaysOff: [{ key: 'lundi-de-pentecote', year: 2027 }] });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Étude', fields: { debut: '2027-05-03', echeance: '2027-05-12', responsable: 'Alice Martin' } });
    const b = await app.call('items.create', { projectId, typeKey: 'action', title: 'Pose', fields: { debut: '2027-07-12', echeance: '2027-07-16' } });
    await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'fs' });
    const target = join(env.root, 'planning.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: target });
    const xml = readFileSync(target, 'utf8');

    expect(exceptions(xml).filter((e) => e.startsWith('2027'))).toEqual([
      '2027-01-01 2027-01-01 1 Jour de l’An 0',
      '2027-03-29 2027-03-29 1 Lundi de Pâques 0',
      '2027-05-06 2027-05-06 1 Ascension 0',
      '2027-05-07 2027-05-07 1 Jour non travaillé 0',
      '2027-05-15 2027-05-15 1 Jour travaillé 1',
      '2027-07-14 2027-07-14 1 Fête nationale 0',
      '2027-08-02 2027-08-06 5 Jour non travaillé 0',
      '2027-08-09 2027-08-13 5 Jour non travaillé 0',
      '2027-11-01 2027-11-01 1 Toussaint 0',
      '2027-11-11 2027-11-11 1 Armistice 1918 0',
    ]);
    // L'année qui suit le dernier jour est écrite aussi : une tâche repoussée trouve encore ses fériés.
    expect(exceptions(xml).some((e) => e.startsWith('2028-05-25'))).toBe(true);
    // Samedi et dimanche non travaillés, lundi à vendredi de 8 h à 17 h ; ordre du schéma : réglages, calendriers, tâches.
    expect([...xml.matchAll(/<WeekDay><DayType>([1-7])<\/DayType><DayWorking>([01])/g)].map((m) => m[1]! + m[2]!)).toEqual(['10', '21', '31', '41', '51', '61', '70']);
    expect(xml).toMatch(/<StartDate>[^<]*<\/StartDate><CalendarUID>1<\/CalendarUID><DefaultStartTime>08:00:00<.*<ExtendedAttributes>.*<\/ExtendedAttributes><Calendars>.*<\/Calendars><Tasks>/s);
    expect(xml).toContain('<Name>Alice Martin</Name><IsBaseCalendar>0</IsBaseCalendar><BaseCalendarUID>1</BaseCalendarUID>');
    // Durées comptées sur ces mêmes jours : 03, 04, 05, 10, 11 et 12 mai ; 12, 13, 15 et 16 juillet.
    if (process.env.GARDER_XML) writeFileSync(process.env.GARDER_XML, xml);
    const back = parseMspdi(xml);
    expect(back.issues).toEqual([]);
    expect(back.tasks.map((t) => [t.name, t.durationHours])).toEqual([['Étude', 48], ['Pose', 32]]);
  });
});

describe('semaine écrite', () => {
  it('jours d’affilée réunis ; un mercredi sur deux : la semaine garde le mercredi, les autres sont non travaillés ; demi-journée comptée entière', () => {
    const closed = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2027-12-27', to: '2028-01-04' }] });
    const c = mspdiCalendar(closed, '2027-06-01', '2027-06-30');
    expect(c.week).toEqual([true, true, true, true, true, false, false]);
    expect(c.exceptions).toEqual([
      { from: '2027-12-27', to: '2027-12-31', name: 'Jour non travaillé', working: false },
      { from: '2028-01-03', to: '2028-01-04', name: 'Jour non travaillé', working: false },
    ]);
    const full = [1, 2, 4].map((day) => ({ day }));
    const cal = createWorkCalendar({ weeks: [[...full, { day: 3 }, { day: 5, part: 'am' as const }], [...full, { day: 5, part: 'am' as const }]], anchor: '2027-01-04' });
    const w = mspdiCalendar(cal, '2027-06-01', '2027-06-30');
    expect(w.week).toEqual([true, true, true, true, true, false, false]);
    expect(w.exceptions.length).toBeGreaterThan(50);
    expect(w.exceptions.every((e) => !e.working && e.from === e.to)).toBe(true);
    // Le fichier compte exactement les jours du calendrier.
    const off = new Set(w.exceptions.map((e) => e.from));
    for (let iso = '2027-01-01'; iso <= '2028-12-31'; iso = addDays(iso, 1)) expect(w.week[(dayNumber(iso) + 3) % 7]! && !off.has(iso)).toBe(isWorkday(cal, iso));
  });
});
