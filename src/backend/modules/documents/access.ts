/**
 * Cible d'un appel `documents.*` pour le contrôle d'accès (crochet `resolveAccessTarget`, réponse K-3) : le projet et
 * l'objet concernés, déduits des identifiants propres au module. Lecture seule, une requête au plus.
 * - document (`documentId`) → son projet, objet = le document (prioritaire : c'est lui qui est écrit) ;
 * - projet (`projectId`) → ce projet ;
 * - version (`versionId`) : version de modèle → espace (un modèle n'appartient à aucun projet), objet = le modèle ;
 *   version de document → projet du document, objet = le document ;
 * - modèle (`templateId`) → espace, objet = le modèle ;
 * - autre appel ou identifiant inconnu → `undefined` (la cible reste l'espace : refus prudent du contrôle d'accès).
 */
import type { AccessTarget } from '../types';
import type { WorkspaceSession } from '../../workspace/session';

export function resolveDocumentsAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  if (!call.method.startsWith('documents.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const p = call.params as Record<string, unknown>;
  const id = (k: string) => (typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined);
  const db = session.db;
  const ofDocument = (documentId: string): AccessTarget | undefined => {
    const row = db.get<{ project_id: string }>('SELECT project_id FROM document_details WHERE document_id = ?', documentId);
    return row ? { projectId: row.project_id, objectId: documentId } : undefined;
  };

  const documentId = id('documentId');
  if (documentId) return ofDocument(documentId);
  const projectId = id('projectId');
  if (projectId) return { projectId };
  const versionId = id('versionId');
  if (versionId) {
    const tv = db.get<{ template_id: string }>('SELECT template_id FROM document_template_versions WHERE id = ?', versionId);
    if (tv) return { projectId: null, objectId: tv.template_id };
    const dv = db.get<{ document_id: string }>('SELECT document_id FROM document_versions WHERE id = ?', versionId);
    return dv ? ofDocument(dv.document_id) : undefined;
  }
  const templateId = id('templateId');
  if (templateId) return db.get('SELECT 1 FROM document_templates WHERE id = ?', templateId) ? { projectId: null, objectId: templateId } : undefined;
  return undefined;
}
