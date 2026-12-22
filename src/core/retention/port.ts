/**
 * Port du module `retention` pour la corbeille (FDP-09, D-469) : un projet gelé (contentieux, versement aux archives) ne s'efface pas non plus à la
 * main, tant qu'il n'est pas dégelé. Service interne de la session, hors de l'API.
 */
export const RETENTION_HOLDS_PORT = 'retention.holds';

export interface RetentionHolds {
  /** Motif du gel d'un projet ; `null` : il n'est pas gelé. */
  reason(projectId: string): string | null;
}
