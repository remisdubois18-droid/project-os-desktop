/**
 * BAO-8, étape 3 (D-268) — écran : section « Coût des ressources » de l'onglet Budget (totaux seulement ; hors de l'état
 * « montré », la phrase et aucun montant) et détail du format Excel de la boîte d'export (m5 / D3 : cellules typées, plus
 * « valeurs en texte »). Le résumé vient du vrai calcul (`computeBudget`, `computeResourceCost`, `withResourcesOutlook`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance, withResourcesOutlook } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeResourceCost } from '../../src/core/resources/cost';
import { SCREEN_EXPORT_FORMATS_LABELS } from '../../src/renderer/components/print/ScreenExportDialog';
import { BUDGET_EXPORT_FORMAT_DETAILS, BUDGET_EXPORT_NOTES } from '../../src/renderer/features/finance/BudgetExportButton';
import { BudgetOutlookResources, resourcesKpis } from '../../src/renderer/features/finance/BudgetOutlookResources';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8e', version: '1.0.0' });
const state = resolveFinanceConfig(def);
let seq = 0;
const item = (typeKey: string, fields: FieldValues, st: string): Item =>
  ({ id: `id-${++seq}`, projectId: 'p', typeKey, ref: `X-${seq}`, title: `Objet ${seq}`, state: st, fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null }) as unknown as Item;
const people = { people: [{ id: 'marie', name: 'Marie Durand-PERS', accountId: null, aliases: [] }] };
// 8 j à faire × 450 € = 3 600 € ; 4 j terminés × 450 € = 1 800 € ; coût prévu 5 400 €, restant 3 600 € ; coût final estimé des lignes 2 000 € → 7 400 €.
const actions = [item('action', { responsable: 'Marie Durand-PERS', charge: 8 }, 'a_faire'), item('action', { responsable: 'Marie Durand-PERS', charge: 4 }, 'terminee')];
const cost = (rates: { personId: string; amount: number; currency: string; unit: string }[]) => computeResourceCost(def, state, actions, { people, parts: new Map(), rates });
const summary = (envelope: number | null = null) => computeBudget(def, state, [item('ligne_budgetaire', { montant_prevu: 2000 }, 'demande')], envelope === null ? {} : { enveloppe_budgetaire: envelope });
const html = (s: ReturnType<typeof summary>) => renderToStaticMarkup(createElement(BudgetOutlookResources, { summary: s })).replace(/\s/g, ' ');

describe('BAO-8 étape 3 — section « Coût des ressources »', () => {
  it('montré : coût prévu, coût restant, budget complet, chacun avec sa règle ; réalisé valorisé « non relié »', () => {
    const s = withResourcesOutlook(summary(), cost([{ personId: 'marie', amount: 450, currency: '€', unit: 'j' }]));
    expect(resourcesKpis(s).map((k) => [k.label, k.value])).toEqual([
      ['Coût prévu des ressources', 5400],
      ['Coût restant des ressources', 3600],
      ['Budget complet (lignes + ressources)', 7400],
    ]);
    const out = html(s);
    expect(out).toContain('data-finance-resources="shown"');
    expect(out).toContain('5 400,00 €');
    expect(out).toContain('3 600,00 €');
    expect(out).toContain('7 400,00 €');
    expect(out).toContain('Réalisé valorisé non relié dans cette version.');
    expect(out).not.toMatch(/Durand|450|reste à faire/i);
  });

  it('sans le droit, sans taux, ou lecture en panne : la phrase, aucun montant', () => {
    for (const [c, status, phrase, unavailable] of [
      [null, 'hidden', 'Coût des ressources non montré (droit).', false],
      [cost([]), 'no_rate', 'Coût des ressources non calculé (aucun taux).', false],
      [null, 'unavailable', 'Coût des ressources non lu : sa lecture a échoué.', true],
    ] as const) {
      const s = withResourcesOutlook(summary(), c, { unavailable });
      expect(resourcesKpis(s)).toEqual([]);
      const out = html(s);
      expect(out).toContain(`data-finance-resources="${status}"`);
      expect(out).toContain(phrase);
      expect(out).not.toMatch(/\d €/);
    }
  });

  it('résumé sans `outlook.resources` : rien n’est rendu', () => {
    expect(html(summary())).toBe('');
  });

  it('source : montée dans l’onglet juste après la prévision ; aucun appel de plus par l’écran (tout vient de `finance.budget`)', () => {
    const tab = fs.readFileSync('src/renderer/features/finance/BudgetTab.tsx', 'utf8');
    expect(tab).toMatch(/<BudgetOutlookSection summary=\{s\} \/>\s*<BudgetOutlookResources summary=\{s\} \/>/);
    const src = fs.readFileSync('src/renderer/features/finance/BudgetOutlookResources.tsx', 'utf8');
    expect(src).not.toMatch(/\bcall\(|callIfAllowed|permissionFor|resources\.project/);
  });
});

describe('BAO-8, sous-étape 4b — écran : alerte du budget complet et explication nouvelle', () => {
  const RATE = [{ personId: 'marie', amount: 450, currency: '€', unit: 'j' }];
  const ALERT = 'Budget complet au-delà de l’enveloppe : le budget complet (7 400,00 €) dépasse « Enveloppe budgétaire » (7 000,00 €) de 400,00 €.';
  const EXPLAIN =
    'Somme des coûts finaux estimés des lignes + coût prévu des ressources : 2 000,00 € + 5 400,00 € = 7 400,00 €. Les coûts finaux estimés ne comptent que les lignes du budget que votre compte lit ; le coût des ressources ne compte que les éléments que votre compte lit. Montré à part : les totaux des lignes, le coût final estimé et les alertes du budget ne changent pas. Si des lignes du budget comptent déjà le coût de personnes, il est compté deux fois ici.';

  it('état `shown`, enveloppe 7 000 € : l’alerte est lue dans la section ; l’explication nouvelle est montrée', () => {
    const out = html(withResourcesOutlook(summary(7000), cost(RATE)));
    expect(out).toContain('data-finance-resources="shown"');
    expect(out).toContain('data-finance="cout-ressources-alertes"');
    expect(out).toContain(ALERT);
    expect(out).toContain(EXPLAIN);
    expect(out).not.toMatch(/Règle proposée|Total prévu des lignes \+/);
  });

  it('état `shown` sans dépassement (enveloppe 7 400 €, 8 000 €, vide) : aucune alerte, aucun bloc d’alerte', () => {
    for (const envelope of [7400, 8000, null]) {
      const out = html(withResourcesOutlook(summary(envelope), cost(RATE)));
      expect(out, String(envelope)).toContain(EXPLAIN);
      expect(out, String(envelope)).not.toMatch(/cout-ressources-alertes|Budget complet au-delà/);
    }
  });

  it('autres états (droit, aucun taux, panne), même enveloppe dépassée : aucune alerte, et l’écran ne montre pas une alerte reçue par erreur hors de `shown`', () => {
    for (const [c, status, unavailable] of [
      [null, 'hidden', false],
      [cost([]), 'no_rate', false],
      [cost(RATE), 'unavailable', true],
    ] as const) {
      for (const envelope of [7000, 100]) {
        const s = withResourcesOutlook(summary(envelope), c, { unavailable });
        const out = html(s);
        expect(out).toContain(`data-finance-resources="${status}"`);
        expect(out, status).not.toMatch(/cout-ressources-alertes|Budget complet au-delà|Budget complet \(lignes/);
        // Défense de l'écran : une liste d'alertes posée à tort hors de l'état « montré » n'est pas rendue.
        const forged = { ...s, outlook: { ...s.outlook!, resources: { ...s.outlook!.resources!, alerts: [{ level: 'warning' as const, message: ALERT }] } } };
        expect(html(forged), status).not.toMatch(/cout-ressources-alertes|Budget complet au-delà/);
      }
    }
  });

  it('le bloc « Alertes » de l’onglet et les alertes de prévision ne reçoivent pas l’alerte du budget complet (source : la section seule lit `resources.alerts`)', () => {
    for (const file of ['BudgetTab.tsx', 'BudgetOutlookSection.tsx']) expect(fs.readFileSync(`src/renderer/features/finance/${file}`, 'utf8'), file).not.toMatch(/resources\??\.alerts/);
  });
});

describe('BAO-8 étape 3 — boîte d’export : détail du format Excel (m5, D3)', () => {
  it('le détail `xlsx` du budget dit les cellules typées, et n’est plus le détail commun de la boîte (constante de BAO-16)', () => {
    expect(BUDGET_EXPORT_FORMAT_DETAILS.xlsx).toBeDefined();
    // Comparé à la constante de BAO-16 elle-même, jamais à une copie de son texte.
    expect(BUDGET_EXPORT_FORMAT_DETAILS.xlsx).not.toBe(SCREEN_EXPORT_FORMATS_LABELS.xlsx.detail);
    expect(BUDGET_EXPORT_FORMAT_DETAILS.xlsx).toMatch(/montants en nombres au format de la devise/);
    expect(BUDGET_EXPORT_FORMAT_DETAILS.xlsx).toMatch(/dates en dates/);
    expect(BUDGET_EXPORT_FORMAT_DETAILS.pdf).toBeUndefined();
    const src = fs.readFileSync('src/renderer/features/finance/BudgetExportButton.tsx', 'utf8');
    expect(src).toContain('formatDetails={BUDGET_EXPORT_FORMAT_DETAILS}');
  });

  it('les notes disent le coût des ressources (total seulement, selon les droits) et ne répètent plus le détail des types', () => {
    const notes = BUDGET_EXPORT_NOTES.join(' ');
    expect(notes).toMatch(/coût des ressources.*seulement si votre compte lit les taux des personnes/);
    expect(notes).toMatch(/que les lignes et les risques que votre compte lit/);
    expect(notes).toMatch(/un montant est un nombre au format de la devise du budget/);
  });
});
