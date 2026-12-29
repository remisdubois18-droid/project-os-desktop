/**
 * Version d'un document à ouvrir à l'arrivée sur l'onglet « Documents » d'un projet (mandat D-288, tranche X-S : un résultat
 * « Documents » de la recherche globale), sur le modèle exact de `meeting-request.ts` : une seule demande en attente, consommée
 * une seule fois par l'onglet du **même** projet. Aucune donnée n'est gardée au-delà (rien dans le stockage du navigateur).
 *
 * Consommateur (posé par la coordination après doc-b3, passage PI-3) : `DocumentsTab` lit `takeRequestedDocument(projectId)` à son
 * montage et transmet la version à `DocumentView` (`initialVersionId`). Jusque-là, la demande reste en attente sans effet : le
 * résultat ouvre l'onglet « Documents » du projet, sans sélection.
 */
let pending: { projectId: string; documentId: string; versionId: string } | null = null;

export function requestDocument(projectId: string, documentId: string, versionId: string): void {
  pending = { projectId, documentId, versionId };
}

/** Document et version demandés pour ce projet, sans les oublier (rendu, qui peut recommencer), sinon `null`. */
export function peekRequestedDocument(projectId: string): { documentId: string; versionId: string } | null {
  return pending?.projectId === projectId ? { documentId: pending.documentId, versionId: pending.versionId } : null;
}

/** Rend le document et la version demandés pour ce projet (et les oublie), sinon `null`. */
export function takeRequestedDocument(projectId: string): { documentId: string; versionId: string } | null {
  const asked = peekRequestedDocument(projectId);
  if (asked) pending = null;
  return asked;
}
