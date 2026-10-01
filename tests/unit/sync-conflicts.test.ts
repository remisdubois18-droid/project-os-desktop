/**
 * Analyse pure des conflits (C4, ADR-K9) : fusion par clés, conflit de même champ, transition, suppression, base
 * causale (concurrence connue) prioritaire sur la révision.
 */
import { describe, expect, it } from 'vitest';
import { analyzeDelete, analyzeTransition, analyzeUpdate, pushResponseSchema, sameValue, type ItemSnapshot } from '../../src/core/sync';

const item = (over: Partial<ItemSnapshot> = {}): ItemSnapshot => ({ rev: 3, title: 'T', phase: null, state: 'a_faire', fields: { description: 'Point', priorite: 'normale' }, deleted: false, projectId: 'p', ...over });

describe('analyse des conflits', () => {
  it('à jour : réduite aux clés fournies et changées, révision du point', () => {
    const a = analyzeUpdate({ id: 'x', rev: 3, title: 'T', fields: { description: 'Neuve', priorite: 'normale' } }, [{ key: 'fields.description', before: 'Point', after: 'Neuve' }], item());
    expect(a).toEqual({ kind: 'apply', params: { id: 'x', rev: 3, fields: { description: 'Neuve' } }, merged: false });
  });

  it('révision dépassée, clés différentes : fusion sur la révision actuelle', () => {
    const a = analyzeUpdate({ id: 'x', rev: 2, fields: { priorite: 'haute' } }, [{ key: 'fields.priorite', before: 'normale', after: 'haute' }], item({ fields: { description: 'Changée ailleurs', priorite: 'normale' } }));
    expect(a).toEqual({ kind: 'apply', params: { id: 'x', rev: 3, fields: { priorite: 'haute' } }, merged: true });
  });

  it('même clé changée ailleurs vers une autre valeur : conflit avec base, sienne, celle du point', () => {
    const a = analyzeUpdate({ id: 'x', rev: 2, fields: { description: 'Mienne' } }, [{ key: 'fields.description', before: 'Base', after: 'Mienne' }], item());
    expect(a).toMatchObject({ kind: 'conflict', detail: { kind: 'same-field', fields: [{ key: 'fields.description', base: 'Base', mine: 'Mienne', theirs: 'Point' }] } });
  });

  it('même valeur des deux côtés : pas de conflit', () => {
    expect(analyzeUpdate({ id: 'x', rev: 2, fields: { description: 'Point' } }, [{ key: 'fields.description', before: 'Base', after: 'Point' }], item()).kind).toBe('apply');
  });

  it('base causale : non concurrente malgré des révisions différentes (dérive locale) ; concurrente malgré la même révision', () => {
    expect(analyzeUpdate({ id: 'x', rev: 9, fields: { description: 'Mienne' } }, [{ key: 'fields.description', before: 'Base', after: 'Mienne' }], item(), false)).toMatchObject({ kind: 'apply', params: { rev: 3 } });
    expect(analyzeUpdate({ id: 'x', rev: 3, fields: { description: 'Mienne' } }, [{ key: 'fields.description', before: 'Base', after: 'Mienne' }], item(), true).kind).toBe('conflict');
  });

  it('objet supprimé au point : conflit suppression/modification', () => {
    expect(analyzeUpdate({ id: 'x', rev: 3, title: 'U' }, [{ key: 'title', before: 'T', after: 'U' }], item({ deleted: true }))).toMatchObject({ kind: 'conflict', detail: { kind: 'deleted-modified' } });
  });

  it('transition : même état de départ → rejouée ; état changé → transition-invalid ; suppression concurrente → conflit', () => {
    expect(analyzeTransition({ id: 'x', rev: 2, to: 'en_cours' }, [{ key: 'state', before: 'a_faire', after: 'en_cours' }], item())).toMatchObject({ kind: 'apply', merged: true, params: { rev: 3 } });
    expect(analyzeTransition({ id: 'x', rev: 2, to: 'en_cours' }, [{ key: 'state', before: 'a_faire', after: 'en_cours' }], item({ state: 'terminee' }))).toMatchObject({ kind: 'conflict', detail: { kind: 'transition-invalid', fields: [{ theirs: 'terminee' }] } });
    expect(analyzeDelete({ id: 'x', rev: 2 }, item())).toMatchObject({ kind: 'conflict', detail: { kind: 'deleted-modified' } });
    expect(analyzeDelete({ id: 'x', rev: 2 }, item(), false)).toMatchObject({ kind: 'apply', params: { rev: 3 } });
  });

  it('égalité de valeurs indépendante de l’ordre des clés', () => {
    expect(sameValue({ a: 1, b: [1, { c: 2, d: 3 }] }, { b: [1, { d: 3, c: 2 }], a: 1 })).toBe(true);
    expect(sameValue(null, undefined)).toBe(true);
    expect(sameValue('1', 1)).toBe(false);
  });
});

describe('MC15-K-7 : conflit d’une sorte inconnue de ce poste (point plus récent)', () => {
  it('ignoré, jamais une erreur d’analyse : le refus et son message restent', () => {
    const r = pushResponseSchema.parse({
      results: [{ id: 'o1', status: 'refused', code: 'CONFLICT', message: 'Refusée.', conflict: { kind: 'sorte-future', entityKind: 'item', entityId: 'x', projectId: null, fields: [] } }],
      pointTime: new Date().toISOString(),
    });
    expect(r.results[0]).toEqual({ id: 'o1', status: 'refused', code: 'CONFLICT', message: 'Refusée.' });
  });
});

describe('MC16-K-7 : conflit d’une sorte connue mais mal formé', () => {
  it('erreur d’analyse dite, jamais écarté sans trace', () => {
    expect(() =>
      pushResponseSchema.parse({
        results: [{ id: 'o1', status: 'refused', code: 'CONFLICT', message: 'Refusée.', conflict: { kind: 'same-field', entityKind: 'item' } }],
        pointTime: new Date().toISOString(),
      }),
    ).toThrow();
  });
});
