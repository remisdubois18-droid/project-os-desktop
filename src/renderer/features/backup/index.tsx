/**
 * Module d'interface « backup » — responsable : chantier SAV (UC-03) ; auparavant Chantier A — Résilience de l'espace.
 * Section d'espace « Sauvegarde et restauration » ; bandeau de l'accueil de l'espace quand la dernière sauvegarde
 * programmée réussie a plus de 7 jours (REV-DE-1, P8b). `RestoreBackupDialog` est exporté pour une éventuelle entrée
 * « Restaurer une sauvegarde » sur l'accueil (demande au coordinateur).
 */
import { accountOfStatus, call, callFor } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { FeatureModule } from '../types';
import { BackupPage } from './BackupPage';
import './backup.css';

export { RestoreBackupDialog } from './RestoreBackupDialog';

/**
 * Bandeau « sauvegarde ancienne » : rien tant qu'aucune programmation n'est réglée. En équipe, seuls les comptes qui gèrent les
 * droits la voient (les autres ne peuvent pas lire l'état de la sauvegarde : pas d'appel refusé, donc pas de refus tracé).
 */
function FreshnessBanner() {
  const access = useQuery(() => call('access.status'), [], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  const allowed = access.data ? !access.data.team || access.data.canManage : false;
  const fresh = useQuery(() => (allowed ? callFor(accountOfStatus(access.data ?? {}), 'backup.freshness') : Promise.resolve(null)), [allowed], (n) => n.some((x) => x.entityKind === 'workspace'));
  const f = fresh.data;
  if (!allowed || !f || !f.configured || !f.stale) return null;
  return (
    <div className="banner banner-warning backup-fresh-banner" role="status" data-testid="backup-fresh-banner">
      <strong>Sauvegarde ancienne.</strong>{' '}
      {f.lastSuccessAt
        ? `La dernière sauvegarde programmée réussie date de plus de ${f.thresholdDays} jours (${f.daysSince} jours).`
        : `Aucune sauvegarde programmée n’a réussi depuis le réglage, il y a ${f.daysSince} jours.`}{' '}
      Branchez le support, ouvrez « Sauvegarde et restauration » pour voir la cause ou lancer « Sauvegarder maintenant ».
    </div>
  );
}

export const backupFeature: FeatureModule = {
  id: 'backup',
  sections: [{ key: 'backup', label: 'Sauvegarde et restauration', order: 90, render: () => <BackupPage /> }],
  projectTabs: [],
  modulePanels: [{ key: 'backup-freshness', order: 10, placements: ['workspace'], render: () => <FreshnessBanner /> }],
};
