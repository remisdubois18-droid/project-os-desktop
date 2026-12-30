/**
 * « Espace de travail mis à jour » : dit une seule fois, après qu'une version plus récente a mis l'espace à jour sur ce poste, en tête de tout
 * écran (emplacement `moduleBanners`). Une copie de l'état d'avant existe : la personne l'apprend ici, avec sa date et sa limite.
 * Le calcul est dans la partie locale (`backup.updateNotice`) ; « Fermer » vaut pour cette mise à jour.
 */
import { useContext, useState } from 'react';
import type { BackupUpdateNotice } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { neverChanges } from '../../api/refresh';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { requestHelpNews } from '../../shell/menu/help-request';
import { NavigationContext } from '../../shell/navigation';
import { BACKUP_ANCHORS } from './ReminderBanner';

export function UpdateNotice() {
  const q = useQuery(() => call('backup.updateNotice'), [], neverChanges);
  const nav = useContext(NavigationContext);
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  if (!q.data || closed) return null;
  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('backup.updateNoticeClose');
      setClosed(true);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <UpdateNoticeBanner
      notice={q.data}
      busy={busy}
      error={error}
      onClose={() => void close()}
      onOpenNews={
        nav
          ? () => {
              requestHelpNews();
              nav.navigate({ kind: 'help' });
            }
          : null
      }
      onOpenBackups={nav ? () => nav.navigate({ kind: 'section', key: 'backup', anchor: BACKUP_ANCHORS.autos }) : null}
    />
  );
}

export function UpdateNoticeBanner(props: { notice: BackupUpdateNotice; busy: boolean; error: ApiError | null; onClose: () => void; onOpenNews: (() => void) | null; onOpenBackups: (() => void) | null }) {
  const { notice, busy, error } = props;
  return (
    <div className="banner banner-info backup-update-notice" role="status" data-testid="backup-update-notice">
      <p>
        <strong>Cet Espace de travail a été mis à jour pour la version {notice.version}.</strong> Une version plus ancienne ne peut plus l’ouvrir.
      </p>
      <p className="small">
        {notice.copyAt
          ? `Une copie de l’état d’avant, faite le ${formatDateTime(notice.copyAt)}, est gardée sur ce PC. Elle ne s’ouvre qu’ici : elle ne remplace pas une sauvegarde gardée hors du PC.`
          : 'La copie de l’état d’avant n’est plus dans le dossier de l’Espace de travail.'}
      </p>
      <ErrorBanner error={error} />
      <div className="input-row">
        {props.onOpenNews && (
          <Button size="sm" onClick={props.onOpenNews} disabled={busy}>
            Voir les nouveautés
          </Button>
        )}
        {props.onOpenBackups && (
          <Button size="sm" onClick={props.onOpenBackups} disabled={busy}>
            Voir les sauvegardes
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={props.onClose} disabled={busy}>
          Fermer
        </Button>
      </div>
    </div>
  );
}
