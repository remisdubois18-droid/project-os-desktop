/**
 * Bornes de temps des essais de robustesse, relatives à la vitesse de la machine mesurée dans le même passage (relance 2
 * de la mission 3, R1-L-2 ; relance 3, LL3-2 et LL3-3). Travail de référence **indépendant du produit** (boucle de calcul
 * d'une empreinte FNV-1a, sans analyse XML ni code sous test : une régression du produit ne peut pas agrandir la borne
 * censée la détecter), après échauffement, médiane de cinq mesures. La référence est mesurée **avant** le travail (au
 * chargement du fichier d'essai, puis à chaque assertion précédente) et **après** (à l'assertion) : le maximum est gardé,
 * pour qu'une charge retombée entre le travail et l'assertion ne sous-estime pas le ralentissement. La borne nominale
 * (établie sur une machine au repos) est multipliée par ce ralentissement, jamais réduite.
 */

/** Durée nominale du travail de référence sur une machine au repos (millisecondes). */
const NOMINAL_MS = 14;

function work(): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < 10_000_000; i++) {
    h ^= i & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Durée actuelle du travail de référence (médiane de cinq mesures après échauffement). */
export function referenceMs(): number {
  for (let k = 0; k < 2; k++) work();
  const runs: number[] = [];
  for (let k = 0; k < 5; k++) {
    const t0 = performance.now();
    work();
    runs.push(performance.now() - t0);
  }
  return runs.sort((a, b) => a - b)[2]!;
}

/** Dernière référence mesurée avant le travail en cours (chargement du fichier, puis assertion précédente). */
let before = referenceMs();

/** Borne nominale ajustée au ralentissement de la machine : maximum des références avant et après le travail (facteur au moins 1). */
export function scaledBound(nominalMs: number): number {
  const after = referenceMs();
  const factor = Math.max(1, Math.max(before, after) / NOMINAL_MS);
  before = after;
  return nominalMs * factor;
}
