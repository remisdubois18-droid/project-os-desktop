/**
 * Lecture de l'état d'enregistrement d'une réunion, faite seulement avec le droit (MC82-M-2) : un compte qui lit les
 * réunions sans lire les enregistrements ne déclenche ni refus inscrit au Journal ni bandeau d'erreur. `null` : le
 * compte ne peut pas lire.
 */
import { callIfAllowed } from '../../components/permissions';

export const meetingRecordingRead = (meetingId: string, projectId: string) => callIfAllowed('recordings.meeting', { meetingId }, projectId);
