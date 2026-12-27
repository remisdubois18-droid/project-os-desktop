/** D-671 — une longue liste continue sur les diapositives suivantes : toutes les lignes y sont, une fois, avec l'en-tête. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { packageBytes, readEntries } from '../../src/backend/modules/documents/package';
import { pptxAdapter, slideNotes } from '../../src/backend/modules/documents/pptx';
import { writeFileSync } from 'node:fs';
import type { DeckDesign } from '../../src/core/contracts/api/documents-template-editor';
import { DEFAULT_ACCENT, designParts } from '../../src/core/documents/template-design';
import { stripMarkers } from '../../src/core/documents/pptx-divergence';

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'suite-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const design: DeckDesign = {
  kind: 'pptx',
  accent: DEFAULT_ACCENT,
  slides: [
    { kind: 'title', title: 'Comité' },
    { kind: 'table', title: 'Actions de {{projet}}', columns: ['Nom', 'Fin'], rows: [['{{l.nom}}', '{{l.fin}}']], notes: 'Lire les retards.' },
    { kind: 'bullets', title: 'Suite à donner', items: ['Relire'] },
  ],
};
const produce = (n: number, name = (i: number) => `Action n° ${i}.`, y?: number) => {
  const template = join(dir, 'modele.pptx');
  const out = join(dir, 'produit.pptx');
  writeFileSync(template, packageBytes(designParts(design).map((p) => ({ name: p.name, data: Buffer.from(!('text' in p) ? '' : y === undefined ? p.text : p.text.replace(/(<p:graphicFrame>.*?<a:off x="\d+" y=")\d+/s, `$1${y}`)) })), ['[Content_Types].xml']));
  const report = pptxAdapter.render(template, { scalars: { projet: { text: 'Paie', label: 'Projet' } }, lists: { l: { label: 'Actions', rows: Array.from({ length: n }, (_, i) => ({ key: `ACT-${i + 1}`, cells: { nom: { text: name(i + 1), label: 'Nom' }, fin: { text: 'Mardi', label: 'Fin' } } })) } } }, out);
  const entries = readEntries(out, (d) => new Error(d) as never, []);
  const text = (part: string) => entries.find((e) => e.name === part)!.data.toString('utf8');
  const rels = [...text('ppt/_rels/presentation.xml.rels').matchAll(/Id="(rId\d+)"[^>]*Target="(slides\/[^"]+)"/g)].map((m) => [m[1]!, m[2]!] as const);
  const order = [...text('ppt/presentation.xml').matchAll(/<p:sldId [^>]*r:id="(rId\d+)"/g)].map((m) => `ppt/${rels.find(([id]) => id === m[1])![1]}`);
  return { out, report, slides: order.map((p) => stripMarkers(text(p))) };
};

describe('longue liste dans une présentation', () => {
  it('quelques lignes : une seule diapositive', () => {
    const { slides } = produce(12);
    expect(slides).toHaveLength(3);
    expect(slides[1]).not.toContain('(suite)');
  });

  it('cent lignes : chacune une fois, dans l’ordre, en-tête et titre répétés, la suite avant la diapositive d’après', () => {
    const { slides, out } = produce(100);
    const lists = slides.filter((s) => s.includes('<a:tbl>'));
    expect(lists.length).toBeGreaterThan(5);
    expect(slides.at(-1)).toContain('Suite à donner');
    expect(lists.flatMap((s) => [...s.matchAll(/Action n° (\d+)\./g)].map((m) => Number(m[1])))).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    for (const s of lists) expect(s.match(/<a:tr /g)!.length).toBeLessThanOrEqual(15);
    for (const s of lists.slice(1)) expect(s).toContain(' (suite)</a:t>');
    expect(lists.every((s) => s.includes('>Nom</a:t>') && s.includes('>Actions de </a:t>') && s.includes('Paie'))).toBe(true);
    expect(slideNotes(out).filter((x) => x?.includes('Lire les retards.'))).toHaveLength(lists.length);
  });

  it('tableau posé tout en bas : pas une diapositive par ligne', () => {
    expect(produce(30).slides.length).toBeGreaterThan(3);
    expect(produce(30, undefined, 5_900_000).slides).toHaveLength(3);
  });

  it('les valeurs se relisent dans toutes les diapositives', () => {
    const { out } = produce(40);
    const read = pptxAdapter.read(out).controls;
    expect(new Set(read.filter((c) => c.tag.includes('.nom')).map((c) => c.text)).size).toBe(40);
    expect(read.filter((c) => c.tag === 'pos:projet').every((c) => c.text === 'Paie')).toBe(true);
  });

  it('textes longs : moins de lignes par diapositive', () => {
    const long = produce(20, (i) => `Action n° ${i}. ${'mot '.repeat(60)}`).slides.filter((s) => s.includes('<a:tbl>'));
    expect(long.length).toBeGreaterThan(produce(20).slides.filter((s) => s.includes('<a:tbl>')).length);
  });

  it('liste immense : le nombre de diapositives est borné et aucune ligne ne manque', () => {
    const { slides } = produce(4000);
    expect(slides.length).toBeLessThanOrEqual(200);
    expect(slides.reduce((n, s) => n + (s.match(/Action n° \d+\./g)?.length ?? 0), 0)).toBe(4000);
  });
});
