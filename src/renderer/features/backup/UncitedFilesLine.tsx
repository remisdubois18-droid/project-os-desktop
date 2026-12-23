/**
 * « Fichiers gardés sans usage » (D-500) : anciennes versions et autres fichiers que l'application garde chiffrés, et que plus rien ne cite.
 * Même ligne que « Fichiers mis de côté » (`SetAsideLine.tsx`) : montrés, et supprimés seulement par ce geste. Rien quand il n'y en a pas.
 */
import { useState } from 'react';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatSize } from '../../../core/domain/text';
import { plural } from '../../components/text';

const filesText = ({ files, bytes }: { files: number; bytes: number }) => `${plural(files, 'fichier', 'fichiers')} (${formatSize(bytes)})`;

export function UncitedFilesLine({ busy }: { busy: boolean }) {
  const toast = useToast();
  const info = useQuery(() => call('backup.uncitedFiles'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const data = info.data;
  if (!data && !error) return null;

  const remove = async () => {
    setWorking(true);
    setError(null);
    try {
      const r = await call('backup.removeUncitedFiles');
      const done = plural(r.removed, 'fichier supprimé', 'fichiers supprimés');
      if (r.left > 0) toast.info(`${done} ; ${plural(r.left, 'fichier retenu', 'fichiers retenus')} par un autre programme`);
      else toast.success(done);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setConfirm(false);
      setWorking(false);
      info.reload();
    }
  };

  return (
    <section className="card backup-card backup-set-aside" aria-labelledby="backup-uncited-title" data-testid="backup-uncited">
      <h2 id="backup-uncited-title">Fichiers gardés sans usage</h2>
      <ErrorBanner error={error} title={error ? 'Les fichiers n’ont pas été supprimés' : undefined} />
      {data && data.files > 0 && (
        <>
          <p className="muted" data-testid="backup-uncited-count">
            {filesText(data)} que plus aucun document ni projet n’utilise. {data.files > 1 ? 'Ils ne sont' : 'Il n’est'} dans aucune sauvegarde.
          </p>
          <Button disabled={busy || working} onClick={() => setConfirm(true)}>
            Supprimer…
          </Button>
        </>
      )}
      {data && data.kept.files > 0 && (
        <p className="muted" data-testid="backup-uncited-kept">
          {filesText(data.kept)} {data.kept.files > 1 ? 'sont gardés' : 'est gardé'} par prudence : une donnée de l’Espace de travail {data.kept.files > 1 ? 'les' : 'le'} cite encore.
        </p>
      )}
      {confirm && data && (
        <Modal
          title="Supprimer les fichiers gardés sans usage ?"
          onClose={() => setConfirm(false)}
          footer={
            <>
              <Button onClick={() => setConfirm(false)}>Annuler</Button>
              <Button variant="danger" disabled={busy || working} onClick={() => void remove()}>
                Supprimer définitivement
              </Button>
            </>
          }
        >
          <p data-testid="backup-uncited-confirm">
            {filesText(data)} {data.files > 1 ? 'seront supprimés' : 'sera supprimé'} définitivement.
          </p>
          <p>
            Si le dossier de l’Espace de travail a été remis à un état plus ancien (par OneDrive, par exemple), {data.files > 1 ? 'ils peuvent venir' : 'il peut venir'} du travail fait depuis. Dans le doute, gardez-{data.files > 1 ? 'les' : 'le'}.
          </p>
        </Modal>
      )}
    </section>
  );
}
