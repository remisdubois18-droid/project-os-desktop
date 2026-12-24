/** Lectures des invités d'une réunion (D-588), à côté des autres appels de l'envoi par courriel : aucune n'écrit ni n'envoie. */
import type { MailInvitation, MailReplies } from '../../../core/contracts/api/connectors-canaux';
import { call } from '../../api/client';

export const loadInvitation = (id: string, meetingId: string): Promise<MailInvitation> => call('connectors.mailInvitation', { id, meetingId });
export const loadReplies = (id: string, meetingId: string): Promise<MailReplies> => call('connectors.mailReplies', { id, meetingId });
