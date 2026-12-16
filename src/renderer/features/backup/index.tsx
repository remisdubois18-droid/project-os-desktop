/**
 * Module d'interface « backup » — responsable : chantier SAV (UC-03) ; auparavant Chantier A — Résilience de l'espace.
 * Section d'espace « Sauvegarde et restauration » ; bandeau **en tête de tout écran de l'espace** (emplacement
 * `moduleBanners`, D-3) quand la dernière sauvegarde réussie (programmée, ou chiffrée faite à la main : D-251) a plus de 7 jours (REV-DE-1, P8b, SAV-4) ;
 * barre d'avancement avec « Annuler » au même endroit pendant un passage de la sauvegarde programmée, hors de l'écran de
 * sauvegarde (§ 4.A 6, `ScheduledBanner.tsx`). `RestoreBackupDialog` est exporté pour une éventuelle entrée
 * « Restaurer une sauvegarde » sur l'accueil (demande au coordinateur).
 */
import { callFor } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const BackupPage = lazyScreen(() => import('./BackupPage'), 'BackupPage');
import { useScheduleAccess } from './common';
import { ScheduledProgressBanner } from './ScheduledBanner';
import { FilesToCheckPanel } from './FilesToCheck';
import './backup.css';

import { ProjectDossierShortcut } from './ProjectDossierExport';
import { WelcomeDossierOpen } from './ProjectDossierOpen';
import { lazyScreen } from '../../components/lazy-screen';

export { RestoreBackupDialog } from './RestoreBackupDialog';

/**
 * Bandeau « sauvegarde ancienne » : rien tant qu'aucune programmation n'est réglée. En équipe, seuls les comptes qui ont le
 * droit `backup.freshness` le voient (les autres ne peuvent pas lire l'état de la sauvegarde : pas d'appel refusé, donc pas de
 * refus tracé).
 */
function FreshnessBanner() {
  const { allowed, account } = useScheduleAccess('backup.freshness');
  const fresh = useQuery(() => (allowed ? callFor(account, 'backup.freshness') : Promise.resolve(null)), [allowed, account], (n) => n.some((x) => x.entityKind === 'workspace'));
  const f = fresh.data;
  if (!allowed || !f || !f.configured || !f.stale) return null;
  return (
    <div className="banner banner-warning backup-fresh-banner" role="status" data-testid="backup-fresh-banner">
      <strong>Sauvegarde ancienne.</strong>{' '}
      {f.lastSuccessAt
        ? `La dernière sauvegarde réussie date de plus de ${f.thresholdDays} jours (${f.daysSince} jours).`
        : `Aucune sauvegarde n’a réussi depuis le réglage de la programmation, il y a ${f.daysSince} jours.`}{' '}
      Ouvrez « Sauvegarde et restauration » pour lancer « Sauvegarder maintenant » (support branché) ou voir la cause d’un échec.
    </div>
  );
}

export const backupFeature: FeatureModule = {
  id: 'backup',
  sections: [{ key: 'backup', label: 'Sauvegarde et restauration', order: 90, render: () => <BackupPage /> }],
  projectTabs: [],
  // Le cadre range les bandeaux par `order` : la barre d'avancement (5) passe avant le rappel de fraîcheur (10). Le rappel
  // reste le premier du tableau (`d235-course-droits-chargements.test.ts` le lit à cette place).
  // Mandat D-288, s36a2 : raccourci « Exporter le dossier du projet… » dans la fiche du projet (absent sans le droit), et
  // « Ouvrir un dossier exporté… » sur l'accueil sans espace ouvert (poste neuf).
  projectSheetPanels: [{ key: 'backup-dossier-shortcut', order: 50, render: (ctx) => <ProjectDossierShortcut project={ctx.project.project} /> }],
  welcomeActions: [{ key: 'backup-dossier-open', order: 50, render: () => <WelcomeDossierOpen /> }],
  moduleBanners: [
    { key: 'backup-freshness', order: 10, render: () => <FreshnessBanner /> },
    { key: 'backup-scheduled-progress', order: 5, render: () => <ScheduledProgressBanner /> },
    // D-372 : pièces conservées absentes ou endommagées trouvées à l'ouverture, avant tout autre bandeau.
    { key: 'backup-files-to-check', order: 1, render: () => <FilesToCheckPanel /> },
  ],
};
