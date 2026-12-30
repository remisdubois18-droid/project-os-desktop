/** D-1205 : un texte écrit à plusieurs se réunit ligne à ligne, sans perdre ce que chacun a écrit. */
import { describe, expect, it } from 'vitest';
import { caretAfter, joinTwo, joinVersions, SHARED_TEXT_LIMITS, type TextVersion } from '../../src/core/domain/shared-text';

const version = (text: string, ...known: number[]): TextVersion => ({ text, knows: (i) => known.includes(i) });

describe('Deux saisies en même temps', () => {
  it('garde les lignes ajoutées de chaque côté', () => {
    const joined = joinTwo('Ouverture', 'Ouverture\nBo : le devis arrive lundi', 'Ouverture\nAna : la salle est réservée')!;
    expect(joined.split('\n').sort()).toEqual(['Ana : la salle est réservée', 'Bo : le devis arrive lundi', 'Ouverture']);
    expect(joined.startsWith('Ouverture\n')).toBe(true);
  });
  it('suit une ligne encore en cours de frappe, sans la répéter', () => {
    expect(joinTwo('Décision : accor', 'Décision : accor\nBo : noté', 'Décision : accord donné')).toBe('Décision : accord donné\nBo : noté');
  });
  it('garde les deux écritures d’une ligne que chacun a changée', () => {
    expect(joinTwo('Budget : 10', 'Budget : 12', 'Budget : 15')!.split('\n').sort()).toEqual(['Budget : 12', 'Budget : 15']);
  });
  it('retire ce que l’un a retiré et que l’autre n’a pas touché', () => {
    expect(joinTwo('a\nb\nc', 'a\nc', 'a\nb\nc\nd')).toBe('a\nc\nd');
    expect(joinTwo('a\nb', '', 'a\nb')).toBe('');
  });
  it('ne répète pas une même saisie faite des deux côtés', () => {
    expect(joinTwo('a', 'a\nb\nc', 'a\nb\nc')).toBe('a\nb\nc');
    expect(joinTwo('a', 'a\nb\nx', 'a\nb\ny')!.split('\n').sort()).toEqual(['a', 'b', 'x', 'y']);
  });
  it('trop de lignes changées pour être comparées : ne rend rien plutôt qu’un texte en double', () => {
    const lignes = (de: string, a: string): string => [de, ...Array.from({ length: 2100 }, (_, i) => `ligne ${i}`), a].join('\n');
    expect(joinTwo(lignes('x', 'y'), lignes('x1', 'y1'), lignes('x2', 'y2'))).toBeNull();
    expect(joinTwo(lignes('x', 'y'), lignes('x1', 'y'), lignes('x', 'y2'))).toBe(lignes('x1', 'y2'));
  });
  it('tient la suite de chacun d’un seul tenant', () => {
    const joined = joinVersions([version('T'), version('T\nA1', 0), version('T\nB1', 0), version('T\nA1\nA2', 0, 1), version('T\nB1\nB2', 0, 2)])!;
    expect(joined).toMatch(/A1\nA2/);
    expect(joined).toMatch(/B1\nB2/);
  });
});

describe('Curseur', () => {
  const place = (before: string, after: string): string => {
    const at = before.indexOf('|');
    const now = caretAfter(before.slice(0, at) + before.slice(at + 1), after, at);
    return `${after.slice(0, now)}|${after.slice(now)}`;
  };
  it('reste dans la ligne où la personne écrit', () => {
    expect(place('x\nma phr|', 'x\nbo\nma phr\nbo encore')).toBe('x\nbo\nma phr|\nbo encore');
    expect(place('x\nma |phrase\nz', 'avant\nx\nma phrase\nz')).toBe('avant\nx\nma |phrase\nz');
    expect(place('x\n|', 'x\n\nbo')).toBe('x\n|\nbo');
  });
  it('va à la fin de la ligne d’avant quand la sienne a été changée ailleurs', () => {
    expect(place('x\nma |phrase', 'x\nautre')).toBe('x|\nautre');
    expect(place('ab|c', 'z')).toBe('z|');
  });
});

describe('Limites', () => {
  it('rend le texte seul, et rien sans texte', () => {
    expect(joinVersions([])).toBeNull();
    expect(joinVersions([version('seul')])).toBe('seul');
  });
  it('renonce quand le texte réuni dépasse la longueur permise', () => {
    expect(joinVersions([version(''), version('a'.repeat(60), 0), version('b'.repeat(60), 0)], 100)).toBeNull();
  });
  it('renonce à temps devant des textes démesurés', () => {
    const many = (sign: string): string => Array.from({ length: 30_000 }, (_, i) => `${sign}${i}`).join('\n');
    const start = Date.now();
    expect(joinVersions([version(''), version(many('a'), 0), version(many('b'), 0)])).toBeNull();
    expect(Date.now() - start).toBeLessThan(5_000);
    expect(SHARED_TEXT_LIMITS.lines).toBeLessThan(60_000);
  });
});

/** Tirage au hasard, le même à chaque passage. */
function dice(seed: number): (max: number) => number {
  let a = seed;
  return (max) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % max;
  };
}

describe('Au hasard, à trois', () => {
  it.each(Array.from({ length: 60 }, (_, i) => i + 1))('tirage %i : même texte partout, et une ligne ne part que retirée par qui la voyait', (seed) => {
    const roll = dice(seed);
    const all: { text: string; known: ReadonlySet<number> }[] = [{ text: 'départ', known: new Set() }];
    const people = [0, 1, 2].map(() => new Set([0]));
    const join = (known: ReadonlySet<number>): string => {
      const list = [...known].sort((a, b) => a - b);
      return joinVersions(list.map((n) => ({ text: all[n]!.text, knows: (i) => all[n]!.known.has(list[i]!) })))!;
    };
    const written = new Set(['départ']);
    const removed = new Set<string>();
    for (let step = 0; step < 60; step++) {
      const mine = people[roll(3)]!;
      if (roll(3) === 0) for (const n of people[roll(3)]!) mine.add(n);
      const lines = join(mine).split('\n').filter((l) => l !== '');
      expect(new Set(lines).size, 'aucune ligne répétée').toBe(lines.length);
      const at = roll(lines.length + 1);
      if (roll(4) === 0 && at < lines.length) removed.add(lines.splice(at, 1)[0]!);
      else {
        lines.splice(at, 0, `ligne ${step}`);
        written.add(`ligne ${step}`);
      }
      all.push({ text: lines.join('\n'), known: new Set(mine) });
      mine.add(all.length - 1);
      expect(join(mine), 'qui a tout vu lit exactement ce qu’il a écrit').toBe(lines.join('\n'));
    }
    const everyone = new Set(all.map((_, n) => n));
    const end = new Set(join(everyone).split('\n'));
    for (const l of written) expect(end.has(l) || removed.has(l), l).toBe(true);
    for (const l of end) expect(l === '' || written.has(l), l).toBe(true);
  });
});
