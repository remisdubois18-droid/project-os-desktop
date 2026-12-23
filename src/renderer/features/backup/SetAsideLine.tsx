/**
 * « Fichiers mis de côté » (D-461, suite de D-420) : ligne des gestes secondaires de la page Sauvegarde (« Autres gestes »). Elle dit
 * combien de fichiers et quelle taille dorment dans le dossier `fichiers-mis-de-cote` de l'espace (copies interrompues par un arrêt
 * brutal), et propose « Vider… » avec une confirmation qui dit que c'est définitif et que ces fichiers ne sont dans aucune sauvegarde.
 * Rien n'est montré quand le dossier est vide ou absent. Jamais vidé sans ce geste.
 */
import { useState } from 'react';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatSize } from '../../../core/domain/text';
import { plural } from '../../components/text';

const filesText = (n: number) => plural(n, 'fichier', 'fichiers');

export function SetAsideLine({ busy }: { busy: boolean }) {
  const toast = useToast();
  const info = useQuery(() => call('backup.setAsideFiles'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const data = info.data;
  if (!data && !error) return null;

  const empty = async () => {
    setWorking(true);
    setError(null);
    try {
      const r = await call('backup.emptySetAside');
      setConfirm(false);
      if (r.left > 0) toast.info(`${plural(r.removed, 'fichier supprimé', 'fichiers supprimés')} ; ${plural(r.left, 'élément laissé', 'éléments laissés')} en place (lien ou fichier retenu)`);
      else toast.success(plural(r.removed, 'fichier mis de côté supprimé', 'fichiers mis de côté supprimés'));
    } catch (e) {
      setConfirm(false);
      setError(toApiError(e));
    } finally {
      setWorking(false);
      info.reload();
    }
  };

  return (
    <section className="card backup-card backup-set-aside" aria-labelledby="backup-set-aside-title" data-testid="backup-set-aside">
      <h2 id="backup-set-aside-title">Fichiers mis de côté</h2>
      <ErrorBanner error={error} title={error ? 'Les fichiers n’ont pas été supprimés' : undefined} />
      {data && (
        <>
          <p className="muted" data-testid="backup-set-aside-count">
            {filesText(data.files)} ({formatSize(data.bytes)}) {data.files > 1 ? 'ont été mis' : 'a été mis'} de côté après un arrêt brutal : plus rien ne {data.files > 1 ? 'les' : 'le'} cite et{' '}
            {data.files > 1 ? 'ils ne sont' : 'il n’est'} dans aucune sauvegarde.
          </p>
          <Button disabled={busy || working} onClick={() => setConfirm(true)}>
            Vider…
          </Button>
        </>
      )}
      {confirm && data && (
        <Modal
          title="Vider les fichiers mis de côté ?"
          onClose={() => setConfirm(false)}
          footer={
            <>
              <Button onClick={() => setConfirm(false)}>Annuler</Button>
              <Button variant="danger" disabled={busy || working} onClick={() => void empty()}>
                Supprimer définitivement
              </Button>
            </>
          }
        >
          <p data-testid="backup-set-aside-confirm">
            {filesText(data.files)} ({formatSize(data.bytes)}) du dossier « fichiers-mis-de-cote » de l’Espace de travail {data.files > 1 ? 'seront supprimés' : 'sera supprimé'} définitivement.
          </p>
          <p>
            {data.files > 1 ? 'Ces fichiers ne sont' : 'Ce fichier n’est'} dans aucune sauvegarde : {data.files > 1 ? 'ils ne pourront pas être récupérés' : 'il ne pourra pas être récupéré'}. Si vous
            avez un doute, ouvrez d’abord ce dossier pour les regarder.
          </p>
        </Modal>
      )}
    </section>
  );
}
