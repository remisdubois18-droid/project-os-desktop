/** Relecture, documents-6 : une condition écrite avec le nombre seul (« {{si taux = 12,5}} ») tient encore quand le document écrit « 12,5 % ». */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { applyCarriedValues } from '../../src/core/documents/reuse';
import { parseSectionMarker, sectionHolds } from '../../src/core/documents/sections';
import { buildRenderModel, type DataContext } from '../../src/core/documents/sources';

const def = { projectFields: [{ key: 'taux', label: 'Taux', type: 'number', format: 'percent' }, { key: 'cout', label: 'Coût', type: 'number', format: 'amount' }], objectTypes: [], workflows: [], phases: [] } as unknown as MethodDefinition;
const ctx = { def, project: { name: 'P', code: null, fields: { taux: 12.5, cout: 1250.5 } }, items: [] } as unknown as DataContext;
const built = buildRenderModel(['taux', 'cout'].map((k) => ({ slot: k, kind: 'scalar' as const, source: `project.fields.${k}`, label: k })), ctx);
const holds = (text: string, model = built.model) => {
  const m = parseSectionMarker(text);
  if (m?.kind !== 'if') throw new Error(text);
  return sectionHolds(m.test, model);
};

describe('condition sur un nombre présenté', () => {
  it('le nombre seul et le nombre avec son unité conviennent tous les deux', () => {
    expect(['si taux = 12,5', 'si taux = 12,5 %', 'si cout = 1250,5', 'si cout = 1 250,50 €', 'si taux ≠ 13'].map((t) => holds(t))).toEqual([true, true, true, true, true]);
    expect(['si taux = 13', 'si taux ≠ 12,5'].map((t) => holds(t))).toEqual([false, false]);
  });

  it('une valeur reprise d’un autre document remplace aussi le nombre comparé', () => {
    const { model } = applyCarriedValues(built, { taux: '13 %' });
    expect([holds('si taux = 13 %', model), holds('si taux = 12,5', model)]).toEqual([true, false]);
  });
});
