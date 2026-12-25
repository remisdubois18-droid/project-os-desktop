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
import type { MethodDefinition } from '../../src/core/contracts/method';
import { displayValue } from '../../src/core/domain/fields';
import type { PrintDocument } from '../../src/core/documents/print-html';
import { printHtml } from '../../src/core/documents/print-html';
import { amountFormatCode, printWorkbook, type PrintWorkbookTyped } from '../../src/core/documents/print-workbook';
import { budgetExportDocument, hasLineDates, outlookColumns } from '../../src/core/finance/budget-export';
import { formatMoney } from '../../src/core/finance/format';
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
        ['=1+1', '12/03/2027', '1 500,50 €', '25 %'],
        ['Licences', '—', '2 000,00 €', '—'],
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

  it('nombre (m2, D-267) : nombre au style général, sans format de devise ; non fini refusé', () => {
    const typed: PrintWorkbookTyped = { currency: '€', tables: [[[null, null, { kind: 'number', value: 9 }, { kind: 'number', value: 2027 }]]] };
    const wb = printWorkbook(tinyDoc(), 'Budget', typed);
    const styles = partOf(wb.parts, 'xl/styles.xml');
    const cells = cellsOf(partOf(wb.parts, 'xl/worksheets/sheet1.xml'));
    for (const [ref, v] of [['C5', '9'], ['D5', '2027']] as const) {
      const c = cells.get(ref)!;
      expect(c.t, ref).toBeNull();
      expect(c.v, ref).toBe(v);
      expect(formatOf(styles, c.s), ref).toBe('General');
    }
    // Style écrit, jamais déduit : la cellule porte exactement le style général (0).
    const sheet = partOf(wb.parts, 'xl/worksheets/sheet1.xml');
    expect(sheet).toContain('<c r="C5" s="0"><v>9</v></c>');
    expect(sheet).toContain('<c r="D5" s="0"><v>2027</v></c>');
    const bad: PrintWorkbookTyped = { currency: '€', tables: [[[null, null, { kind: 'number', value: Number.POSITIVE_INFINITY }, null]]] };
    expect(() => printWorkbook(tinyDoc(), 'Budget', bad)).toThrow(/nombre fini/);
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
      alerts: [{ level: 'warning', message: 'Le coût final estimé dépasse l’enveloppe.' }],
      explanations: [{ key: 'forecast', label: 'Coût final estimé', value: 3500.5, text: 'Valeur saisie, sinon commandé, sinon devis, sinon prévu, jamais moins que le payé.' }],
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
      opportunity: false,
      categoryLabel: null,
      cost: null,
      delay: null,
      proximity: null,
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
      'Par statut',
      'Lignes',
      'Comment ces résultats sont calculés',
    ]);
    expect(JSON.stringify(doc)).not.toContain('Risque');
  });

  it('PDF : ni colonne vide pour toutes les lignes, ni « Type » unique ; les montants restent, et le classeur garde tout (registres-4)', () => {
    const { doc } = budgetExportDocument(input);
    const { t } = tableOf(doc, /^Lignes/);
    const empty = ['Type', 'Origine du coût final estimé', 'Dépassement du commandé', 'Cause du dépassement', 'Coût du dépassement', 'Origine du coût du dépassement', 'Dépassement vu', 'Alerte'];
    const printed = printHtml({ ...doc, tables: [t] });
    const heads = [...printed.matchAll(/<th>([^<]*)<\/th>/g)].map((m) => m[1]!);
    expect(heads).toEqual(t.columns.filter((c) => !empty.includes(c)));
    expect(printed.match(/<td/g)).toHaveLength(heads.length * t.rows.length);
    const sheet = printWorkbook(doc, 'Budget').parts.find((p) => p.name === 'xl/worksheets/sheet1.xml')!.text;
    for (const c of empty) expect(sheet).toContain(c);
    // Payé non suivi : la colonne reste, avec « — » partout (D-269).
    const none = summary();
    none.lines = none.lines.map((l) => ({ ...l, actual: null }));
    const kept = tableOf(budgetExportDocument({ ...input, summary: none }).doc, /^Lignes/).t;
    expect(kept.skip).not.toContain(kept.columns.indexOf('Réalisé'));
    // Deux types de ligne : « Type » distingue de nouveau les lignes.
    const two = tableOf(budgetExportDocument({ ...input, summary: { ...summary(), types: [...summary().types, { typeKey: 'autre', label: 'Autre' }] } }).doc, /^Lignes/).t;
    expect(two.skip).not.toContain(two.columns.indexOf('Type'));
  });

  it('chaque montant : texte mis en forme pour le PDF, nombre pour le classeur (même cellule)', () => {
    const { doc, typed } = budgetExportDocument(input);
    const { i, t } = tableOf(doc, /^Lignes/);
    const planned = t.columns.indexOf('Prévu');
    const date = t.columns.indexOf('Date');
    const title = t.columns.indexOf('Objet');
    expect(t.rows[0]![planned]).toBe(`${formatMoney(1500)} €`);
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
    // Reste à commander et reste à payer côte à côte, sous ces noms (D-269, D-270) ; coût final estimé et son origine.
    const toCommit = t.columns.indexOf('Reste à commander');
    expect(toCommit).toBeGreaterThan(0);
    expect(t.columns[toCommit + 1]).toBe('Reste à payer');
    expect(t.columns).toContain('Coût final estimé');
    expect(t.columns).toContain('Origine du coût final estimé');
    expect(t.columns.join('|')).not.toMatch(/Reste à faire|Reste à réaliser|Reste à engager|tterrissage/);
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
          if (v?.kind === 'amount') expect(cell).toBe(`${formatMoney(v.value)} €`);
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
    expect(html).toContain(`${formatMoney(3500.5)} €`);
    expect(html).toContain('=1+1');
  });

  it('risques fournis : un tableau par registre, après les blocs du budget ; criticité en nombre, le reste en texte', () => {
    const { doc, typed } = budgetExportDocument({ ...input, risks: [register()] });
    const last = doc.tables[doc.tables.length - 1]!;
    expect(last.heading).toBe('Risques — Risque (1)');
    expect(last.columns).toEqual(['Réf.', 'Titre', 'Niveau', 'Criticité', 'Responsable', 'Statut', 'Plan']);
    expect(last.rows[0]).toEqual(['R-1', 'Retard =1+1', 'Élevé', '9', 'Alex', 'Ouvert', 'Relancer']);
    expect(typed.tables[doc.tables.length - 1]![0]).toEqual([null, null, null, { kind: 'number', value: 9 }, null, null, null]);
  });

  it('les colonnes de prévision suivent la règle unique de l’écran (`outlookColumns`, `hasLineDates`)', () => {
    const s = summary({ outlook: { ...summary().outlook!, totals: { forecast: 1, toCommit: null, toPay: 2, variance: null } } });
    // Étape 4 (D-269) : le reste à commander reste montré (« — ») même qu'aucun type ne le mesure ; l'écart, non.
    expect(outlookColumns(s).map((c) => c.label)).toEqual(['Coût final estimé', 'Reste à commander', 'Reste à payer']);
    const { doc } = budgetExportDocument({ ...input, summary: s });
    const cols = tableOf(doc, /^Lignes/).t.columns;
    expect(cols).toContain('Reste à commander');
    expect(cols).not.toContain('Écart au coût final estimé');
    expect(cols).toContain('Reste à payer');
    const noDates = summary({ lines: summary().lines.map((l) => ({ ...l, date: null, year: null })) });
    expect(hasLineDates(noDates)).toBe(false);
    expect(tableOf(budgetExportDocument({ ...input, summary: noDates }).doc, /^Lignes/).t.columns).not.toContain('Date');
  });

  it('chaque cellule garde son type (m2, D-267) : nombre de lignes et année en nombres, « Sans année » en texte', () => {
    const { doc, typed } = budgetExportDocument(input);
    for (const h of [/^Par année/, /^Par nature/, /^Par catégorie/, /^Par statut/]) {
      const { i, t } = tableOf(doc, h);
      const c = t.columns.indexOf('Lignes');
      t.rows.forEach((r, ri) => expect(typed.tables[i]![ri]![c], `${t.heading} ${ri}`).toEqual({ kind: 'number', value: Number(r[c]) }));
    }
    const years = tableOf(doc, /^Par année/);
    expect(typed.tables[years.i]![0]![0]).toEqual({ kind: 'number', value: 2027 });
    expect(years.t.rows[1]![0]).toBe('Sans année');
    expect(typed.tables[years.i]![1]![0]).toBeNull();
    // Nature : libellé, reste du texte.
    expect(typed.tables[tableOf(doc, /^Par nature/).i]![0]![0]).toBeNull();
    const lines = tableOf(doc, /^Lignes/);
    const year = lines.t.columns.indexOf('Année');
    expect(typed.tables[lines.i]![0]![year]).toEqual({ kind: 'number', value: 2027 });
    expect(lines.t.rows[1]![year]).toBe('—');
    expect(typed.tables[lines.i]![1]![year]).toBeNull();
  });

  it('risques : l’échéance (champ date) en date, un champ nombre en nombre, un texte reste du texte, selon la méthode', () => {
    const reg = register();
    reg.treatmentColumns = [{ key: 'plan', label: 'Plan' }, { key: 'echeance', label: 'Échéance du traitement' }, { key: 'cout', label: 'Coût estimé' }, { key: 'note', label: 'Note' }];
    reg.rows[0]!.treatment = [
      { key: 'plan', label: 'Plan', value: 'Relancer' },
      { key: 'echeance', label: 'Échéance du traitement', value: '05/11/2026' },
      { key: 'cout', label: 'Coût estimé', value: displayValue({ key: 'cout', label: 'Coût estimé', type: 'number' }, 12.5) },
      // Champ texte qui ressemble à une date et à un nombre : reste du texte.
      { key: 'note', label: 'Note', value: '05/11/2026' },
    ];
    reg.rows.push({ ...reg.rows[0]!, id: 'r2', ref: 'R-2', score: null, treatment: [] });
    const method = {
      objectTypes: [
        {
          key: 'risque',
          label: 'Risque',
          fields: [
            { key: 'plan', label: 'Plan', type: 'longtext' },
            { key: 'echeance', label: 'Échéance du traitement', type: 'date' },
            { key: 'cout', label: 'Coût estimé', type: 'number' },
            { key: 'note', label: 'Note', type: 'text' },
          ],
        },
      ],
    } as unknown as MethodDefinition;
    const { doc, typed } = budgetExportDocument({ ...input, risks: [reg], method });
    const ti = doc.tables.length - 1;
    const t = doc.tables[ti]!;
    expect(t.rows[0]!.slice(-4)).toEqual(['Relancer', '05/11/2026', '12,5', '05/11/2026']);
    expect(typed.tables[ti]![0]!.slice(-4)).toEqual([null, { kind: 'date', value: '2026-11-05' }, { kind: 'number', value: 12.5 }, null]);
    // Sans valeur : « — » et aucune valeur typée ; criticité absente : texte.
    expect(t.rows[1]!.slice(-4)).toEqual(['—', '—', '—', '—']);
    expect(typed.tables[ti]![1]!.every((c) => c === null)).toBe(true);
    // Sans méthode fournie : tout le traitement reste du texte.
    const bare = budgetExportDocument({ ...input, risks: [reg] });
    expect(bare.typed.tables[ti]![0]!.slice(-4)).toEqual([null, null, null, null]);
    // Relu par le lecteur du produit : l'échéance revient en date, la criticité et le coût en nombres.
    const wb = printWorkbook(doc, 'Budget', typed);
    const rows = readSheet(partOf(wb.parts, 'xl/worksheets/sheet1.xml'), [], dateStyles(partOf(wb.parts, 'xl/styles.xml')), false).records.map((r) => r.cells);
    expect(rows.find((r) => r[0] === 'R-1')).toEqual(['R-1', 'Retard =1+1', 'Élevé', '9', 'Alex', 'Ouvert', 'Relancer', '2026-11-05', '12.5', '05/11/2026']);
  });

  it('injection (m6) : un libellé HTML hostile ne passe pas dans le PDF ; une formule saisie reste du texte dans le classeur', () => {
    const hostile = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>'];
    const formulas = ['+33', '-5', '@SUM(A1)', "=cmd|' /C calc'!A0"];
    const base = summary();
    const titles = [...hostile, ...formulas];
    const s = summary({ lines: titles.map((title, k) => ({ ...base.lines[0]!, id: `x${k}`, ref: `B-${k + 1}`, title, budgetCategoryLabel: title })) });
    const reg = register();
    reg.rows = titles.map((title, k) => ({ ...reg.rows[0]!, id: `r${k}`, ref: `R-${k + 1}`, title, owner: title }));
    const { doc, typed } = budgetExportDocument({ ...input, summary: s, risks: [reg], projectName: hostile[0]! });
    const html = printHtml(doc);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    const wb = printWorkbook(doc, 'Budget', typed);
    const sheet = partOf(wb.parts, 'xl/worksheets/sheet1.xml');
    expect(sheet).not.toMatch(/<f[\s>/]/);
    const cells = [...cellsOf(sheet).values()];
    for (const f of formulas) {
      const found = cells.filter((c) => c.inline === f);
      expect(found.length, f).toBeGreaterThanOrEqual(3);
      expect(found.every((c) => c.t === 'inlineStr' && !c.formula && c.v === null), f).toBe(true);
    }
    const rows = readSheet(sheet, [], dateStyles(partOf(wb.parts, 'xl/styles.xml')), false).records.map((r) => r.cells);
    for (const f of formulas) {
      expect(rows.find((r) => r[0]?.startsWith('B-') && r[1] === f), f).toBeDefined();
      expect(rows.find((r) => r[0]?.startsWith('R-') && r[1] === f && r[4] === f), f).toBeDefined();
    }
  });

  it('budget non configuré : un seul tableau qui le dit', () => {
    const { doc } = budgetExportDocument({ ...input, summary: { ...summary(), configured: false, explanations: [{ key: 'x', label: 'x', value: null, text: 'Budget non configuré.' }] } });
    expect(doc.tables).toHaveLength(1);
    expect(doc.tables[0]!.rows).toEqual([['Budget non configuré.']]);
  });
});
