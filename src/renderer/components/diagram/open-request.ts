/**
 * Demande d'ouverture d'un schéma depuis un autre onglet du projet (bouton « Ouvrir dans Schémas » de l'onglet Documents) :
 * mémoire de l'écran seulement, lue une fois par l'onglet « Schémas ». Aucun import de la brique d'affichage ici.
 */
let pending: { projectId: string; documentId: string } | null = null;

export function requestOpenDiagram(projectId: string, documentId: string): void {
  pending = { projectId, documentId };
}

/** Demande en attente pour ce projet, sans l'oublier (rendu, qui peut recommencer). */
export function peekOpenRequest(projectId: string): string | null {
  return pending?.projectId === projectId ? pending.documentId : null;
}

/** Rend la demande en attente pour ce projet, une seule fois. */
export function takeOpenRequest(projectId: string): string | null {
  const asked = peekOpenRequest(projectId);
  if (asked !== null) pending = null;
  return asked;
}
