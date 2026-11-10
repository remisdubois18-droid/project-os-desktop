/**
 * SM-13 — identifiants des éléments neufs d'une méthode (`src/core/studio/ids.ts`), fiche point 2 : opaques, conformes à
 * `KEY_PATTERN`, 64 signes au plus, préfixe de genre, tirés au hasard, jamais tirés du libellé (ARB-I-12), jamais redonnés tant
 * qu'ils figurent dans la liste « déjà pris ».
 */
import { describe, expect, it, vi } from 'vitest';
import { KEY_PATTERN } from '../../src/core/contracts/method';
import { MethodElementIdSchema, METHOD_ELEMENT_ID_MAX } from '../../src/core/contracts/method-v2';
import { METHOD_ELEMENT_KINDS, METHOD_ELEMENT_PREFIXES, methodElementIds, newMethodElementId } from '../../src/core/studio/ids';

describe('SM-13 : identifiants d’élément de méthode', () => {
  it('six genres, un préfixe par genre, tous distincts', () => {
    expect([...METHOD_ELEMENT_KINDS].sort()).toEqual(['category', 'check', 'deliverable', 'meeting', 'point', 'rule']);
    const prefixes = METHOD_ELEMENT_KINDS.map((k) => METHOD_ELEMENT_PREFIXES[k]);
    expect(new Set(prefixes).size).toBe(6);
    for (const p of prefixes) expect(p).toMatch(/^[a-z]+_$/);
  });

  it('forme : `KEY_PATTERN`, 64 signes au plus, préfixe de genre, accepté par le schéma', () => {
    for (const kind of METHOD_ELEMENT_KINDS) {
      for (let i = 0; i < 200; i++) {
        const id = newMethodElementId(kind, []);
        expect(id).toMatch(KEY_PATTERN);
        expect(id.length).toBeLessThanOrEqual(METHOD_ELEMENT_ID_MAX);
        expect(id.startsWith(METHOD_ELEMENT_PREFIXES[kind])).toBe(true);
        expect(MethodElementIdSchema.safeParse(id).success).toBe(true);
      }
    }
  });

  it('10 000 tirages distincts', () => {
    const vus = new Set<string>();
    for (let i = 0; i < 10_000; i++) vus.add(newMethodElementId('deliverable', []));
    expect(vus.size).toBe(10_000);
  });

  it('jamais un identifiant de la liste « déjà pris » (même si le hasard le redonne)', () => {
    // Hasard forcé : les deux premiers tirages rendent la même suite d'octets, le troisième une autre.
    const suites = [new Uint8Array(16).fill(1), new Uint8Array(16).fill(1), new Uint8Array(16).fill(2), new Uint8Array(16).fill(1), new Uint8Array(16).fill(2), new Uint8Array(16).fill(3)];
    let n = 0;
    const espion = vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(((cible: Uint8Array) => {
      cible.set(suites[Math.min(n++, suites.length - 1)]!.subarray(0, cible.length));
      return cible;
    }) as never);
    try {
      const premier = newMethodElementId('point', []);
      const second = newMethodElementId('point', [premier]);
      expect(second).not.toBe(premier);
      expect(n).toBe(3);
      const troisieme = newMethodElementId('point', new Set([premier, second]));
      expect([premier, second]).not.toContain(troisieme);
      expect(n).toBe(6);
    } finally {
      espion.mockRestore();
    }
  });

  it('jamais tiré du libellé : la fonction ne reçoit aucun libellé, et deux tirages du même genre diffèrent', () => {
    expect(newMethodElementId.length).toBeLessThanOrEqual(2);
    expect(newMethodElementId('rule', [])).not.toBe(newMethodElementId('rule', []));
  });

  it('`methodElementIds` relève tous les identifiants d’une définition, tous genres confondus ; aucun pour une v1', () => {
    const def = {
      phases: [
        { key: 'a', label: 'A', exit: { id: 'pt_sortie', checks: [{ id: 'pre_un', kind: 'project', condition: { op: 'filled', field: 'x' }, message: 'm' }] }, points: [{ id: 'pt_un', label: 'P', level: 'info', checks: [{ id: 'pre_deux' }] }] },
        { key: 'b', label: 'B' },
      ],
      closure: { id: 'pt_cloture', checks: [] },
      deliverableCategories: [{ id: 'cat_un', label: 'C' }],
      deliverables: [{ id: 'doc_un' }],
      expectedMeetings: [{ id: 'reu_un' }],
      conditionalRules: [{ id: 'regle_un' }],
    };
    expect(methodElementIds(def as never).sort()).toEqual(['cat_un', 'doc_un', 'pre_deux', 'pre_un', 'pt_cloture', 'pt_sortie', 'pt_un', 'regle_un', 'reu_un']);
    expect(methodElementIds({ phases: [{ key: 'a', label: 'A', exit: { checks: [] } }] } as never)).toEqual([]);
    expect(() => methodElementIds({ phases: 'a', deliverables: 3 } as never)).not.toThrow();
  });
});
