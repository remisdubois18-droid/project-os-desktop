/**
 * D-711 à D-713 (UC-23, UC-24) — un modèle de classeur composé ici, rempli par une liste : calculs par ligne et par colonne, couleurs et
 * graphiques dans le vrai fichier. Les résultats écrits par Project OS sont comparés à ceux que LibreOffice Calc recalcule lui-même,
 * une fois ces résultats retirés du fichier. **Linux seulement** pour cette comparaison (LibreOffice lancé en ligne de commande) ; le reste
 * tourne partout. Excel n'est pas essayé.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { packageBytes, partText, readEntries, type Entry } from '../../src/backend/modules/documents/package';
import { invalidPackage } from '../../src/backend/modules/documents/package';
import { designFile, designOf } from '../../src/backend/modules/documents/template-design-file';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { workbookDesignSchema, type SheetCellDesign, type WorkbookDesign } from '../../src/core/contracts/api/documents-template-editor';
import { calcIssues, chartIssues, ruleIssues } from '../../src/core/documents/template-compose';
import type { RenderModel } from '../../src/core/documents/wordml';
import { parseXml, rootElement } from '../../src/core/documents/xml';
import { sharedStrings } from '../../src/core/imports/xlsx';
import { sheetCells } from '../../src/core/spreadsheets/calc-results';
import { typedData } from '../../src/core/spreadsheets/typed-cells';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const onLinux = process.platform === 'linux';
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = onLinux ? await converterStatus(true) : null;
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
const available = onLinux && exigerLibreOffice(status?.state === 'available', status?.detail ?? 'LibreOffice non cherché');

const dir = mkdtempSync(join(tmpdir(), 'd711-lo-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const h = (text: string): SheetCellDesign => ({ text, look: 'header' });
const c = (text: string, more: Partial<SheetCellDesign> = {}): SheetCellDesign => ({ text, look: 'cell', ...more });
const t = (text: string, more: Partial<SheetCellDesign> = {}): SheetCellDesign => ({ text, ...more });
/** Un nom de feuille à apostrophe, des calculs de chaque forme, une liste en ligne 11. */
const design: WorkbookDesign = workbookDesignSchema.parse({
  kind: 'xlsx',
  accent: '2B5797',
  sheets: [
    {
      name: 'Suivi d’été',
      widths: [28, 16, 16, 16, 14, 16, 16],
      rows: [
        [t('Budget', { look: 'title' })],
        [t('Total'), t('=SOMME(B11:B11)'), t('Moyenne'), t('=MOYENNE(C11)'), t('Mini'), t('=MIN(B11:C11)'), t('=MAX(B11:C11)')],
        [t('Faits'), t('=NB.SI(F11:F11;"Fait")'), t('Pas faits'), t('=NB.SI(F11:F11;"<>Fait")'), t('Gros'), t('=NB.SI(B11:B11;">=8000,5")'), t('=NB.SI(F11:F11;"*fai*")')],
        [t('Prévu des faits'), t('=SOMME.SI(F11:F11;"Fait";B11:B11)'), t('Lignes'), t('=NBVAL(A11:A11)'), t('Chiffrés'), t('=NB(C11:C11)'), t('=MOYENNE.SI(F11;"<>Fait";B11)')],
        [t('Consommé'), t('=SOMME(C11:C11)/B2', { format: 'percent' }), t('Avis'), t('=SI(B5>90%;"Attention";"Tout va bien")'), t('Des deux'), t('=SI(ET(B2>0;OU(B3=1;B3=2));"oui";"non")'), t('=ABS(-3)-2*2')],
        [t('Arrondi'), t('=ARRONDI((B2-SOMME(C11))*1,1;-2)'), t('Impossible'), t('=A1+1'), t('Zéro'), t('=1/(B3-B3)'), t('=B8')],
        [t('Fin'), t('=MAX(G11:G11)'), t('Durée'), t('=MAX(G11)-MIN(G11)', { format: 'integer' })],
        [],
        [],
        [h('Poste'), h('Prévu'), h('Réel'), h('Écart'), h('Part'), h('État'), h('Échéance')],
        [c('{{l.nom}}'), c('{{l.prevu}}'), c('{{l.reel}}'), c('=B11-C11'), c('=B11/SOMME(B11:B11)', { format: 'percent' }), c('{{l.etat}}'), c('{{l.fin}}')],
      ],
      rules: [
        { on: 'C11:C11', when: 'above', value: '=B11', tone: 'red', row: true },
        { on: 'F11:F11', when: 'equal', value: 'Fait', tone: 'green' },
        { on: 'E11:E11', when: 'bars' },
      ],
      charts: [
        { form: 'column', title: 'Prévu et réel', names: 'A11:A11', values: 'B11:C11', at: 'I2', size: 'medium' },
        { form: 'pie', title: '', names: 'A11', values: 'B11', at: 'I20', size: 'small' },
        { form: 'line', title: 'Dans le temps', names: 'G11', values: 'B11', at: 'I34', size: 'small' },
      ],
    },
  ],
});

type Line = [nom: string, prevu: number, reel: number | null, etat: string, fin: string];
const LINES: Line[] = [['Licences', 30000, 32000, 'Fait', '2026-12-07'], ['=1+1', 12000, 8000, 'En cours', '2027-03-01'], ['Formation', 5000, null, 'À faire', '2027-04-01'], ['Études', 8000.5, 7900, 'fait', '2026-11-01']];
const euros = (v: number | null) => (v === null ? { text: null, label: 'Budget — Réel' } : { text: `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`, label: 'Montant', typed: typedData(v, `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`)! });
const model = (lines: Line[]): RenderModel => ({
  scalars: {},
  lists: { l: { label: 'Budget', rows: lines.map(([nom, prevu, reel, etat, fin], i) => ({ key: `B-${i}`, cells: { nom: { text: nom, label: 'Nom' }, prevu: euros(prevu), reel: euros(reel), etat: { text: etat, label: 'État' }, fin: { text: fin.split('-').reverse().join('/'), label: 'Fin', typed: typedData(fin, fin.split('-').reverse().join('/'))! } } })) } },
});
const entriesOf = (file: string) => readEntries(file, invalidPackage('un classeur'), ['[Content_Types].xml']);
const part = (entries: Entry[], name: string) => partText(entries.find((e) => e.name === name)!)!;
const cellsOf = (entries: Entry[]) => {
  const strings = entries.find((e) => e.name === 'xl/sharedStrings.xml');
  return new Map(sheetCells(rootElement(parseXml(part(entries, 'xl/worksheets/sheet1.xml'))), strings ? sharedStrings(partText(strings)!) : []).map((x) => [`${x.line}:${x.col}`, x]));
};
function produced(name: string, lines: Line[]): string {
  const template = join(dir, 'modele.xlsx');
  writeFileSync(template, designFile(design));
  const out = join(dir, `${name}.xlsx`);
  xlsxAdapter.render(template, model(lines), out);
  return out;
}

describe('classeur composé et rempli', () => {
  it('le modèle est sain : rien à signaler, composition relue telle quelle', () => {
    expect([calcIssues(design.sheets[0]!), ruleIssues(design.sheets[0]!).filter(Boolean), chartIssues(design.sheets[0]!).filter(Boolean)]).toEqual([[], [], []]);
    produced('sain', LINES);
    const template = join(dir, 'modele.xlsx');
    expect(designOf(entriesOf(template))).toEqual(design);
    const seen = xlsxAdapter.inspect(template);
    expect([seen.problems, seen.activeContent, seen.unreadable]).toEqual([[], [], []]);
  });

  it('chaque ligne a son calcul, une valeur absente ne donne pas de faux résultat, une donnée « =1+1 » reste un texte', () => {
    const cells = cellsOf(entriesOf(produced('plein', LINES)));
    expect([11, 12, 13, 14].map((l) => cells.get(`${l}:3`)?.value)).toEqual([-2000, 4000, '', 100.5]);
    expect(cells.get('14:3')?.formula).toBe('IFERROR(B14-C14,"")');
    expect(cells.get('12:0')).toMatchObject({ value: '=1+1', formula: null });
    expect(cells.get('2:1')?.value).toBe(55000.5);
  });

  it('les graphiques couvrent toutes les lignes ajoutées, avec leurs valeurs', () => {
    const entries = entriesOf(produced('graphiques', LINES));
    const chart = part(entries, 'xl/charts/chart1.xml');
    expect(chart).toContain("<c:f>'Suivi d''été'!$C$11:$C$14</c:f>");
    expect(chart).toContain('<c:v>Formation</c:v>');
    // Des dates gardent leur format au bas d'une courbe.
    expect(part(entries, 'xl/charts/chart3.xml')).toMatch(/<c:cat><c:numRef><c:f>[^<]*\$G\$14<\/c:f><c:numCache><c:formatCode>dd\/mm\/yyyy/);
    expect(part(entries, 'xl/charts/chart3.xml')).toMatch(/<c:catAx>.*<c:numFmt formatCode="dd\/mm\/yyyy".*<\/c:catAx>/s);
    expect(part(entries, 'xl/worksheets/sheet1.xml')).toContain('sqref="A11:G1048576"');
  });

  it('liste vide : aucun calcul sur la ligne « Aucun élément », des totaux à zéro', () => {
    const cells = cellsOf(entriesOf(produced('vide', [])));
    expect(cells.get('11:0')?.value).toBe('Aucun élément');
    expect([cells.get('11:3')?.formula ?? null, cells.get('11:4')?.formula ?? null]).toEqual([null, null]);
    expect(['2:1', '2:3', '3:3', '4:3'].map((at) => cells.get(at)?.value)).toEqual([0, '', 0, 0]);
  });

  it.runIf(available)('LibreOffice trouve les mêmes résultats, case par case', () => {
    for (const [name, lines] of [['lo-plein', LINES], ['lo-vide', []]] as [string, Line[]][]) {
      const entries = entriesOf(produced(name, lines));
      const ours = cellsOf(entries);
      // Sans nos résultats, LibreOffice doit tout calculer.
      const bare = entries.map((e) => (e.name === 'xl/worksheets/sheet1.xml' ? { name: e.name, data: Buffer.from(partText(e)!.replace(/(<\/f>)<v>[^<]*<\/v>/g, '$1'), 'utf8') } : e));
      const file = join(dir, `${name}-nu.xlsx`);
      writeFileSync(file, packageBytes(bare, ['[Content_Types].xml']));
      const out = join(dir, `${name}-lo`);
      const r = spawnSync(status!.path!, [`-env:UserInstallation=file://${join(dir, 'profil')}`, '--headless', '--convert-to', 'xlsx', '--outdir', out, file], { encoding: 'utf8', timeout: 120_000 });
      expect(r.status, r.stderr).toBe(0);
      const theirs = cellsOf(readEntries(join(out, `${name}-nu.xlsx`), invalidPackage('un classeur'), []));
      let compared = 0;
      for (const [at, cell] of ours) {
        if (cell.formula === null) continue;
        compared++;
        const [a, b] = [cell.value, theirs.get(at)?.value ?? ''];
        if (typeof a === 'number') expect(b, `${name} ${at} ${cell.formula}`).toBeCloseTo(a, 8);
        else expect(b, `${name} ${at} ${cell.formula}`).toBe(a);
      }
      expect(compared).toBeGreaterThan(20);
    }
  }, 240_000);
});

describe('modèle importé', () => {
  it('son graphique et son calcul simple suivent la liste ; une formule inconnue sur la ligne est refusée', () => {
    const plain = readFileSync(produced('x', LINES).replace('x.xlsx', 'modele.xlsx'));
    expect(plain.length).toBeGreaterThan(0);
    const entries = entriesOf(join(dir, 'modele.xlsx')).filter((e) => !e.name.startsWith('customXml/'));
    const file = join(dir, 'importe.xlsx');
    const write = (from: string, to: string) => writeFileSync(file, packageBytes(entries.map((e) => (e.name === 'xl/worksheets/sheet1.xml' ? { name: e.name, data: Buffer.from(partText(e)!.replace(from, to), 'utf8') } : e)), ['[Content_Types].xml']));
    write('<f>IFERROR(B11-C11,&quot;&quot;)</f>', '<f>B11*2</f><v>0</v>');
    expect(xlsxAdapter.inspect(file).problems).toEqual([]);
    xlsxAdapter.render(file, model(LINES), join(dir, 'importe-out.xlsx'));
    const cells = cellsOf(entriesOf(join(dir, 'importe-out.xlsx')));
    expect([cells.get('12:3')?.formula, cells.get('12:3')?.value]).toEqual(['B12*2', 24000]);
    write('<f>IFERROR(B11-C11,&quot;&quot;)</f>', '<f>VLOOKUP(B11,A1:B9,2)</f>');
    expect(xlsxAdapter.inspect(file).problems.join()).toContain('ne sait pas répéter');
  });
});
