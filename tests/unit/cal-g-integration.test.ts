/**
 * Intégration de CAL-g (D-174), relecture adverse : (1) une date d'élément inutilisable pour placer une charge (an 0202, fin de l'an 9999) ne fait
 * jamais échouer l'onglet « Charge » ni la charge partagée : la date n'est pas utilisée, l'écran le dit, aucune date n'est déplacée ; (2) la phrase de
 * la capacité de la charge partagée ne paraît que si une capacité s'applique au tableau rendu (même unité, même période).
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { SharedCapacity } from '../../src/core/contracts/api/portfolio';
import { computeWorkload, resolveFinanceConfig, withRecommendedFinance, WORKLOAD_CAPACITY_TEXT } from '../../src/core/finance';
import { computeSharedWorkload } from '../../src/core/portfolio/workload';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.cal-g-integration', version: '1.0.0' });
const state = resolveFinanceConfig(def);
let seq = 0;
const action = (projectId: string, fields: FieldValues): Item =>
  ({ id: `id-${++seq}`, projectId, typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null }) as unknown as Item;
const project = (id: string, name: string): Project => ({ id, name, status: 'active', methodKey: def.key, methodVersion: def.version, archivedAt: null, deletedAt: null }) as unknown as Project;

describe('intégration de CAL-g : dates inutilisables', () => {
  for (const [nom, fields] of [
    ['échéance en l’an 0202', { responsable: 'Dan', charge: 3, echeance: '0202-06-01' }],
    ['période de l’an 0500', { responsable: 'Dan', charge: 3, debut: '0500-01-01', echeance: '0500-01-20' }],
    ['échéance en décembre 9999', { responsable: 'Dan', charge: 3, echeance: '9999-12-15' }],
  ] as const) {
    for (const period of ['week', 'month'] as const) {
      it(`${nom} (${period === 'week' ? 'semaine' : 'mois'}) : aucune erreur, charge « non planifiée », phrase dite`, () => {
        const st = { ...state, config: { ...state.config!, workload: { ...state.config!.workload!, period } } };
        const w = computeWorkload(def, st, [action('p', fields as FieldValues), action('p', { responsable: 'Dan', charge: 2, echeance: '2026-06-03' })]);
        expect(w.unscheduled.map((c) => c.load)).toEqual([3]);
        expect(w.explanations.join(' ')).toMatch(/date antérieure à l’an 1001 ou postérieure à 9998/);
      });
    }
  }
  it('charge partagée : un projet porte une date de l’an 0202, le portefeuille se calcule pour tous', () => {
    const a = project('a', 'Alpha');
    const b = project('b', 'Beta');
    const w = computeSharedWorkload(
      [
        { project: a, def, items: [action('a', { responsable: 'Dan', charge: 2, echeance: '2026-06-03' })] },
        { project: b, def, items: [action('b', { responsable: 'Dan', charge: 3, echeance: '0202-06-01' })] },
      ],
      'week',
      [],
    );
    expect(w.groups[0]!.resources.find((r) => r.resource === 'Dan')!.unscheduled).toBe(3);
  });
});

describe('intégration de CAL-g : phrase de la capacité de la charge partagée', () => {
  it('une seule capacité, mensuelle, vue par semaine : pas de phrase de capacité (elle ne s’applique pas au tableau)', () => {
    const capacities: SharedCapacity[] = [{ resource: 'Zoé', unit: 'j', period: 'month', capacity: 20, updatedAt: '', updatedBy: '' }];
    const w = computeSharedWorkload([{ project: project('a', 'Alpha'), def, items: [action('a', { responsable: 'Dan', charge: 1, echeance: '2031-03-12' })] }], 'week', capacities);
    expect(w.explanations).not.toContain(WORKLOAD_CAPACITY_TEXT);
  });
  it('une capacité hebdomadaire de la même unité : la phrase est dite', () => {
    const capacities: SharedCapacity[] = [{ resource: 'Zoé', unit: 'j', period: 'week', capacity: 5, updatedAt: '', updatedBy: '' }];
    const w = computeSharedWorkload([{ project: project('a', 'Alpha'), def, items: [action('a', { responsable: 'Dan', charge: 1, echeance: '2031-03-12' })] }], 'week', capacities);
    expect(w.explanations).toContain(WORKLOAD_CAPACITY_TEXT);
  });
});
