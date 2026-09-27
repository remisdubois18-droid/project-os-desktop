/**
 * Écart EC-22 (réponse D-9) : un type conservé qui perd un usage (trait) est signalé dans le plan de migration, avec le
 * nombre d'éléments du type, sans bloquer la migration ni supprimer quoi que ce soit.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { planMethodMigration } from '../../src/core/domain/migration';
import { simpleMethod } from '../../src/core/methods/builtin';

let n = 0;
function item(typeKey: string, extra: Partial<Item> = {}): Item {
  n++;
  return {
    id: `id-${n}`,
    projectId: 'p',
    typeKey,
    ref: `R-${n}`,
    title: `${typeKey} ${n}`,
    state: null,
    fields: {},
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    deletedAt: null,
    phase: null,
    ...extra,
  };
}

const withTraits = (def: MethodDefinition, version: string, traits: Record<string, MethodDefinition['objectTypes'][number]['traits']>): MethodDefinition => ({
  ...def,
  version,
  objectTypes: def.objectTypes.map((t) => (traits[t.key] ? { ...t, traits: traits[t.key]! } : t)),
});

const plan = (from: MethodDefinition, to: MethodDefinition, items: Item[]) =>
  planMethodMigration({ projectId: 'p', from, to, projectName: 'P', projectFields: {}, items });

describe('plan de migration : usages retirés (EC-22)', () => {
  it('signale un usage retiré avec le nombre d’éléments du type, supprimés compris, sans bloquer', () => {
    const from = { ...simpleMethod, version: '1.0.0' };
    const to = withTraits(from, '1.1.0', { reunion: [] });
    const items = [item('reunion'), item('reunion', { deletedAt: '2026-09-01T00:00:00Z' }), item('action')];
    const p = plan(from, to, items);
    expect(p.lostTraits).toEqual([{ typeKey: 'reunion', label: 'Réunion', trait: 'meeting', itemCount: 2 }]);
    expect(p.blocking).toEqual([]);
    expect(p.dataLoss).toEqual([]);
    expect(p.types.every((t) => t.change === 'kept')).toBe(true);
  });

  it('signale aussi un usage retiré sans élément (nombre nul), et ignore un usage ajouté', () => {
    const from = { ...simpleMethod, version: '1.0.0' };
    const to = withTraits(from, '1.1.0', { decision: [], action: ['action', 'milestone'] });
    expect(plan(from, to, []).lostTraits).toEqual([{ typeKey: 'decision', label: 'Décision', trait: 'decision', itemCount: 0 }]);
  });

  it('un type supprimé n’est pas un usage retiré : il reste bloquant s’il est utilisé', () => {
    const from = { ...simpleMethod, version: '1.0.0' };
    const to: MethodDefinition = {
      ...from,
      version: '1.1.0',
      objectTypes: from.objectTypes.filter((t) => t.key !== 'decision'),
      workflows: from.workflows.filter((w) => w.key !== 'decision'),
      views: from.views.filter((v) => !v.typeKeys.includes('decision')),
    };
    const p = plan(from, to, [item('decision')]);
    expect(p.lostTraits).toEqual([]);
    expect(p.blocking).toHaveLength(1);
  });

  it('aucun usage retiré entre deux versions identiques', () => {
    const from = { ...simpleMethod, version: '1.0.0' };
    expect(plan(from, { ...from, version: '1.1.0' }, [item('reunion')]).lostTraits).toEqual([]);
  });
});
