/**
 * Délai imposé après un code d'urne faux (chantier SONDAGES, relance 1) : il double à chaque échec — 1 s, 2 s, 4 s… — et ne
 * dépasse jamais 30 s. Pendant ce délai, aucun code n'est accepté, même le bon : un répondant ne peut pas essayer les codes un à
 * un. Le nombre d'échecs ne retombe jamais tant que l'urne est ouverte. Fonction pure (essai sans horloge).
 */
export const URN_LOCK_FIRST_MS = 1000;
export const URN_LOCK_MAX_MS = 30_000;

export function urnLockDelayMs(failures: number): number {
  if (!Number.isFinite(failures) || failures < 1) return 0;
  // 2^15 s dépasse déjà largement le plafond : l'exposant est borné pour ne jamais déborder.
  return Math.min(URN_LOCK_MAX_MS, URN_LOCK_FIRST_MS * 2 ** Math.min(Math.floor(failures) - 1, 15));
}
