/**
 * Cible d'un appel `survey.*` pour le contrôle d'accès (crochet `resolveAccessTarget`, modèle `checklists/access.ts`) : le projet
 * du sondage (`id` ou `surveyId`), ou celui de la réponse nominative pour `survey.removeResponse`. Lecture seule, une requête ;
 * identifiant inconnu → `undefined` (la cible reste l'espace : refus prudent).
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { AccessTarget } from '../types';

export function resolveSurveyAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  if (!call.method.startsWith('survey.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const p = call.params as Record<string, unknown>;
  const id = typeof p.surveyId === 'string' ? p.surveyId : p.id;
  if (typeof id !== 'string' || id === '') return undefined;
  const table = call.method === 'survey.removeResponse' ? 'survey_responses' : 'survey_defs';
  const row = session.db.get<{ project_id: string }>(`SELECT project_id FROM ${table} WHERE id = ?`, id);
  return row ? { projectId: row.project_id } : undefined;
}
