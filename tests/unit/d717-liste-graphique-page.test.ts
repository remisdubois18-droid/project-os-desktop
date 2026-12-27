/** D-717, D-718 — liste et graphique du projet dans le fichier Word : ce qui s'écrit se relit, ce qui ne se relit pas reste gardé tel quel. */
import { describe, expect, it } from 'vitest';
import type { LiveChart, LiveData, LiveResult, LiveSource, NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { LIVE_LIMITS } from '../../src/core/contracts/api/documents-live';
import { liveChartXml, readLiveChart } from '../../src/core/documents/live-chart';
import { livePrintChart } from '../../src/core/documents/live-flat';
import { differs, draftEdit } from '../../src/core/documents/native-draft';
import { compareNativeVersions, mergeNativeVersions } from '../../src/core/documents/native-merge';
import { openFormatLosses, pageMarkdown, pageOdtParts } from '../../src/core/documents/open-formats';
import { nativePrintDocument, printHtml } from '../../src/core/documents/print-html';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody } from '../../src/core/documents/wordml';
import { W_NS } from '../../src/core/documents/wordml-build';
import { cleanLive, liveStamp, sameLive } from '../../src/core/documents/wordml-live';
import { parseXml } from '../../src/core/documents/xml';

type Files = Record<string, string>;
type Live = Extract<NativeBlock, { kind: 'live' }>;
const HERE = 'projet-1';
const EMPTY: Files = {
  '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
  'word/document.xml': `<w:document xmlns:w="${W_NS}"><w:body><w:p><w:r><w:t>Bonjour</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`,
};
const list = (title = 'Risques'): LiveSource => ({ kind: 'list', view: 'risques', title, open: true, query: '', sort: { key: 'ref', dir: 1 }, lines: 50 });
const chart: LiveSource = { kind: 'chart', chart: { id: 'page', title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'state', split: null, filters: [] } as never };
const rows = (...titles: string[]): LiveData => ({ title: 'Risques', body: { kind: 'table', columns: ['Réf.', 'Titre'], rows: titles.map((t, i) => [`R-${i + 1}`, t]) }, notes: ['Sans les éléments terminés ou annulés.'], asOf: '2027-01-05T09:30' });
const BARS: LiveChart = { form: 'bar', across: true, stacked: false, header: 'Statut', names: ['À faire', 'Fait & « clos »'], series: [{ label: 'Nombre', tone: 'progress', values: [3, null] }], unit: 'count', currency: '' };
const drawn = (c: LiveChart = BARS): LiveData => ({ title: 'Où en est-on', body: { kind: 'chart', chart: c }, notes: [], asOf: '2027-01-05T09:30' });

const open = (files: Files) => {
  const doc = parseXml(files['word/document.xml']!);
  const parts = new NativeParts((n) => files[n] ?? null, () => null);
  return { doc, parts, body: readNativeBody(doc, parts) };
};
const read = (files: Files, project: string | null = HERE) => nativeApiBlocks(open(files).body, project);
const lives = (files: Files, project?: string | null) => read(files, project).filter((b): b is Live => b.kind === 'live');
let ids = 0;
function save(files: Files, edits: NativeEditBlock[], data: (s: LiveSource) => LiveResult, projectId = HERE): Files {
  const { doc, body, parts } = open(files);
  const nodes = applyNativeEdits(body, edits, { projectId, newId: () => `b${++ids}`, data });
  const out: Files = { ...files, 'word/document.xml': nativeDocumentXml(doc, body, nodes) };
  const written = out['word/document.xml']!;
  const gone = parts.dropPictures(written);
  for (const { name, text } of parts.changes()) out[name] = text;
  for (const name of gone) Reflect.deleteProperty(out, name);
  return out;
}
/** Ce que rend LibreOffice : le contrôle n'entoure plus que le texte du titre. */
const asLibreOffice = (xml: string) =>
  xml.replace(/<w:sdt>(<w:sdtPr>.*?<\/w:sdtPr>)<w:sdtContent>(<w:p>(?:<w:pPr>.*?<\/w:pPr>)?)(.*?)<\/w:p>(.*?)<\/w:sdtContent><\/w:sdt>/gs, (_, pr: string, start: string, runs: string, rest: string) => `${start}<w:sdt>${pr.replace('</w:sdtPr>', '<w:text/></w:sdtPr>')}<w:sdtContent>${runs}</w:sdtContent></w:sdt></w:p>${rest}`);
const keep = (n: number): NativeEditBlock[] => Array.from({ length: n }, (_, from) => ({ kind: 'keep', from }));

describe('graphique', () => {
  const chartOf = (c: LiveChart) => readLiveChart(parseXml(liveChartXml(c)), c.header);
  it.each<[string, Partial<LiveChart>]>([
    ['une valeur absente reste absente', {}],
    ['debout, bout à bout', { across: false, stacked: true, series: [{ label: 'Action', tone: 'planned', values: [1, 2] }, { label: 'Risque', tone: 'actual', values: [0, 4] }] }],
    ['courbe', { form: 'line', across: false }],
    ['une couleur par barre', { tones: ['blocked', 'late'] }],
    ['montants', { unit: 'amount', currency: '€', series: [{ label: 'Prévu', tone: 'planned', values: [12.5, -3] }] }],
    ['pourcentages', { unit: 'percent' }],
    ['jours', { unit: 'days' }],
  ] as never)('%s', (_, more) => {
    const c = { ...BARS, ...more };
    expect(chartOf(c)).toEqual(c);
  });
  it('un graphique refait par Word d’une autre manière n’est pas deviné', () => {
    expect(readLiveChart(parseXml(liveChartXml(BARS).replaceAll('barChart', 'pieChart')), 'Statut')).toBeNull();
  });
  it('trop de barres pour se lire : l’impression garde le tableau seul', () => {
    expect(livePrintChart('x', { ...BARS, names: Array.from({ length: 13 }, String), series: [{ label: 'n', tone: 'planned', values: Array(13).fill(1) }] })).toBeNull();
  });
});

describe('fichier', () => {
  const placed = () => save(EMPTY, [{ kind: 'keep', from: 0 }, { kind: 'live', source: list() }, { kind: 'live', source: chart }], (s) => ({ data: s.kind === 'list' ? rows('Retard', 'Un <b> & l’autre') : drawn() }));
  it('se relit tel quel, avec ses réglages', () => {
    expect(lives(placed())).toEqual([
      { kind: 'live', source: list(), data: rows('Retard', 'Un <b> & l’autre') },
      { kind: 'live', source: chart, data: drawn() },
    ]);
  });
  it('enregistrer met à jour ce qui est gardé ; un motif laisse les anciennes données', () => {
    const files = placed();
    const n = read(files).length;
    expect(lives(save(files, keep(n), (s) => ({ data: s.kind === 'list' ? rows('Nouveau') : drawn() })))[0]!.data).toEqual(rows('Nouveau'));
    expect(lives(save(files, keep(n), () => ({ problem: 'Vue absente.' })))[0]!.data).toEqual(rows('Retard', 'Un <b> & l’autre'));
  });
  it('retirés de la page, le graphique et les réglages quittent le fichier', () => {
    const files = save(placed(), [{ kind: 'keep', from: 0 }], () => ({ problem: 'Rien à lire.' }));
    expect(Object.keys(files).sort()).toEqual(Object.keys(EMPTY).sort());
    expect(JSON.stringify(files)).not.toMatch(/chart|projectos-live|Retard/);
  });
  it('dans un autre projet ou un modèle, les données restent celles du fichier', () => {
    const files = placed();
    expect(lives(files, 'projet-2').every((b) => b.elsewhere)).toBe(true);
    expect(lives(files, null).every((b) => b.elsewhere)).toBe(true);
    const after = save(files, keep(read(files).length), () => ({ data: rows('Données de l’autre projet') }), 'projet-2');
    expect(lives(after)[0]!.data).toEqual(rows('Retard', 'Un <b> & l’autre'));
  });
  it('réglages perdus : les données se lisent encore, sans suivre personne', () => {
    const { ['customXml/projectos-live.xml']: _, ...files } = placed();
    expect(lives(files as Files)[0]).toMatchObject({ source: null, data: rows('Retard', 'Un <b> & l’autre') });
  });
  it('un contenu retouché au point de ne plus se lire devient un passage gardé', () => {
    const files = placed();
    files['word/document.xml'] = files['word/document.xml']!.replace('<w:tcPr>', '<w:tcPr><w:gridSpan w:val="2"/>');
    expect(read(files)[1]!.kind).toBe('locked');
  });
  it('une copie faite dans Word porte le même repère : chacune garde ensuite ses propres réglages', () => {
    const files = save(EMPTY, [{ kind: 'live', source: list() }], () => ({ data: rows('Retard') }));
    files['word/document.xml'] = files['word/document.xml']!.replace(/<w:sdt>.*<\/w:sdt>/s, (x) => x + x);
    expect(lives(files)).toHaveLength(2);
    const at = read(files).findIndex((b) => b.kind === 'live');
    const set = save(files, [{ kind: 'live', from: at, source: list('Mien') }, { kind: 'keep', from: at + 1 }], () => ({ problem: 'Rien à lire.' }));
    expect(lives(set).map((b) => (b.source as { title: string }).title)).toEqual(['Mien', 'Risques']);
    expect(lives(save(files, keep(read(files).length), () => ({ data: rows('Neuf') }))).map((b) => b.source)).toEqual([list(), list()]);
  });
  it('récrit avec les mêmes réglages, un bloc qui ne se lit plus garde ses données', () => {
    const files = placed();
    expect(lives(save(files, [{ kind: 'live', from: 1, source: list() }], () => ({ problem: 'Vue absente.' })))[0]!.data).toEqual(rows('Retard', 'Un <b> & l’autre'));
  });
  it('commenté dans Word, il reste verrouillé : le commentaire ne disparaît pas', () => {
    const files = placed();
    files['word/document.xml'] = files['word/document.xml']!.replace('</w:sdtContent>', '<w:p><w:r><w:commentReference w:id="1"/></w:r></w:p></w:sdtContent>');
    expect(read(files)[1]!.kind).toBe('locked');
  });
  it('réduit à son titre par LibreOffice, il se retrouve entier ; le texte voisin reste à sa place', () => {
    const files = save(EMPTY, [{ kind: 'keep', from: 0 }, { kind: 'live', source: list() }, { kind: 'live', source: chart }, { kind: 'text', text: 'Suite' }], (s) => ({ data: s.kind === 'list' ? rows('Retard') : drawn() }));
    files['word/document.xml'] = asLibreOffice(files['word/document.xml']!);
    const blocks = read(files);
    expect(blocks.map((b) => b.kind)).toEqual(['text', 'live', 'live', 'text']);
    expect(blocks[1]).toEqual({ kind: 'live', source: list(), data: rows('Retard') });
    expect(blocks[2]).toMatchObject({ data: drawn() });
  });
  it('sans date, le bloc réduit par LibreOffice s’arrête à son tableau', () => {
    const files = save(EMPTY, [{ kind: 'live', source: list() }, { kind: 'text', text: 'Suite' }], () => ({ data: { ...rows('Retard'), notes: [], asOf: null } }));
    files['word/document.xml'] = asLibreOffice(files['word/document.xml']!).replace('<w:p><w:pPr><w:spacing w:before="60"/></w:pPr></w:p>', '');
    expect(read(files).map((b) => b.kind)).toEqual(['live', 'text']);
  });
  it('un modèle ne reçoit pas de liste du projet', () => {
    const { body } = open(EMPTY);
    expect(() => applyNativeEdits(body, [{ kind: 'live', source: list() }])).toThrow(/pas dans un modèle/);
  });
  it('un texte trop long ou sur plusieurs lignes est ramené à une ligne lisible', () => {
    const d = cleanLive(rows(`a\nb ${'x'.repeat(600)}`));
    const cell = d.body.kind === 'table' ? d.body.rows[0]![1]! : '';
    expect(cell.startsWith('a b x')).toBe(true);
    expect(cell).toHaveLength(LIVE_LIMITS.cell);
  });
});

describe('brouillon, comparaison, exports', () => {
  const block = (data = rows('Retard'), source: LiveSource | null = list()): Live => ({ kind: 'live', source, data });
  it('des données différentes ne sont pas une modification de la personne', () => {
    const mine = { key: 'b0', from: 0, block: block(rows('Retard'), list('Autre titre')), dirty: true };
    expect(differs({ block: block() }, block(rows('Autre')))).toBe(false);
    expect(differs(mine, block())).toBe(true);
    expect(draftEdit(mine)).toEqual({ kind: 'live', source: list('Autre titre'), from: 0 });
  });
  it('fusionner garde les réglages de celui qui les a changés ; comparer montre les données', () => {
    const base = [block()];
    const m = mergeNativeVersions(base, [{ from: 0, block: block(rows('Retard'), list('Mien')) }], [block(rows('Autre'))]);
    expect(m.conflicts).toEqual([]);
    expect(m.pieces.map((p) => p.kind)).toEqual(['mine']);
    const pieces = compareNativeVersions([block()], [block(rows('Autre'))]);
    expect(JSON.stringify(pieces)).not.toContain('"identical":true');
    expect(sameLive(rows('a'), { ...rows('a'), asOf: null })).toBe(true);
  });
  it('les autres formats donnent les valeurs en tableau, avec leur date', () => {
    const blocks = [block(drawn(), chart)];
    const md = pageMarkdown('Point', blocks);
    expect(md).toContain('| À faire | 3 |');
    expect(md).toContain(liveStamp('2027-01-05T09:30'));
    expect(JSON.stringify(pageOdtParts('Point', blocks))).toContain('Où en est-on');
    expect(openFormatLosses({ blocks, comments: [], revisions: 0, header: null, footer: null } as never, 'html').join()).toContain('graphiques du projet');
    expect(printHtml(nativePrintDocument('Point', blocks, 'pied'))).toContain('<svg');
  });
});
