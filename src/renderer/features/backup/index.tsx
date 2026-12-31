/**
 * Module d'interface « backup » — responsable : chantier SAV (UC-03) ; auparavant Chantier A — Résilience de l'espace.
 * Section d'espace « Sauvegarde et restauration » ; bandeau **en tête de tout écran de l'espace** (emplacement
 * `moduleBanners`, D-3) quand la dernière sauvegarde réussie (programmée, ou chiffrée faite à la main : D-251) a plus de 7 jours (REV-DE-1, P8b, SAV-4) ;
 * sans programmation, proposition « Où garder une copie ? » d'un espace neuf puis rappel « jamais sauvegardé » (D-371) ;
 * barre d'avancement avec « Annuler » au même endroit pendant un passage de la sauvegarde programmée, hors de l'écran de
 * sauvegarde (§ 4.A 6, `ScheduledBanner.tsx`). `RestoreBackupDialog` est exporté pour une éventuelle entrée
 * « Restaurer une sauvegarde » sur l'accueil (demande au coordinateur).
 */
import type { FeatureModule } from '../types';
import { besideBridge } from '../../api/beside';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const BackupPage = lazyScreen(() => import('./BackupPage'), 'BackupPage');
import { BackupReminder } from './ReminderBanner';
import { ScheduledProgressBanner } from './ScheduledBanner';
import { FilesToCheckPanel } from './FilesToCheck';
import { UpdateNotice } from './UpdateNotice';
import './backup.css';

import { ProjectDossierShortcut } from './ProjectDossierExport';
import { WelcomeDossierOpen } from './ProjectDossierOpen';
import { EncryptedExportOpenButton } from './EncryptedExportOpen';
import { lazyScreen } from '../../components/lazy-screen';

export { RestoreBackupDialog } from './RestoreBackupDialog';
export { SalvageDialog } from './SalvageDialog';

export const backupFeature: FeatureModule = {
  id: 'backup',
  sections: [{ key: 'backup', label: 'Sauvegarde et restauration', order: 90, render: () => <BackupPage /> }],
  projectTabs: [],
  // Le cadre range les bandeaux par `order` : la barre d'avancement (5) passe avant le rappel de fraîcheur (10). Le rappel
  // reste le premier du tableau (`d235-course-droits-chargements.test.ts` le lit à cette place).
  // Mandat D-288, s36a2 : raccourci « Exporter le dossier du projet… » dans la fiche du projet, et
  // « Ouvrir un dossier exporté… » sur l'accueil sans espace ouvert (poste neuf).
  projectSheetPanels: [{ key: 'backup-dossier-shortcut', order: 50, render: (ctx) => (besideBridge() ? null : <ProjectDossierShortcut project={ctx.project.project} opening={ctx.project.opening} />) }],
  welcomeActions: [
    { key: 'backup-dossier-open', order: 50, render: () => <WelcomeDossierOpen /> },
    { key: 'backup-export-open', order: 51, render: () => <EncryptedExportOpenButton /> },
  ],
  moduleBanners: [
    // Rappel « Sauvegarde ancienne » (D-251) et, sans programmation, proposition de copie puis rappel (D-371).
    { key: 'backup-freshness', order: 10, render: () => <BackupReminder /> },
    { key: 'backup-scheduled-progress', order: 5, render: () => <ScheduledProgressBanner /> },
    // D-372 : pièces conservées absentes ou endommagées trouvées à l'ouverture, avant tout autre bandeau.
    { key: 'backup-files-to-check', order: 1, render: () => <FilesToCheckPanel /> },
    // Espace mis à jour par une version plus récente : dit une fois (D-619).
    { key: 'backup-update-notice', order: 2, render: () => <UpdateNotice /> },
  ],
};
