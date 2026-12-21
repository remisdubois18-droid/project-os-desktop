/**
 * BAO-8 étape 1 — écran de la prévision (onglet Budget) : modèle du graphique par année, phrase lue par un lecteur
 * d'écran, rendu statique de la section « Prévision », des tableaux par année et par nature, et montage dans l'onglet
 * (ajouts seulement). Le résumé vient du vrai calcul (`computeBudget`), pas d'un objet écrit à la main.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe as group, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, formatAmount, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { describe } from '../../src/renderer/components/chart/model';
import { BudgetOutlookNatures, BudgetOutlookSection, BudgetOutlookYears, budgetYearChartModel, hasLineDates, outlookColumns } from '../../src/renderer/features/finance/BudgetOutlookSection';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8', version: '1.0.0' });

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

const items = [
  item('B-1', { montant_prevu: 1000, montant_engage: 600, montant_realise: 200, date_commande: '2026-12-31', nature: 'investissement' }),
  item('B-2', { montant_prevu: 500, montant_engage: 700, montant_realise: 750, date_commande: '2027-01-01', nature: 'fonctionnement' }),
  item('B-3', { montant_engage: 300 }),
  item('B-4', {}),
];
const s = computeBudget(def, resolveFinanceConfig(def), items, { enveloppe_budgetaire: 2000 });
const eur = (n: number) => `${formatAmount(n)} €`;

group('BAO-8 — modèle du graphique par année', () => {
  it('une catégorie par année, « Sans année » en dernier ; prévu, engagé, réalisé des lignes ; pas de série du coût final estimé', () => {
    const m = budgetYearChartModel(s);
    expect(m.title).toBe('Budget par année');
    expect(m.categories).toEqual(['2026', '2027', 'Sans année']);
    expect(m.series.map((x) => [x.key, x.tone, x.values])).toEqual([
      ['planned', 'planned', [1000, 500, 0]],
      ['committed', 'committed', [600, 700, 300]],
      ['actual', 'actual', [200, 750, 0]],
    ]);
  });

  it('phrase lue : titre, nombre d’années, valeurs de chaque année', () => {
    const phrase = describe(budgetYearChartModel(s));
    expect(phrase.startsWith('Budget par année : 3 années.')).toBe(true);
    expect(phrase).toContain('2027');
    expect(phrase).toContain(eur(750));
  });
});

group('BAO-8 — rendu de la prévision', () => {
  it('section « Prévision » : chiffres, règle écrite et alertes de prévision distinctes', () => {
    const html = renderToStaticMarkup(createElement(BudgetOutlookSection, { summary: s }));
    expect(html).toContain('data-finance="prevision"');
    expect(html).toContain('<h2 id="finance-outlook-title">Prévision</h2>');
    for (const [key, value] of [
      ['forecast', 1650],
      ['to_commit', 400],
      ['to_pay', 700],
      ['forecast_variance', -150],
    ] as const) {
      expect(html).toContain(`data-finance="prevision-${key}"`);
      expect(html).toContain(`${formatAmount(value)} €`);
    }
    // Étape 4 (D-269, D-270) : règle du propriétaire écrite ; enveloppe de 2 000 € non dépassée par 1 650 €.
    expect(html).toContain('Coût final estimé d’une ligne : la valeur saisie, sinon le montant commandé, sinon le montant du devis, sinon le montant prévu, et jamais moins que le montant payé.');
    expect(html).not.toContain('en attendant la décision');
    expect(html).toContain('data-finance="prevision-alertes"');
    expect(html).toContain('Alertes de prévision (1)');
    expect(html).toContain('Coût final estimé au-delà du prévu');
    expect(html.toLowerCase()).not.toContain('atterrissage');
  });

  it('par année et par nature : tableaux avec coût final estimé et restes ; par nature caché sans champ de nature', () => {
    const years = renderToStaticMarkup(createElement(BudgetOutlookYears, { summary: s }));
    expect(years).toContain('data-finance="par-annee"');
    expect(years).toContain('data-chart="budget-annee"');
    expect(years).toContain('Sans année');
    const natures = renderToStaticMarkup(createElement(BudgetOutlookNatures, { summary: s }));
    expect(natures).toContain('data-finance="par-nature"');
    expect(natures).toContain('Investissement');
    expect(natures).toContain('Reste à payer');
    const noNature = { ...s, outlook: { ...s.outlook!, natureConfigured: false } };
    expect(renderToStaticMarkup(createElement(BudgetOutlookNatures, { summary: noNature }))).toBe('');
    // Résumé sans prévision (budget non configuré, ancien serveur) : rien.
    const { outlook: _o, ...without } = s;
    expect(renderToStaticMarkup(createElement(BudgetOutlookSection, { summary: without }))).toBe('');
  });
});

group('BAO-8 — montage dans l’onglet Budget : ajouts seulement', () => {
  const src = fs.readFileSync(cheminDe(new URL('../../src/renderer/features/finance/BudgetTab.tsx', import.meta.url)), 'utf8');
  it('NOV-12 (audit du 21/12) : phrase de tête, alertes puis lignes ; chiffres, prévision, graphique et par année sous « Détail des calculs »', () => {
    const detail = src.indexOf('data-finance="detail-calculs"');
    expect(src.indexOf('<BudgetHeadlineLine')).toBeLessThan(src.indexOf('data-finance="alertes"'));
    expect(src.indexOf('data-finance="alertes"')).toBeLessThan(src.indexOf('aria-labelledby="finance-lines-title" data-finance="lignes"'));
    expect(src.indexOf('aria-labelledby="finance-lines-title" data-finance="lignes"')).toBeLessThan(detail);
    expect(src.indexOf('className="finance-kpis"')).toBeGreaterThan(detail);
    expect(src.indexOf('<BudgetOutlookSection summary={s} />')).toBeGreaterThan(src.indexOf('className="finance-kpis"'));
    expect(src.indexOf('<BudgetOutlookYears summary={s} />')).toBeGreaterThan(src.indexOf('<BudgetChart summary={s} />'));
  });
  it('alertes existantes inchangées : la section des alertes ne lit que summary.alerts', () => {
    const alertes = src.slice(src.indexOf('data-finance="alertes"'), src.indexOf('<BudgetOverrunSection'));
    expect(alertes).not.toContain('outlook');
  });
});

group('BAO-8 — colonnes de prévision : un seul choix, pour les groupes et pour les lignes', () => {
  it('quatre colonnes quand tout est mesuré ; restes toujours montrés (D-269), écart caché sans prévu suivi', () => {
    expect(outlookColumns(s).map((c) => [c.key, c.lineKey, c.label])).toEqual([
      ['forecast', 'forecast', 'Coût final estimé'],
      ['toCommit', 'toCommit', 'Reste à commander'],
      ['toPay', 'toPay', 'Reste à payer'],
      ['variance', 'forecastVariance', 'Écart au coût final estimé'],
    ]);
    const partial = { ...s, outlook: { ...s.outlook!, totals: { ...s.outlook!.totals, toCommit: null, variance: null } } };
    expect(outlookColumns(partial).map((c) => c.key)).toEqual(['forecast', 'toCommit', 'toPay']);
    const { outlook: _o, ...without } = s;
    expect(outlookColumns(without)).toEqual([]);
  });

  it('colonne « Année » des lignes : seulement si une ligne a une date', () => {
    expect(hasLineDates(s)).toBe(true);
    expect(hasLineDates({ ...s, lines: s.lines.map((l) => ({ ...l, date: null, year: null })) })).toBe(false);
    expect(hasLineDates({ ...s, lines: [] })).toBe(false);
    const { outlook: _o, ...without } = s;
    expect(hasLineDates(without)).toBe(false);
  });

  it('BudgetTab ne redéfinit pas le choix des colonnes et n’affiche l’année qu’avec une date', () => {
    const tab = fs.readFileSync(cheminDe(new URL('../../src/renderer/features/finance/BudgetTab.tsx', import.meta.url)), 'utf8');
    expect(tab).toContain('outlookColumns(s)');
    expect(tab).toContain('hasLineDates(s)');
    expect(tab).not.toContain("label: 'Reste à engager'");
  });

  it('BudgetOutlookSection.tsx : guillemets simples comme le reste du renderer (hors attributs JSX)', () => {
    const src = fs.readFileSync(cheminDe(new URL('../../src/renderer/features/finance/BudgetOutlookSection.tsx', import.meta.url)), 'utf8');
    expect(src.match(/(?<![=\w])"[^"\n]*"/g) ?? []).toEqual([]);
  });
});
