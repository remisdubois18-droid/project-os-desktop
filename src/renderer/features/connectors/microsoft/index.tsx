/**
 * Interface du connecteur Microsoft 365 (chantier CONN-M365). Deux pièces, à inscrire par le module d'interface
 * « connectors » (demande M365-D2 de la fiche du chantier : `features/connectors/index.tsx` et `ConnectorsPage.tsx`
 * ne sont pas attribués à ce chantier) :
 * - `MicrosoftPanel` : section de la page « Connecteurs », après la messagerie ;
 * - `microsoftMeetingPanels` : panneau « Outlook » de l'écran d'une réunion (point d'extension `meetingPanels`), après
 *   la transcription (10) et les propositions des assistants (20). Aucun bouton dans les onglets Réunions ou
 *   Communications.
 */
import type { MeetingPanel } from '../../types';
import { MicrosoftMeetingPanel } from './MicrosoftMeetingPanel';

export { MicrosoftPanel } from './MicrosoftPanel';
export { MicrosoftMeetingPanel } from './MicrosoftMeetingPanel';

export const microsoftMeetingPanels: MeetingPanel[] = [{ key: 'connectors-m365', order: 30, render: (ctx) => <MicrosoftMeetingPanel ctx={ctx} /> }];
