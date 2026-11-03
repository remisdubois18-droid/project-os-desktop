/**
 * T9c, étape 9 — règle pure de l'impression d'un tableau en colonnes (`core/domain/board-print.ts`) : groupes de cinq colonnes, cellules vides,
 * échéance en date lisible (jamais « aujourd'hui »), noms de colonnes hostiles, bornes de `PRINT_HTML_LIMITS`, idempotence de la coupe.
 * Aucun essai ne dépend du jour : le pied de page est fourni par l'essai.
 */
import { describe, expect, it } from 'vitest';
import { boardPrintDocument, cardCellText, groupHeading, longDate, printColumnLabel, PRINT_COLUMNS_PER_TABLE, printedCardCount, type PrintColumn } from '../../src/core/domain/board-print';
import { PRINT_HTML_LIMITS, printHtml } from '../../src/core/documents/print-html';

const card = (n: number, due: string | null = null) => ({ ref: `A-${n}`, title: `Carte ${n}`, due });
const column = (label: string, count: number): PrintColumn => ({ label, cards: Array.from({ length: count }, (_, i) => card(i + 1)) });
const doc = (columns: PrintColumn[]) => boardPrintDocument({ projectName: 'Projet', viewLabel: 'Tableau', columns, footer: 'PIED' });

describe('groupes de colonnes', () => {
  it('cinq colonnes par tableau imprimé au plus : 12 colonnes → trois tableaux titrés « Colonnes 1 à 5 », « Colonnes 6 à 10 », « Colonnes 11 à 12 »', () => {
    const d = doc(Array.from({ length: 12 }, (_, i) => column(`C${i + 1}`, 1)));
    expect(PRINT_COLUMNS_PER_TABLE).toBe(5);
    expect(d.tables.map((t) => t.heading)).toEqual(['Colonnes 1 à 5', 'Colonnes 6 à 10', 'Colonnes 11 à 12']);
    expect(d.tables.map((t) => t.columns.length)).toEqual([5, 5, 2]);
  });
  it('une seule colonne dans le groupe : « Colonne 6 » (jamais « Colonnes 6 à 6 ») ; 30 colonnes : six tableaux', () => {
    expect(groupHeading(6, 6)).toBe('Colonne 6');
    expect(doc(Array.from({ length: 6 }, (_, i) => column(`C${i}`, 1))).tables.map((t) => t.heading)).toEqual(['Colonnes 1 à 5', 'Colonne 6']);
    expect(doc(Array.from({ length: 30 }, (_, i) => column(`C${i}`, 1))).tables).toHaveLength(6);
  });
  it('document paysage : titre = projet, sous-titre = vue, pied fourni', () => {
    const d = doc([column('À faire', 1)]);
    expect(d).toMatchObject({ title: 'Projet', subtitle: 'Tableau', footer: 'PIED', orientation: 'landscape' });
  });
});

describe('lignes et cellules', () => {
  it('une ligne = le rang des cartes ; la colonne plus courte laisse des cellules vides ; l’ordre de la colonne est gardé', () => {
    const d = doc([column('A', 3), column('B', 1)]);
    const rows = d.tables[0]!.rows;
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual(['A-1 · Carte 1', 'A-1 · Carte 1']);
    expect(rows[1]).toEqual(['A-2 · Carte 2', '']);
    expect(rows[2]).toEqual(['A-3 · Carte 3', '']);
  });
  it('colonne sans carte : en-tête et cellules vides ; un groupe entièrement vide garde une ligne vide (l’en-tête est imprimé) ; aucune colonne : aucun tableau', () => {
    expect(doc([column('Vide', 0), column('Pleine', 2)]).tables[0]!.rows.map((r) => r[0])).toEqual(['', '']);
    expect(doc([column('Vide', 0)]).tables[0]!.rows).toEqual([['']]);
    expect(doc([]).tables).toEqual([]);
  });
  it('échéance en date lisible, ni « aujourd’hui » ni « demain » ni « en retard » ; sans échéance, rien', () => {
    expect(cardCellText(card(1, '2031-10-15'))).toBe('A-1 · Carte 1\nÉchéance : 15 octobre 2031');
    expect(cardCellText(card(2, '2031-11-01'))).toContain('1er novembre 2031');
    expect(cardCellText(card(3))).toBe('A-3 · Carte 3');
    expect(cardCellText(card(4, 'pas une date'))).toBe('A-4 · Carte 4');
    expect(longDate('2031-02-31')).toBeNull();
    for (const due of ['2000-01-01', '2999-12-31']) expect(cardCellText(card(5, due))).not.toMatch(/aujourd|demain|retard|hier/i);
  });
  it('le document ne dépend pas du jour : même entrée, même sortie', () => {
    const cols = [column('A', 2), column('B', 2)];
    expect(JSON.stringify(doc(cols))).toBe(JSON.stringify(doc(cols)));
  });
});

describe('noms de colonnes hostiles et idempotence', () => {
  it('sauts de ligne et caractères de contrôle retirés ; 60 signes au plus ; jamais vide', () => {
    expect(printColumnLabel('A\nB\r\nC\u0000D')).toBe('A B C D');
    expect(printColumnLabel('x'.repeat(10_000))).toHaveLength(60);
    expect(printColumnLabel('   ')).toBe('Sans nom');
    expect(printColumnLabel('\n\n')).toBe('Sans nom');
  });
  it('idempotence : f(f(x)) = f(x) sur des noms de longueur limite, avec accents composés et paires de substitution', () => {
    const samples = ['é'.repeat(61), 'é'.repeat(40), '😀'.repeat(31), `${'a'.repeat(59)}😀`, `${'a'.repeat(59)}é`, 'a  b   c', ' \n x \t y ', 'x'.repeat(60), 'x'.repeat(61)];
    for (const s of samples) {
      const once = printColumnLabel(s);
      expect(printColumnLabel(once)).toBe(once);
      expect(once.length).toBeLessThanOrEqual(60);
    }
  });
  it('un nom de colonne ou un titre qui ressemble à du HTML est échappé par `printHtml`, jamais cru', () => {
    const d = doc([{ label: '<img src=x onerror=alert(1)>', cards: [{ ref: 'A-1', title: '<script>alert(1)</script>', due: null }] }]);
    const html = printHtml(d);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('bornes du document imprimé', () => {
  it('2 000 cartes en 30 colonnes : le document reste dans `PRINT_HTML_LIMITS` et s’imprime', () => {
    const cols = Array.from({ length: 30 }, (_, i) => column(`C${i}`, 67));
    expect(printedCardCount(cols)).toBe(2010);
    const d = doc(cols);
    const rows = d.tables.reduce((n, t) => n + t.rows.length, 0);
    expect(rows).toBeLessThanOrEqual(PRINT_HTML_LIMITS.maxRows);
    expect(d.tables.reduce((n, t) => n + t.rows.length * t.columns.length, 0)).toBeLessThanOrEqual(PRINT_HTML_LIMITS.maxCells);
    expect(() => printHtml(d)).not.toThrow();
  });
});
