/** D-1379 : avant de terminer une campagne, ce qu'il y reste ; un cas de test abandonné ne se propose plus. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { campaignWarning, testsToPlan } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;
const items = [
  item('t1', 'cas_test', 'reussi'),
  item('t2', 'cas_test', 'a_executer'),
  item('t3', 'cas_test', 'a_executer'),
  item('c1', 'campagne', 'en_cours'),
  item('c2', 'campagne', 'en_cours'),
  item('x1', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }),
  item('x2', 'execution', 'en_echec', { cas_test: 't2', campagne: 'c1' }),
  item('x3', 'execution', 'a_executer', { cas_test: 't3', campagne: 'c1' }),
  item('x4', 'execution', 'reussie', { cas_test: 't1', campagne: 'c2' }),
  item('a1', 'anomalie', 'ouverte', { cas_test: 't2', gravite: 'bloquante' }),
  item('a2', 'anomalie', 'verifiee', { cas_test: 't2', gravite: 'mineure' }),
];
const said = (id: string, all: readonly Item[] = items) => campaignWarning(def, all.find((i) => i.id === id)!, () => all);

describe('D-1379 — terminer une campagne', () => {
  it('dit les tests en échec, à exécuter, et les anomalies encore ouvertes avec leur gravité', () => {
    const text = said('c1')!;
    expect(text).toMatch(/^Il reste dans cette campagne : 1 test en échec, 1 test à exécuter, 1 anomalie ouverte \(.+ : 1\)\.$/);
    expect(text.toLowerCase()).toContain('bloquante : 1');
  });
  it('rien à dire : tout est réussi ; et pour un autre élément, les éléments ne sont même pas lus', () => {
    expect(said('c2')).toBeNull();
    const unread = () => {
      throw new Error('lu pour rien');
    };
    expect(campaignWarning(def, items[0]!, unread)).toBeNull();
    expect(campaignWarning({ ...def, modules: {} }, items[3]!, unread)).toBeNull();
  });
  it('un cas de test abandonné ne se propose plus dans une campagne ; un test réussi se rejoue', () => {
    const cancelled = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'cas_test')!.workflow)!.states.find((s) => s.category === 'cancelled')!.key;
    const tests = [items[0]!, items[1]!, item('t9', 'cas_test', cancelled)];
    expect(testsToPlan(def, config, tests).map((t) => t.id)).toEqual(['t1', 't2']);
  });
});
