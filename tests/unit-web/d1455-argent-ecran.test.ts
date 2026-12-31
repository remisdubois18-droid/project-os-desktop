/** D-1455 à D-1461 à l'écran : la facture augmentée et le doublon dans « Factures », ce que le budget ne compte pas, la carte du tableau de bord. Seule la lecture est remplacée. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';

let current: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: current, error: null, loading: false, failed: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/components/use-runner', () => ({ useRunner: () => ({ busy: false, error: null, run: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { projectBudget } = await import('../../src/core/finance/project-budget');
const { phasesMethod_1_16_0: def } = await import('../../src/core/methods/builtin/phases-1.16.0');
const { computeProcurement, resolveProcurementConfig } = await import('../../src/core/procurement');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');
const { InvoicesPanel } = await import('../../src/renderer/features/procurement/InvoicesPanel');
const { ProcurementCockpitCard } = await import('../../src/renderer/features/procurement/ProcurementCockpitCard');

const TODAY = '2026-12-31';
let seq = 0;
const item = (typeKey: string, fields: FieldValues, state: string | null = null, createdBy = 'Zed'): Item => {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `X-${seq}`, title: `Titre ${seq}`, state, fields, phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '', createdBy, updatedAt: '', updatedBy: createdBy, deletedAt: null } as Item;
};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|[\u00a0\u202f]/g, ' ').replace(/&#x27;/g, '\'').replace(/\s+/g, ' ').trim();
const ctxOf = (items: Item[]) => ({ project: { id: 'p', status: 'active', methodKey: def.key, fields: {} }, method: { definition: def }, items, openItem: () => undefined, createItem: () => undefined }) as never;
const buy = (items: Item[]) => computeProcurement(def, resolveProcurementConfig(def), items, TODAY);
const invoices = (items: Item[]) => {
  const html = renderToStaticMarkup(createElement(InvoicesPanel, { ctx: ctxOf(items), s: buy(items), config: resolveProcurementConfig(def).config! }));
  return (ref: string) => text(html.match(new RegExp(`<tr[^>]*data-item-ref="${ref}"[\\s\\S]*?</tr>(?=<tr|</tbody>)`))?.[0] ?? `absente : ${html.slice(0, 400)}`);
};
const budget = (items: Item[]) => {
  current = projectBudget(def, items, {});
  return renderToStaticMarkup(createElement(BudgetTab, { ctx: ctxOf(items) }));
};

describe('« Factures »', () => {
  it('augmentée après son paiement : le reste se paie, l’ancien paiement ne se retire pas ici', () => {
    const f = item('facture', { montant: 12_000, date_paiement: '2026-11-02', outil_solde: '2026-11-02 : 10000' }, 'close');
    const row = invoices([f])(f.ref);
    expect(row).toContain('payée, mais il reste une somme à payer');
    expect(row).toContain('02/11/2026 : 10 000,00');
    expect(row).toContain('Payer le reste…');
    expect(row).not.toContain('Retirer');
  });
  it('annulée après une partie payée : le paiement se retire', () => {
    const f = item('facture', { montant: 1200, outil_paiements: '2026-11-02 : 300' }, 'annulee');
    expect(invoices([f])(f.ref)).toContain('Retirer');
    // Payée en entier, ou augmentée ensuite : ce paiement-là se retire aussi.
    for (const [montant, outil_solde] of [[1200, ''], [1500, '2026-11-02 : 1200']] as const) {
      const paid = item('facture', { montant, date_paiement: '2026-11-02', ...(outil_solde ? { outil_solde } : {}) }, 'annulee');
      expect(invoices([paid])(paid.ref)).toContain('Retirer le paiement du 02/11/2026');
    }
  });
  it('même numéro : l’autre facture est nommée, et qui l’a ajoutée quand c’est une autre personne', () => {
    const lumen = item('fournisseur', {});
    const bill = (by: string) => item('facture', { montant: 10, numero_facture: 'F-77', fournisseur: lumen.id }, 'bon_a_payer', by);
    const [a, b] = [bill('Zed'), bill('Ana')];
    const row = invoices([lumen, a, b]);
    expect(row(a.ref)).toContain(`Même numéro que ${b.ref} (ajoutée par Ana)`);
    expect(row(b.ref)).toContain(`Même numéro que ${a.ref} (ajoutée par Zed) Ce n’est pas un doublon`);
    const [c, d] = [bill('Zed'), bill('Zed')];
    expect(invoices([lumen, c, d])(c.ref)).not.toContain('ajoutée par');
  });
});

describe('onglet Budget', () => {
  it('sans aucune ligne : ce qui est payé ailleurs se dit, avec la facture', () => {
    const f = item('facture', { montant: 900, date_paiement: '2026-11-02' }, 'close');
    const html = budget([f]);
    expect(text(html)).toMatch(/1 facture payée n’est rattachée à aucune ligne du budget : 900,00 € ne comptent pas dans le payé\. X-/);
    expect(html).toContain('data-finance="remarque"');
    expect(html).not.toContain('finance-alert-');
  });
  it('avec une ligne, c’est une alerte ; rien à dire quand tout est rattaché', () => {
    const l = item('ligne_budgetaire', { montant_prevu: 2000 });
    const loose = item('facture', { montant: 900, date_paiement: '2026-11-02' }, 'close');
    expect(budget([l, loose])).toContain('finance-alert-warning');
    const linked = item('facture', { montant: 900, date_paiement: '2026-11-02', ligne_budgetaire: l.id }, 'close');
    expect(budget([l, linked])).not.toContain('data-finance="remarque"');
    expect(budget([])).not.toContain('data-finance="remarque"');
  });
});

it('tableau de bord : le nombre de factures et la somme du reste viennent des mêmes factures', () => {
  const half = item('facture', { montant: 1000, outil_paiements: '2026-11-02 : 400' }, 'bon_a_payer');
  const unseen = item('facture', { montant: 50 }, 'en_cours');
  current = buy([half, unseen]);
  expect(text(renderToStaticMarkup(createElement(ProcurementCockpitCard, { ctx: ctxOf([half, unseen]) })))).toContain('Factures à payer 1 (600,00 € ; 1 à vérifier)');
});
