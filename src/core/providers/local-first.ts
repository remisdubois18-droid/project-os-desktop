/**
 * IA du PC en priorité (chantier IA-ANON, étape 2 ; UC-41 ; D-255, D-256) — aide pure, **unique** pour les écrans qui
 * proposent une connexion d'assistant (CH-12) : la connexion choisie par défaut est la première qui reste sur ce poste
 * (`sendsOutside` faux : Ollama, LM Studio, adresse de ce poste) ; sans connexion locale, la première de la liste, comme
 * avant. Une connexion dont on ne sait pas si elle sort du poste n'est jamais tenue pour locale. La personne garde le
 * choix : seule la valeur par défaut change.
 */
export function localFirst<T extends { sendsOutside?: boolean | undefined }>(connections: readonly T[]): T | undefined {
  return connections.find((c) => c.sendsOutside === false) ?? connections[0];
}
