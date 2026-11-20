/**
 * Délai imposé après un code d'urne faux (chantier SONDAGES, relance 1) : il double à chaque échec — 1 s, 2 s, 4 s… — et ne
 * dépasse jamais 30 s. Pendant ce délai, aucun code n'est accepté, même le bon : un répondant ne peut pas essayer les codes un à
 * un. Le nombre d'échecs ne retombe jamais tant que l'urne est ouverte. Fonction pure (essai sans horloge).
 */
export const URN_LOCK_FIRST_MS = 1000;
export const URN_LOCK_MAX_MS = 30_000;

/**
 * Refus d'un bulletin dans l'urne : faut-il vider le formulaire ? **Oui, sauf quand le serveur dit quelles réponses corriger**
 * (relance 3). Un refus qui tient à la saisie porte la liste des réponses à corriger (`details` : liste non vide) : la saisie
 * reste alors à l'écran, avec ces phrases. Tout autre refus — sondage retiré (`NOT_FOUND`), droit perdu (`FORBIDDEN`), sondage
 * clos entre-temps, plafond atteint, panne — ne dépend pas du répondant : le formulaire est démonté (la réponse refusée ne reste
 * pas affichée pour la personne suivante) et l'urne dit une phrase neutre. `NOT_FOUND` et `FORBIDDEN` vident toujours.
 */
export function urnRefusalClearsForm(code: string, details: unknown): boolean {
  if (code === 'NOT_FOUND' || code === 'FORBIDDEN') return true;
  return !(Array.isArray(details) && details.length > 0);
}

export function urnLockDelayMs(failures: number): number {
  if (!Number.isFinite(failures) || failures < 1) return 0;
  // 2^15 s dépasse déjà largement le plafond : l'exposant est borné pour ne jamais déborder.
  return Math.min(URN_LOCK_MAX_MS, URN_LOCK_FIRST_MS * 2 ** Math.min(Math.floor(failures) - 1, 15));
}
