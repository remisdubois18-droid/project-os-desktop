/** D-1496 : une anomalie qui dit son exécution compte dans la campagne de cette exécution seulement, à l'écran comme au procès-verbal. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { campaignMembership, campaignWarning, qualityOverview } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { campaignRestriction } from '../../src/core/quality/proces-verbal';
import { item } from '../fixtures/bao14/items';

const def = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.cycle_v').at(-1)!.definition as MethodDefinition;
const config = resolveQualityConfig(def).config!;
const anomaly = (id: string, fields: FieldValues, state = 'ouverte') => item(id, 'anomalie', state, { cas_test: 't1', gravite: 'majeure', ...fields }, { ref: id.toUpperCase() });
/** Le même cas de test, joué dans deux campagnes : l'anomalie est née dans la seconde. */
const base = [
  item('t1', 'cas_test', 'a_executer'),
  item('c1', 'campagne', 'en_cours', { fin: '2031-09-30' }, { ref: 'CA-1' }),
  item('c2', 'campagne', 'en_cours', { fin: '2031-10-31' }, { ref: 'CA-2' }),
  item('x1', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }, { ref: 'EX-1' }),
  item('x2', 'execution', 'en_echec', { cas_test: 't1', campagne: 'c2' }, { ref: 'EX-2' }),
];
const opened = (items: Item[]) => {
  const o = qualityOverview(def, config, items);
  return { scope: o.anomalyScope, ...Object.fromEntries(o.campaigns.map((c) => [c.ref, c.anomalies.open])) };
};
const listed = (items: Item[], campaign: string) => campaignRestriction(def, config, items, campaign).find((r) => r.typeKey === 'anomalie')?.itemIds;

describe('anomalie née dans une campagne (Cycle en V)', () => {
  it('compte dans sa campagne seulement : tableau, procès-verbal et avertissement avant de terminer', () => {
    const items = [...base, anomaly('a1', { execution: 'x2' })];
    expect(opened(items)).toEqual({ scope: 'campaign', 'CA-1': 0, 'CA-2': 1 });
    expect([listed(items, 'c1'), listed(items, 'c2')]).toEqual([[], ['a1']]);
    expect(campaignWarning(def, items[1]!, () => items)).toBeNull();
    expect(campaignWarning(def, items[2]!, () => items)).toContain('1 anomalie ouverte');
  });
  it('sans exécution, elle compte dans chaque campagne de son cas de test, et l’écran le dit', () => {
    const items = [...base, anomaly('a1', { execution: 'x2' }), anomaly('a2', {})];
    expect(opened(items)).toEqual({ scope: 'mixed', 'CA-1': 1, 'CA-2': 2 });
    expect(listed(items, 'c1')).toEqual(['a2']);
  });
  it('une anomalie close sans exécution ne change rien à l’écran', () => {
    expect(opened([...base, anomaly('a1', { execution: 'x2' }), anomaly('a2', {}, 'verifiee')]).scope).toBe('campaign');
  });
  it('exécution supprimée, inconnue ou sans campagne : l’anomalie suit son cas de test, elle ne se perd pas', () => {
    const gone = base.map((i) => (i.id === 'x2' ? { ...i, deletedAt: '2031-10-01T00:00:00.000Z' } : i));
    expect(opened([...gone, anomaly('a1', { execution: 'x2' })])).toEqual({ scope: 'mixed', 'CA-1': 1, 'CA-2': 0 });
    expect(opened([...base, anomaly('a1', { execution: 'ailleurs' })])).toMatchObject({ scope: 'mixed', 'CA-1': 1, 'CA-2': 1 });
    expect(opened([...base, item('x3', 'execution', 'en_echec', { cas_test: 't1' }), anomaly('a1', { execution: 'x3' })])).toMatchObject({ scope: 'mixed', 'CA-1': 1, 'CA-2': 1 });
  });
  it('campagne à la corbeille : son anomalie suit le cas de test, et l’écran le dit', () => {
    const gone = base.map((i) => (i.id === 'c2' ? { ...i, deletedAt: '2031-10-01T00:00:00.000Z' } : i));
    expect(opened([...gone, anomaly('a1', { execution: 'x2' })])).toEqual({ scope: 'mixed', 'CA-1': 1 });
  });
  it('un test en échec sans anomalie à lui garde celle de l’autre campagne ; avec la sienne, il ne la montre plus', () => {
    const failed = base.map((i) => (i.id === 'x1' ? { ...i, state: 'en_echec' } : i));
    const items = [...failed, anomaly('a1', { execution: 'x2' })];
    expect(opened(items)).toEqual({ scope: 'campaign', 'CA-1': 1, 'CA-2': 1 });
    expect(listed([...items, anomaly('a2', { execution: 'x1' })], 'c1')).toEqual(['a2']);
    expect(listed([...items, anomaly('a2', { execution: 'x1' })], 'c2')).toEqual(['a1']);
  });
  it('une méthode sans champ « exécution », ou avec deux, garde la règle du cas de test', () => {
    const items = [...base, anomaly('a1', { execution: 'x2' })];
    for (const more of [null, 'autre_execution']) {
      const other = structuredClone(def);
      const type = other.objectTypes.find((t) => t.key === 'anomalie')!;
      if (more === null) type.fields = type.fields.filter((f) => f.key !== 'execution');
      else type.fields.push({ ...type.fields.find((f) => f.key === 'execution')!, key: more, label: 'Autre exécution' });
      expect(qualityOverview(other, resolveQualityConfig(other).config!, items).anomalyScope).toBe('tests');
      expect(campaignMembership(other, resolveQualityConfig(other).config!, items)('c1').anomalies.map((a) => a.id)).toEqual(['a1']);
    }
  });
});
