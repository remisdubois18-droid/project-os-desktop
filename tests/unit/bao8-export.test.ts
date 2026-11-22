/**
 * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) — export du budget, partie pure.
 * - Option des cellules typées de `printWorkbook` (CH-160, D-267 réponse 2) : un montant est un **nombre** au format de la
 *   devise du budget, une date une **date**, un pourcentage un **pourcentage**, un texte reste du **texte** (« =1+1 »
 *   compris, jamais une formule). Le classeur est relu par le lecteur du produit (`readSheet`, `dateStyles`) ; la somme
 *   d'une colonne est faite **par l'essai** (jamais une formule dans le fichier) et égale le total.
 * - Document du budget (`budgetExportDocument`) : un seul `PrintDocument` pour le PDF (texte mis en forme) et le classeur
 *   (valeur typée de la même cellule) ; blocs chiffres, prévision, alertes, par année, par nature, par catégorie, par état,
 *   lignes, explications, puis risques si fournis.
 */
import { describe, expect, it } from 'vitest';
import type { BudgetLine, BudgetSummary } from '../../src/core/contracts/api/finance';
import type { RiskRegister } from '../../src/core/contracts/api/risks';
import type { PrintDocument } from '../../src/core/documents/print-html';
import { printHtml } from '../../src/core/documents/print-html';
import { amountFormatCode, printWorkbook, type PrintWorkbookTyped } from '../../src/core/documents/print-workbook';
import { budgetExportDocument, hasLineDates, outlookColumns } from '../../src/core/finance/budget-export';
import { formatAmount } from '../../src/core/finance/format';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';

const partOf = (parts: { name: string; text: string }[], name: string) => parts.find((p) => p.name === name)!.text;

/** Cellules de la feuille : référence → { type, style, valeur brute }. */
function cellsOf(sheet: string): Map<string, { t: string | null; s: number; v: string | null; inline: string | null; formula: boolean }> {
  const out = new Map<string, { t: string | null; s: number; v: string | null; inline: string | null; formula: boolean }>();
  for (const m of sheet.matchAll(/<c ([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g)) {
    const attrs = m[1]!;
    const body = m[3] ?? '';
    const ref = /r="([A-Z]+\d+)"/.exec(attrs)![1]!;
    out.set(ref, {
      t: /t="([^"]+)"/.exec(attrs)?.[1] ?? null,
      s: Number(/s="(\d+)"/.exec(attrs)?.[1] ?? 0),
      v: /<v>([^<]*)<\/v>/.exec(body)?.[1] ?? null,
      inline: /<t[^>]*>([^<]*)<\/t>/.exec(body)?.[1] ?? null,
      formula: /<f[\s>/]/.test(body),
    });
  }
  return out;
}

/** Format de nombre du style `s` (`cellXfs` → `numFmtId` → code). */
function formatOf(styles: string, s: number): string {
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)![1]!;
  const xf = [...xfs.matchAll(/<xf [^>]*?\/?>/g)][s]![0];
  const id = Number(/numFmtId="(\d+)"/.exec(xf)![1]);
  if (id === 10) return '0.00%';
  if (id === 9) return '0%';
  if (id === 0) return 'General';
  const fmt = new RegExp(`<numFmt numFmtId="${id}" formatCode="([^"]*)"`).exec(styles)![1]!;
  return fmt.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

const tinyDoc = (): PrintDocument => ({
  title: 'Budget =SOMME(A1)',
  tables: [
    {
      heading: 'Lignes',
      columns: ['Objet', 'Date', 'Prévu', 'Part'],
      rows: [
        ['=1+1', '12/03/2027', '1 500,5 €', '25 %'],
        ['Licences', '—', '2 000 €', '—'],
      ],
    },
  ],
  footer: 'f',
});
const tinyTyped = (currency = '€'): PrintWorkbookTyped => ({
  currency,
  tables: [
    [
      [null, { kind: 'date', value: '2027-03-12' }, { kind: 'amount', value: 1500.5 }, { kind: 'percent', value: 0.25 }],
      [null, null, { kind: 'amount', value: 2000 }, null],
    ],
  ],
});

describe('CH-160 — cellules typées du classeur', () => {
  it('montant : nombre au format de la devise ; date : date ; pourcentage : pourcentage ; texte : texte (« =1+1 » jamais une formule)', () => {
    const wb = printWorkbook(tinyDoc(), 'Budget', tinyTyped());
    const sheet = partOf(wb.parts, 'xl/worksheets/sheet1.xml');
    const styles = partOf(wb.parts, 'xl/styles.xml');
    const cells = cellsOf(sheet);
    // Ligne 1 : titre ; 2 : vide ; 3 : intitulé ; 4 : colonnes ; 5 et 6 : lignes.
    const text = cells.get('A5')!;
    expect(text.t).toBe('inlineStr');
    expect(text.inline).toBe('=1+1');
    expect(text.formula).toBe(false);
    const amount = cells.get('C5')!;
    expect(amount.t).toBeNull();
    expect(amount.v).toBe('1500.5');
    expect(formatOf(styles, amount.s)).toContain('"€"');
    expect(formatOf(styles, amount.s)).toMatch(/0\.00/);
    const date = cells.get('B5')!;
    expect(date.t).toBeNull();
    expect(dateStyles(styles).has(date.s)).toBe(true);
    const percent = cells.get('D5')!;
    expect(percent.t).toBeNull();
    expect(Number(percent.v)).toBe(0.25);
    expect(formatOf(styles, percent.s)).toMatch(/%$/);
    // Valeur absente typée `null` : le texte du document (« — »), jamais 0.
    expect(cells.get('B6')!.inline).toBe('—');
    expect(sheet).not.toMatch(/<f[\s>/]/);
    // Relu par le lecteur du produit : la date revient en date, le montant en nombre.
    const rows = readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells);
    expect(rows.find((r) => r[0] === '=1+1')).toEqual(['=1+1', '2027-03-12', '1500.5', '0.25']);
  });

  it('somme de la colonne des montants (faite par l’essai) = total ; une autre devise garde son format', () => {
    const wb = printWorkbook(tinyDoc(), 'Budget', tinyTyped());
    const cells = cellsOf(partOf(wb.parts, 'xl/worksheets/sheet1.xml'));
    const column = [...cells.entries()].filter(([ref, c]) => /^C\d+$/.test(ref) && c.t === null && c.v !== null).map(([, c]) => Number(c.v));
    expect(column.reduce((a, b) => a + b, 0)).toBe(3500.5);
    const usd = printWorkbook(tinyDoc(), 'Budget', tinyTyped('USD'));
    const st = partOf(usd.parts, 'xl/styles.xml');
    const c5 = cellsOf(partOf(usd.parts, 'xl/worksheets/sheet1.xml')).get('C5')!;
    expect(formatOf(st, c5.s)).toContain('"USD"');
    expect(formatOf(st, c5.s)).not.toContain('€');
  });

  it('format de devise : guillemets et barres retirés (jamais un format cassé)', () => {
    expect(amountFormatCode('€')).toBe('#,##0.00\\ "€"');
    expect(amountFormatCode('a"b\\c')).toBe('#,##0.00\\ "abc"');
    expect(amountFormatCode('')).toBe('#,##0.00');
  });

  it('date invalide : écrite en texte, sans style de date', () => {
    const typed: PrintWorkbookTyped = { currency: '€', tables: [[[null, { kind: 'date', value: '2027-02-30' }, null, null]]] };
    const wb = printWorkbook(tinyDoc(), 'Budget', typed);
    const b5 = cellsOf(partOf(wb.parts, 'xl/worksheets/sheet1.xml')).get('B5')!;
    expect(b5.t).toBe('inlineStr');
    expect(b5.inline).toBe('12/03/2027');
  });

  it('montant non fini : refusé (jamais NaN ni Infinity dans le fichier)', () => {
    const typed: PrintWorkbookTyped = { currency: '€', tables: [[[null, null, { kind: 'amount', value: Number.NaN }, null]]] };
    expect(() => printWorkbook(tinyDoc(), 'Budget', typed)).toThrow(/nombre fini/);
  });
});

/* ------------------------------------------------------------------ Document du budget */

const line = (over: Partial<BudgetLine>): BudgetLine => ({
  id: 'i1',
  ref: 'B-1',
  title: 'Licences',
  typeKey: 'ligne_budgetaire',
  typeLabel: 'Ligne budgétaire',
  state: 'commandee',
  stateLabel: 'Commandée',
  category: 'active',
  budgetCategory: 'logiciel',
  budgetCategoryLabel: 'Logiciel',
  planned: 1500,
  committed: 1200,
  actual: 300,
  excluded: false,
  overruns: [],
  date: '2027-03-12',
  year: 2027,
  nature: 'investissement',
  natureLabel: 'Investissement',
  forecast: 1500,
  toCommit: 300,
  toPay: 900,
  forecastVariance: 0,
  ...over,
});

const summary = (over: Partial<BudgetSummary> = {}): BudgetSummary => {
  const lines = [line({}), line({ id: 'i2', ref: 'B-2', title: '=1+1', planned: 2000.5, committed: null, actual: null, date: null, year: null, forecast: 2000.5, toCommit: 2000.5, toPay: 0, forecastVariance: 0 })];
  return {
    configured: true,
    issues: [],
    currency: '€',
    measures: [
      { key: 'planned', label: 'Prévu', available: true },
      { key: 'committed', label: 'Engagé', available: true },
      { key: 'actual', label: 'Réalisé', available: true },
    ],
    totals: { planned: 3500.5, committed: 1200, actual: 300 },
    variances: { committed: 2300.5, actual: 3200.5 },
    envelope: { label: 'Enveloppe', value: 5000 },
    lines,
    byCategory: [{ key: 'logiciel', label: 'Logiciel', count: 2, totals: { planned: 3500.5, committed: 1200, actual: 300 }, overrun: false }],
    byState: [{ key: 'commandee', label: 'Commandée', count: 2, totals: { planned: 3500.5, committed: 1200, actual: 300 }, overrun: false }],
    alerts: [{ level: 'warning', message: 'Engagé proche du prévu', itemId: 'i1' }],
    explanations: [
      { key: 'planned', label: 'Total prévu', value: 3500.5, text: 'Somme des montants prévus.' },
      { key: 'variance_committed', label: 'Écart prévu − engagé', value: 2300.5, text: 'Prévu moins engagé.' },
    ],
    types: [{ typeKey: 'ligne_budgetaire', label: 'Ligne budgétaire' }],
    outlook: {
      totals: { forecast: 3500.5, toCommit: 2300.5, toPay: 900, variance: 0 },
      byYear: [
        { key: '2027', label: '2027', count: 1, totals: { planned: 1500, committed: 1200, actual: 300 }, forecast: 1500, toCommit: 300, toPay: 900, variance: 0 },
        { key: 'none', label: 'Sans année', count: 1, totals: { planned: 2000.5, committed: 0, actual: 0 }, forecast: 2000.5, toCommit: 2000.5, toPay: 0, variance: 0 },
      ],
      byNature: [{ key: 'investissement', label: 'Investissement', count: 2, totals: { planned: 3500.5, committed: 1200, actual: 300 }, forecast: 3500.5, toCommit: 2300.5, toPay: 900, variance: 0 }],
      natureConfigured: true,
      alerts: [{ level: 'warning', message: 'L’atterrissage dépasse l’enveloppe.' }],
      explanations: [{ key: 'forecast', label: 'Atterrissage', value: 3500.5, text: 'Le plus grand des montants renseignés de chaque ligne.' }],
    },
    ...over,
  };
};

const register = (): RiskRegister => ({
  configured: true,
  issues: [],
  types: [{ typeKey: 'risque', label: 'Risque' }],
  typeKey: 'risque',
  scope: 'all',
  rows: [
    {
      id: 'r1',
      ref: 'R-1',
      title: 'Retard =1+1',
      typeKey: 'risque',
      state: 'ouvert',
      stateLabel: 'Ouvert',
      category: 'active',
      probability: { key: 'p', label: 'Probable', rank: 3 },
      impact: { key: 'f', label: 'Fort', rank: 3 },
      rated: true,
      score: 9,
      level: { key: 'h', label: 'Élevé', color: null },
      owner: 'Alex',
      treatment: [{ key: 'plan', label: 'Plan', value: 'Relancer' }],
    },
  ],
  matrix: null,
  legend: [],
  explanations: [],
  treatmentColumns: [{ key: 'plan', label: 'Plan' }],
  ownerLabel: 'Responsable',
  scoreLabel: 'Criticité',
});

const tableOf = (doc: PrintDocument, heading: RegExp) => {
  const i = doc.tables.findIndex((t) => heading.test(t.heading ?? ''));
  expect(i, `tableau ${heading}`).toBeGreaterThanOrEqual(0);
  return { i, t: doc.tables[i]! };
};

describe('BAO-8 — document du budget (un seul pour le PDF et le classeur)', () => {
  const input = { summary: summary(), projectName: 'Refonte', projectCode: 'PRJ', today: '2031-02-01', footer: 'Produit par Project OS' };

  it('blocs dans l’ordre ; titre ; A4 paysage ; aucun risque sans registre fourni', () => {
    const { doc } = budgetExportDocument(input);
    expect(doc.title).toBe('Budget — PRJ — Refonte');
    expect(doc.subtitle).toBe('Situation au 01/02/2031');
    expect(doc.orientation).toBe('landscape');
    expect(doc.tables.map((t) => t.heading?.replace(/ \(\d+\)$/, ''))).toEqual([
      'Chiffres du budget',
      'Prévision',
      'Alertes',
      'Par année',
      'Par nature',
      'Par catégorie',
      'Par état',
      'Lignes',
      'Comment ces résultats sont calculés',
    ]);
    expect(JSON.stringify(doc)).not.toContain('Risque');
  });

  it('chaque montant : texte mis en forme pour le PDF, nombre pour le classeur (même cellule)', () => {
    const { doc, typed } = budgetExportDocument(input);
    const { i, t } = tableOf(doc, /^Lignes/);
    const planned = t.columns.indexOf('Prévu');
    const date = t.columns.indexOf('Date');
    const title = t.columns.indexOf('Objet');
    expect(t.rows[0]![planned]).toBe(`${formatAmount(1500)} €`);
    expect(typed.tables[i]![0]![planned]).toEqual({ kind: 'amount', value: 1500 });
    expect(t.rows[0]![date]).toBe('12/03/2027');
    expect(typed.tables[i]![0]![date]).toEqual({ kind: 'date', value: '2027-03-12' });
    // Sans date : « — » en texte, aucune valeur typée.
    expect(t.rows[1]![date]).toBe('—');
    expect(typed.tables[i]![1]![date]).toBeNull();
    // Libellé : texte, même « =1+1 ».
    expect(t.rows[1]![title]).toBe('=1+1');
    expect(typed.tables[i]![1]![title]).toBeNull();
    // Engagé non renseigné : « — », jamais 0.
    expect(t.rows[1]![t.columns.indexOf('Engagé')]).toBe('—');
    expect(typed.tables[i]![1]![t.columns.indexOf('Engagé')]).toBeNull();
    // Reste à engager et reste à payer côte à côte, sous ces noms (Q4, en attendant) ; atterrissage calculé (Q1).
    const toCommit = t.columns.indexOf('Reste à engager');
    expect(t.columns[toCommit + 1]).toBe('Reste à payer');
    expect(t.columns).toContain('Atterrissage');
    expect(t.columns.join('|')).not.toMatch(/Reste à faire|Reste à réaliser|Atterrissage saisi/);
  });

  it('typé partout où le texte est un montant ; mêmes dimensions que les tableaux', () => {
    const { doc, typed } = budgetExportDocument({ ...input, risks: [register()] });
    expect(typed.currency).toBe('€');
    expect(typed.tables).toHaveLength(doc.tables.length);
    doc.tables.forEach((t, ti) => {
      expect(typed.tables[ti]!).toHaveLength(t.rows.length);
      t.rows.forEach((r, ri) => {
        expect(typed.tables[ti]![ri]!).toHaveLength(r.length);
        r.forEach((cell, ci) => {
          const v = typed.tables[ti]![ri]![ci];
          if (/^−?[\d\u00a0]+(,\d+)? €$/.test(cell)) expect(v, `${t.heading} ${ri}:${ci} « ${cell} »`).toMatchObject({ kind: 'amount' });
          if (v?.kind === 'amount') expect(cell).toBe(`${formatAmount(v.value)} €`);
          if (v === null) expect(cell).not.toMatch(/ €$/);
        });
      });
    });
  });

  it('classeur du budget : somme de la colonne « Prévu » des lignes (faite par l’essai) = total prévu', () => {
    const { doc, typed } = budgetExportDocument(input);
    const wb = printWorkbook(doc, 'Budget', typed);
    const sheet = partOf(wb.parts, 'xl/worksheets/sheet1.xml');
    const rows = readSheet(sheet, [], dateStyles(partOf(wb.parts, 'xl/styles.xml')), false).records.map((r) => r.cells);
    const head = rows.findIndex((r) => r[0] === 'Réf.' && r.includes('Prévu'));
    const col = rows[head]!.indexOf('Prévu');
    const values = rows.slice(head + 1, head + 1 + 2).map((r) => Number(r[col]));
    expect(values.reduce((a, b) => a + b, 0)).toBe(summary().totals.planned);
    expect(rows[head + 1]![rows[head]!.indexOf('Date')]).toBe('2027-03-12');
    expect(sheet).not.toMatch(/<f[\s>/]/);
  });

  it('PDF : le même document (texte mis en forme), « =1+1 » échappé en texte', () => {
    const { doc } = budgetExportDocument(input);
    const html = printHtml(doc);
    expect(html).toContain(`${formatAmount(3500.5)} €`);
    expect(html).toContain('=1+1');
  });

  it('risques fournis : un tableau par registre, après les blocs du budget ; criticité en texte', () => {
    const { doc, typed } = budgetExportDocument({ ...input, risks: [register()] });
    const last = doc.tables[doc.tables.length - 1]!;
    expect(last.heading).toBe('Risques — Risque (1)');
    expect(last.columns).toEqual(['Réf.', 'Titre', 'Niveau', 'Criticité', 'Responsable', 'État', 'Plan']);
    expect(last.rows[0]).toEqual(['R-1', 'Retard =1+1', 'Élevé', '9', 'Alex', 'Ouvert', 'Relancer']);
    expect(typed.tables[doc.tables.length - 1]![0]!.every((c) => c === null)).toBe(true);
  });

  it('les colonnes de prévision suivent la règle unique de l’écran (`outlookColumns`, `hasLineDates`)', () => {
    const s = summary({ outlook: { ...summary().outlook!, totals: { forecast: 1, toCommit: null, toPay: 2, variance: null } } });
    expect(outlookColumns(s).map((c) => c.label)).toEqual(['Atterrissage', 'Reste à payer']);
    const { doc } = budgetExportDocument({ ...input, summary: s });
    const cols = tableOf(doc, /^Lignes/).t.columns;
    expect(cols).not.toContain('Reste à engager');
    expect(cols).toContain('Reste à payer');
    const noDates = summary({ lines: summary().lines.map((l) => ({ ...l, date: null, year: null })) });
    expect(hasLineDates(noDates)).toBe(false);
    expect(tableOf(budgetExportDocument({ ...input, summary: noDates }).doc, /^Lignes/).t.columns).not.toContain('Date');
  });

  it('budget non configuré : un seul tableau qui le dit', () => {
    const { doc } = budgetExportDocument({ ...input, summary: { ...summary(), configured: false, explanations: [{ key: 'x', label: 'x', value: null, text: 'Budget non configuré.' }] } });
    expect(doc.tables).toHaveLength(1);
    expect(doc.tables[0]!.rows).toEqual([['Budget non configuré.']]);
  });
});
