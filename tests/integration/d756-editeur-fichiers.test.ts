/**
 * D-756 — PowerPoint et Excel composés dans l'éditeur : formes, traits, fonds, tableaux réglés, couleur de case, papier et logo se trouvent
 * dans le vrai fichier, la composition se rouvre telle quelle et LibreOffice ouvre le tout. **Linux seulement** pour LibreOffice ; PowerPoint
 * et Excel ne sont pas essayés.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { invalidPackage, partText, readEntries } from '../../src/backend/modules/documents/package';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { designFile, designOf } from '../../src/backend/modules/documents/template-design-file';
import { xlsxAdapter } from '../../src/backend/modules/documents/xlsx';
import { deckDesignSchema, workbookDesignSchema, type FreeBlock, type TemplateDesign } from '../../src/core/contracts/api/documents-template-editor';
import { freed, newSlide } from '../../src/core/documents/template-compose';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const onLinux = process.platform === 'linux';
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = onLinux ? await converterStatus(true) : null;
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
const available = onLinux && exigerLibreOffice(status?.state === 'available', status?.detail ?? 'LibreOffice non cherché');

const dir = mkdtempSync(join(tmpdir(), 'd756-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const id = createHash('sha256').update(PNG).digest('hex');
const pictures = new Map([[id, new Uint8Array(PNG)]]);
const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

const blocks: FreeBlock[] = [
  { kind: 'text', ...at(100, 200, 400, 200), text: 'Dans une forme', size: 24, italic: true, valign: 'middle', shape: 'round', fill: 'C4620A', color: 'FFFFFF' },
  { kind: 'text', ...at(100, 420, 400, 200), text: 'Flèche', size: 14, shape: 'arrow', fill: 'accent' },
  { kind: 'text', ...at(100, 640, 400, 200), text: '', size: 14, shape: 'ellipse', fill: 'light' },
  { kind: 'line', ...at(560, 200, 400, 40), width: 4, arrow: true, color: 'B3261E' },
  { kind: 'table', ...at(560, 300, 900, 97), columns: ['A', 'B'], rows: [['1', '2']], size: 18, widths: [25, 75] },
];
const deck = deckDesignSchema.parse({
  kind: 'pptx',
  accent: '6B3FA0',
  slides: [{ kind: 'free', title: 'Blanc', blocks }, { kind: 'free', title: 'Couleur', back: 'accent', blocks }, { kind: 'free', title: 'Clair', back: 'light', blocks: Array.from({ length: 40 }, (_, i) => ({ kind: 'text', ...at(60 + (i % 8) * 180, 200 + Math.floor(i / 8) * 120, 160, 100), text: `Bloc ${i + 1}`, size: 10 })) }],
});
const book = workbookDesignSchema.parse({
  kind: 'xlsx',
  accent: '2B5797',
  sheets: [
    { name: 'Suivi', widths: [30, 20], portrait: true, logo: { id, alt: 'Logo', at: 'D1', height: 60 }, rows: [[{ text: 'Suivi', look: 'title' }], [{ text: 'Vu', fill: 'FFF3CD' }, { text: '12', look: 'cell', align: 'center', fill: '6B3FA0', format: 'euro' }]] },
    { name: 'Autre', widths: [30], rows: [[{ text: 'Rien' }]] },
  ],
});

const entriesOf = (file: string) => readEntries(file, invalidPackage('un fichier'), ['[Content_Types].xml']);
function written(name: string, design: TemplateDesign) {
  const file = join(dir, name);
  writeFileSync(file, designFile(design, pictures));
  const entries = entriesOf(file);
  const part = (n: string) => { const e = entries.find((x) => x.name === n); return e ? partText(e)! : ''; };
  return { file, entries, part };
}

describe('PowerPoint', () => {
  it('formes, traits, fonds et tableau réglé sont dans le fichier, et la composition se rouvre telle quelle', () => {
    const { file, entries, part } = written('deck.pptx', deck);
    expect(designOf(entries)).toEqual(deck);
    const one = part('ppt/slides/slide1.xml');
    for (const wanted of ['prst="roundRect"', 'prst="ellipse"', 'prst="rightArrow"', 'prst="line"', 'type="triangle"', 'val="C4620A"', 'val="B3261E"', 'i="1"', 'anchor="ctr"', 'sz="1800"']) expect(one, wanted).toContain(wanted);
    const [first, second] = [...one.matchAll(/<a:gridCol w="(\d+)"/g)].map((m) => Number(m[1]));
    expect(second! / first!).toBeCloseTo(3, 1);
    expect(one).not.toContain('<p:bg>');
    expect([part('ppt/slides/slide2.xml'), part('ppt/slides/slide3.xml')].every((x) => x.includes('<p:bg>'))).toBe(true);
    const seen = pptxAdapter.inspect(file);
    expect([seen.problems, seen.activeContent, seen.unreadable]).toEqual([[], [], []]);
  });

  it('un bloc de trop, une couleur ou une largeur impossibles sont refusés', () => {
    const slide = (more: object[]) => deckDesignSchema.safeParse({ kind: 'pptx', accent: '6B3FA0', slides: [{ kind: 'free', title: '', blocks: more }] }).success;
    expect(slide(Array.from({ length: 41 }, () => blocks[0]!))).toBe(false);
    expect(slide([{ ...blocks[0], fill: 'red"/><x' }])).toBe(false);
    expect(slide([{ ...blocks[3], color: 'url(x)' }])).toBe(false);
    expect(slide([{ ...blocks[4], widths: [0, 100] }])).toBe(false);
  });

  it('une diapositive toute prête devient des blocs sans rien perdre', () => {
    for (const kind of ['title', 'bullets', 'table', 'figure', 'image'] as const) {
      const slide = { ...newSlide(kind), notes: 'À dire' };
      const free = freed(slide as never);
      expect(deckDesignSchema.safeParse({ kind: 'pptx', accent: '6B3FA0', slides: [free] }).success, kind).toBe(true);
      expect(free.notes).toBe('À dire');
      const words = (x: unknown) => [...JSON.stringify(x).matchAll(/"(?:title|subtitle|text|value|detail|caption)":"([^"]+)"/g)].map((m) => m[1]!).sort();
      if (kind !== 'bullets') expect(words(free), kind).toEqual(words(slide));
      expect(freed(free)).toBe(free);
    }
  });
});

describe('Excel', () => {
  it('fond, écriture, papier et logo sont dans le fichier ; chaque feuille garde les siens', () => {
    const { file, entries, part } = written('book.xlsx', book);
    expect(designOf(entries)).toEqual(book);
    expect(part('xl/styles.xml')).toMatch(/FFFFF3CD/i);
    expect(part('xl/styles.xml')).toMatch(/FF6B3FA0/i);
    expect(part('xl/worksheets/sheet1.xml')).toContain('orientation="portrait"');
    expect(part('xl/worksheets/sheet2.xml')).toContain('orientation="landscape"');
    const media = entries.filter((e) => e.name.startsWith('xl/media/'));
    expect(media.map((e) => createHash('sha256').update(e.data).digest('hex'))).toEqual([id]);
    expect(part('xl/drawings/drawing1.xml')).toContain('descr="Logo"');
    expect(part('xl/worksheets/sheet2.xml')).not.toContain('<drawing');
    const seen = xlsxAdapter.inspect(file);
    expect([seen.problems, seen.activeContent, seen.unreadable]).toEqual([[], [], []]);
  });
});

it.runIf(available)('LibreOffice ouvre les deux fichiers et en fait un PDF', () => {
  const files = [written('presentation.pptx', deck).file, written('classeur.xlsx', book).file];
  const run = spawnSync(status!.path!, [`-env:UserInstallation=${pathToFileURL(join(dir, 'profil')).href}`, '--headless', '--convert-to', 'pdf', '--outdir', dir, ...files], { timeout: 100_000 });
  expect(run.status).toBe(0);
  expect(['presentation.pdf', 'classeur.pdf'].map((f) => existsSync(join(dir, f)))).toEqual([true, true]);
}, 110_000);
