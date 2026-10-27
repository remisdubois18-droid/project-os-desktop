/**
 * Saisie de la clé de récupération (UC-36, D-52 O5) — fonctions pures, sans interface ni import du serveur : mise en forme,
 * saisie de contrôle (2ᵉ et 4ᵉ groupe). Le noyau reste seul juge ; ces fonctions évitent seulement de gaspiller l'unique
 * confirmation sur une faute de frappe visible à l'écran. Séparées de `code-cle.ts` pour être jouées sans l'interface.
 */
export const compactRecoveryKey = (s: string): string => s.replace(/[\s-]+/g, '').toUpperCase();

/** Saisie de contrôle : le 2ᵉ et le 4ᵉ groupe de cinq signes de la clé affichée, séparateurs et casse ignorés. */
export function confirmationMatches(shownKey: string, typed: string): boolean {
  const k = compactRecoveryKey(shownKey);
  const t = compactRecoveryKey(typed);
  if (k.length !== 25 || t.length !== 10) return false;
  return t === k.slice(5, 10) + k.slice(15, 20);
}

/** Vrai quand la saisie de contrôle est assez longue pour être fausse (aucun reproche avant). */
export const confirmationLooksWrong = (shownKey: string, typed: string): boolean => compactRecoveryKey(typed).length >= 10 && !confirmationMatches(shownKey, typed);

/** Mise en forme à la saisie de la clé : majuscules, groupes de cinq séparés par un tiret ; aucun autre signe corrigé. */
export function formatRecoveryInput(raw: string): string {
  return compactRecoveryKey(raw).replace(/(.{5})(?=.)/g, '$1-');
}

