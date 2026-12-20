/**
 * Réunion où une décision a été prise (BAO-11, étape 3) : liens `decided_in` (décision → réunion), lus et écrits par `call`. Gestes
 * rangés dans le registre des décisions depuis l'audit du 18/12/2026 (REG-04) : la section « Décisions » du RAID n'est plus qu'un
 * lien vers le registre. Droit d'écrire toujours acquis en V1 sur un projet modifiable (D-313, D-428).
 */
import type { Link } from '../../../core/contracts/entities';
import { DECIDED_IN } from '../../../core/raid/decisions';
import { call } from '../../api/client';

/** Liens « décision prise en réunion » du projet, lus par `call`. */
export async function loadDecisionLinks(projectId: string): Promise<Link[] | null> {
  return call('links.list', { projectId, kind: DECIDED_IN });
}

/** Lier une décision à une réunion du projet : `links.create`, genre `decided_in` (règle existante des liens). */
export async function linkMeeting(projectId: string, decisionId: string, meetingId: string): Promise<Link> {
  return call('links.create', { projectId, fromId: decisionId, toId: meetingId, kind: DECIDED_IN });
}

/** Délier : `links.delete` du lien `decided_in`. */
export async function unlinkMeeting(linkId: string): Promise<void> {
  await call('links.delete', { id: linkId });
}
