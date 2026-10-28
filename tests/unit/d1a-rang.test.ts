/**
 * D1A — rang d'une carte (UC-16, UC-42) : clés fractionnaires en chaîne, comparées octet à octet. Une insertion crée UNE
 * clé entre deux voisines ; l'ordre est total et identique sur tous les postes.
 */
import { describe, expect, it } from 'vitest';
import {
  RANK_ALPHABET,
  RANK_MAX_LENGTH,
  RANK_OVERFLOW_MESSAGE,
  compareItemsByRank,
  compareRank,
  instantOfId,
  isValidRank,
  rankBetween,
  rankForNewItem,
  rankFromIndex,
} from '../../src/core/domain/rank';

/** Générateur déterministe (mulberry32) : les essais au hasard sont rejouables. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sorted = (keys: string[]): boolean => keys.every((k, i) => i === 0 || keys[i - 1]! < k);

describe('rankBetween', () => {
  it('crée une clé strictement entre deux voisines (cas limites)', () => {
    const pairs: Array<[string, string]> = [
      ['00000001', '00000002'], // voisines immédiates
      ['1', '2'],
      ['1', '10'.replace('10', '11')],
      ['a', 'ab'], // préfixe
      ['abc', 'abd'],
      ['10', '2'], // clé finissant par « 0 »
      ['00000010', '00000020'],
      ['0', 'z'],
      ['zz', 'zzz'],
      ['A', 'a'],
      ['1V', '1W'],
    ];
    for (const [a, b] of pairs) {
      const k = rankBetween(a, b);
      expect(isValidRank(k), `${a}|${b} → ${k}`).toBe(true);
      expect(a < k && k < b, `${a} < ${k} < ${b}`).toBe(true);
    }
  });

  it('avant la première, après la dernière, liste vide', () => {
    const first = rankBetween(null, '00000001');
    expect(first < '00000001').toBe(true);
    expect(isValidRank(first)).toBe(true);
    expect(() => rankBetween(null, '0')).toThrow(); // « 0 » est la plus petite clé : rien au-dessous
    const last = rankBetween('00000005', null);
    expect(last > '00000005').toBe(true);
    expect(isValidRank(last)).toBe(true);
    expect(isValidRank(rankBetween('zzzz', null))).toBe(true);
    expect(rankBetween('zzzz', null) > 'zzzz').toBe(true);
    expect(isValidRank(rankBetween(null, null))).toBe(true);
  });

  it('après la dernière : la clé reste proche de celle de la dernière (pas de saut dans l’espace des clés)', () => {
    const last = rankForNewItem(1_790_000_000_000, 7);
    const after = rankBetween(last, null);
    expect(after > last).toBe(true);
    // une carte créée ensuite (instant ou numéro plus grand) doit rester au-dessous de la carte déposée en bas
    expect(rankForNewItem(1_790_000_000_001, 8) > after).toBe(true);
    expect(after.length).toBeLessThanOrEqual(last.length + 1);
  });

  it('refuse une paire qui n’admet aucune clé entre elles', () => {
    expect(() => rankBetween('b', 'a')).toThrow();
    expect(() => rankBetween('a', 'a')).toThrow();
    expect(() => rankBetween('a', 'a0')).toThrow(); // « a0 » suit « a » sans rien entre
  });

  it('propriété : 2 000 insertions à des endroits tirés au hasard donnent l’ordre attendu', () => {
    const rand = rng(42);
    const list: string[] = [];
    for (let n = 0; n < 2000; n++) {
      const at = Math.floor(rand() * (list.length + 1));
      const key = rankBetween(list[at - 1] ?? null, list[at] ?? null);
      list.splice(at, 0, key);
    }
    expect(list).toHaveLength(2000);
    expect(sorted(list)).toBe(true);
    for (const k of list) {
      expect(isValidRank(k)).toBe(true);
      expect(k.length).toBeLessThanOrEqual(RANK_MAX_LENGTH);
      expect(k).not.toBe('');
      for (const c of k) expect(RANK_ALPHABET.includes(c)).toBe(true);
    }
  });

  it('propriété : 300 insertions successives au même endroit restent valides et sous la borne', () => {
    for (const side of ['above', 'below'] as const) {
      const a = '00000001';
      const b = '00000002';
      let lo: string | null = a;
      let hi: string | null = b;
      for (let n = 0; n < 300; n++) {
        const k = rankBetween(lo, hi);
        expect(isValidRank(k)).toBe(true);
        expect(k.length).toBeLessThanOrEqual(RANK_MAX_LENGTH);
        expect(lo !== null && lo < k && hi !== null && k < hi).toBe(true);
        if (side === 'above') hi = k;
        else lo = k;
      }
    }
  });

  it('dépasse la borne : refus en français, jamais de troncature', () => {
    let lo: string | null = '00000001';
    let hi: string | null = '00000002';
    let failure: unknown;
    try {
      for (let n = 0; n < 5000; n++) {
        const k = rankBetween(lo, hi);
        hi = k;
      }
    } catch (e) {
      failure = e;
    }
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe(RANK_OVERFLOW_MESSAGE);
    expect(RANK_OVERFLOW_MESSAGE).toBe('Cette colonne a été réorganisée trop de fois à cet endroit : déplacez la carte ailleurs.');
    expect(String(hi).length).toBeLessThanOrEqual(RANK_MAX_LENGTH);
    void lo;
  });
});

describe('rankFromIndex et rankForNewItem', () => {
  it('clé d’un index : 8 signes, croissante, base 62', () => {
    expect(rankFromIndex(0)).toBe('00000000');
    expect(rankFromIndex(1)).toBe('00000001');
    expect(rankFromIndex(61)).toBe('0000000z');
    expect(rankFromIndex(62)).toBe('00000010');
    expect(rankFromIndex(10_000)).toHaveLength(8);
    for (let i = 1; i < 3000; i++) expect(rankFromIndex(i - 1) < rankFromIndex(i)).toBe(true);
    expect(() => rankFromIndex(-1)).toThrow();
    expect(() => rankFromIndex(1.5)).toThrow();
  });

  it('élément nouveau : croît avec l’instant puis le numéro, et dépasse toute clé de départ jusqu’à 10 millions d’éléments', () => {
    const t = 1_790_000_000_000;
    expect(rankForNewItem(t, 1)).toHaveLength(11);
    expect(rankForNewItem(t, 1) < rankForNewItem(t, 2)).toBe(true);
    expect(rankForNewItem(t, 999) < rankForNewItem(t + 1, 1)).toBe(true);
    expect(rankForNewItem(t, 238_327) < rankForNewItem(t + 1, 1)).toBe(true);
    for (const i of [1, 10, 10_000, 1_000_000, 10_000_000]) expect(rankFromIndex(i) < rankForNewItem(t, 1)).toBe(true);
    // même instant, même numéro : même clé (identique sur tous les postes)
    expect(rankForNewItem(t, 5)).toBe(rankForNewItem(t, 5));
    expect(isValidRank(rankForNewItem(t, 5))).toBe(true);
  });
});

describe('instantOfId', () => {
  it('lit les 48 premiers bits d’un UUID v7 ; null pour tout autre identifiant', () => {
    expect(instantOfId('019bdc3e-a1b2-7c3d-8e4f-0123456789ab')).toBe(0x019bdca1b2 * 0 + Number.parseInt('019bdc3ea1b2', 16));
    expect(instantOfId('00000000-0000-7000-8000-000000000000')).toBe(0);
    expect(instantOfId('01a181f2-4f07-4f61-83e8-2db7629909dd')).toBeNull(); // version 4
    expect(instantOfId('i1')).toBeNull();
    expect(instantOfId('')).toBeNull();
  });
});

describe('compareRank, compareItemsByRank, isValidRank', () => {
  it('compare octet à octet, jamais selon la langue du poste', () => {
    expect(compareRank('B', 'a')).toBeLessThan(0); // majuscule avant minuscule
    expect(compareRank('9', 'A')).toBeLessThan(0);
    expect(compareRank('Z', 'a')).toBeLessThan(0);
    expect(compareRank('a', 'a')).toBe(0);
    expect(compareRank('ab', 'a')).toBeGreaterThan(0);
    // un tri par la langue (localeCompare) classerait « a » avant « B » : le tri du noyau ne le fait pas
    expect(['a', 'B', 'A'].sort(compareRank)).toEqual(['A', 'B', 'a']);
  });

  it('ordre d’affichage : rang, numéro de référence, type, identifiant ; sans rang après', () => {
    const mk = (id: string, ref: string, typeKey: string, rank?: string) => ({ id, ref, typeKey, rank });
    const items = [
      mk('i5', 'A-5', 'tache'),
      mk('i2', 'A-2', 'tache', '00000003'),
      mk('i1', 'A-1', 'tache', '00000003'),
      mk('i9', 'T-1', 'risque', '00000003'),
      mk('i3', 'A-3', 'tache', '00000001'),
      mk('i4', 'A-4', 'tache', ''),
      mk('i6', 'A-10', 'tache'),
      mk('i8', 'A-5', 'autre'),
    ];
    const order = [...items].sort(compareItemsByRank).map((i) => i.id);
    // rang 1 ; puis rang 3 : n° 1 (« risque » avant « tache »), puis n° 2
    expect(order.slice(0, 4)).toEqual(['i3', 'i9', 'i1', 'i2']);
    // sans rang (absent ou vide) : après les cartes à rang, par numéro de référence puis type puis identifiant
    expect(order.slice(4)).toEqual(['i4', 'i8', 'i5', 'i6']);
  });

  it('validation de forme et borne de 128 signes', () => {
    expect(isValidRank('0')).toBe(true);
    expect(isValidRank('a'.repeat(128))).toBe(true);
    expect(isValidRank('a'.repeat(129))).toBe(false);
    expect(isValidRank('')).toBe(false);
    expect(isValidRank('é')).toBe(false);
    expect(isValidRank('ab-c')).toBe(false);
    expect(isValidRank('a b')).toBe(false);
    expect(isValidRank(12 as never)).toBe(false);
    expect(RANK_MAX_LENGTH).toBe(128);
    expect(RANK_ALPHABET).toHaveLength(62);
  });
});
