/**
 * Référence de temps **qui alloue comme le produit** (relance 4 de la mission 3, LL4-1), mesurée dans le processus même
 * qui fait le travail, juste avant et juste après lui. La référence FNV de `timing.ts` (boucle courte, sans allocation)
 * mesure la vitesse du processeur mais pas l'encombrement de la machine (mémoire, ramasse-miettes, caches) : sous charge,
 * elle reste près de 1 alors que les bombes du plan du rendu ralentissent de 2 fois ou plus. Ce travail-ci construit,
 * sérialise puis relit 100 000 petits objets (`JSON.stringify` / `JSON.parse`), comme l'analyse et la construction d'un
 * XML ; il reste **indépendant du produit** (aucun import) : une régression du produit ne peut pas agrandir la borne.
 */

/** Durée nominale du travail de référence sur une machine au repos, tas plafonné à 384 Mo (millisecondes). */
export const ALLOC_NOMINAL_MS = 75;

function work(): number {
  const items: { k: number; s: string; t: number[] }[] = [];
  for (let i = 0; i < 100_000; i++) items.push({ k: i, s: `valeur ${i}`, t: [i, i + 1] });
  const text = JSON.stringify(items);
  return (JSON.parse(text) as unknown[]).length + text.length;
}

/** Durée actuelle du travail de référence (médiane de cinq mesures après échauffement). */
export function allocReferenceMs(): number {
  for (let k = 0; k < 2; k++) work();
  const runs: number[] = [];
  for (let k = 0; k < 5; k++) {
    const t0 = performance.now();
    work();
    runs.push(performance.now() - t0);
  }
  return runs.sort((a, b) => a - b)[2]!;
}

/** Ralentissement de la machine autour d'un travail : maximum des références d'avant et d'après, au moins 1. */
export function allocFactor(beforeMs: number, afterMs: number): number {
  return Math.max(1, Math.max(beforeMs, afterMs) / ALLOC_NOMINAL_MS);
}
