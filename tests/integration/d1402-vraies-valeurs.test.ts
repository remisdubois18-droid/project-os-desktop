/** D-1402 : dans un classeur, un nombre et une date d'une liste ou d'un registre sont de vraies valeurs ; un texte qui leur ressemble reste un texte. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let id: string;
let n = 0;
const part = (path: string, name: string) => zipEntries(path).find((e) => e.name === name)!.data.toString('utf8');
const target = (format: string) => join(env.root, `v-${++n}.${format}`);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ printer: fakePrinter() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Valeurs' });
  projectId = (await app.call('projects.create', { name: 'Chantier', code: 'CH', methodKey: 'builtin.phases' })).id;
  id = (await app.call('items.create', { projectId, typeKey: 'marche', title: '01/02/2026', fields: { montant_initial: 1234.5, date_fin: '2026-12-31', numero: '12' } })).id;
  await app.call('items.create', { projectId, typeKey: 'marche', title: '=1+1', fields: { montant_initial: 2000, date_fin: '1850-01-01' } });
});
afterEach(() => env.cleanup());

const COLUMNS = ['ref', 'title', 'montant_initial', 'date_fin', 'numero'];
const colors = () => ({ colors: { legend: [{ color: 'rouge' as const, words: 'Urgent' }], ids: [{ color: 'rouge' as const, ids: [id] }] } });
const exported = (format: 'xlsx' | 'ods' | 'csv', more: object = {}) =>
  app.call('documents.exportView', { projectId, viewKey: 'registre_marches', format, targetPath: target(format), options: { query: '', hideClosed: false, sort: { key: 'ref', dir: 1 }, columns: COLUMNS }, ...more });

/** Cellules d'une ligne : référence, style, type et contenu. */
const cells = (sheet: string, row: number) =>
  Object.fromEntries([...new RegExp(`<row r="${row}"[^>]*>(.*?)</row>`, 's').exec(sheet)![1]!.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].map((m) => [m[1]!, { style: / s="(\d+)"/.exec(m[2]!)?.[1], text: m[2]!.includes('inlineStr'), value: (m[3] ?? '').split(/<[^>]*>/).join('') }]));

it('Excel : nombre et date sont des valeurs, le reste est du texte, avec ou sans couleur et charte', async () => {
  for (const more of [{}, colors()]) {
    const { path } = await exported('xlsx', more);
    const sheet = part(path, 'xl/worksheets/sheet1.xml');
    const first = cells(sheet, 2);
    expect(first['C']).toMatchObject({ text: false, value: '1234.5' });
    // 31/12/2026, compté depuis le 30/12/1899.
    expect(first['D']).toMatchObject({ text: false, value: '46387' });
    expect(first['B']).toMatchObject({ text: true, value: '01/02/2026' });
    expect(first['E']).toMatchObject({ text: true, value: '12' });
    const styles = part(path, 'xl/styles.xml');
    const list = /<cellXfs count="(\d+)">(.*?)<\/cellXfs>/s.exec(styles)!;
    const xfs = list[2]!.match(/<xf /g)!;
    expect(xfs).toHaveLength(Number(list[1]));
    expect(list[2]!.split('<xf ')[Number(first['D']!.style) + 1]).toContain('numFmtId="165"');
    expect(styles).toContain('<numFmt numFmtId="165" formatCode="dd/mm/yyyy"/>');
    // Une date qu'un tableur ne connaît pas, et une formule : du texte.
    const second = cells(sheet, 3);
    expect(second['B']).toMatchObject({ text: true, value: '=1+1' });
    expect(second['C']).toMatchObject({ text: false, value: '2000' });
    expect(second['D']).toMatchObject({ text: true, value: '01/01/1850' });
    expect(sheet).not.toContain('<f>');
    // Une date tient dans sa colonne.
    expect(sheet.indexOf('<cols>')).toBeLessThan(sheet.indexOf('<sheetData>'));
    expect(sheet).toMatch(/<cols>.*width="1[2-9]"/);
  }
});

it('OpenDocument : mêmes valeurs ; .csv : les mêmes textes qu’avant', async () => {
  const { path } = await exported('ods', colors());
  const content = part(path, 'content.xml');
  expect(content).toMatch(/office:value-type="float" office:value="1234.5" table:style-name="pos-teinte-rouge"/);
  expect(content).toMatch(/office:value-type="date" office:date-value="2026-12-31" table:style-name="pos-teinte-rougepos-date"/);
  expect(content).toMatch(/office:value-type="date" office:date-value="1850-01-01" table:style-name="pos-date"/);
  expect(content).toMatch(/office:value-type="string"[^>]*><text:p>01\/02\/2026/);
  const csv = readFileSync((await exported('csv')).path, 'utf8');
  expect(csv).toContain('1234,5;31/12/2026');
});

it('un tableur les additionne et les trie', async () => {
  // LibreOffice du poste d'essai : absent, rien à relire ici.
  if (!existsSync('/usr/bin/soffice')) return;
  for (const format of ['xlsx', 'ods'] as const) {
    const { path } = await exported(format);
    execFileSync('/usr/bin/soffice', ['--headless', `-env:UserInstallation=file://${env.root}/lo`, '--convert-to', 'fods', '--outdir', env.root, path], { stdio: 'ignore', timeout: 90_000 });
    const read = readFileSync(path.replace(/\.\w+$/, '.fods'), 'utf8');
    expect(read).toMatch(/office:value-type="float" office:value="1234.5"/);
    expect(read).toMatch(/office:value-type="date" office:date-value="2026-12-31"[^>]*>\s*<text:p>31\/12\/2026/);
  }
}, 200_000);

it('registres : montants, délais et dates en valeurs, le retard dans sa colonne', async () => {
  await app.call('items.create', { projectId, typeKey: 'changement', title: 'Paiement en ligne', fields: { justification: 'Demande', impact_cout: 2500, impact_delai: 14, reponse_avant: '2031-01-29' } });
  await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Maquette', fields: { echeance: '2031-01-29' } });
  await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard', fields: { probabilite: 'probable', impact: 'fort', cout_si_arrive: 5000 } });
  await app.call('items.create', { projectId, typeKey: 'decision', title: 'Hébergeur', fields: { motif: 'Prix', date_decision: '2031-01-10' } });
  const sheetOf = async (register: 'risks' | 'decisions' | 'changes' | 'deliverables') => part((await app.call('documents.exportRegister', { projectId, register, today: '2031-02-01', format: 'xlsx', targetPath: target('xlsx') })).path, 'xl/worksheets/sheet1.xml');
  const day = (iso: string) => `<v>${(Date.parse(iso) - Date.parse('1899-12-30')) / 86_400_000}</v>`;
  const changes = await sheetOf('changes');
  for (const value of ['<v>2500</v>', '<v>14</v>', day('2031-01-29'), '>Retard<', '>En retard de 2 jours de travail<', '>Délai (jours)<']) expect(changes).toContain(value);
  const deliverables = await sheetOf('deliverables');
  for (const value of [day('2031-01-29'), '>Retard<', '>En retard de 2 jours de travail<']) expect(deliverables).toContain(value);
  expect(await sheetOf('risks')).toContain('<v>5000</v>');
  expect(await sheetOf('decisions')).toContain(day('2031-01-10'));
});
