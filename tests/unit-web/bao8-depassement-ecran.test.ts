/**
 * BAO-8 étape 4, sous-étape 4a (D-269, D-270 ; UC-18) — onglet Budget rendu (`react-dom/server`) à partir du vrai calcul
 * (`computeBudget`) : colonnes « Reste à commander » et origine du coût final estimé, dépassement du payé au-delà du
 * commandé dit sur la ligne, alerte « Dépassement à expliquer » reconnue par `kind` (jamais par le texte : titre piégé),
 * montant que la méthode ne suit pas montré « — » avec sa raison. Valeurs écrites à la main.
 * Seul `useQuery` est remplacé (il rend le résumé calculé ici) : aucun appel au serveur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

let current: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: current, error: null, loading: false, reload: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.ecran', version: '1.0.0' });

function item(ref: string, fields: FieldValues, title = `Objet ${ref}`): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'ligne_budgetaire',
    ref,
    title,
    state: 'demande',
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

function render(d: MethodDefinition, items: Item[]): { html: string; s: BudgetSummary } {
  const s = computeBudget(d, resolveFinanceConfig(d), items, {});
  current = s;
  const ctx = { project: { id: 'p', status: 'active', methodKey: d.key }, method: { definition: d }, openItem: () => undefined } as never;
  return { html: renderToStaticMarkup(createElement(BudgetTab, { ctx })), s };
}

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;| | /g, ' ').replace(/\s+/g, ' ');
/** Contenu de la ligne du tableau des lignes portant la référence donnée. */
const row = (html: string, ref: string) => html.match(new RegExp(`<tr data-item-ref="${ref}"[^>]*>([\\s\\S]*?)</tr>`))?.[1] ?? '';
const alertsBlock = (html: string) => html.match(/data-finance="alertes"[\s\S]*?<\/section>/)?.[0] ?? '';

describe('BAO-8 4a — dépassement du payé au-delà du commandé, à l’écran', () => {
  it('ligne commandé 6 000, payé 6 500, sans cause : « Dépassement à expliquer (coût 500 €, calculé) », origine « Payé », alerte nommée', () => {
    const { html } = render(def, [item('B-1', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 }, 'Licences')]);
    const r = row(html, 'B-1');
    expect(plain(r)).toContain('Dépassement à expliquer (coût 500 €, calculé)');
    expect(r).toContain('data-finance="depassement-commande"');
    expect(r).toContain('finance-flag-warning');
    expect(plain(r.match(/data-finance-col="estimateSource"[^>]*>([\s\S]*?)<\/td>/)![1]!)).toBe('Payé');
    const a = plain(alertsBlock(html));
    expect(a).toContain('Dépassement à expliquer B-1 « Licences » : payé 6 500 € au-delà du commandé 6 000 € — dépassement à expliquer (coût 500 €)');
  });

  it('coût saisi 450 € : « coût 450 €, saisi » sur la ligne et 450 € dans l’alerte', () => {
    const { html } = render(def, [item('B-1', { montant_engage: 6000, montant_realise: 6500, cout_depassement: 450 })]);
    expect(plain(row(html, 'B-1'))).toContain('Dépassement à expliquer (coût 450 €, saisi)');
    expect(plain(alertsBlock(html))).toContain('dépassement à expliquer (coût 450 €)');
  });

  it('cause écrite : « Dépassement expliqué », plus d’alerte, et le texte de la cause n’est jamais montré au budget', () => {
    const { html, s } = render(def, [item('B-1', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500, cause_depassement: 'Pièces de rechange ajoutées' })]);
    const r = row(html, 'B-1');
    expect(plain(r)).toContain('Dépassement expliqué (coût 500 €, calculé)');
    expect(r).not.toContain('finance-flag-warning');
    expect(s.alerts.filter((a) => a.kind === 'paid_overrun')).toEqual([]);
    expect(plain(alertsBlock(html))).not.toContain('à expliquer');
    expect(html).not.toContain('Pièces de rechange');
  });

  it('titre piégé : une ligne sans dépassement dont le titre contient « dépassement à expliquer » n’a ni marque ni alerte de ce nom', () => {
    const { html, s } = render(def, [item('B-2', { montant_engage: 300 }, 'Ligne — dépassement à expliquer (coût 1 €)')]);
    // Alertes ordinaires seulement : total engagé au-delà du prévu (danger) et engagé sans prévu (warning, « Attention »).
    expect(s.alerts.map((a) => [a.level, a.kind ?? null])).toEqual([['danger', null], ['warning', null]]);
    expect(row(html, 'B-2')).not.toContain('data-finance="depassement-commande"');
    const a = alertsBlock(html);
    expect(a.match(/class="finance-flag[^"]*"[^>]*>([^<]*)</g)!.map((m) => m.replace(/^.*>|<$/g, ''))).toEqual(['Dépassement', 'Attention']);
  });

  it('colonnes : « Reste à commander », « Reste à payer », « Origine du coût final estimé » ; aucun « Reste à engager » ni « atterrissage »', () => {
    const { html } = render(def, [item('B-1', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000 })]);
    const head = plain(html.match(/data-finance="lignes"[\s\S]*?<\/thead>/)![0]!);
    expect(head).toContain('Reste à commander');
    expect(head).toContain('Reste à payer');
    expect(head).toContain('Origine du coût final estimé');
    expect(plain(html)).not.toContain('Reste à engager');
    expect(html.toLowerCase()).not.toContain('atterrissage');
    const r = row(html, 'B-1');
    expect(plain(r.match(/data-finance-col="toCommit"[^>]*>([\s\S]*?)<\/td>/)![1]!).trim()).toBe('4 000 €');
    expect(plain(r.match(/data-finance-col="estimateSource"[^>]*>([\s\S]*?)<\/td>/)![1]!)).toBe('Commandé');
  });

  it('type qui ne suit pas l’engagé : colonne et total du commandé montrés « — », « Non suivi par la méthode » ; reste à commander « — » aussi', () => {
    const d = structuredClone(def);
    const t = (d.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!;
    delete t.committedField;
    delete t.overrunCostField;
    delete t.overrunCauseField;
    const { html } = render(d, [item('B-1', { montant_prevu: 100, montant_realise: 40 })]);
    const r = row(html, 'B-1');
    expect(r.match(/data-finance-col="committed"[^>]*>([\s\S]*?)<\/td>/)![1]).toContain('title="Non suivi par la méthode"');
    expect(r.match(/data-finance-col="toCommit"[^>]*>([\s\S]*?)<\/td>/)![1]).toContain('title="Non suivi par la méthode"');
    expect(html).toContain('data-finance="total-committed"');
    expect(plain(html.match(/data-finance="total-committed"[\s\S]*?<\/section>/)![0]!)).toContain('Non suivi par la méthode : aucun type de ligne ne désigne ce montant.');
  });
});
