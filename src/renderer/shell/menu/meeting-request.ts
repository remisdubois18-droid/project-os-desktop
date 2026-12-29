/**
 * Réunion à ouvrir à l'arrivée sur l'onglet « Réunions » d'un projet (entrée « Réunions » et « Mon travail », chantier U) :
 * une seule demande en attente, consommée par l'onglet du même projet. Aucune donnée n'est gardée au-delà.
 */
let pending: { projectId: string; meetingId: string } | null = null;

export function requestMeeting(projectId: string, meetingId: string): void {
  pending = { projectId, meetingId };
}

/** Réunion demandée pour ce projet, sans l'oublier (rendu, qui peut recommencer), sinon `null`. */
export function peekRequestedMeeting(projectId: string): string | null {
  return pending?.projectId === projectId ? pending.meetingId : null;
}

/** Rend la réunion demandée pour ce projet (et l'oublie), sinon `null`. */
export function takeRequestedMeeting(projectId: string): string | null {
  const asked = peekRequestedMeeting(projectId);
  if (asked !== null) pending = null;
  return asked;
}
