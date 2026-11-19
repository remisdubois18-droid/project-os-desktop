/**
 * Délai imposé après un code d'urne faux (chantier SONDAGES, relance 1) : il double à chaque échec — 1 s, 2 s, 4 s… — et ne
 * dépasse jamais 30 s. Pendant ce délai, aucun code n'est accepté, même le bon : un répondant ne peut pas essayer les codes un à
 * un. Le nombre d'échecs ne retombe jamais tant que l'urne est ouverte. Fonction pure (essai sans horloge).
 */
export const URN_LOCK_FIRST_MS = 1000;
export const URN_LOCK_MAX_MS = 30_000;

/**
 * Refus d'un bulletin qui ne dépend pas de la saisie (relance 2) : le sondage a été retiré (`NOT_FOUND`) ou le droit d'y déposer
 * un bulletin n'existe plus (`FORBIDDEN`) pendant que l'urne était ouverte. Le répondant n'y peut rien : l'urne vide alors le
 * formulaire (la réponse refusée ne reste pas affichée) et dit une phrase neutre. Tout autre refus (réponse à corriger) garde
 * la saisie à l'écran, avec sa phrase.
 */
export function urnRefusalClearsForm(code: string): boolean {
  return code === 'NOT_FOUND' || code === 'FORBIDDEN';
}

export function urnLockDelayMs(failures: number): number {
  if (!Number.isFinite(failures) || failures < 1) return 0;
  // 2^15 s dépasse déjà largement le plafond : l'exposant est borné pour ne jamais déborder.
  return Math.min(URN_LOCK_MAX_MS, URN_LOCK_FIRST_MS * 2 ** Math.min(Math.floor(failures) - 1, 15));
}
