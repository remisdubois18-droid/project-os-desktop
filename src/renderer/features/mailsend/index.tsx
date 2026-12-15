/**
 * Module d'interface « mailsend » — chantier BAO-9, étape 2 (UC-32, UC-39). Un seul apport : le panneau « Envoyer le
 * compte rendu (messagerie du projet) » de l'écran d'une réunion (point d'extension `meetingPanels`), placé après le
 * panneau « Outlook » (30). Aucun onglet, aucune section. L'envoi reste facultatif : sans messagerie reliée au projet
 * ou sans droit d'envoi, le panneau ne rend rien.
 *
 * US-021 (D-353) : panneau « Inviter par la messagerie du projet » (invitation iCalendar par SMTP), entre « Outlook » et
 * l'envoi du compte rendu.
 */
import type { FeatureModule } from '../types';
import { InvitationMailPanel } from './InvitationMailPanel';
import { MinutesMailPanel } from './MinutesMailPanel';

export const mailsendFeature: FeatureModule = {
  id: 'mailsend',
  meetingPanels: [
    { key: 'mailsend-invite', order: 33, render: (ctx) => <InvitationMailPanel ctx={ctx} /> },
    { key: 'mailsend-minutes', order: 35, render: (ctx) => <MinutesMailPanel ctx={ctx} /> },
  ],
};
