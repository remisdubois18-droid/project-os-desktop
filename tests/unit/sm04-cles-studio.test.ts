/**
 * Intégration de SM-04 (relecture adverse, D-156) : le Studio, l'assistant et l'insertion d'un pack d'éléments ne fabriquent jamais
 * une clé que la garde d'entrée (`constructor`, `prototype`, `__proto__`) ou l'écriture du brouillon (`category`) refuse.
 * Sans cela, une option nommée « Prototype » utilisée dans une correspondance rendait le brouillon impossible à enregistrer.
 */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { guardJson } from '../../src/core/domain/input-guard';
import { draftReservedKeyIssues } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { newField, uniqueFieldKey, uniqueKey } from '../../src/core/studio/editing';

describe('SM-04 — clés fabriquées par le Studio', () => {
  it.each([
    ['Prototype', 'prototype_2'],
    ['Constructor', 'constructor_2'],
    ['Maquette', 'maquette'],
  ])('uniqueKey(« %s ») vaut %s', (label, key) => {
    expect(uniqueKey(label, [])).toBe(key);
  });

  it('une correspondance sur une option « Prototype » passe la garde', () => {
    const options = ['Maquette', 'Prototype'].reduce<{ key: string; label: string }[]>((acc, label) => [...acc, { key: uniqueKey(label, acc.map((o) => o.key)), label }], []);
    const table = Object.fromEntries(options.map((o, i) => [o.key, i + 1]));
    expect(guardJson({ op: 'lookup', field: 'nature', table })).toBeNull();
  });

  it.each(['Category', 'Prototype', 'Constructor'])('uniqueFieldKey(« %s ») évite les clés refusées à l’écriture du brouillon', (label) => {
    const key = uniqueFieldKey(label, []);
    expect(key).toBe(`${label.toLowerCase()}_2`);
  });

  it('un champ ajouté (« Prototype ») ne fait pas refuser le brouillon', () => {
    const def = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!);
    const fields = def.objectTypes[0]!.fields as FieldDef[];
    fields.push(newField(fields, 'Prototype', 'text'));
    expect(draftReservedKeyIssues(def)).toEqual([]);
  });
});
