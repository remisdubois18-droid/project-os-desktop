/**
 * Niveau du son pendant un test du micro avant la séance (mandat D-288, tranche r3-micro ; RD-1b ; décision D-304 du
 * propriétaire). Règle pure, une seule (CH-12) : l'écran du test et, plus tard, le bloc « Avant la séance » (r3-avant)
 * la reprennent.
 *
 * Mesure : **RMS** (moyenne quadratique) d'un bloc d'échantillons de l'analyseur audio, de -1 à 1 (pleine échelle).
 * Une valeur non finie est ignorée : jamais un niveau « bon » inventé. Seuils (pleine échelle) :
 * - en dessous de `MIC_RMS_SILENCE` (0,01, environ -40 dBFS) : « aucun son » ;
 * - de `MIC_RMS_SILENCE` à `MIC_RMS_GOOD` (0,05, environ -26 dBFS), borne haute exclue : « faible » ;
 * - à partir de `MIC_RMS_GOOD` : « bon ».
 * Seul ce niveau est montré : aucun son n'est gardé, aucun texte n'est tiré de la voix.
 */

export type MicLevel = 'bon' | 'faible' | 'aucun son';

/** Sous ce niveau RMS, le micro ne reçoit pas de son utile (souffle, silence). */
export const MIC_RMS_SILENCE = 0.01;
/** À partir de ce niveau RMS, la voix est bien reçue. */
export const MIC_RMS_GOOD = 0.05;

export const MIC_LEVEL_LABELS: Readonly<Record<MicLevel, string>> = { bon: 'Bon', faible: 'Faible', 'aucun son': 'Aucun son' };

export const MIC_LEVEL_SENTENCES: Readonly<Record<MicLevel, string>> = {
  bon: 'Niveau bon : votre voix est bien reçue.',
  faible: 'Niveau faible : rapprochez-vous du micro ou parlez plus fort.',
  'aucun son': 'Aucun son reçu : vérifiez que le micro est branché et choisi dans les réglages du système.',
};

/** Moyenne quadratique d'un bloc d'échantillons (valeurs non finies ignorées) ; 0 pour un bloc vide. */
export function rmsOf(samples: ArrayLike<number>): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i]!;
    if (!Number.isFinite(v)) continue;
    sum += v * v;
    n++;
  }
  return n === 0 ? 0 : Math.sqrt(sum / n);
}

/** Bas de l'échelle de la barre (dBFS) : en dessous, la barre est vide ; 0 dBFS la remplit. */
export const MIC_DB_FLOOR = -60;

/**
 * Remplissage de la barre (0 à 100) pour un RMS : échelle en dBFS, de `MIC_DB_FLOOR` (−60) à 0, arrondie à l'entier.
 * Repères : seuil « faible » (0,01, −40 dBFS) ≈ 33 ; seuil « bon » (0,05, ≈ −26 dBFS) ≈ 57 ; voix normale (≈ 0,1 à 0,3)
 * ≈ 67 à 83. Une valeur non finie ou nulle vaut 0.
 */
export function micLevelPercent(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  const db = 20 * Math.log10(Math.min(rms, 1));
  return Math.max(0, Math.min(100, Math.round(((db - MIC_DB_FLOOR) / -MIC_DB_FLOOR) * 100)));
}

/** État du niveau pour un RMS donné (seuils ci-dessus) ; une valeur non finie ou négative vaut « aucun son ». */
export function micLevelOf(rms: number): MicLevel {
  if (!Number.isFinite(rms) || rms < MIC_RMS_SILENCE) return 'aucun son';
  return rms < MIC_RMS_GOOD ? 'faible' : 'bon';
}
