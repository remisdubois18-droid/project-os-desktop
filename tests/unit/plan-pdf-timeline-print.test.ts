/**
 * PLAN-PDF (UC-16) — règle pure `core/documents/timeline-print.ts` : colonnes par unité, fenêtres, regroupement, non planifiés, bornes, en-têtes de page sûrs.
 * Aucun essai ne dépend du jour.
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { printHtml } from '../../src/core/documents/print-html';
import { BAR, cssString, groupHeading, shortDate, timelinePrintCounts, timelinePrintDocument, TIMELINE_PRINT_MAX_UNITS, unitHeader, unitOf, withRunningHeads, type TimelinePrintInput } from '../../src/core/documents/timeline-print';
import { dayNumber } from '../../src/core/domain/dates';

const base = (over: Partial<TimelinePrintInput> = {}): TimelinePrintInput => ({
  projectName: 'Refonte intranet',
  viewLabel: 'Planning',
  level: 'day',
  groupBy: 'none',
  groups: [{ label: null, rows: [{ ref: 'A-1', title: 'Cadrer', start: '2031-03-03', end: '2031-03-05' }] }],
  unplanned: [],
  footer: 'Produit par Project OS le 1 mars 2031 à 10:00',
  ...over,
});
const bars = (row: string[]) => row.slice(3).map((c) => (c === BAR ? 1 : 0)).join('');

describe('unités de temps', () => {
  it('semaine : le lundi ouvre la semaine ; mois : le mois civil ; jour : le jour', () => {
    expect(unitOf('week', dayNumber('2031-03-03'))).toBe(unitOf('week', dayNumber('2031-03-09')));
    expect(unitOf('week', dayNumber('2031-03-02'))).not.toBe(unitOf('week', dayNumber('2031-03-03')));
    expect(unitOf('month', dayNumber('2031-03-01'))).toBe(unitOf('month', dayNumber('2031-03-31')));
    expect(unitOf('month', dayNumber('2031-03-31'))).not.toBe(unitOf('month', dayNumber('2031-04-01')));
    expect(unitOf('day', 5) + 1).toBe(unitOf('day', 6));
  });
  it('en-têtes : 3/3 (jour), lundi 3/3 (semaine), « mars 31 » (mois)', () => {
    expect(unitHeader('day', dayNumber('2031-03-03'))).toBe('3/3');
    expect(unitHeader('week', unitOf('week', dayNumber('2031-03-05')))).toBe('3/3');
    expect(unitHeader('month', unitOf('month', dayNumber('2031-03-17')))).toBe('mars 31');
    expect(shortDate('2031-03-05')).toBe('5/3/2031');
  });
});

describe('document de la frise', () => {
  it('par jour : une colonne par jour, barres sur les jours couverts, dates Du / Au', () => {
    const doc = timelinePrintDocument(base({ groups: [{ label: null, rows: [{ ref: 'A-1', title: 'Cadrer', start: '2031-03-03', end: '2031-03-05' }, { ref: 'A-2', title: 'Livrer', start: '2031-03-05', end: '2031-03-07' }] }] }));
    expect(doc.title).toBe('Refonte intranet');
    expect(doc.subtitle).toBe('Planning — frise par jour');
    expect(doc.orientation).toBe('landscape');
    const t = doc.tables[0]!;
    expect(t.columns.slice(0, 3)).toEqual(['Élément', 'Du', 'Au']);
    expect(t.columns.slice(3)).toEqual(['3/3', '4/3', '5/3', '6/3', '7/3']);
    expect(t.rows[0]!.slice(0, 3)).toEqual(['A-1 · Cadrer', '3/3/2031', '5/3/2031']);
    expect(bars(t.rows[0]!)).toBe('11100');
    expect(bars(t.rows[1]!)).toBe('00111');
  });
  it('par semaine et par mois : l’échelle choisie fixe les colonnes', () => {
    const rows = [{ ref: 'A-1', title: 'Long', start: '2031-03-03', end: '2031-05-20' }];
    const w = timelinePrintDocument(base({ level: 'week', groups: [{ label: null, rows }] })).tables[0]!;
    expect(w.columns).toHaveLength(3 + 12);
    expect(w.columns[3]).toBe('3/3');
    const m = timelinePrintDocument(base({ level: 'month', groups: [{ label: null, rows }] })).tables[0]!;
    expect(m.columns.slice(3)).toEqual(['mars 31', 'avr. 31', 'mai 31']);
    expect(bars(m.rows[0]!)).toBe('111');
  });
  it('une frise plus large qu’une page est coupée en fenêtres titrées ; un élément n’apparaît que dans les fenêtres qu’il couvre', () => {
    const doc = timelinePrintDocument(base({ groups: [{ label: null, rows: [{ ref: 'A-1', title: 'Court', start: '2031-03-01', end: '2031-03-02' }, { ref: 'A-2', title: 'Tard', start: '2031-04-10', end: '2031-04-11' }] }] }));
    expect(doc.tables).toHaveLength(2);
    expect(doc.tables[0]!.heading).toBe('Du 1er mars 2031 au 21 mars 2031');
    expect(doc.tables[0]!.rows.map((r) => r[0])).toEqual(['A-1 · Court']);
    expect(doc.tables[1]!.rows.map((r) => r[0])).toEqual(['A-2 · Tard']);
  });
  it('regroupement : une ligne de titre par groupe avec son effectif, « sans … » en dernier tel que reçu', () => {
    const doc = timelinePrintDocument(
      base({
        groupBy: 'assignee',
        groups: [
          { label: 'Alice', rows: [{ ref: 'A-1', title: 'x', start: '2031-03-03', end: '2031-03-04' }] },
          { label: null, rows: [{ ref: 'A-2', title: 'y', start: '2031-03-03', end: '2031-03-04' }] },
        ],
      }),
    );
    expect(doc.subtitle).toBe('Planning — frise par jour, regroupée par responsable');
    expect(doc.tables[0]!.rows.map((r) => r[0])).toEqual(['Responsable : Alice (1)', 'A-1 · x', 'Sans responsable (1)', 'A-2 · y']);
    expect(groupHeading('none', null, 3)).toBe('');
    // Champ « Plusieurs personnes » (D-613) : le libellé du champ fait les titres.
    const people = timelinePrintDocument(base({ groupBy: 'field:equipe', groupField: 'Participants', groups: [{ label: 'Zoé', rows: [{ ref: 'A-1', title: 'x', start: '2031-03-03', end: '2031-03-04' }] }] }));
    expect([people.subtitle, people.tables[0]!.rows[0]![0]]).toEqual(['Planning — frise par jour, regroupée par participants', 'Participants : Zoé (1)']);
    expect(groupHeading('field:equipe', null, 2, 'Participants')).toBe('Sans participants (2)');
  });
  it('éléments sans date : tableau « Non planifiés » ; frise vide mais non planifiés : pas de tableau de frise', () => {
    const doc = timelinePrintDocument(base({ groups: [], unplanned: [{ ref: 'A-9', title: 'Sans date' }] }));
    expect(doc.tables).toHaveLength(1);
    expect(doc.tables[0]).toMatchObject({ heading: 'Non planifiés (1)', rows: [['A-9 · Sans date']] });
  });
  it('plus de 400 unités : refus nommé, jamais un document géant', () => {
    const wide = base({ groups: [{ label: null, rows: [{ ref: 'A-1', title: 'x', start: '2031-01-01', end: '2032-03-01' }] }] });
    expect(() => timelinePrintDocument(wide)).toThrow(PosError);
    expect(() => timelinePrintDocument(wide)).toThrow(new RegExp(String(TIMELINE_PRINT_MAX_UNITS)));
    expect(() => timelinePrintDocument({ ...wide, level: 'week' })).not.toThrow();
  });
  it('élément à plusieurs étiquettes : une ligne par groupe, compté une fois', () => {
    const r = { ref: 'A-1', title: 'x', start: '2031-03-03', end: '2031-03-04' };
    const groups = [{ label: 'a', rows: [r] }, { label: 'b', rows: [r] }];
    expect(timelinePrintCounts(groups, [])).toEqual({ items: 1, unplanned: 0 });
  });
  it('un titre hostile est échappé dans le HTML imprimé', () => {
    const html = printHtml(timelinePrintDocument(base({ groups: [{ label: null, rows: [{ ref: 'A-1', title: '<script>alert(1)</script>', start: '2031-03-03', end: '2031-03-04' }] }] })));
    expect(html).not.toContain('<script>');
  });
});

describe('titre, date et numéros de page', () => {
  it('ajoute titre du projet, mention de production et « Page n / N » en boîtes de marge', () => {
    const out = withRunningHeads('<html><head></head><body></body></html>', 'Refonte intranet', 'Produit par Project OS le 1 mars 2031 à 10:00');
    expect(out).toContain('@top-left { content: "Refonte intranet"');
    expect(out).toContain('content: "Produit par Project OS le 1 mars 2031 à 10:00"');
    expect(out).toContain('"Page " counter(page) " / " counter(pages)');
    expect(out.indexOf('<style>')).toBeLessThan(out.indexOf('</head>'));
  });
  it('un nom de projet hostile ne sort pas de la feuille de style', () => {
    const hostile = 'x"; } </style><script>alert(1)</script> \\ \n';
    const css = cssString(hostile);
    expect(css).not.toMatch(/["<>\\](?!\w+ )/);
    const out = withRunningHeads('<head></head>', hostile, 'f');
    expect(out).not.toContain('<script>');
    expect(out.match(/<\/style>/g)).toHaveLength(1);
  });
  it("un nom avec « $' » ou « $$ » est posé tel quel (aucun motif de remplacement interprété)", () => {
    const html = '<html><head></head><body>CORPS</body></html>';
    const out = withRunningHeads(html, "Lot $' et $$ et $`", 'f');
    expect(out).toContain('content: "Lot $\' et $$ et $`"');
    expect(out.match(/CORPS/g)).toHaveLength(1);
  });
  it('un nom long n’est jamais coupé au milieu d’un échappement (la chaîne CSS reste fermée)', () => {
    const name = 'a'.repeat(199) + '"' + 'b'.repeat(20);
    const css = cssString(name);
    expect(css).not.toMatch(/\\[0-9a-f]*$/);
    const out = withRunningHeads('<head></head>', name, 'f');
    expect(out).toMatch(/@top-left \{ content: "[^"]*"; font/);
  });
});
