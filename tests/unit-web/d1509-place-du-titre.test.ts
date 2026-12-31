/**
 * D-1509 : dans une liste, le titre garde sa place : le retard s'écrit en court, sa phrase entière au survol et à la lecture ; une colonne du
 * budget où aucune ligne n'a rien à dire ne paraît pas ; un retard est ambre sur tous les écrans.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { incomeFigures, type IncomeOverview } from '../../src/core/income/compute';
import { visitsFigures, type VisitsOverview } from '../../src/core/visits/compute';

let current: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: current, error: null, loading: false, reload: () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { LateNote, OverdueTag } = await import('../../src/renderer/components/overdue');
const { computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');

describe('D-1509 : le retard en court', () => {
  it('la pastille : « N j de retard » à l’œil, la phrase au survol et à la lecture', () => {
    const html = renderToStaticMarkup(createElement(OverdueTag, { due: '2026-12-01' }));
    expect(html).toMatch(/title="\d+ jours? (de travail )?de retard"/);
    const seen = html.replace(/<span class="sr-only">.*?<\/span>/, '');
    expect([...seen.matchAll(/(?:^|>)([^<]*)/g)].map((m) => m[1]).join('')).toMatch(/^\d+ j de retard$/);
    expect(html).toMatch(/<span class="sr-only">En retard de \d+ jours?/);
  });
  it('la note sous une date, avec et sans nombre à dire', () => {
    const note = (days: number) => renderToStaticMarkup(createElement(LateNote, { late: { days, unit: 'work' } }));
    expect(note(42)).toBe('<div class="small late-note" title="42 jours de travail de retard"><span aria-hidden="true">42 j de retard</span><span class="sr-only">En retard de 42 jours de travail</span></div>');
    expect(note(0)).toContain('<span aria-hidden="true">En retard</span>');
  });
  it('les chiffres de tête : un retard est une attention, le blocage reste en rouge', () => {
    const visits = visitsFigures({ counts: { open: 3, blocked: 1, late: 2 }, reserves: [], visits: [] } as unknown as VisitsOverview);
    expect(visits.map((f) => [f.key, f.tone])).toEqual(expect.arrayContaining([['late', 'warning'], ['blocked', 'danger']]));
    const income = incomeFigures({ counts: { late: 1 }, totals: { late: 10 }, funding: [], payments: [], currency: '€' } as unknown as IncomeOverview);
    expect(income.find((f) => f.key === 'late')?.tone).toBe('warning');
  });
});

describe('D-1509 : les colonnes vides du budget', () => {
  const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.d1509', version: '1.0.0' });
  const line = (ref: string, fields: FieldValues): Item =>
    ({ id: `id-${ref}`, projectId: 'p', typeKey: 'ligne_budgetaire', ref, title: `Objet ${ref}`, state: 'demande', fields, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null }) as unknown as Item;
  const heads = (items: Item[]) => {
    current = computeBudget(def, resolveFinanceConfig(def), items, {});
    const ctx = { project: { id: 'p', name: 'P', status: 'active', fields: {} }, method: { definition: def }, items, moduleData: {}, boards: [], openItem: () => undefined, createItem: () => undefined, showTab: () => undefined } as never;
    const table = renderToStaticMarkup(createElement(BudgetTab, { ctx })).split('aria-label="Lignes du budget"')[1]!.split('</table>')[0]!;
    const columns = [...table.split('</thead>')[0]!.matchAll(/<th [^>]*>(.*?)<\/th>/g)].map((m) => />([^<>]+)<|^([^<>]+)$/.exec(m[1]!)?.slice(1).join('') ?? '');
    const cells = table.split('<tbody>')[1]!.split('</tr>')[0]!.match(/<td/g)!.length;
    expect(cells, 'autant de cases que de titres').toBe(columns.length);
    return columns;
  };

  it('sans alerte, catégorie ni nature : ces colonnes laissent la place aux montants', () => {
    const columns = heads([line('B-1', { montant_prevu: 1000 })]);
    for (const c of ['Alerte', 'Catégorie', 'Nature']) expect(columns).not.toContain(c);
    expect(columns.slice(0, 3)).toEqual(['Réf.', 'Objet', 'Statut']);
  });
  it('une seule ligne qui a quelque chose à dire ramène la colonne', () => {
    expect(heads([line('B-1', { montant_prevu: 1000 }), line('B-2', { montant_prevu: 10, nature: 'investissement' })])).toContain('Nature');
    expect(heads([line('B-1', { montant_prevu: 1000, montant_engage: 10, montant_realise: 1500 })])).toContain('Alerte');
  });
});
