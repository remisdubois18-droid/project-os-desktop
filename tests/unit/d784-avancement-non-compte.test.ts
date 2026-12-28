/** D-784 : un type fait au Studio sans usage n'entre pas dans l'avancement ; l'écran dit lequel et où le régler. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { leftOutText, typeProgress, typesLeftOut } from '../../src/core/domain/cockpit';
import { simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = {
  ...simpleMethod,
  objectTypes: [...simpleMethod.objectTypes, { key: 'site', label: 'Site', pluralLabel: 'Sites', refPrefix: 'SI', traits: [], workflow: 'action', fields: [] }],
};
const items = (typeKey: string, n: number, extra: Partial<Item> = {}) => Array.from({ length: n }, (_, i) => ({ id: `${typeKey}${i}`, typeKey, state: 'a_faire', fields: {}, ...extra }) as unknown as Item);

describe('D-784 : types laissés hors de l’avancement', () => {
  it('40 sites : aucun avancement, et la raison est donnée', () => {
    const all = items('site', 40);
    expect(typeProgress(def, all)).toEqual([]);
    const left = typesLeftOut(def, all);
    expect(left.map((x) => [x.type.key, x.count])).toEqual([['site', 40]]);
    expect(leftOutText(left)).toMatch(/^40 éléments \(« Site »\) n’entrent pas dans l’avancement\. .*« Méthodes ».*« Usages transverses »/);
  });

  it('jamais pour un type que la méthode range ailleurs, ni pour un élément supprimé', () => {
    expect(typesLeftOut(def, [...items('partie_prenante', 3), ...items('risque', 2), ...items('reunion', 2), ...items('site', 1, { deletedAt: '2026-12-28T10:00:00Z' })])).toEqual([]);
  });

  it('un usage réglé fait entrer le type dans l’avancement', () => {
    const counted = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'site' ? { ...t, traits: ['deliverable' as const] } : t)) };
    expect(typesLeftOut(counted, items('site', 4))).toEqual([]);
    expect(typeProgress(counted, items('site', 4))).toMatchObject([{ typeKey: 'site', total: 4 }]);
  });
});
