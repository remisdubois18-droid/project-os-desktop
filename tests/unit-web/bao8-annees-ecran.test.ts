/**
 * BAO-8 étape 4, sous-étape 4c-2 (D-269 à D-271, réponses 22 à 24) — onglet Budget rendu (`react-dom/server`) à partir du vrai
 * calcul (`computeBudget`) : rangées « Par année » (« Non réparti », « Année non connue »), années d'une ligne sur plusieurs
 * années (« 2026–2027 »), signal de la répartition sur la ligne, explication réécrite. Valeurs écrites à la main.
 * Seul `useQuery` est remplacé (il rend le résumé calculé ici) : aucun appel au serveur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

let current: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: current, error: null, loading: false, reload: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.annees.ecran', version: '1.0.0' });
(def.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!.dateField = 'date_commande';

function item(ref: string, fields: FieldValues): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'ligne_budgetaire',
    ref,
    title: `Objet ${ref}`,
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

function render(items: Item[]): string {
  current = computeBudget(def, resolveFinanceConfig(def), items, {});
  const ctx = { project: { id: 'p', status: 'active', methodKey: def.key }, method: { definition: def }, openItem: () => undefined } as never;
  return renderToStaticMarkup(createElement(BudgetTab, { ctx }));
}

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;| | /g, ' ').replace(/\s+/g, ' ').trim();
const row = (html: string, ref: string) => html.match(new RegExp(`<tr data-item-ref="${ref}"[^>]*>([\\s\\S]*?)</tr>`))?.[1] ?? '';
const yearTable = (html: string) => html.match(/data-finance="par-annee"[\s\S]*?<\/table>/)?.[0] ?? '';

const items = [
  item('B-1', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, repartition_prevue: '2026 : 8 000,00 € ; 2027 : 1 000' }),
  item('B-2', { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 8500, repartition_prevue: '2026 : 8000 ; 2027 : 1000' }),
  item('B-3', { date_commande: '2026-05-01', montant_prevu: 100, repartition_prevue: '2026 : 8.000' }),
  item('B-4', { date_commande: '2026-05-01', montant_prevu: 100 }),
];

describe('BAO-8 4c-2 — plusieurs années, à l’écran', () => {
  const html = render(items);

  it('« Par année » : 2026, 2027, « Non réparti », « Année non connue », dans cet ordre', () => {
    const t = plain(yearTable(html));
    expect(t).not.toBe('');
    const at = ['2026', '2027', 'Non réparti', 'Année non connue'].map((x) => t.indexOf(x));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(t).not.toContain('Sans année');
  });

  it('ligne sur deux ans : années « 2026–2027 » ; ligne d’une année : « 2026 »', () => {
    expect(plain(row(html, 'B-1'))).toContain('2026–2027');
    expect(plain(row(html, 'B-4'))).toContain('2026');
    expect(plain(row(html, 'B-4'))).not.toContain('–');
  });

  it('signal sur la ligne : « Répartition supérieure au prévu de 500 € », « Répartition illisible » ; aucun sur une ligne lisible', () => {
    expect(plain(row(html, 'B-2'))).toContain('Répartition supérieure au prévu de 500,00 €');
    expect(plain(row(html, 'B-3'))).toContain('Répartition illisible');
    expect(row(html, 'B-1')).not.toContain('data-finance="repartition"');
    expect(row(html, 'B-4')).not.toContain('data-finance="repartition"');
  });

  it('explication réécrite : plus de « deux lignes », la règle des années et la limite des pièces datées', () => {
    const t = plain(html);
    expect(t).not.toContain('une dépense sur deux ans se saisit en deux lignes');
    expect(t).toContain('les pièces d’achat liées et datées vont à leur année : une commande à l’année de sa date, une facture au payé de l’année de sa date de paiement, une facture sans date de paiement dans aucune année');
  });
});
