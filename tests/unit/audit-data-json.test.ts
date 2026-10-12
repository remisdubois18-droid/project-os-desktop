import { describe, expect, it } from 'vitest';
import { parseJson } from '../../src/backend/util/json';

describe('ARCH-004 : absence facultative distincte de corruption', () => {
  it('accepte absence SQL/optionnelle et JSON optionnel null', () => {
    expect(parseJson(null, [])).toEqual([]);
    expect(parseJson(undefined, {})).toEqual({});
    expect(parseJson('null', null)).toBeNull();
    expect(parseJson('{"a":1}', null)).toEqual({ a: 1 });
  });
  it.each(['', '{', 'null', '[]', '42'])('refuse le JSON objet invalide %s', (text) => {
    expect(() => parseJson(text, {})).toThrow(/conservée sans modification/);
  });
  it('ne transforme pas un objet en tableau vide', () => {
    expect(() => parseJson('{}', [])).toThrow(/forme invalide/);
    expect(parseJson('[1]', [])).toEqual([1]);
  });
});
