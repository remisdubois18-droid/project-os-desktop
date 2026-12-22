/** V2-2 (D-216) — le texte d’un contrôle de passage d’étape s’accorde au nombre (jamais « (s) »). */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { PhaseCheck } from '../../src/core/contracts/method';
import { evaluatePhaseCheck, type CheckContext } from '../../src/core/domain/phases';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

const typeKey = phasesMethod.objectTypes[0]!.key;
const item = (title: string): Item => ({ id: title, ref: title, title, typeKey, state: null, phase: null, fields: {}, deletedAt: null }) as unknown as Item;
const detail = (check: object, titles: string[]) =>
  evaluatePhaseCheck({ message: 'Contrôle', typeKeys: [typeKey], scope: 'project', ...check } as PhaseCheck, {
    def: phasesMethod,
    items: titles.map(item),
    projectName: 'P',
    projectFields: {},
    phaseKey: null,
  } as CheckContext).detail;
const all = { kind: 'all_items', condition: { op: 'in', field: 'title', values: ['a'] } };

describe('V2-2 : accord des contrôles de passage', () => {
  it('« conforme » : 1 puis plusieurs ; aucun élément', () => {
    expect(detail(all, ['a'])).toBe('1 sur 1 conforme.');
    expect(detail(all, ['a', 'b'])).toBe('1 sur 2 conformes.');
    expect(detail(all, [])).toBe('Aucun élément concerné.');
  });
  it('« attendu » et « élément » : 1 puis plusieurs', () => {
    expect(detail({ kind: 'min_items', min: 1 }, ['a'])).toBe('1 élément pour 1 attendu.');
    expect(detail({ kind: 'min_items', min: 2 }, ['a', 'b'])).toBe('2 éléments pour 2 attendus.');
  });
});
