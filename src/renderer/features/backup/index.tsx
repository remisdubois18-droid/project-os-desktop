/**
 * Module d'interface « backup » — responsable : Chantier A — Résilience de l'espace (UC-03).
 * Section d'espace « Sauvegarde et restauration ». `RestoreBackupDialog` est exporté pour une
 * éventuelle entrée « Restaurer une sauvegarde » sur l'accueil (demande au coordinateur).
 */
import type { FeatureModule } from '../types';
import { BackupPage } from './BackupPage';

export { RestoreBackupDialog } from './RestoreBackupDialog';

export const backupFeature: FeatureModule = {
  id: 'backup',
  sections: [{ key: 'backup', label: 'Sauvegarde et restauration', order: 90, render: () => <BackupPage /> }],
  projectTabs: [],
};
