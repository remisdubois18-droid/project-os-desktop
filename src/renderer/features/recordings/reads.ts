/**
 * Lecture de l'état d'enregistrement d'une réunion (MC82-M-2, MC83-M-1). Le panneau n'est rendu que dans l'écran de la
 * réunion, donc après une lecture réussie de celle-ci. Droit `no` : rien n'est demandé (aucun refus inscrit au
 * Journal). Droit `yes` ou `partial` (permission portée par la réunion seule ou par son type : le noyau sert la
 * lecture) : la lecture est faite ; un refus du noyau (`FORBIDDEN`) rend aussi `null`, sans bandeau d'erreur.
 * `null` : le compte ne peut pas lire. Limite : avec `partial`, un compte qui lit la réunion sans lire ses
 * enregistrements peut encore inscrire un refus au Journal.
 */
import { callFor, toApiError } from '../../api/client';
import { decisionFor } from '../../components/permissions';

export async function meetingRecordingRead(meetingId: string, projectId: string) {
  const decided = await decisionFor('recordings.meeting', projectId);
  if (decided.permission === 'no') return null;
  try {
    return await callFor(decided.account, 'recordings.meeting', { meetingId });
  } catch (e) {
    if (toApiError(e).code === 'FORBIDDEN') return null;
    throw e;
  }
}
