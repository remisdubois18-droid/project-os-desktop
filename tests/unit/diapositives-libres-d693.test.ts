/** D-693 et D-694 — calculs d'un graphique et d'une frise, gestes sur les blocs d'une diapositive libre. */
import { describe, expect, it } from 'vitest';
import { blockChanged, blockRaised, heldFrame, newSlide, placeListInDeck, snapped, withBlock, type FreeSlideDesign } from '../../src/core/documents/template-compose';
import { parseXml } from '../../src/core/documents/xml';
import { CHART_EMPTY, CHART_OTHERS, chartParts, chartSources, chartXml } from '../../src/core/presentations/deck-chart';
import { timelineRows } from '../../src/core/presentations/timeline';
import type { RenderCell } from '../../src/core/documents/wordml';

const texte = (text: string | null): RenderCell => ({ text, label: 'X' });
const jour = (iso: string): RenderCell => ({ text: iso, label: 'X', typed: { kind: 'date', iso, code: 'dd/mm/yyyy' } });
const montant = (value: number): RenderCell => ({ text: String(value), label: 'X', typed: { kind: 'number', value, code: '#,##0\\ "€"' } });
const liste = (rows: Record<string, RenderCell>[]) => ({ label: 'L', rows: rows.map((cells, i) => ({ key: `L-${i}`, cells })) });

describe('graphique', () => {
  it('compte les éléments, du plus grand au plus petit, et nomme ceux sans valeur', () => {
    const parts = chartParts(liste(['a', 'b', 'b', null].map((t) => ({ c: texte(t) }))), { category: 'c', sum: null }, 'column');
    expect(parts).toEqual({ names: ['b', 'a', CHART_EMPTY], values: [2, 1, 1], code: 'General' });
  });
  it('additionne une colonne, sans reste de calcul, avec son unité', () => {
    const parts = chartParts(liste([{ c: texte('a'), m: montant(0.1) }, { c: texte('a'), m: montant(0.2) }, { c: texte('b'), m: texte(null) }]), { category: 'c', sum: 'm' }, 'bar');
    expect(parts).toEqual({ names: ['a', 'b'], values: [0.3, 0], code: '#,##0\\ "€"' });
  });
  it('des dates se suivent dans le temps ; les petites parts se réunissent', () => {
    expect(chartParts(liste([{ c: jour('2026-03-01') }, { c: jour('2026-01-01') }, { c: jour('2026-01-01') }]), { category: 'c', sum: null }, 'column').names).toEqual(['2026-01-01', '2026-03-01']);
    const nombreux = chartParts(liste(Array.from({ length: 9 }, (_, i) => ({ c: texte(`v${i}`) }))), { category: 'c', sum: null }, 'pie');
    expect(nombreux.names).toHaveLength(6);
    expect([nombreux.names.at(-1), nombreux.values.at(-1)]).toEqual([CHART_OTHERS, 4]);
  });
  it('se reconnaît dans le fichier ; un graphique lié à un classeur ne se remplit pas', () => {
    const xml = chartXml({ kind: 'chart', x: 0, y: 0, w: 400, h: 400, form: 'line', title: '', category: '{{t.c}}', sum: '{{t.m}}' });
    expect(chartSources(parseXml(xml))).toEqual([{ slot: 't', category: 'c', sum: 'm' }]);
    expect(chartSources(parseXml(xml.replace('</c:chartSpace>', '<c:externalData/></c:chartSpace>')))).toEqual([]);
  });
});

it('la frise suit les dates, sauf si la liste les suit déjà', () => {
  const cles = (rows: Record<string, RenderCell>[]) => timelineRows(liste(rows).rows, 'd').shown.map((r) => r.key);
  expect(cles([{ d: jour('2026-01-01') }, { d: texte(null) }, { d: jour('2026-03-01') }])).toEqual(['L-0', 'L-1', 'L-2']);
  expect(cles([{ d: jour('2026-03-01') }, { d: texte(null) }, { d: jour('2026-01-01') }])).toEqual(['L-2', 'L-0', 'L-1']);
});

describe('blocs', () => {
  const vide = newSlide('free') as FreeSlideDesign;
  const bloc = { kind: 'text', x: 120, y: 200, w: 400, h: 100, text: '', size: 18 } as const;
  it('un second bloc ne cache pas le premier, et aucun ne sort de la diapositive', () => {
    const deux = withBlock(withBlock(vide, bloc), bloc);
    expect(deux.blocks.map((b) => [b.x, b.y])).toEqual([[120, 200], [540, 190]]);
    // Plus de place : dessus, décalé.
    const pleine = withBlock(vide, { ...bloc, x: 0, y: 0, w: 1600, h: 900 });
    expect(withBlock(pleine, { ...bloc, x: 0, y: 0 }).blocks[1]).toMatchObject({ x: 40, y: 40, w: 400, h: 100 });
    expect(blockRaised(deux, 0, 1).blocks[1]).toBe(deux.blocks[0]);
    expect(heldFrame({ x: 1500, y: -20, w: 400, h: 10 })).toEqual({ x: 1200, y: 0, w: 400, h: 40 });
  });
  it('un bloc se cale sur le milieu et sur ses voisins', () => {
    expect(snapped({ x: 603, y: 300, w: 400, h: 100 }, [], false)).toMatchObject({ frame: { x: 600 }, guides: { x: [800], y: [] } });
    expect(snapped({ x: 100, y: 300, w: 393, h: 100 }, [{ x: 500, y: 0, w: 100, h: 100 }], true)).toMatchObject({ frame: { x: 100, w: 400 }, guides: { x: [500] } });
  });
  it('un tableau garde la hauteur de ses lignes ; une liste se pose sur la diapositive libre montrée', () => {
    const d = placeListInDeck({ kind: 'pptx', accent: '2B5797', slides: [vide] }, 0, { label: 'Risques', header: ['Titre'], row: ['{{r.t}}'] })!;
    expect(d.slide).toBe(0);
    const s = d.design.slides[0] as FreeSlideDesign;
    expect(s.blocks[0]).toMatchObject({ kind: 'table', h: 97 });
    expect(blockChanged(s, 0, { ...s.blocks[0]!, h: 500 }).blocks[0]!.h).toBe(97);
  });
});
