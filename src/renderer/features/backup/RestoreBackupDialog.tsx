/**
 * Dialogue de restauration (UC-03) : choisir une sauvegarde, la vérifier, choisir un dossier vide ou
 * nouveau, restaurer, puis ouvrir l'espace restauré. Utilisable sans espace ouvert (accueil).
 * Mode « comme copie » présélectionné (R-14, écart EC-35) : nouvel identifiant et nom distinct ; le mode
 * « à l'identique » reste au choix (reprise d'un espace perdu, nouveau poste).
 */
import { useEffect, useId, useState, type FormEvent } from 'react';
import type { BackupInspection, RestoreResult } from '../../../core/contracts/api/backup';
import { call, joinPath, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { BACKUP_FILTERS, InspectionSummary, OperationProgress, SummaryLine, isCancelled, useBackupProgress } from './common';

export function RestoreBackupDialog({ initialPath, onClose }: { initialPath?: string | null; onClose: () => void }) {
  const fileId = useId();
  const dirId = useId();
  const nameId = useId();
  const [path, setPath] = useState(initialPath ?? '');
  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  const [directory, setDirectory] = useState('');
  const [asCopy, setAsCopy] = useState(true);
  const [name, setName] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<RestoreResult | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const progress = useBackupProgress(!!busy);
  // Fermer le dialogue pendant une vérification ou une restauration l'annule : rien ne se termine en silence.
  const close = () => {
    if (busy) void call('backup.cancel');
    onClose();
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    setCancelled(false);
    try {
      await fn();
    } catch (e) {
      if (isCancelled(e)) setCancelled(true);
      else setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const check = (p: string) =>
    run('Vérification de la sauvegarde…', async () => {
      setInspection(null);
      const info = await call('backup.inspect', { path: p });
      setInspection(info);
      setName(`${info.workspace.name} (copie)`.slice(0, 120));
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
      setDone(await call('backup.restore', { path: inspection.path, directory: directory.trim(), ...(asCopy ? { copy: { name: name.trim() } } : {}) }));
    });
  };

  const openRestored = () =>
    run('Ouverture de l’espace restauré…', async () => {
      if (!done) return;
      await call('workspace.open', { directory: done.directory });
      onClose();
    });

  if (done) {
    return (
      <Modal
        title="Espace restauré"
        onClose={close}
        footer={
          <>
            <Button onClick={close}>Fermer</Button>
            <Button variant="primary" onClick={() => void openRestored()} disabled={!!busy}>
              Ouvrir l’espace restauré
            </Button>
          </>
        }
      >
        <div role="status">
          <p>
            {done.copiedFrom ? (
              <>
                Copie « {done.workspace.name} » de l’espace « {done.copiedFrom.name} » restaurée dans :
              </>
            ) : (
              <>L’espace « {done.workspace.name} » a été restauré à l’identique dans :</>
            )}
            <br />
            <span className="backup-path">{done.directory}</span>
          </p>
          {done.copiedFrom && (
            <p className="muted">Nouvel identifiant d’espace : la copie ne se confond pas avec l’original. Tout l’historique est conservé ; la restauration y est inscrite.</p>
          )}
          <p>
            <SummaryLine summary={done.summary} />
          </p>
        </div>
        {busy && <OperationProgress key={busy} label={busy} progress={progress} />}
        <ErrorBanner error={error} />
      </Modal>
    );
  }

  return (
    <Modal
      title="Restaurer une sauvegarde"
      wide
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button
            variant="primary"
            type="submit"
            form={`${fileId}-form`}
            disabled={!!busy || !path.trim() || (!!inspection && (!directory.trim() || (asCopy && !name.trim())))}
          >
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
            <fieldset className="backup-restore-mode">
              <legend>Mode de restauration</legend>
              <div className="backup-restore-radios">
                <label>
                  <input type="radio" name={`${fileId}-mode`} checked={asCopy} onChange={() => setAsCopy(true)} /> Comme copie
                </label>
                <label>
                  <input type="radio" name={`${fileId}-mode`} checked={!asCopy} onChange={() => setAsCopy(false)} /> À l’identique
                </label>
              </div>
              <p className="hint">
                {asCopy
                  ? 'Nouvel identifiant d’espace et nom distinct : la copie ne se confond pas avec l’espace d’origine s’il existe encore. Tout l’historique est conservé ; la restauration y est inscrite.'
                  : 'Même identifiant que l’espace sauvegardé : pour reprendre un espace perdu ou sur un nouveau poste. Si l’original existe encore, les deux porteront le même identifiant.'}
              </p>
              {asCopy && (
                <FormField label="Nom de la copie" htmlFor={nameId} required>
                  <input id={nameId} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required />
                </FormField>
              )}
            </fieldset>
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
      {busy && <OperationProgress key={busy} label={busy} progress={progress} />}
      {cancelled && (
        <p className="banner banner-warning" role="status">
          Opération annulée : aucun fichier partiel n’a été conservé.
        </p>
      )}
      <ErrorBanner error={error} title={error ? 'Restauration impossible' : undefined} />
    </Modal>
  );
}
