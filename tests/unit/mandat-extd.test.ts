/**
 * Mandat D-288, tranche x-d (EXT-D4) — règles pures du rapprochement du dossier d'opportunité (`src/core/analyses/opportunity.ts`,
 * `opportunity-print.ts`) : copie des hypothèses tapées et des totaux du budget, rangées et écarts (une seule règle pour l'écran et le
 * PDF), devises différentes sans écart, schéma strict (un dossier d'avant sans rapprochement reste valide), PDF
 * du rapprochement figé. Valeurs écrites à la main, données fictives.
 */
import { describe, expect, it } from 'vitest';
import { parseAnalysisData } from '../../src/core/analyses/model';
import {
  OPPORTUNITY_RECONCILIATION_PROBLEM,
  reconciliationBudgetOf,
  reconciliationOf,
  reconciliationRows,
  type OpportunityData,
  type OpportunityReconciliation,
} from '../../src/core/analyses/opportunity';
import { opportunityPrintDocument } from '../../src/core/analyses/opportunity-print';
import { formatMoney } from '../../src/core/finance/format';

const DOSSIER: OpportunityData = {
  context: 'Portail attendu.',
  options: 'A ou B.',
  risks: 'Retard.',
  recommendation: 'B.',
  matrixId: null,
  currency: '€',
  investment: 12_000,
  years: [
    { gain: 6_000, cost: 500 },
    { gain: 6_000, cost: 500 },
  ],
  rate: null,
};
const BUDGET = { currency: '€', planned: 13_000, committed: 9_000, actual: 4_500, envelope: 15_000, forecast: 13_500 };
const AT = '2026-12-07T10:15:00.000Z';
const euros = (n: number) => `${formatMoney(n)} €`;

describe('rapprochement : copie figée, montants tapés jamais remplacés', () => {
  it('copie des hypothèses (investissement, somme des coûts, devise) et des totaux, avec date et auteur ; le dossier reçu est inchangé', () => {
    const before = structuredClone(DOSSIER);
    const r = reconciliationOf(DOSSIER, BUDGET, AT, 'Marc');
    expect(r).toEqual({
      frozenAt: AT,
      frozenBy: 'Marc',
      currency: '€',
      investment: 12_000,
      costs: 1_000,
      budgetCurrency: '€',
      planned: 13_000,
      envelope: 15_000,
      committed: 9_000,
      actual: 4_500,
      forecast: 13_500,
    });
    expect(DOSSIER).toEqual(before);
  });

  it('rangées : hypothèses sans écart ; budget, réalisé et prévision avec écart à l’investissement (budget − hypothèse) ; non suivi : null', () => {
    const rows = reconciliationRows({ ...reconciliationOf(DOSSIER, { ...BUDGET, committed: null }, AT, 'Marc') });
    expect(rows.map((x) => [x.measure, x.value, x.gap])).toEqual([
      ['investment', 12_000, null],
      ['costs', 1_000, null],
      ['planned', 13_000, 1_000],
      ['envelope', 15_000, 3_000],
      ['committed', null, null],
      ['actual', 4_500, -7_500],
      ['forecast', 13_500, 1_500],
    ]);
  });

  it('devises différentes : aucun écart calculé, rien converti', () => {
    const rows = reconciliationRows(reconciliationOf(DOSSIER, { ...BUDGET, currency: 'CHF' }, AT, 'Marc'));
    expect(rows.every((x) => x.gap === null)).toBe(true);
    expect(rows.find((x) => x.measure === 'planned')!.currency).toBe('CHF');
  });
});

describe('totaux lus du budget (`reconciliationBudgetOf`)', () => {
  type Summary = Parameters<typeof reconciliationBudgetOf>[0];
  const summary = (envelope: { label: string; value: number | null } | null): Summary =>
    ({
      configured: true,
      currency: '€',
      measures: (['planned', 'committed', 'actual'] as const).map((key) => ({ key, available: true })),
      totals: { planned: 2_000, committed: 0, actual: 0 },
      envelope,
    }) as unknown as Summary;

  it('sans enveloppe, ou enveloppe vide : `null` (« non suivi »), jamais 0 ; une enveloppe saisie est copiée', () => {
    expect(reconciliationBudgetOf(summary(null))).toEqual({ currency: '€', planned: 2_000, committed: 0, actual: 0, envelope: null, forecast: null });
    expect(reconciliationBudgetOf(summary({ label: 'Enveloppe', value: null }))!.envelope).toBeNull();
    expect(reconciliationBudgetOf(summary({ label: 'Enveloppe', value: 10_000 }))!.envelope).toBe(10_000);
    const rows = reconciliationRows(reconciliationOf(DOSSIER, reconciliationBudgetOf(summary(null))!, AT, 'Marc'));
    expect(rows.find((x) => x.measure === 'envelope')).toMatchObject({ value: null, gap: null });
  });

  it('méthode sans budget : `null`, rien d’inventé', () => {
    expect(reconciliationBudgetOf({ configured: false } as unknown as Summary)).toBeNull();
  });
});

describe('schéma du dossier', () => {
  it('dossier d’avant (sans la clé) : valide et rendu tel quel ; rapprochement figé accepté ; null accepté', () => {
    const old = parseAnalysisData('opportunity', DOSSIER);
    expect(old).toEqual({ ok: true, data: DOSSIER });
    const r = reconciliationOf(DOSSIER, BUDGET, AT, 'Marc');
    const withR = parseAnalysisData('opportunity', { ...DOSSIER, reconciliation: r });
    expect(withR.ok && (withR.data as OpportunityData).reconciliation).toEqual(r);
    expect(parseAnalysisData('opportunity', { ...DOSSIER, reconciliation: null }).ok).toBe(true);
  });

  it('rapprochement illisible refusé avec une phrase : clé inconnue, date absente, auteur vide, copie négative, montant non fini', () => {
    const r = reconciliationOf(DOSSIER, BUDGET, AT, 'Marc');
    const bad: unknown[] = [
      { ...r, extra: 1 },
      { ...r, frozenAt: 'hier' },
      { ...r, frozenBy: '  ' },
      { ...r, investment: -1 },
      { ...r, planned: Number.POSITIVE_INFINITY },
      { ...r, envelope: '15000' },
    ];
    for (const reconciliation of bad) {
      const v = parseAnalysisData('opportunity', { ...DOSSIER, reconciliation });
      expect(v.ok).toBe(false);
      expect(!v.ok && v.message).toBe(OPPORTUNITY_RECONCILIATION_PROBLEM);
    }
  });
});

describe('PDF du dossier (document imprimable)', () => {
  const doc = (reconciliation: OpportunityReconciliation | null) =>
    opportunityPrintDocument({
      title: 'Dossier',
      archived: false,
      data: { ...DOSSIER, reconciliation },
      projectName: 'Refonte',
      projectCode: null,
      matrix: { status: 'none' },
      footer: 'pied',
    });
  const text = (d: ReturnType<typeof doc>) => JSON.stringify(d.tables);

  it('sans rapprochement : aucune table de plus (dossier d’avant inchangé)', () => {
    expect(text(doc(null))).not.toContain('Rapprochement');
  });

  it('rapprochement figé : tableau des rangées, écarts signés et règle', () => {
    const d = doc(reconciliationOf(DOSSIER, BUDGET, AT, 'Marc'));
    const t = d.tables.find((x) => x.heading?.startsWith('Rapprochement figé le'))!;
    expect(t.columns).toEqual(['Rubrique', 'Mesure', 'Montant', 'Écart à l’investissement']);
    expect(t.rows[2]).toEqual(['Budget approuvé', 'Prévu au budget', euros(13_000), `+${euros(1_000)}`]);
    expect(t.rows[5]).toEqual(['Réalisé et prévision', 'Réalisé (payé)', euros(4_500), `−${euros(7_500)}`]);
    expect(t.rows[t.rows.length - 1]![1]).toContain('Les montants tapés ne sont jamais remplacés.');
  });
});
