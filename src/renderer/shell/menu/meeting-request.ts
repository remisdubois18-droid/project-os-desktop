/**
 * Réunion à ouvrir à l'arrivée sur l'onglet « Réunions » d'un projet (entrée « Réunions » et « Mon travail », chantier U) :
 * une seule demande en attente, consommée par l'onglet du même projet. Aucune donnée n'est gardée au-delà.
 */
let pending: { projectId: string; meetingId: string } | null = null;

export function requestMeeting(projectId: string, meetingId: string): void {
  pending = { projectId, meetingId };
}

/** Rend la réunion demandée pour ce projet (et l'oublie), sinon `null`. */
export function takeRequestedMeeting(projectId: string): string | null {
  if (!pending || pending.projectId !== projectId) return null;
  const { meetingId } = pending;
  pending = null;
  return meetingId;
}
