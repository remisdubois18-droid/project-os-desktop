/**
 * Clé de secours à imprimer d'un espace (D-485, question 4) : ce que l'écran et la partie locale partagent. Les mots eux-mêmes, leur
 * tirage et leur contrôle sont dans la partie locale (`src/backend/workspace/recovery-key.ts`).
 */

/** Nombre de mots de la feuille : douze tirés au hasard (132 bits), puis un mot de contrôle. */
export const RECOVERY_WORD_COUNT = 13;

/** Mot tel qu'on le compare : minuscules, sans accents, ni ponctuation ou numéro recopié autour (« 3. Épicerie » → « epicerie »). */
export function foldRecoveryWord(word: string): string {
  return word
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '');
}

/** Mots d'une saisie ou d'un collage, dans l'ordre : espaces et retours à la ligne en trop ignorés, numéros seuls laissés de côté. */
export function splitRecoveryWords(text: string): string[] {
  return text.split(/[\s,;]+/).filter((w) => foldRecoveryWord(w) !== '');
}

/** Ce que l'écran sait de la feuille d'un espace : son repère et sa date, jamais ses mots. */
export interface RecoverySheet {
  /** Repère court imprimé sur la feuille (« K7MQ-2R »). */
  mark: string;
  createdAt: string;
}

/** État de la clé de secours de l'espace ouvert. */
export interface RecoveryStatus {
  sheet: RecoverySheet | null;
  /** L'espace vient d'être ouvert avec la feuille : un nouveau mot de passe est à choisir. */
  openedWithSheet: boolean;
  /** Repère de la feuille qui vient d'ouvrir l'espace, s'il y en a une : pas toujours celui de `sheet` (ancienne feuille). */
  usedMark: string | null;
  /** La clé de secours du fichier de clé avait été modifiée hors de l'application ; elle a été refusée et remise à cette ouverture. */
  restored: boolean;
}
