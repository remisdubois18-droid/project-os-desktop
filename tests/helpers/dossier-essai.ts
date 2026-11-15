/**
 * Dossier temporaire propre à chaque processus d'essai (D228-PORT-0) : fonctions de `tests/setup-tmpdir.ts`, sorties du
 * montage pour être éprouvées sans Windows (plate-forme et résolution natives injectables). Ne dépend que de `node:fs`.
 */
import { realpathSync, type RmOptions } from 'node:fs';

export interface OptionsChemin {
  plateforme?: NodeJS.Platform;
  /** Résolution native du système (`realpathSync.native`) ; injectable pour les essais. */
  natif?: (chemin: string) => string;
}

/**
 * Chemin canonique d'un dossier existant. Sous Windows seulement : nom long rendu par `realpathSync.native` à la place du
 * nom court 8.3 de `%TEMP%` (`C:\Users\RUNNER~1\…`), que `os.tmpdir()` rend tel quel ; un essai qui compare ce dossier à un
 * chemin résolu par le produit voit alors la même chaîne. Ailleurs, le chemin est rendu tel quel (comportement d'avant).
 * Une résolution qui échoue laisse le chemin donné : le dossier d'essai reste utilisable.
 */
export function cheminCanonique(chemin: string, options: OptionsChemin = {}): string {
  if ((options.plateforme ?? process.platform) !== 'win32') return chemin;
  try {
    return (options.natif ?? realpathSync.native)(chemin);
  } catch {
    return chemin;
  }
}

/**
 * Retrait du dossier d'un processus d'essai : reprises bornées de Node pour un verrou passager (EBUSY, EPERM, ENOTEMPTY :
 * antivirus, indexation de Windows). Sans reprise à faire, le retrait est celui d'avant.
 */
export const OPTIONS_RETRAIT_TEMPORAIRE: RmOptions & { maxRetries: number; retryDelay: number } = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };
