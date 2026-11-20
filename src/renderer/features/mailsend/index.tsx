/**
 * Module d'interface « mailsend » — chantier BAO-9, étape 2 (UC-32, UC-39). Un seul apport : le panneau « Envoyer le
 * compte rendu (messagerie du projet) » de l'écran d'une réunion (point d'extension `meetingPanels`), placé après le
 * panneau « Outlook » (30). Aucun onglet, aucune section. L'envoi reste facultatif : sans messagerie reliée au projet
 * ou sans droit d'envoi, le panneau ne rend rien.
 */
import type { FeatureModule } from '../types';
import { MinutesMailPanel } from './MinutesMailPanel';

export const mailsendFeature: FeatureModule = {
  id: 'mailsend',
  meetingPanels: [{ key: 'mailsend-minutes', order: 35, render: (ctx) => <MinutesMailPanel ctx={ctx} /> }],
};
