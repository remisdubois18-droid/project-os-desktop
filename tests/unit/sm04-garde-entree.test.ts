/**
 * SM-04, étape 1 — garde d'entrée et clés réservées, au niveau du noyau pur (ARB-R-20, ARB-I-19).
 * `filled('constructor')` : `valueOf` ne lit que les clés propres. Clés de champ réservées : refusées par la validation.
 * Garde JSON (`input-guard.ts`) : profondeur 64, clés interdites à toute profondeur, taille.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { evaluateCondition } from '../../src/core/domain/conditions';
import { draftReservedKeyIssues, validateMethodDefinition } from '../../src/core/domain/method-validation';
import { guardJson } from '../../src/core/domain/input-guard';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';

const vide = { title: 'T', state: 'a_faire', category: 'todo' as const, fields: {} };

describe('SM-04 — valueOf ne lit que les clés propres', () => {
  it.each(['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf'])('filled(%s) est faux sur un objet sans champ', (champ) => {
    expect(evaluateCondition({ op: 'filled', field: champ }, vide).ok).toBe(false);
  });
  it('un vrai champ rempli reste lu ; « category » vaut la catégorie d’état quand aucun champ ne porte ce nom', () => {
    expect(evaluateCondition({ op: 'filled', field: 'x' }, { ...vide, fields: { x: 'a' } }).ok).toBe(true);
    expect(evaluateCondition({ op: 'eq', field: 'category', value: 'todo' }, vide).ok).toBe(true);
  });
});

describe('SM-04 — clés de champ réservées à l’écriture d’un brouillon (ARB-R-20)', () => {
  const base = (): MethodDefinition => structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!);
  it.each(['category', 'constructor', 'prototype'])('un champ de clé « %s » est signalé à l’écriture', (key) => {
    const def = base();
    def.objectTypes[0]!.fields.push({ key, label: 'X', type: 'text' } as never);
    expect(draftReservedKeyIssues(def).some((i) => i.message.includes(key))).toBe(true);
  });
  it('un état qui porte la propriété « category » est accepté (les 19 méthodes en portent)', () => {
    expect(draftReservedKeyIssues(base())).toEqual([]);
    expect(validateMethodDefinition(base()).ok).toBe(true);
  });
  it('la validation seule ne refuse pas un vrai champ « category » déjà présent (R1-G-3 : lecture, pack, relais)', () => {
    const def = base();
    def.objectTypes[0]!.fields.push({ key: 'category', label: 'Catégorie', type: 'text' } as never);
    expect(validateMethodDefinition(def).ok).toBe(true);
  });
});

describe('SM-04 — garde JSON', () => {
  const profond = (n: number): unknown => { let v: unknown = { feuille: 1 }; for (let i = 0; i < n; i++) v = { a: v }; return v; };
  it('refuse 2 000 niveaux par une phrase française', () => {
    const r = guardJson(profond(2000));
    expect(r).toMatch(/niveaux/);
  });
  it('accepte 64 niveaux, refuse 65 et plus', () => {
    expect(guardJson(profond(60))).toBeNull();
    expect(guardJson(profond(70))).not.toBeNull();
  });
  it.each(['__proto__', 'constructor', 'prototype'])('refuse la clé %s à toute profondeur, dans un tableau aussi', (cle) => {
    const hostile = JSON.parse(`{"x":[{"y":{"${cle}":{"z":1}}}]}`);
    expect(guardJson(hostile)).toMatch(/interdite|réservé/);
  });
  it('accepte « category » (propriété d’état) et un objet ordinaire', () => {
    expect(guardJson({ states: [{ category: 'todo' }] })).toBeNull();
  });
});
