/**
 * Bornes de temps des essais de robustesse, relatives à la vitesse de la machine mesurée dans le même passage (relance 2
 * de la mission 3, R1-L-2) : un travail de référence fixe (analyse d'un XML de 20 000 éléments, après échauffement,
 * médiane de cinq mesures) est chronométré au moment de l'assertion ; la borne nominale (établie sur une machine au
 * repos) est multipliée par le ralentissement constaté, jamais réduite. Une machine chargée allonge la référence
 * comme le travail mesuré : la preuve (refus avant l'analyse, en temps borné) reste la même.
 */
import { parseXml } from '../../../src/core/documents/xml';

/** Durée nominale du travail de référence sur une machine au repos (millisecondes). */
const NOMINAL_MS = 15;
const REFERENCE_XML = `<a>${'<b x="1">texte</b>'.repeat(20_000)}</a>`;

/** Durée actuelle du travail de référence (médiane de cinq mesures après échauffement). */
export function referenceMs(): number {
  for (let k = 0; k < 3; k++) parseXml(REFERENCE_XML);
  const runs: number[] = [];
  for (let k = 0; k < 5; k++) {
    const t0 = performance.now();
    parseXml(REFERENCE_XML);
    runs.push(performance.now() - t0);
  }
  return runs.sort((a, b) => a - b)[2]!;
}

/** Borne nominale ajustée au ralentissement de la machine, mesuré maintenant (facteur au moins 1). */
export function scaledBound(nominalMs: number): number {
  return nominalMs * Math.max(1, referenceMs() / NOMINAL_MS);
}
