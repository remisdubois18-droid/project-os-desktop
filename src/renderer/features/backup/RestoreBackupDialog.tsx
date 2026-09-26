/**
 * Dialogue de restauration (UC-03) : choisir une sauvegarde, la vérifier, choisir un dossier vide ou
 * nouveau, restaurer, puis ouvrir l'espace restauré. Utilisable sans espace ouvert (accueil).
 */
import { useEffect, useId, useState, type FormEvent } from 'react';
import type { BackupInspection, RestoreResult } from '../../../core/contracts/api/backup';
import { call, joinPath, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { BACKUP_FILTERS, InspectionSummary, SummaryLine } from './common';

export function RestoreBackupDialog({ initialPath, onClose }: { initialPath?: string | null; onClose: () => void }) {
  const fileId = useId();
  const dirId = useId();
  const [path, setPath] = useState(initialPath ?? '');
  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  const [directory, setDirectory] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<RestoreResult | null>(null);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const check = (p: string) =>
    run('Vérification de la sauvegarde…', async () => {
      setInspection(null);
      const info = await call('backup.inspect', { path: p });
      setInspection(info);
      if (!directory) setDirectory(await call('workspace.suggestDirectory', { name: `${info.workspace.name} (restauré)` }));
    });

  useEffect(() => {
    if (initialPath) void check(initialPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseFile = () =>
    run('Choix du fichier…', async () => {
      const p = await call('shell.chooseFile', { title: 'Choisir la sauvegarde à restaurer', filters: BACKUP_FILTERS });
      if (!p) return;
      setPath(p);
      setBusy(null);
      await check(p);
    });

  const chooseDirectory = () =>
    run('Choix du dossier…', async () => {
      const parent = await call('shell.chooseDirectory', { title: 'Dossier dans lequel créer l’espace restauré' });
      if (parent && inspection) setDirectory(joinPath(parent, `${inspection.workspace.name} (restauré)`.replace(/[<>:"/\\|?*]/g, ' ')));
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!inspection) {
      void check(path.trim());
      return;
    }
    void run('Restauration en cours…', async () => {
      setDone(await call('backup.restore', { path: inspection.path, directory: directory.trim() }));
    });
  };

  const openRestored = () =>
    run('Ouverture de l’espace restauré…', async () => {
      if (!done) return;
      // Même identifiant que l'espace ouvert (restauration de l'espace courant) : le cadre de l'application
      // est indexé par identifiant ; on ferme d'abord pour que toutes les vues soient rechargées.
      const current = await call('workspace.current');
      if (current && current.id === done.workspace.id) await call('workspace.close');
      await call('workspace.open', { directory: done.directory });
      onClose();
    });

  if (done) {
    return (
      <Modal
        title="Espace restauré"
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Fermer</Button>
            <Button variant="primary" onClick={() => void openRestored()} disabled={!!busy}>
              Ouvrir l’espace restauré
            </Button>
          </>
        }
      >
        <div role="status">
          <p>
            L’espace « {done.workspace.name} » a été restauré dans :
            <br />
            <span className="backup-path">{done.directory}</span>
          </p>
          <p>
            <SummaryLine summary={done.summary} />
          </p>
        </div>
        {busy && <Spinner label={busy} />}
        <ErrorBanner error={error} />
      </Modal>
    );
  }

  return (
    <Modal
      title="Restaurer une sauvegarde"
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form={`${fileId}-form`} disabled={!!busy || !path.trim() || (!!inspection && !directory.trim())}>
            {inspection ? 'Restaurer' : 'Vérifier la sauvegarde'}
          </Button>
        </>
      }
    >
      <form id={`${fileId}-form`} onSubmit={submit} className="backup-restore-form">
        <FormField label="Fichier de sauvegarde" htmlFor={fileId} required hint="Fichier .posbackup créé par Project OS.">
          <div className="input-row">
            <input
              id={fileId}
              value={path}
              onChange={(e) => {
                setPath(e.target.value);
                setInspection(null);
              }}
              required
            />
            <Button onClick={() => void chooseFile()} disabled={!!busy}>
              Parcourir…
            </Button>
          </div>
        </FormField>
        {inspection && (
          <>
            <section className="backup-restore-check" aria-label="Résultat de la vérification">
              <p>
                <strong>Sauvegarde valide.</strong>
              </p>
              <InspectionSummary info={inspection} />
            </section>
            <FormField
              label="Dossier du nouvel espace"
              htmlFor={dirId}
              required
              hint="Dossier inexistant ou vide. Aucun espace existant n’est jamais remplacé."
            >
              <div className="input-row">
                <input id={dirId} value={directory} onChange={(e) => setDirectory(e.target.value)} required />
                <Button onClick={() => void chooseDirectory()} disabled={!!busy}>
                  Parcourir…
                </Button>
              </div>
            </FormField>
          </>
        )}
      </form>
      {busy && <Spinner label={busy} />}
      <ErrorBanner error={error} title={error ? 'Restauration impossible' : undefined} />
    </Modal>
  );
}
