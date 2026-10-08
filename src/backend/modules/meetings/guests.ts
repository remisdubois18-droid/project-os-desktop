/**
 * Port `MeetingGuestPorts` du module des réunions (R-48, lot L4.3 ; déclaré au lot L0 dans `types.ts`) :
 * consommé par le contrôle d'accès (`access`, lot L3 — `projectReach` « invité » et permission dérivée de
 * lecture) et par le point de synchronisation pour la remise des copies. `access` ne lit jamais les tables
 * `meeting_*` : c'est ce port qui décide. Lecture seule dans la session donnée ; sans effet de bord.
 *
 * Invitation (L4.2) : participant relié à un **compte actif** de l'espace (`meeting_participants.account_id`,
 * jointure `access_accounts` lue en SQL — jamais d'import d'un autre module). Un compte désactivé n'est plus
 * invité (sa ligne reste, sans effet) ; un invité qui lit déjà le projet est quand même nommé — le point
 * choisit alors le mode de remise.
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { MeetingGuestPorts } from '../types';
import { MeetingService } from './service';

/**
 * Comptes invités d'un objet, dans ses trois sens (`types.ts`) :
 * - réunion : `objectId` est la réunion (un objet du noyau) — ses participants reliés à un compte actif ;
 * - objet produit : lien `produced_by` de l'objet vers la réunion (`links`, lecture directe : le lien est
 *   une donnée du noyau, pas du module) ;
 * - pièce jointe : `meeting_attachments.id` → sa réunion.
 * Tout autre identifiant (élément ordinaire, inconnu) : liste vide. Ordre déterministe (réunions triées,
 * participants par position puis identifiant), doublons retirés.
 */
function guestsOf(session: WorkspaceSession, objectId: string): readonly string[] {
  const db = session.db;
  const meetingIds = new Set<string>([objectId]);
  for (const r of db.all<{ to_id: string }>('SELECT to_id FROM links WHERE from_id = ? AND kind = ?', objectId, 'produced_by')) meetingIds.add(r.to_id);
  for (const r of db.all<{ meeting_id: string }>('SELECT meeting_id FROM meeting_attachments WHERE id = ?', objectId)) meetingIds.add(r.meeting_id);
  const guests = new Set<string>();
  for (const meetingId of [...meetingIds].sort()) {
    for (const r of db.all<{ account_id: string }>(
      `SELECT p.account_id FROM meeting_participants p
       JOIN access_accounts a ON a.id = p.account_id
       WHERE p.meeting_id = ? AND a.active = 1
       ORDER BY p.position, p.id`,
      meetingId,
    )) {
      guests.add(r.account_id);
    }
  }
  return [...guests];
}

export const meetingGuestPorts: MeetingGuestPorts = {
  guestsOf,
  guestDocument: (session, meetingId) => session.service('meetings', (s) => new MeetingService(s)).guestDocument(meetingId),
};
