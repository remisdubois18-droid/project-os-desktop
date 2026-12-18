/**
 * Lecture de l'état d'enregistrement d'une réunion (MC82-M-2, MC83-M-1). Le panneau n'est rendu que dans l'écran de la
 * réunion, donc après une lecture réussie de celle-ci. Un refus du noyau (`FORBIDDEN`) rend `null`, sans bandeau d'erreur.
 */
import { call, toApiError } from '../../api/client';

export async function meetingRecordingRead(meetingId: string, _projectId: string) {
  try {
    return await call('recordings.meeting', { meetingId });
  } catch (e) {
    if (toApiError(e).code === 'FORBIDDEN') return null;
    throw e;
  }
}
