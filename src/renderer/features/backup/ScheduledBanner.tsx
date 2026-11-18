/**
 * Barre de tête d'un passage de la sauvegarde programmée (fiche SAV § 4.A 6, décision du propriétaire du 2026-11-18) :
 * posée en tête de tout écran de l'espace (emplacement `moduleBanners`) pendant le passage, avec « Annuler », sauf sur
 * « Sauvegarde et restauration », qui a sa propre barre. Rien pour une opération lancée à la main, ni quand rien ne tourne.
 */
import type { BackupProgress } from '../../../core/contracts/api/backup';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { OperationProgress, useBackupPageShown, useScheduledProgress } from './common';

/** Nom du groupe pour les lecteurs d'écran : hors de l'écran de sauvegarde, « Opération en cours » ne dirait pas laquelle. */
export const SCHEDULED_GROUP_LABEL = 'Sauvegarde programmée en cours';

/**
 * Rendu de la barre : l'aide unique `OperationProgress` (étape, mention « Sauvegarde programmée », « Annuler » et refus du
 * noyau). Rien hors programmation, rien sans passage, rien tant que l'écran de sauvegarde est affiché. Ne prend pas le focus.
 * Un passage d'un autre espace (resté en cours après l'ouverture de celui-ci) n'est pas montré ici (D-253).
 */
export function ScheduledProgressBar({ progress, workspaceId }: { progress: BackupProgress | null; workspaceId: string | null }) {
  const pageShown = useBackupPageShown();
  if (pageShown || !progress?.scheduled || workspaceId === null || progress.workspaceId !== workspaceId) return null;
  return (
    <div className="backup-scheduled-banner" data-testid="backup-scheduled-banner">
      <OperationProgress key={progress.startedAt} label="Sauvegarde programmée" progress={progress} groupLabel={SCHEDULED_GROUP_LABEL} />
    </div>
  );
}

/**
 * Bandeau inscrit dans `moduleBanners` : détection économe (`watchScheduledProgress`), suspendue tant que l'écran de
 * sauvegarde est affiché (il suit lui-même l'avancement) et reprise dès qu'il est quitté.
 */
export function ScheduledProgressBanner() {
  const pageShown = useBackupPageShown();
  const progress = useScheduledProgress(!pageShown);
  // Espace ouvert : l'emplacement est remonté à chaque ouverture d'espace (`WorkspaceLayout`), une lecture suffit.
  const current = useQuery(() => call('workspace.current'), []);
  return <ScheduledProgressBar progress={progress} workspaceId={current.data?.id ?? null} />;
}
