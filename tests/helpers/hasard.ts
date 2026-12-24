/** Tirage reproductible (mulberry32), pour les essais au hasard. */
export interface Hasard {
  nombre(max: number): number;
  parmi<T>(liste: readonly T[]): T | undefined;
  melanger<T>(liste: readonly T[]): T[];
}

export function hasard(graine: number): Hasard {
  let a = graine | 0;
  const tirer = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const nombre = (max: number): number => Math.floor(tirer() * max);
  return {
    nombre,
    parmi: (liste) => liste[nombre(liste.length)],
    melanger(liste) {
      const out = [...liste];
      for (let i = out.length - 1; i > 0; i--) {
        const j = nombre(i + 1);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
  };
}
