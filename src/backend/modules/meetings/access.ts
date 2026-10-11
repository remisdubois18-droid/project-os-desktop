/**
 * Cible d'un appel `meetings.*` pour le contrôle d'accès (crochet `resolveAccessTarget`, réponse K-3, écart EC-43) :
 * le projet et la réunion concernés, déduits des identifiants propres au module. Lecture seule, deux requêtes au plus.
 * - réunion (`meetingId`) → son projet, objet = la réunion ;
 * - point d'ordre du jour, participant, pièce jointe ou proposition (`id`) → projet de sa réunion, objet = la réunion
 *   (c'est la réunion qui est modifiée) ;
 * - projet (`projectId`) → ce projet ;
 * - autre appel ou identifiant inconnu → `undefined` (la cible reste l'espace : refus prudent du contrôle d'accès).
 * Module maintenu par la coordination depuis la clôture du chantier C.
 */
import { quoteIdent } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';
import type { AccessTarget } from '../types';

/** Tables des éléments d'une réunion : colonne de l'identifiant propre, réunion de rattachement. */
const MEETING_PARTS: readonly { table: string; key: string }[] = [
  { table: 'meeting_agenda', key: 'id' },
  { table: 'meeting_participants', key: 'id' },
  { table: 'meeting_attachments', key: 'id' },
  { table: 'meeting_proposals', key: 'proposal_id' },
];

export function resolveMeetingsAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  if (!call.method.startsWith('meetings.') || typeof call.params !== 'object' || call.params === null) return undefined;
  const p = call.params as Record<string, unknown>;
  const id = (k: string) => (typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined);
  const db = session.db;
  const ofMeeting = (meetingId: string): AccessTarget | undefined => {
    const row = db.get<{ project_id: string }>('SELECT project_id FROM meeting_details WHERE meeting_id = ?', meetingId);
    return row ? { projectId: row.project_id, objectId: meetingId } : undefined;
  };

  const meetingId = id('meetingId');
  if (meetingId) return ofMeeting(meetingId);
  const partId = id('id');
  if (partId) {
    for (const part of MEETING_PARTS) {
      const row = db.get<{ meeting_id: string }>(`SELECT meeting_id FROM ${quoteIdent(part.table)} WHERE ${quoteIdent(part.key)} = ?`, partId);
      if (row) return ofMeeting(row.meeting_id);
    }
    return undefined;
  }
  const projectId = id('projectId');
  return projectId ? { projectId } : undefined;
}
