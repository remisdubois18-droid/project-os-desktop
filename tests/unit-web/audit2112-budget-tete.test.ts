/**
 * Audit du 21/12/2026, NOV-12 : phrase de tête du budget (enveloppe, montants suivis, reste disponible), lien « Saisir
 * l'enveloppe » quand la méthode en déclare une mais qu'elle est vide, et pas de graphique d'une seule barre « Sans année ».
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, formatAmount, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { budgetHeadline, BudgetHeadlineLine, BudgetOutlookYears } from '../../src/renderer/features/finance/BudgetOutlookSection';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.nov12', version: '1.0.0' });
const line = (ref: string, fields: FieldValues): Item =>
  ({ id: `id-${ref}`, projectId: 'p', typeKey: 'ligne_budgetaire', ref, title: `Objet ${ref}`, state: 'demande', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null }) as unknown as Item;
const strip = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); // balise remplacée par une espace : rien ne se recolle
const eur = (n: number) => `${formatAmount(n)} €`.replace(/\s+/g, ' ');

describe('NOV-12 — phrase de tête du budget', () => {
  it('une ligne de 24 000 € prévus, enveloppe 30 000 € : enveloppe, montants, reste disponible = enveloppe − engagé', () => {
    const s = computeBudget(def, resolveFinanceConfig(def), [line('B-1', { montant_prevu: 24000 })], { enveloppe_budgetaire: 30000 });
    const h = budgetHeadline(s);
    expect(h.envelopeMissing).toBe(false);
    expect(h.parts.map((p) => [p.key, p.value])).toEqual([
      ['envelope', 30000],
      ['planned', 24000],
      ['committed', 0],
      ['actual', 0],
      ['remaining', 30000],
    ]);
    const text = strip(renderToStaticMarkup(createElement(BudgetHeadlineLine, { summary: s })));
    expect(text).toContain(`Reste disponible ${eur(30000)}`);
    expect(text).not.toContain('Saisir l’enveloppe');
  });

  it('reste disponible : enveloppe moins le plus grand du commandé et du payé', () => {
    const s = computeBudget(def, resolveFinanceConfig(def), [line('B-1', { montant_prevu: 1000, montant_engage: 600, montant_realise: 800 })], { enveloppe_budgetaire: 2000 });
    expect(budgetHeadline(s).parts.at(-1)).toEqual({ key: 'remaining', label: 'Reste disponible', value: 1200 });
  });

  it('reste disponible ligne par ligne : un paiement sur une ligne non commandée compte aussi (relecture du 21/12)', () => {
    const s = computeBudget(def, resolveFinanceConfig(def), [line('B-1', { montant_engage: 600 }), line('B-2', { montant_realise: 800 })], { enveloppe_budgetaire: 2000 });
    expect(budgetHeadline(s).parts.at(-1)).toEqual({ key: 'remaining', label: 'Reste disponible', value: 600 });
  });

  it('enveloppe déclarée mais vide : montants seuls, et le lien vers la fiche projet quand on peut écrire', () => {
    const s = computeBudget(def, resolveFinanceConfig(def), [line('B-1', { montant_prevu: 24000 })], {});
    expect(budgetHeadline(s).envelopeMissing).toBe(true);
    expect(budgetHeadline(s).parts.map((p) => p.key)).toEqual(['planned', 'committed', 'actual']);
    const html = renderToStaticMarkup(createElement(BudgetHeadlineLine, { summary: s, onEnterEnvelope: () => undefined }));
    expect(strip(html)).toContain('« Enveloppe budgétaire » est vide.');
    expect(html).toMatch(/<button[^>]*>Saisir l’enveloppe \(Fiche projet\)<\/button>/);
    const where = renderToStaticMarkup(createElement(BudgetHeadlineLine, { summary: s, onEnterEnvelope: () => undefined, where: 'Fiche projet › Cadrage' }));
    expect(where).toMatch(/<button[^>]*>Saisir l’enveloppe \(Fiche projet › Cadrage\)<\/button>/);
    expect(renderToStaticMarkup(createElement(BudgetHeadlineLine, { summary: s }))).not.toContain('Saisir l’enveloppe');
  });

  it('aucune ligne datée : pas de graphique « Sans année », le tableau par année reste', () => {
    const s = computeBudget(def, resolveFinanceConfig(def), [line('B-1', { montant_prevu: 24000 })], { enveloppe_budgetaire: 30000 });
    const html = renderToStaticMarkup(createElement(BudgetOutlookYears, { summary: s }));
    expect(html).not.toContain('finance-year-chart-title');
    expect(html).toContain('data-finance="par-annee"');
  });
});
