/**
 * Mot de passe d'un espace en cours de création, tenu **en mémoire de la fenêtre** le temps de la proposition « Où garder
 * une copie ? » (D-371) : il protège la copie programmée sans le faire ressaisir (réglage en deux clics). Jamais écrit,
 * jamais envoyé ailleurs qu'à `backup.scheduleSet`. Retiré : à l'échec de la création, à la réponse (programmation ou
 * « Plus tard »), au retour à l'accueil (espace fermé) et dès qu'un autre espace est ouvert. Après un redémarrage, la
 * proposition demande un mot de passe.
 *
 * L'accueil le tient **avant** `workspace.create` : l'espace s'affiche dès l'annonce de son ouverture, parfois avant la
 * réponse de la création ; l'identifiant est lié ensuite (`bindCreationPassword`).
 */
let held: { workspaceId: string | null; password: string } | null = null;

export function holdCreationPassword(password: string): void {
  held = { workspaceId: null, password };
}

export function bindCreationPassword(workspaceId: string): void {
  if (held) held = { ...held, workspaceId };
}

/** Mot de passe tenu pour cet espace, ou `null` (tenu pour un autre espace : retiré). */
export function creationPasswordFor(workspaceId: string | null | undefined): string | null {
  if (!held || !workspaceId) return null;
  if (held.workspaceId !== null && held.workspaceId !== workspaceId) {
    held = null;
    return null;
  }
  return held.password;
}

export function dropCreationPassword(): void {
  held = null;
}
