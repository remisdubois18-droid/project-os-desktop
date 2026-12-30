/**
 * BAO-8 étape 4, sous-étape 4c-2 (D-269 à D-271, réponses 22 à 24 ; recalage D-273, B1.1) — plusieurs années branchées sur le
 * budget : `computeBudget` lit la fin, la répartition et l'`extra` daté ; rangées « Par année » (années, « Non réparti »,
 * « Année non connue », « Sans année ») ; signal de la répartition sur la ligne ; export (document du PDF et du classeur).
 * Valeurs écrites À LA MAIN d'après les cas chiffrés de la fiche (`docs/chantiers/BAO-8-BUDGET-COMPLET.md`).
 *
 * Fuseau forcé à UTC−3 le temps de l'essai (restauré ensuite).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BudgetExtra, BudgetOutlookGroup, BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { budgetExportDocument, computeBudget, elsewhereText, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

let savedTz: string | undefined;
beforeAll(() => {
  savedTz = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
});
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

function method(): MethodDefinition {
  const def = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.annees.budget', version: '1.0.0' });
  const block = def.modules!.finance as { budget: { types: Record<string, unknown>[] } };
  block.budget.types[0]!.dateField = 'date_commande';
  return def;
}
const DEF = method();

function item(ref: string, fields: FieldValues, state = 'demande'): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'ligne_budgetaire',
    ref,
    title: `Objet ${ref}`,
    state,
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}

const run = (items: Item[], extra?: BudgetExtra): BudgetSummary => computeBudget(DEF, resolveFinanceConfig(DEF), items, {}, extra);
const rows = (s: BudgetSummary) => s.outlook!.byYear.map((g) => [g.label, g.kind ?? null, g.count, g.totals.planned, g.totals.committed, g.totals.actual]);
const rowOf = (s: BudgetSummary, label: string) => s.outlook!.byYear.find((g) => g.label === label);

/** Ligne 2026-2027, 10 000 € prévus, « 2026 : 8000 ; 2027 : 1000 », 6 000 € commandés, 3 000 € payés. */
const TWO_YEARS = item('B-1', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, repartition_prevue: '2026 : 8000 ; 2027 : 1000' });

describe('rangées « Par année » (4c-2)', () => {
  it('ligne 2026-2027 répartie : 2026 et 2027 ne portent que du prévu ; « Non réparti » 1 000 € ; la ligne entière en « Année non connue »', () => {
    const s = run([TWO_YEARS]);
    expect(rows(s)).toEqual([
      ['2026', 'year', 0, 8000, 0, 0],
      ['2027', 'year', 0, 1000, 0, 0],
      ['Non réparti', 'unallocated', 0, 1000, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 6000, 3000],
    ]);
    const unknown = rowOf(s, 'Année non connue')!;
    // Coût final estimé de la ligne : le commandé (6 000 €) ; restes et écart entiers dans la rangée qui la porte.
    expect([unknown.forecast, unknown.toCommit, unknown.toPay, unknown.variance]).toEqual([6000, 4000, 3000, 4000]);
    expect([rowOf(s, '2026')!.forecast, rowOf(s, '2026')!.toCommit, rowOf(s, '2026')!.toPay, rowOf(s, '2026')!.variance]).toEqual([0, 0, 0, 0]);
    expect(s.lines[0]).toMatchObject({ endDate: '2027-06-30', endYear: 2027, plannedUnallocated: 1000, plannedSplitIssue: null });
  });

  it('ligne 2026-2027 sans répartition : tout le prévu en « Non réparti », jamais partagé à parts égales', () => {
    const s = run([item('B-1', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 10000, montant_engage: 6000, montant_realise: 6000 })]);
    expect(rows(s)).toEqual([
      ['Non réparti', 'unallocated', 0, 10000, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 6000, 6000],
    ]);
  });

  it('réponse 24 : ligne de 2026 partiellement répartie — 2026 : 4 000 € et Non réparti : 6 000 € ; commandé et payé dans 2026', () => {
    const s = run([item('B-1', { date_commande: '2026-04-15', montant_prevu: 10000, montant_engage: 2000, montant_realise: 500, repartition_prevue: '2026 : 4 000,00 €' })]);
    expect(rows(s)).toEqual([
      ['2026', 'year', 1, 4000, 2000, 500],
      ['Non réparti', 'unallocated', 0, 6000, 0, 0],
    ]);
  });

  it('ligne de 2026 sans répartition : inchangée, tout dans 2026 (aucune rangée nouvelle)', () => {
    const s = run([item('B-1', { date_commande: '2026-04-15', montant_prevu: 10000, montant_engage: 2000, montant_realise: 500 })]);
    expect(rows(s)).toEqual([['2026', 'year', 1, 10000, 2000, 500]]);
  });

  it('réponse 23 : ligne sans date, « 2026 : 6 000 ; 2027 : 4 000 » — années de la répartition ; commandé et payé en « Année non connue » ; pas de « Sans année »', () => {
    const s = run([item('B-1', { montant_prevu: 10000, montant_engage: 1000, montant_realise: 200, repartition_prevue: '2026 : 6 000 ; 2027 : 4 000' })]);
    expect(rows(s)).toEqual([
      ['2026', 'year', 0, 6000, 0, 0],
      ['2027', 'year', 0, 4000, 0, 0],
      ['Non réparti', 'unallocated', 0, 0, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 1000, 200],
    ]);
  });

  it('ligne sans date sans répartition lisible : « Sans année », inchangée ; le signal est dit', () => {
    const s = run([item('B-1', { montant_prevu: 10000, montant_engage: 1000, repartition_prevue: '2026 : 8.000' })]);
    expect(rows(s)).toEqual([['Sans année', null, 1, 10000, 1000, 0]]);
    expect(s.lines[0]!.plannedSplitIssue).toBe('unreadable');
  });

  it('répartition illisible sur une ligne 2026-2027 : tout en « Non réparti », signal « répartition illisible »', () => {
    const s = run([item('B-1', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 10000, repartition_prevue: '2026 : € 8 000' })]);
    expect(rows(s)).toEqual([
      ['Non réparti', 'unallocated', 0, 10000, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 0, 0],
    ]);
    expect(s.lines[0]!.plannedSplitIssue).toBe('unreadable');
    expect(s.outlook!.explanations.find((e) => e.key === 'by_year')!.text).toContain('1 ligne à répartition illisible, non devinée');
  });

  it('répartition supérieure au prévu : « Non réparti » 0, l’écart retiré de la rangée qui porte la ligne (somme égale au prévu)', () => {
    const s = run([item('B-1', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 8500, repartition_prevue: '2026 : 8000 ; 2027 : 1000' })]);
    expect(rows(s)).toEqual([
      ['2026', 'year', 0, 8000, 0, 0],
      ['2027', 'year', 0, 1000, 0, 0],
      ['Non réparti', 'unallocated', 0, 0, 0, 0],
      ['Année non connue', 'unknown_year', 1, -500, 0, 0],
    ]);
    expect(s.lines[0]!.plannedSplitIssue).toBe('over_planned');
  });

  it('prévu négatif d’une ligne sur deux ans (R1.5) : 0 en « Non réparti », le prévu négatif reste avec la ligne ; total inchangé', () => {
    const s = run([item('B-1', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: -500, montant_engage: -100 })]);
    expect(rows(s)).toEqual([
      ['Non réparti', 'unallocated', 0, 0, 0, 0],
      ['Année non connue', 'unknown_year', 1, -500, -100, 0],
    ]);
    expect(s.totals.planned).toBe(-500);
  });

  it('extra daté (calcul pur, aucune pièce datée n’arrive encore au budget) : 2026 commandé 6 000 ; 2027 payé 2 000 ; année non connue payé 1 000', () => {
    const extra: BudgetExtra = {
      lines: {
        'id-B-1': {
          sources: [
            { itemId: 'c1', kind: 'order', amount: 6000, date: '2026-03-10' },
            { itemId: 'f1', kind: 'invoice', amount: 2000, date: '2026-12-20', paidDate: '2027-01-10' },
            { itemId: 'f2', kind: 'invoice', amount: 1000, date: '2026-12-28', paidDate: null },
          ],
        },
      },
    };
    const s = run([TWO_YEARS], extra);
    expect(rows(s)).toEqual([
      ['2026', 'year', 0, 8000, 6000, 0],
      ['2027', 'year', 0, 1000, 0, 2000],
      ['Non réparti', 'unallocated', 0, 1000, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 0, 1000],
    ]);
    // Sous-étape 4c-3 (D-274) : les sources sont rendues entières sur la ligne (avant : leur seul identifiant) ; le filtre d'accès n'y laisse que les pièces lues.
    expect(s.lines[0]!.linked!.sources).toEqual(extra.lines!['id-B-1']!.sources);
  });

  it('ordre : années croissantes (même hors de la ligne), puis « Non réparti », « Année non connue », « Sans année » ; lignes annulées, non comptées', () => {
    const s = run([
      item('B-1', { montant_prevu: 100 }),
      TWO_YEARS,
      item('B-3', { date_commande: '2025-05-05', montant_prevu: 50 }),
      item('B-4', { date_commande: '2024-05-05', fin_ligne: '2025-01-01', montant_prevu: 999, repartition_prevue: '2024 : 999' }, 'annulee'),
    ]);
    expect(s.outlook!.byYear.map((g) => g.label)).toEqual(['2025', '2026', '2027', 'Non réparti', 'Année non connue', 'Sans année']);
  });
});

describe('égalité : pour chaque colonne, la somme des rangées égale les totaux du projet (B1.1)', () => {
  const items = [
    TWO_YEARS,
    item('B-2', { date_commande: '2026-04-15', montant_prevu: 10000, montant_engage: 12000, montant_realise: 500, repartition_prevue: '2026 : 4 000,00 €' }),
    item('B-3', { montant_prevu: 10000, montant_engage: 1000, montant_realise: 200, repartition_prevue: '2026 : 6 000 ; 2027 : 4 000' }),
    item('B-4', { montant_prevu: 700, montant_realise: 900 }),
    item('B-5', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 8500, repartition_prevue: '2026 : 8000 ; 2027 : 1000' }),
    item('B-6', { date_commande: '2026-02-01', fin_ligne: '2028-06-30', montant_prevu: -500, montant_engage: -100, repartition_prevue: 'illisible' }),
    item('B-7', { date_commande: '2027-03-01', montant_prevu: 300, montant_engage: 300, montant_realise: 300, repartition_prevue: '2027 : 12 000' }),
    item('B-8', { date_commande: '2026-02-01', montant_prevu: 5000 }, 'annulee'),
  ];
  const s = run(items);
  const sum = (key: (g: BudgetOutlookGroup) => number | null) => s.outlook!.byYear.reduce((t, g) => Math.round((t + (key(g) ?? 0)) * 100) / 100, 0);

  it('prévu, commandé, payé, nombre de lignes', () => {
    expect(sum((g) => g.totals.planned)).toBe(s.totals.planned);
    expect(sum((g) => g.totals.committed)).toBe(s.totals.committed);
    expect(sum((g) => g.totals.actual)).toBe(s.totals.actual);
    expect(sum((g) => g.count)).toBe(s.lines.filter((l) => !l.excluded).length);
  });

  it('coût final estimé, reste à commander, reste à payer, écart', () => {
    const t = s.outlook!.totals;
    expect(sum((g) => g.forecast)).toBe(t.forecast);
    expect(sum((g) => g.toCommit)).toBe(t.toCommit);
    expect(sum((g) => g.toPay)).toBe(t.toPay);
    expect(sum((g) => g.variance)).toBe(t.variance);
  });

  it('les rangées nées de la seule répartition ne portent que du prévu', () => {
    for (const g of s.outlook!.byYear.filter((x) => x.count === 0)) {
      expect([g.label, g.totals.committed, g.totals.actual, g.forecast, g.toCommit, g.toPay, g.variance]).toEqual([g.label, 0, 0, 0, 0, 0, 0]);
    }
  });
});

describe('un payé plus grand que le coût final de son année (D-1412)', () => {
  const invoice = (line: string, amount: number, paidDate: string) => ({ [`id-${line}`]: { sources: [{ itemId: `f-${line}`, kind: 'invoice' as const, amount, date: paidDate, paidDate }] } });
  const A = item('B-1', { date_commande: '2026-03-01', montant_prevu: 15000, montant_realise: 15000 });
  const B = item('B-2', { date_commande: '2027-02-01', montant_prevu: 8000, montant_realise: 8000 });
  const told = (s: BudgetSummary) => s.outlook!.byYear.map((g) => [g.label, g.totals.actual, g.forecast, elsewhereText(g, 'actual', (n) => `${n} €`)]);

  it('la rangée dit d’où vient l’écart ; les sommes ne changent pas', () => {
    const s = run([A, B], { lines: { ...invoice('B-1', 15000, '2026-05-01'), ...invoice('B-2', 8000, '2026-12-15') } });
    expect(told(s)).toEqual([['2026', 23000, 15000, 'dont 8000 € pour des lignes de 2027'], ['2027', 0, 8000, null]]);
    expect(s.outlook!.explanations.find((e) => e.key === 'by_year')!.text).toMatch(/même quand elle est commandée ou payée une autre année\.$/);
    const { doc } = budgetExportDocument({ summary: s, projectName: 'Refonte', projectCode: 'PRJ', today: '2026-06-01', footer: '' });
    const years = doc.tables.find((t) => /^Par année/.test(t.heading ?? ''))!;
    expect(years.columns.at(-1)).toBe('Lignes d’une autre année');
    expect(years.rows.map((r) => r.at(-1)!.replace(/\s/g, ' '))).toEqual(['Montant payé : dont 8 000,00 € pour des lignes de 2027', '—']);
  });
  it('rien n’est dit quand le coût final couvre le payé, et la colonne du fichier n’existe pas', () => {
    const s = run([{ ...A, fields: { ...A.fields, montant_realise: 2000 } }, B], { lines: { ...invoice('B-1', 2000, '2026-05-01'), ...invoice('B-2', 8000, '2026-12-15') } });
    expect(told(s).map((r) => r[3])).toEqual([null, null]);
    const { doc } = budgetExportDocument({ summary: s, projectName: 'Refonte', projectCode: 'PRJ', today: '2026-06-01', footer: '' });
    expect(doc.tables.find((t) => /^Par année/.test(t.heading ?? ''))!.columns).not.toContain('Lignes d’une autre année');
  });
  it('plusieurs origines, ligne sur plusieurs années, ligne sans date', () => {
    const C = item('B-3', { date_commande: '2028-02-01', montant_prevu: 500, montant_realise: 500 });
    const D = item('B-4', { montant_prevu: 700, montant_realise: 700 });
    expect(told(run([B, C], { lines: { ...invoice('B-2', 8000, '2026-12-15'), ...invoice('B-3', 500, '2026-12-15') } }))[0]).toEqual(['2026', 8500, 0, 'pour des lignes d’autres années']);
    expect(told(run([TWO_YEARS], { lines: invoice('B-1', 3000, '2026-12-15') }))[0]).toEqual(['2026', 3000, 0, 'pour des lignes d’année non connue']);
    expect(told(run([D], { lines: invoice('B-4', 700, '2026-12-15') }))[0]).toEqual(['2026', 700, 0, 'pour des lignes sans date']);
    // Un avoir de l'année rend la part des autres lignes plus grande que le total.
    const less = { ...A, fields: { ...A.fields, montant_prevu: 0, montant_realise: -3000 } };
    expect(told(run([less, B], { lines: invoice('B-2', 8000, '2026-12-15') }))[0]).toEqual(['2026', 5000, 0, 'y compris 8000 € pour des lignes de 2027']);
  });
});

describe('explication « Ventilation par année » réécrite', () => {
  it('ne dit plus « une dépense sur deux ans se saisit en deux lignes » ; dit la règle et la limite des pièces datées', () => {
    const text = run([TWO_YEARS]).outlook!.explanations.find((e) => e.key === 'by_year')!.text;
    expect(text).not.toContain('deux lignes');
    expect(text).toContain('« Non réparti »');
    expect(text).toContain('« Année non connue »');
    expect(text).toContain('les pièces d’achat liées et datées vont à leur année : une commande à l’année de sa date, une facture au payé de l’année de sa date de paiement, une facture sans date de paiement dans aucune année');
    expect(text).toContain('Pour chaque colonne, la somme des rangées égale les totaux.');
  });
});

describe('export (PDF et classeur, un seul document)', () => {
  const doc = (s: BudgetSummary) => budgetExportDocument({ summary: s, projectName: 'Refonte', projectCode: 'PRJ', today: '2026-06-01', footer: 'Produit par Project OS' });
  const table = (d: ReturnType<typeof doc>, heading: RegExp) => {
    const i = d.doc.tables.findIndex((t) => heading.test(t.heading ?? ''));
    expect(i).toBeGreaterThanOrEqual(0);
    return { t: d.doc.tables[i]!, typed: d.typed.tables[i]! };
  };

  it('« Par année » : mêmes rangées qu’à l’écran ; années en nombres, « Non réparti » et « Année non connue » en texte', () => {
    const d = doc(run([TWO_YEARS]));
    const { t, typed } = table(d, /^Par année/);
    expect(t.rows.map((r) => r[0])).toEqual(['2026', '2027', 'Non réparti', 'Année non connue']);
    expect(typed.map((r) => r?.[0] ?? null)).toEqual([{ kind: 'number', value: 2026 }, { kind: 'number', value: 2027 }, null, null]);
  });

  it('lignes : colonne « Fin de la ligne » (date) et signal de la répartition dans « Alerte »', () => {
    const s = run([TWO_YEARS, item('B-2', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 8500, montant_engage: 9000, repartition_prevue: '2026 : 8000 ; 2027 : 1000' }), item('B-3', { date_commande: '2026-02-01', montant_prevu: 1, repartition_prevue: '2026 : 8.000' })]);
    const d = doc(s);
    const { t, typed } = table(d, /^Lignes/);
    const end = t.columns.indexOf('Fin de la ligne');
    const alert = t.columns.indexOf('Alerte');
    expect(end).toBe(t.columns.indexOf('Année') + 1);
    expect(t.rows.map((r) => r[end])).toEqual(['30/06/2027', '30/06/2027', '—']);
    expect(typed[0]![end]).toEqual({ kind: 'date', value: '2027-06-30' });
    expect(t.rows.map((r) => r[alert])).toEqual(['—', 'Répartition supérieure au prévu de 500,00 € ; Dépassement (commandé)', 'Répartition illisible']);
  });

  it('sans aucune fin de ligne : pas de colonne « Fin de la ligne » (export d’avant 4c inchangé)', () => {
    const { t } = table(doc(run([item('B-1', { date_commande: '2026-04-15', montant_prevu: 10 })])), /^Lignes/);
    expect(t.columns).not.toContain('Fin de la ligne');
  });
});

/* ------------------------------------------------------------------ reprise des mineurs (D-274, session commune budget) */

describe('rangée « Non réparti » à 0 (fige l’existant, D-274 question 1)', () => {
  /** Prévu entièrement réparti : 10 000 € = 8 000 € + 2 000 €. */
  const FULL = item('B-1', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 10000, repartition_prevue: '2026 : 8000 ; 2027 : 2000' });

  it('écran : la rangée existe, 0 ligne, trois sommes nulles ; la somme des rangées égale le total', () => {
    const s = run([FULL]);
    expect(rows(s)).toEqual([
      ['2026', 'year', 0, 8000, 0, 0],
      ['2027', 'year', 0, 2000, 0, 0],
      ['Non réparti', 'unallocated', 0, 0, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 0, 0],
    ]);
    expect(s.lines[0]).toMatchObject({ plannedUnallocated: 0, plannedSplitIssue: null });
    const sum = s.outlook!.byYear.reduce((t, g) => t + g.totals.planned, 0);
    expect(sum).toBe(s.totals.planned);
    expect(s.totals.planned).toBe(10000);
  });

  it('export : même liste de rangées, « Non réparti » à 0 présent et en texte', () => {
    const d = budgetExportDocument({ summary: run([FULL]), projectName: 'Refonte', projectCode: 'PRJ', today: '2026-06-01', footer: 'Produit par Project OS' });
    const i = d.doc.tables.findIndex((t) => /^Par année/.test(t.heading ?? ''));
    const t = d.doc.tables[i]!;
    expect(t.rows.map((r) => r[0])).toEqual(['2026', '2027', 'Non réparti', 'Année non connue']);
    const col = t.columns.indexOf('Lignes');
    expect(t.rows[2]![col]).toBe('0');
    expect(d.typed.tables[i]![2]![0]).toBeNull();
    expect(d.typed.tables[i]![2]![col]).toEqual({ kind: 'number', value: 0 });
  });
});

describe('colonne de l’année à l’export (D-274)', () => {
  const doc = (s: BudgetSummary) => budgetExportDocument({ summary: s, projectName: 'Refonte', projectCode: 'PRJ', today: '2026-06-01', footer: 'Produit par Project OS' });
  const table = (d: ReturnType<typeof doc>, heading: RegExp) => {
    const i = d.doc.tables.findIndex((t) => heading.test(t.heading ?? ''));
    expect(i).toBeGreaterThanOrEqual(0);
    return { t: d.doc.tables[i]!, typed: d.typed.tables[i]! };
  };

  it('ligne sur deux ans : « Année » est l’année de sa date, en nombre ; la rangée qui la porte est « Année non connue » (son prévu est dans 2026 et 2027)', () => {
    const d = doc(run([TWO_YEARS, item('B-2', { date_commande: '2026-12-31', montant_prevu: 5 })]));
    const { t, typed } = table(d, /^Lignes/);
    const year = t.columns.indexOf('Année');
    expect(t.rows.map((r) => r[year])).toEqual(['2026', '2026']);
    expect(typed.map((r) => r?.[year])).toEqual([{ kind: 'number', value: 2026 }, { kind: 'number', value: 2026 }]);
    const by = table(d, /^Par année/);
    // Une ligne d'une seule année est portée par son année ; la ligne sur deux ans par « Année non connue » (une ligne dans chaque).
    expect(by.t.rows.map((r) => [r[0], r[by.t.columns.indexOf('Lignes')]])).toEqual([['2026', '1'], ['2027', '0'], ['Non réparti', '0'], ['Année non connue', '1']]);
  });

  it('ligne sans date : « — », typée null ; la rangée « Par année » est « Sans année » (texte), l’année d’une ligne datée en nombre', () => {
    const d = doc(run([item('B-1', { montant_prevu: 5 }), item('B-2', { date_commande: '2026-03-01', montant_prevu: 7 })]));
    const { t, typed } = table(d, /^Lignes/);
    const year = t.columns.indexOf('Année');
    expect(t.rows.map((r) => r[year])).toEqual(['—', '2026']);
    expect(typed.map((r) => r?.[year])).toEqual([null, { kind: 'number', value: 2026 }]);
    const by = table(d, /^Par année/);
    expect(by.t.rows.map((r) => r[0])).toEqual(['2026', 'Sans année']);
    expect(by.typed.map((r) => r?.[0])).toEqual([{ kind: 'number', value: 2026 }, null]);
  });
});
