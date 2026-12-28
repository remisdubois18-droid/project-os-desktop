/** BAO-10 relance 1 — pièces sans marché lisible, brouillon du Studio validé avec le bloc, ratios, somme arrondie, rôles date, imports du raccord. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ProcurementSummary } from '../../src/core/contracts/api/procurement';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod } from '../../src/core/methods/builtin';
import {
  attemptProcurementDraft,
  openContractsTotal,
  percentText,
  piecesWithoutReadableContract,
  reduceProcurementSummary,
  validateProcurementConfig,
  withRecommendedProcurement,
} from '../../src/core/procurement';

const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.bao10r1', version: '1.0.0' }));

const piece = (id: string, contractId: string | null, excluded = false) =>
  ({ id, ref: id, title: id, typeKey: 'commande', typeLabel: 'Commande', kind: 'order', state: null, stateLabel: null, excluded, amount: 1, date: null, contractId, budgetLineId: null, previousId: null, supplier: null, withoutOrder: false }) as unknown as ProcurementSummary['pieces'][number];
const summary = (pieces: ProcurementSummary['pieces']) => ({ contracts: [], amendments: [], pieces, suppliers: [], orders: [], invoices: [], orderLines: [], receipts: [], equipment: [], alerts: [] }) as unknown as ProcurementSummary;

describe('point 1 — pièces sans marché lisible', () => {
  it('écarte les pièces annulées ; une pièce dont le marché est illisible y entre', () => {
    const s = summary([piece('a', null), piece('b', null, true), piece('c', 'm1'), piece('d', 'm-illisible')]);
    const reduced = reduceProcurementSummary(s, (id) => id !== 'm-illisible');
    expect(piecesWithoutReadableContract(reduced).map((p) => p.id)).toEqual(['a', 'd']);
  });
});

describe('point 2 — brouillon du Studio', () => {
  it('refuse un ratio de 150 % dans le bloc avant le brouillon', () => {
    const bad = structuredClone(def);
    bad.modules!.procurement = { ...(bad.modules!.procurement as object), warningRatio: 1.5 };
    const r = attemptProcurementDraft(bad);
    expect(r.definition).toBeNull();
    expect(r.issues.map((i) => i.path)).toContain('modules.procurement.warningRatio');
  });
  it('accepte le brouillon valide', () => {
    expect(attemptProcurementDraft(def).definition).toBe(def);
  });
  it('arrondit l’affichage du ratio : 0,07 → « 7 »', () => {
    expect(0.07 * 100).not.toBe(7);
    expect(percentText(0.07)).toBe('7');
    expect(percentText(0.125)).toBe('12,5');
    expect(percentText(undefined)).toBe('');
  });
});

describe('point 3 — somme des marchés ouverts', () => {
  it('arrondie au centime avant l’affichage', () => {
    const rows = [{ open: true, consumed: 0.1 }, { open: true, consumed: 0.2 }, { open: false, consumed: 5 }] as unknown as ProcurementSummary['contracts'];
    expect(openContractsTotal(rows, 'consumed')).toBe(0.3);
  });
});

describe('point 5 — rôle date mal typé', () => {
  it('un rôle « début » ou « échéance » qui n’est pas une date est signalé sous son nom', () => {
    const d = structuredClone(def);
    const t = d.objectTypes.find((x) => x.key === 'marche')!;
    const text = t.fields.find((f) => f.type === 'text')!.key;
    t.roles!.start = text;
    t.roles!.due = text;
    const issues = validateProcurementConfig(d.modules!.procurement, d).issues;
    expect(issues.map((i) => i.path)).toEqual(['modules.procurement.contracts.0.roles.start', 'modules.procurement.contracts.0.roles.due']);
    expect(issues[0]!.message).toContain('rôle « début »');
    expect(issues[1]!.message).toContain('rôle « échéance »');
  });
});

describe('point 4 — le raccord ne dépend pas de computeBudget', () => {
  it('budget-feed.ts n’importe de finance que format (jamais budget ni l’index)', () => {
    const src = readFileSync('src/core/procurement/budget-feed.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const imports = [...src.matchAll(/(?:import|export)[^;]*?from\s+'([^']+)'/g)].map((m) => m[1]!);
    expect(imports.filter((p) => /finance/.test(p)).sort()).toEqual(['../finance/format']);
    expect(src).not.toMatch(/computeBudget/);
  });
});
