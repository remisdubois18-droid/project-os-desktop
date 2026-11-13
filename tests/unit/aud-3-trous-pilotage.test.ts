/**
 * AUD-3 (D-216), angle 2 : trous des essais du portefeuille et des risques, prouvés par mutation (mutation citée devant chaque essai :
 * le code muté laissait tous les essais existants verts).
 */
import { describe, expect, it } from 'vitest';
import type { Item, PhaseOverview, Project } from '../../src/core/contracts/entities';
import type { SharedCapacity } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { computeProjectRow, computeSharedWorkload } from '../../src/core/portfolio';
import { computeRiskRegister, resolveRisksConfig, withRecommendedRisks } from '../../src/core/risks';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';

const project = (name: string, key: string, version: string): Project =>
  ({ id: `p-${name}`, code: null, name, description: '', methodKey: key, methodVersion: version, status: 'active', fields: {}, currentPhase: null, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', rev: 1 }) as Project;

describe('portefeuille : limites', () => {
  const phasesMethod = pilotagePhasesMethod();
  // Mutation : `date < today` remplacé par `date <= today` dans le jalon de phase.
  it('un jalon de phase prévu aujourd’hui n’est pas dépassé ; prévu hier, il l’est', () => {
    const p = project('Étapes', phasesMethod.key, phasesMethod.version);
    const phases = (plannedEnd: string): PhaseOverview => ({
      phases: phasesMethod.phases.map((ph, i) => ({ key: ph.key, label: ph.label, status: i === 1 ? 'active' : 'pending', enteredAt: null, exitedAt: null, plannedEnd: i === 1 ? plannedEnd : null })),
      current: phasesMethod.phases[1]!.key, milestoneLabel: 'Recette prononcée', checks: [], canApprove: false, derogable: false, decisions: [],
    });
    const row = (end: string) => computeProjectRow({ project: p, methodName: phasesMethod.name, def: phasesMethod, items: [], phases: phases(end), lastEvent: null, dependencyConflicts: 0 }, '2026-09-26').nextMilestone;
    expect(row('2026-09-26')).toMatchObject({ value: { late: false } });
    expect(row('2026-09-25')).toMatchObject({ value: { late: true } });
  });

  const simple = pilotageSimpleMethod();
  // Mutation : `load > judged + 1e-9` remplacé par `load >= judged` dans la charge partagée.
  it('une charge égale à la capacité partagée n’est pas une surcharge', () => {
    const a = project('Alpha', simple.key, simple.version);
    const it1 = { id: 'i-1', projectId: a.id, typeKey: 'action', ref: 'A-1', title: 'Serveurs', state: 'a_faire', fields: { responsable: 'Claire', charge: 5, echeance: '2026-10-07' }, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', rev: 1, deletedAt: null } as Item;
    const cap = (capacity: number): SharedCapacity[] => [{ resource: 'Claire', unit: 'j', period: 'week', capacity, updatedAt: '', updatedBy: '' }];
    const equal = computeSharedWorkload([{ project: a, def: simple, items: [it1] }], 'week', cap(5));
    expect(equal.alerts).toEqual([]);
    expect(equal.groups[0]!.resources[0]!.cells[0]).toMatchObject({ load: 5, overload: false });
    expect(computeSharedWorkload([{ project: a, def: simple, items: [it1] }], 'week', cap(4)).alerts).toHaveLength(1);
  });
});

describe('risques : ordre à criticité égale', () => {
  const def: MethodDefinition = withRecommendedRisks({ ...simpleMethod_1_3_0, key: 'test.risques', version: '1.0.0' });
  const riskType = def.objectTypes.find((t) => t.key === 'risque')!;
  const risk = (ref: string): Item =>
    ({ id: `id-${ref}`, projectId: 'p', typeKey: 'risque', ref, title: `Risque ${ref}`, state: 'identifie', fields: applyFormulas(riskType.fields, { probabilite: 'probable', impact: 'critique' }), phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null }) as Item;
  // Mutation : le départage par référence (`a.ref.localeCompare`) retiré du tri du registre.
  it('à criticité égale, les risques sont rangés par référence (ordre naturel), quel que soit l’ordre reçu', () => {
    const r = computeRiskRegister(def, resolveRisksConfig(def), [risk('RQ-10'), risk('RQ-2'), risk('RQ-1')]);
    expect(r.rows.map((x) => x.ref)).toEqual(['RQ-1', 'RQ-2', 'RQ-10']);
  });
});
