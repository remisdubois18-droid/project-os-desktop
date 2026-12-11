/**
 * Tranche id-mono (mandat D-288) : deux identifiants tirés à la suite dans un même processus sont strictement croissants, même
 * dans une même milliseconde (UUID v7, RFC 9562 § 6.2, méthode 1 : compteur de 12 bits dans `rand_a`). La forme ne change pas.
 */
import { describe, expect, it } from 'vitest';
import { newId, UUID_PATTERN } from '../../src/core/domain/ids';

/** Horodatage (48 bits) écrit en tête d'un identifiant. */
const stampOf = (id: string): number => parseInt(id.slice(0, 8) + id.slice(9, 13), 16);
/** Version (quartet 13) et variante (deux premiers bits du quartet 17). */
const formOk = (id: string): boolean => UUID_PATTERN.test(id) && id[14] === '7' && /[89ab]/.test(id[19]!);

function expectIncreasing(ids: string[]): void {
  for (let i = 1; i < ids.length; i++) {
    if (!(ids[i - 1]! < ids[i]!)) throw new Error(`ordre rompu au rang ${i} : ${ids[i - 1]} puis ${ids[i]}`);
  }
}

describe('id-mono : identifiants strictement croissants dans un processus', () => {
  it('10 000 identifiants tirés à la suite : strictement croissants, tous différents, version 7, variante RFC', () => {
    const ids = Array.from({ length: 10_000 }, () => newId());
    expectIncreasing(ids);
    expect(new Set(ids).size).toBe(10_000);
    expect(ids.every(formOk)).toBe(true);
  });

  it('même instant répété 5 000 fois (plus que le compteur de 12 bits) : toujours croissants, forme intacte', () => {
    const now = Date.now() + 60_000;
    const ids = Array.from({ length: 5_000 }, () => newId(now));
    expectIncreasing(ids);
    expect(new Set(ids).size).toBe(5_000);
    expect(ids.every(formOk)).toBe(true);
    // Le premier garde l'instant demandé ; le débordement n'avance l'horodatage que d'un pas par débordement.
    expect(stampOf(ids[0]!)).toBe(now);
    expect(stampOf(ids[ids.length - 1]!) - now).toBeLessThanOrEqual(5);
    // Au moins un débordement (départ ≤ 0x7ff, donc ≤ 2 304 pas avant 0xfff) : l'horodatage avance d'exactement 1 ms.
    const stamps = ids.map(stampOf);
    expect(stamps).toContain(now + 1);
    for (let i = 1; i < stamps.length; i++) expect(stamps[i]! - stamps[i - 1]!).toBeLessThanOrEqual(1);
  });

  it('horloge qui recule : toujours croissants', () => {
    const base = Date.now() + 120_000;
    const ids = [newId(base), newId(base - 1), newId(base - 1_000), newId(1_000), newId(base - 5), newId(base)];
    expectIncreasing(ids);
    expect(ids.every(formOk)).toBe(true);
    // L'horodatage ne recule pas : celui de l'appel précédent est repris.
    expect(ids.every((id) => stampOf(id) >= base)).toBe(true);
  });

  it('`now` explicite plus grand que le précédent : l’horodatage écrit est exactement `now`', () => {
    const base = Date.now() + 180_000;
    newId(base);
    for (const now of [base + 1, base + 2, base + 1_000, base + 86_400_000]) {
      const id = newId(now);
      expect(stampOf(id)).toBe(now);
      expect(formOk(id)).toBe(true);
    }
  });

  it('première valeur d’une milliseconde : compteur aléatoire, borné pour laisser de la marge', () => {
    const counters = new Set<number>();
    let now = Date.now() + 3 * 86_400_000;
    for (let i = 0; i < 200; i++) {
      now += 1;
      const id = newId(now);
      const counter = parseInt(id.slice(15, 18), 16);
      expect(counter).toBeLessThan(0x800);
      counters.add(counter);
    }
    expect(counters.size).toBeGreaterThan(50);
  });
});
