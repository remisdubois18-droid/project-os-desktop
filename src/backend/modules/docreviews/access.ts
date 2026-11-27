/**
 * Cible d'un appel `docReview.*` pour le contrôle d'accès (crochet `resolveAccessTarget`) : un visa (`reviewerId`) ou un circuit
 * (`circuitId`) est écrit par le droit d'écriture de **son document** (projet du circuit, objet = l'élément document). Les appels
 * par `documentId` sont résolus par la règle ordinaire du catalogue. Lecture seule, une requête ; identifiant inconnu →
 * `undefined` (la cible reste l'espace : refus prudent).
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { AccessTarget } from '../types';

export function resolveDocReviewAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  if (!call.method.startsWith('docReview.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const params = call.params as Record<string, unknown>;
  const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
  const reviewerId = text(params.reviewerId);
  const circuitId = text(params.circuitId);
  const row = reviewerId
    ? session.db.get<{ project_id: string; document_id: string }>(
        'SELECT c.project_id, c.document_id FROM doc_review_reviewers r JOIN doc_review_circuits c ON c.id = r.circuit_id WHERE r.id = ?',
        reviewerId,
      )
    : circuitId
      ? session.db.get<{ project_id: string; document_id: string }>('SELECT project_id, document_id FROM doc_review_circuits WHERE id = ?', circuitId)
      : undefined;
  return row ? { projectId: row.project_id, objectId: row.document_id } : undefined;
}
