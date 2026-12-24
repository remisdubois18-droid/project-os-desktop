/** Risques, Budget et Réunions dans l'apparence « Frise » (D-517) : ordre des risques, part de l'enveloppe, délai d'une réunion. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { raidItems, raidMethod } from '../fixtures/raid/projet';

const levels = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => ({ data: String(fetcher).includes('loadRiskLevels') ? levels.data : undefined, error: null, loading: false }),
}));
const { RaidTab } = await import('../../src/renderer/features/raid/RaidTab');
const { budgetHeadline, BudgetHeadlineLine, budgetUsedPercent } = await import('../../src/renderer/features/finance/BudgetOutlookSection');
const { meetingDelay } = await import('../../src/renderer/features/meetings/MeetingsTab');

describe('RAID : la liste des risques', () => {
  const items = raidItems();
  const risks = items.filter((i) => i.ref.startsWith('RQ-'));
  const rendu = (scores: Map<string, number>) => {
    const matrix = { probabilities: [], impacts: [], probabilityLabel: 'Probabilité', impactLabel: 'Impact', cells: [], unratedIds: [] };
    levels.data = { status: 'ready', register: { configured: true, issues: [], types: [], typeKey: 'risque', scope: 'all', rows: [], matrix, legend: [], explanations: [], treatmentColumns: [] }, rows: new Map(), scoreLabel: 'Criticité', scores, levels: new Map() };
    const ctx = { project: { id: 'p1', name: 'P', status: 'active' }, method: { key: 'm', version: '1.0.0', definition: raidMethod(true) }, items, moduleData: {}, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined, showView: () => undefined };
    return renderToStaticMarkup(createElement(RaidTab, { ctx: ctx as never }));
  };
  const ordre = (h: string) => [...h.matchAll(/data-item-ref="(RQ-\d+)"/g)].map((m) => m[1]);

  it('le plus critique d’abord, un risque non coté à la fin, puis la matrice', () => {
    const parDate = ordre(rendu(new Map()));
    expect(parDate.length).toBeGreaterThan(2);
    const id = (ref: string) => risks.find((r) => r.ref === ref)!.id;
    const [a, b, ...reste] = parDate as [string, string, ...string[]];
    const h = rendu(new Map([[id(a), 2], [id(b), 9]]));
    expect(ordre(h)).toEqual([b, a, ...reste]);
    expect(h.indexOf('data-item-ref="RQ-')).toBeLessThan(h.indexOf('data-risks="matrice"'));
  });
});

describe('Budget : part de l’enveloppe', () => {
  const def = withRecommendedFinance({ ...simpleMethod, key: 'test.d517', version: '1.0.0' });
  const line = (fields: FieldValues): Item =>
    ({ id: 'l', projectId: 'p', typeKey: 'ligne_budgetaire', ref: 'B-1', title: 'Serveurs', state: 'demande', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null }) as unknown as Item;
  const budget = (fields: FieldValues, envelope?: number) => computeBudget(def, resolveFinanceConfig(def), [line(fields)], envelope === undefined ? {} : { enveloppe_budgetaire: envelope });

  it('commandé ou payé, le plus grand des deux, sur l’enveloppe', () => {
    expect(budgetUsedPercent(budgetHeadline(budget({ montant_engage: 600, montant_realise: 800 }, 2000)))).toBe(40);
  });
  it('au-delà de l’enveloppe : le pourcentage entier est écrit, la barre reste pleine', () => {
    const h = renderToStaticMarkup(createElement(BudgetHeadlineLine, { summary: budget({ montant_engage: 3000 }, 2000) }));
    expect(h).toContain('150 % de l’enveloppe');
    expect(h).toContain('width:100%');
    expect(h).toContain('is-over');
  });
  it('sans enveloppe, ou enveloppe à zéro : pas de barre', () => {
    expect(budgetUsedPercent(budgetHeadline(budget({ montant_engage: 600 })))).toBeNull();
    expect(budgetUsedPercent(budgetHeadline(budget({ montant_engage: 600 }, 0)))).toBeNull();
  });
});

describe('Réunions : délai en mots', () => {
  it('aujourd’hui, demain, dans n jours ; rien pour une date passée', () => {
    expect(['2026-12-23', '2026-12-24', '2027-01-18', '2026-12-22'].map((d) => meetingDelay(d, '2026-12-23'))).toEqual(['Aujourd’hui', 'Demain', 'Dans 26 jours', null]);
  });
});
