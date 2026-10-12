import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Agenda fictif' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Import agenda', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());
const calendar = (extra = '', date = 'DTSTART;VALUE=DATE:20261020') => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:demo@example.invalid', 'SUMMARY:Recette fictive', date, 'DTEND;VALUE=DATE:20261021', extra, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
const params = (sourcePath: string) => ({ target: { projectId }, typeKey: 'action', sourcePath });
const mapping = ['', 'title', '', 'field:debut', '', '', '', '', '', '', '', ''];
describe('agenda importé par le pipeline tabulaire existant', () => {
  it('aperçu sans écriture puis import confirmé et annulable ; source intacte (formats:ics:preview) (formats:ics:import)', async () => {
    const sourcePath = join(env.root, 'agenda.ics'); writeFileSync(sourcePath, calendar());
    const p = await app.call('imports.preview', { ...params(sourcePath), settings: { mapping } });
    expect(p.source).toMatchObject({ format: 'ics', dataRows: 1, delimiter: null });
    expect(p.problems).toEqual([]);
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const batch = await app.call('imports.execute', { ...params(sourcePath), settings: { mapping }, fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: 1, error: 0 });
    expect((await app.call('items.list', { projectId }))[0]).toMatchObject({ title: 'Recette fictive', fields: { debut: '2026-10-20' }, origin: { kind: 'import' } });
    expect(readFileSync(sourcePath, 'utf8')).toBe(calendar());
    await app.call('imports.revert', { id: batch.id, reason: 'Contrôle du retour arrière' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });

  it.each<[string, string, string]>([
    ...([
      ['règle récurrente', 'RR', 'ULE:FREQ=DAILY;COUNT=4'],
      ['date supplémentaire', 'RD', 'ATE;VALUE=DATE:20261022'],
      ['règle d’exclusion', 'EX', 'RULE:FREQ=DAILY;COUNT=4'],
      ['date exclue', 'EX', 'DATE;VALUE=DATE:20261022'],
      ['exception récurrente', 'RECURRENCE-', 'ID:20261020T003000Z'],
    ] as const).flatMap<[string, string, string]>(([name, prefix, suffix]) => [
      [name, calendar(`${prefix}${suffix}`), 'récurrence'],
      [`${name}, repli CRLF espace`, calendar(`${prefix}\r\n ${suffix}`), 'récurrence'],
      [`${name}, repli LF tabulation`, calendar(`${prefix}\n\t${suffix}`).replace(/\r\n/g, '\n'), 'récurrence'],
    ]),
    ['date impossible', calendar('', 'DTSTART;VALUE=DATE:20260230'), 'date'],
    ['date de fin impossible', calendar().replace('DTEND;VALUE=DATE:20261021', 'DTEND;VALUE=DATE:20260230'), 'date de fin'],
    ['tronqué', calendar().replace('END:VCALENDAR', ''), ''],
  ])('%s : problème exposé, aucune création possible', async (_name, content, message) => {
    const sourcePath = join(env.root, 'incomplet.ics'); writeFileSync(sourcePath, content);
    const p = await app.call('imports.preview', { ...params(sourcePath), settings: { mapping } });
    expect(p.problems.length).toBeGreaterThan(0);
    expect(p.problems.join(' ').toLowerCase()).toContain(message);
    await expect(app.call('imports.execute', { ...params(sourcePath), settings: { mapping }, fingerprint: p.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toEqual([]);
  });

  it('date-heure avec fuseau : date civile et heure conservées, sans conversion UTC implicite', async () => {
    const sourcePath = join(env.root, 'fuseau.ics'); writeFileSync(sourcePath, calendar('', 'DTSTART;TZID=Europe/Paris:20261020T003000'));
    const p = await app.call('imports.preview', { ...params(sourcePath), settings: { mapping } });
    expect(p.columns.flatMap((column) => column.samples)).toEqual(expect.arrayContaining(['2026-10-20', '00:30', 'Europe/Paris']));
  });

  it('secondes et fin horodatée : valeurs importées sans perte, neuf colonnes historiques conservées', async () => {
    const content = readFileSync(join(import.meta.dirname, '../fixtures/connectors/agenda-secondes-fin.ics'), 'utf8');
    const sourcePath = join(env.root, 'horaires.ics'); writeFileSync(sourcePath, content);
    const precise = ['', 'title', '', 'field:debut', 'field:description', '', '', '', '', 'field:echeance', 'field:responsable', ''];
    const p = await app.call('imports.preview', { ...params(sourcePath), settings: { mapping: precise } });
    expect(p.problems).toEqual([]); expect(p.columns).toHaveLength(12);
    expect(p.columns.flatMap((column) => column.samples)).toEqual(expect.arrayContaining(['00:30:25', '01:45:40', '23:59:59', '00:12:15', 'Europe/Paris', 'UTC']));
    const batch = await app.call('imports.execute', { ...params(sourcePath), settings: { mapping: precise }, fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: 2, error: 0 });
    const imported = await app.call('items.list', { projectId });
    expect(imported.find((i) => i.title === 'Séance fictive avec fuseau')!.fields).toMatchObject({ debut: '2026-10-20', description: '00:30:25', echeance: '2026-10-20', responsable: '01:45:40' });
    expect(imported.find((i) => i.title === 'Séance fictive en UTC')!.fields).toMatchObject({ debut: '2026-10-20', description: '23:59:59', echeance: '2026-10-21', responsable: '00:12:15' });
    expect(readFileSync(sourcePath, 'utf8')).toBe(content);
  });

  it.each([
    ['sans repli', 'RRULE', 'RDATE', '\r\n'],
    ['repli CRLF espace', 'RR\r\n ULE', 'RD\r\n ATE', '\r\n'],
    ['repli LF tabulation', 'RR\n\tULE', 'RD\n\tATE', '\n'],
  ])('VTIMEZONE %s : règles du fuseau acceptées, événement unique importé', async (_name, rule, dates, newline) => {
    const timeZone = [
      'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
      'BEGIN:STANDARD', 'DTSTART:19961027T030000', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100',
      `${rule}:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU`, 'END:STANDARD',
      'BEGIN:DAYLIGHT', 'DTSTART:20260329T020000', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200',
      `${dates}:20270328T020000`, 'END:DAYLIGHT', 'END:VTIMEZONE',
    ].join('\r\n');
    const content = calendar('', 'DTSTART;TZID=Europe/Paris:20261020T003000')
      .replace('BEGIN:VEVENT', `${timeZone}\r\nBEGIN:VEVENT`)
      .replace(/\r\n/g, newline);
    const sourcePath = join(env.root, 'regles-fuseau.ics'); writeFileSync(sourcePath, content);
    const p = await app.call('imports.preview', { ...params(sourcePath), settings: { mapping } });
    expect(p.problems).toEqual([]);
    expect(p.source.dataRows).toBe(1);
    expect(p.columns.flatMap((column) => column.samples)).toEqual(expect.arrayContaining(['2026-10-20', '00:30', 'Europe/Paris']));
    const batch = await app.call('imports.execute', { ...params(sourcePath), settings: { mapping }, fingerprint: p.fingerprint });
    expect(batch.counts).toMatchObject({ created: 1, error: 0 });
    expect(await app.call('items.list', { projectId })).toEqual([
      expect.objectContaining({ title: 'Recette fictive', fields: expect.objectContaining({ debut: '2026-10-20' }) }),
    ]);
    expect(readFileSync(sourcePath, 'utf8')).toBe(content);
  });
});
