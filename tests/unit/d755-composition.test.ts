/** D-755, D-756 — gestes de l'éditeur de modèles : largeurs de colonnes, tableau et logo d'une feuille, diapositive rendue libre. */
import { describe, expect, it } from 'vitest';
import { deckDesignSchema, TEMPLATE_DESIGN_LIMITS as LIMITS, workbookDesignSchema, type SheetDesign } from '../../src/core/contracts/api/documents-template-editor';
import { columnAdded, columnRemoved, freed, rowAdded, rowRemoved, sheetName, tableAdded } from '../../src/core/documents/template-compose';
import { designParts } from '../../src/core/documents/template-design';
import { columnWidth, evened, widthsOf } from '../../src/renderer/features/documents/template-editor/table-steps';

const sheet = (rows: number, more: Partial<SheetDesign> = {}): SheetDesign => ({ name: 'Suivi', widths: [18, 18, 18], rows: Array.from({ length: rows }, () => [{ text: '' }, { text: '' }, { text: '' }]), ...more });
const charted = (name: string): SheetDesign => ({ ...sheet(4), name, rows: Array.from({ length: 4 }, (_, i) => [{ text: `P${i}` }, { text: String(i) }, { text: '' }]), charts: [{ form: 'column', title: 'Coût', names: 'A2:A4', values: 'B2:B4', at: 'D2', size: 'small' }] });

describe('D-755 — largeurs d’un tableau', () => {
  it('trente colonnes gardent chacune une largeur, et la somme fait cent', () => {
    const b = { kind: 'table' as const, columns: Array.from({ length: 30 }, () => ''), rows: [] };
    const wide = widthsOf(columnWidth(b, 0, 90));
    expect(wide.reduce((a, w) => a + w, 0)).toBe(100);
    expect(Math.min(...wide)).toBeGreaterThanOrEqual(3);
    expect(wide[0]).toBe(13);
    const many = evened([1000, ...Array.from({ length: 23 }, () => 1)])!;
    expect([many.reduce((a, w) => a + w, 0), many[0], Math.min(...many)]).toEqual([100, 8, 4]);
  });
  it('quelques colonnes : cinq pour cent au moins', () => {
    expect(evened([98, 1, 1])).toEqual([90, 5, 5]);
    expect(evened([50, 50])).toBeUndefined();
  });
});

describe('D-756 — feuille et diapositive', () => {
  it('le logo suit sa case quand une ligne ou une colonne s’ajoute ou s’en va', () => {
    const s = sheet(5, { logo: { id: 'a'.repeat(64), alt: 'Logo', at: 'B3', height: 60 } });
    expect(rowAdded(s, 0).logo?.at).toBe('B4');
    expect(rowAdded(s, 4).logo?.at).toBe('B3');
    expect(rowRemoved(s, 0).logo?.at).toBe('B2');
    expect(columnAdded(s, 0).logo?.at).toBe('C3');
    expect(columnRemoved(s, 0).logo?.at).toBe('A3');
    // Sa case s'en va : il reste à la même place.
    expect(rowRemoved(s, 2).logo?.at).toBe('B3');
  });
  it('un tableau se pose dans des cases vides, sous ce qui est écrit, et se refuse sur une feuille pleine', () => {
    expect(tableAdded(sheet(5), 1, 0)).toMatchObject({ r: 1, c: 0 });
    const written = withText(sheet(3));
    expect(tableAdded(written, 0, 0)).toMatchObject({ r: 4, c: 0 });
    expect(tableAdded(withText(sheet(LIMITS.rows)), 0, 0)).toBeNull();
  });
  it('des puces très longues remplissent plusieurs blocs : la diapositive libre s’enregistre', () => {
    const items = Array.from({ length: 5 }, (_, i) => `${i}${'x'.repeat(600)}`);
    const free = freed({ kind: 'bullets', title: 'Points', items });
    expect(free.blocks).toHaveLength(5);
    expect(free.blocks.map((b) => (b.kind === 'text' ? b.text : ''))).toEqual(items);
    expect(deckDesignSchema.safeParse({ kind: 'pptx', accent: '1F3A8A', slides: [free] }).success).toBe(true);
    expect(freed({ kind: 'bullets', title: 'Points', items: ['a', 'b'] }).blocks).toMatchObject([{ text: 'a\nb', y: 180, h: 660 }]);
  });
  it('une apostrophe courbe dans un nom de feuille s’écrit droite, dans le classeur et dans ses références', () => {
    const partsOfBook = designParts({ kind: 'xlsx', accent: '1F3A8A', sheets: [charted('Suivi d’été'), sheet(2)] });
    const text = partsOfBook.map((p) => ('text' in p ? p.text : '')).join('\n');
    expect(sheetName('L’été’', [], 'Feuille')).toBe("L'été");
    expect(sheetName('l’été', ["L'été"], 'Feuille')).toBe("l'été 2");
    expect(text).not.toContain('’');
    expect(text).toMatch(/<sheet name="Suivi d(?:'|&apos;|&#39;)été"/);
    expect(text).toMatch(/<c:f>(?:'|&apos;|&#39;)Suivi d(?:'|&apos;|&#39;){2}été/);
    // Un modèle d'avant, avec les deux écritures du même nom, se relit et s'écrit.
    const twins = { kind: 'xlsx' as const, accent: '1F3A8A', sheets: [{ ...sheet(1), name: 'L’été' }, { ...sheet(1), name: "L'été" }] };
    expect(workbookDesignSchema.safeParse(twins).success).toBe(true);
    const book = designParts(twins).find((p) => p.name === 'xl/workbook.xml')!;
    expect('text' in book && [...book.text.matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1]!.replace(/&(?:apos|#39);/g, "'"))).toEqual(["L'été", "L'été 2"]);
  });
  it('les couleurs de fond d’un classeur sont comptées', () => {
    const colored = (n: number) => ({ kind: 'xlsx', accent: '1F3A8A', sheets: [{ name: 'A', widths: [18], rows: Array.from({ length: n }, (_, i) => [{ text: '', fill: (0x100000 + i).toString(16).toUpperCase() }]) }] });
    expect(workbookDesignSchema.safeParse(colored(LIMITS.fills)).success).toBe(true);
    expect(workbookDesignSchema.safeParse(colored(LIMITS.fills + 1)).success).toBe(false);
  });
});

function withText(s: SheetDesign): SheetDesign {
  return { ...s, rows: s.rows.map((r) => r.map(() => ({ text: 'écrit' }))) };
}
