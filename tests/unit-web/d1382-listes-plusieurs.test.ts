/** D-1382 : plusieurs choix et plusieurs personnes se changent dans la liste, une case à la fois ou sur plusieurs lignes. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { PEOPLE_MAX } from '../../src/core/domain/fields';
import { simpleMethod } from '../../src/core/methods/builtin';
import { addPatch, cellEditable, cellPatch, fieldPatch, sameField, sharedFields } from '../../src/renderer/features/projects/tasks/list-edit';
import { CHANGED_SINCE } from '../../src/renderer/features/projects/tasks/task-gestures';
import { item } from '../fixtures/bao14/items';

const def: MethodDefinition = {
  ...simpleMethod,
  objectTypes: simpleMethod.objectTypes.map((t) =>
    t.key === 'action'
      ? { ...t, fields: [...t.fields, { key: 'zones', label: 'Zones', type: 'multienum', options: ['nord', 'sud', 'est'].map((key) => ({ key, label: key })) }, { key: 'equipe', label: 'Équipe', type: 'people' }, { key: 'pieces', label: 'Pièces', type: 'references' }] }
      : t,
  ),
};
const row = (fields: Record<string, unknown> = {}): Item => item('a1', 'action', 'a_faire', fields);

describe('D-1382 — plusieurs valeurs dans une case', () => {
  it('les zones et les personnes se modifient sur place ; plusieurs éléments liés restent dans la fiche', () => {
    expect(['zones', 'equipe', 'pieces'].map((c) => cellEditable(def, row(), c))).toEqual([true, true, false]);
    expect(sharedFields(def, [row()]).map((f) => f.key)).toEqual(expect.arrayContaining(['zones', 'equipe']));
  });
  it('une même liste, dans un autre ordre ou vide, n’est pas un changement', () => {
    expect(sameField(['nord', 'sud'], ['sud', 'nord'])).toBe(true);
    expect(sameField([], null)).toBe(true);
    expect(sameField(undefined, '')).toBe(true);
    expect(sameField(['nord'], ['nord', 'sud'])).toBe(false);
    expect(sameField(0, null)).toBe(false);
    expect(sameField(false, null)).toBe(false);
  });
  it('la case enregistre la liste ; tout décocher la vide ; changée ailleurs entre-temps, elle n’est pas écrasée', () => {
    const a = row({ zones: ['nord'] });
    expect(cellPatch(def, 'zones', ['nord', 'sud'], ['nord'])(a)).toEqual({ fields: { zones: ['nord', 'sud'] } });
    expect(cellPatch(def, 'zones', [], ['nord'])(a)).toEqual({ fields: { zones: null } });
    expect(cellPatch(def, 'zones', ['sud'], ['est'])(a)).toEqual({ why: CHANGED_SINCE });
  });
  it('sur plusieurs lignes : ajouter garde ce que chacune a, remplacer non', () => {
    expect(addPatch(def, 'zones', ['sud'])(row({ zones: ['nord'] }))).toEqual({ fields: { zones: ['nord', 'sud'] } });
    expect(addPatch(def, 'equipe', ['Camille Petit', 'Alex'])(row({ equipe: ['Camille Petit'] }))).toEqual({ fields: { equipe: ['Camille Petit', 'Alex'] } });
    expect(addPatch(def, 'equipe', ['Alex'])(row())).toEqual({ fields: { equipe: ['Alex'] } });
    expect(fieldPatch(def, 'zones', ['sud'])(row({ zones: ['nord'] }))).toEqual({ fields: { zones: ['sud'] } });
  });
  it('une ligne sans cette information, ou déjà pleine, est laissée avec sa raison', () => {
    expect(addPatch(def, 'zones', ['sud'])(item('d1', 'decision', 'a_prendre'))).toHaveProperty('why');
    const full = Array.from({ length: PEOPLE_MAX }, (_, i) => `Personne ${i}`);
    expect(addPatch(def, 'equipe', ['Alex'])(row({ equipe: full }))).toEqual({ why: `cite déjà ${PEOPLE_MAX} personnes` });
    expect(addPatch(def, 'equipe', ['Personne 3'])(row({ equipe: full }))).toEqual({ fields: { equipe: full } });
  });
});
