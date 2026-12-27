/** D-638 : une échelle à trois niveaux et une à cinq se rangent ensemble ; opportunité et risque non classé restent en bas. */
import { describe, expect, it } from 'vitest';
import type { RiskRegister } from '../../src/core/contracts/api/risks';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { compareRiskLines, kindOfRisk, riskLines } from '../../src/core/raid';

const def = simpleMethod as MethodDefinition;
const item = (id: string, typeKey = 'risque', more: Partial<Item> = {}): Item => ({ id, ref: id, title: id, typeKey, state: null, fields: {}, deletedAt: null, parentId: null, ...more }) as Item;
/** Registre à `steps` niveaux ; `at` : place du niveau de chaque risque, 0 pour non classé. */
const register = (steps: number, at: Record<string, number>, opportunity: string[] = []): RiskRegister => {
  const legend = Array.from({ length: steps }, (_, i) => ({ key: `n${i + 1}`, label: `Niveau ${i + 1}`, color: null, min: i + 1 })).reverse();
  return { legend, rows: Object.entries(at).map(([id, n]) => ({ id, level: legend.find((l) => l.key === `n${n}`) ?? null, opportunity: opportunity.includes(id) })) } as unknown as RiskRegister;
};

describe('risques de tous les projets (D-638)', () => {
  it('la place dans l’échelle range ensemble deux méthodes', () => {
    const three = riskLines(def, [item('R-1'), item('R-2')], [register(3, { 'R-1': 2, 'R-2': 3 })]);
    const five = riskLines(def, [item('R-3'), item('R-4'), item('R-5'), item('P-1', 'probleme')], [register(5, { 'R-3': 4, 'R-4': 0, 'R-5': 0 }, ['R-5'])]);
    const all = [...three, ...five].sort(compareRiskLines);
    expect(all.map((l) => l.id)).toEqual(['R-2', 'R-3', 'R-1', 'P-1', 'R-4', 'R-5']);
    expect(all.map(kindOfRisk)).toEqual(['Risque', 'Risque', 'Risque', 'Problème', 'Risque', 'Opportunité']);
  });

  it('méthode qui ne cote pas les risques, élément supprimé, autre type', () => {
    const lines = riskLines(def, [item('R-1'), item('R-2', 'risque', { deletedAt: '2026-01-01' }), item('A-1', 'action')], []);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ id: 'R-1', level: null, rank: 0, kind: 'risk', open: true });
  });
});
