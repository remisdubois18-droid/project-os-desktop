/**
 * Port du module `retention` pour la corbeille et les enregistrements (FDP-09, D-469, D-1440) : dans un projet gelé (contentieux, versement
 * aux archives), rien ne s'efface, ni tout seul ni à la main, tant qu'il n'est pas dégelé. Service interne de la session, hors de l'API.
 */
export const RETENTION_HOLDS_PORT = 'retention.holds';

export interface RetentionHolds {
  /** Motif du gel d'un projet ; `null` : il n'est pas gelé. */
  reason(projectId: string): string | null;
}
