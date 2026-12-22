/**
 * Carte « Dossier du projet » de la Fiche projet (D-485) : où est rangé le projet, choix d'un dossier, déplacement et retour, dossier ou
 * fichier à retrouver. Lire l'état n'écrit jamais dans le dossier ; « Réessayer » refait l'essai d'écriture.
 */
import { useEffect, useState } from 'react';
import { PROJECT_FOLDER_MARKER, PROJECT_FOLDER_STATUS_LABELS, type ProjectFolderStatus } from '../../../core/contracts/project-folder';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { useToast } from '../../components/toast';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { CARD_TITLE, CHOOSE_HINT, chooseLines, formerLines, IN_WORKSPACE, moveLine, OLD_VERSIONS, otherContentLine, REMOVALS_PENDING } from './texts';

const TONES: Record<ProjectFolderStatus, string> = { workspace: 'muted', reachable: 'success', readOnly: 'warning', unreachable: 'warning', missing: 'danger', otherProject: 'danger' };
/** Pendant une copie, l'avancement est relu à ce rythme. */
const PROGRESS_MS = 700;

export function ProjectFolderCard({ projectId, writable }: { projectId: string; writable: boolean }) {
  const toast = useToast();
  const q = useQuery(() => call('projectfolder.state', { projectId }), [projectId]);
  const issues = useQuery(() => call('projectfolder.issues', { projectId }), [projectId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const { reload } = q;
  useEffect(() => {
    if (!busy && !q.data?.move?.running) return;
    const timer = window.setInterval(reload, PROGRESS_MS);
    return () => window.clearInterval(timer);
  }, [busy, q.data?.move?.running, reload]);

  /** Un geste à la fois ; quelle qu'en soit l'issue, l'état est relu. */
  const run = async <T,>(work: () => Promise<T | null>, done?: string): Promise<T | null> => {
    if (busy) return null;
    setBusy(true);
    setError(null);
    try {
      const result = await work();
      if (result !== null && done) toast.success(done);
      return result;
    } catch (e) {
      setError(toApiError(e));
      return null;
    } finally {
      setBusy(false);
      reload();
      issues.reload();
    }
  };

  const choose = () =>
    run(async () => {
      const folder = await call('shell.chooseDirectory', { title: 'Dossier de ce projet', purpose: 'projectFolder' });
      if (folder === null) return null;
      const check = await call('projectfolder.check', { projectId, folderPath: folder });
      if (!(await askConfirm({ title: 'Ranger le projet dans ce dossier ?', message: chooseLines(check).join('\n'), confirmLabel: 'Ranger le projet ici', cancelLabel: 'Annuler', danger: false }))) return null;
      return call('projectfolder.move', { projectId, folderPath: folder });
    }, 'Le projet est rangé dans son dossier');

  const relocate = () =>
    run(async () => {
      const folder = await call('shell.chooseDirectory', { title: 'Où est le dossier de ce projet ?', purpose: 'projectFolder' });
      if (folder === null) return null;
      try {
        return await call('projectfolder.relocate', { projectId, folderPath: folder });
      } catch (e) {
        const refusal = toApiError(e);
        const { reason } = (refusal.details ?? {}) as { reason?: string };
        if (refusal.code !== 'CONFLICT' || (reason !== 'otherWorkspace' && reason !== 'otherFolder')) throw e;
        if (!(await askConfirm({ title: 'Reprendre ce dossier ?', message: refusal.message, confirmLabel: 'Reprendre ce dossier', cancelLabel: 'Annuler' }))) return null;
        return call('projectfolder.relocate', { projectId, folderPath: folder, takeOver: true });
      }
    }, 'Dossier du projet retrouvé');

  const bringBack = () =>
    run(async () => {
      const message = 'Les documents du projet seront copiés dans l’Espace de travail, contrôlés, puis retirés du dossier.\nVos autres fichiers resteront dans le dossier.';
      if (!(await askConfirm({ title: 'Ramener le projet dans l’Espace de travail ?', message, confirmLabel: 'Ramener le projet', cancelLabel: 'Annuler', danger: false }))) return null;
      return call('projectfolder.bringBack', { projectId });
    }, 'Le projet est rangé dans l’Espace de travail');

  const cancel = () =>
    run(async () => {
      const { message } = await call('projectfolder.cancel', { projectId });
      if (message !== null) toast.info(message);
      return true;
    });

  const findFile = (documentId: string) =>
    run(async () => {
      const filePath = await call('shell.chooseFile', { title: 'Où est le fichier de ce document ?', ...(q.data?.folder ? { defaultPath: q.data.folder } : {}) });
      return filePath === null ? null : call('projectfolder.findFile', { documentId, filePath });
    }, 'Fichier retrouvé');

  const s = q.data;
  return (
    <section className="card" aria-labelledby="project-folder-title" data-testid="project-folder">
      <h2 id="project-folder-title">{CARD_TITLE}</h2>
      <ErrorBanner error={error ?? q.error} />
      {s && (
        <>
          <p>
            <Badge tone={TONES[s.status]}>{PROJECT_FOLDER_STATUS_LABELS[s.status]}</Badge> {s.folder !== null && <span data-testid="project-folder-path">{s.folder}</span>}
          </p>
          {s.message !== null && <p role="status">{s.message}</p>}
          {s.status === 'workspace' && s.move === null && s.former === null && (
            <p className="small muted">
              {IN_WORKSPACE} {CHOOSE_HINT}
            </p>
          )}
          {s.former !== null && s.move === null && (
            <div className="banner banner-warning" role="status">
              {formerLines(s.former, formatDateTime(s.former.savedAt)).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          {s.folder !== null && <p className="small muted">{OLD_VERSIONS}</p>}
          {s.lastBackup?.taken === false && (
            <p role="status">La sauvegarde du {formatDateTime(s.lastBackup.at)} n’a pas pris les fichiers de ce dossier : il était injoignable.</p>
          )}
          {s.removalsPending && <p role="status">{REMOVALS_PENDING}</p>}
          {s.move !== null && (
            <div className="banner banner-info" role="status" data-testid="project-folder-move">
              <p>{moveLine(s.move)}</p>
              {!s.move.running && !busy && (
                <p>
                  <Button size="sm" variant="primary" onClick={() => void run(() => call('projectfolder.resume', { projectId }))}>
                    Reprendre
                  </Button>{' '}
                  <Button size="sm" onClick={() => void cancel()}>
                    {s.move.step === 'copying' ? 'Annuler le déplacement' : 'Laisser ces fichiers'}
                  </Button>
                </p>
              )}
            </div>
          )}
          {(issues.data ?? []).map((i) => (
            <div key={`${i.kind}:${i.documentId}`} className="banner banner-warning" role="status">
              <p>
                {i.kind === 'missing' ? `${i.label} : le fichier « ${i.fileName} » est introuvable dans le dossier.` : `${i.label} : le dossier et l’Espace de travail avaient deux contenus différents. Celui du dossier est utilisé.`}{' '}
                {i.kind === 'twoContents' && otherContentLine(i)}
              </p>
              {writable && i.kind === 'missing' && (
                <p>
                  <Button size="sm" disabled={busy} aria-label={`Retrouver le fichier de ${i.label}`} onClick={() => void findFile(i.documentId)}>
                    Retrouver le fichier…
                  </Button>{' '}
                  <Button size="sm" disabled={busy} aria-label={`Recréer le fichier de ${i.label}`} onClick={() => void run(() => call('documents.recreateWorkingCopy', { documentId: i.documentId }), 'Fichier recréé')}>
                    Le recréer
                  </Button>
                </p>
              )}
              {i.kind === 'twoContents' && (
                <Button size="sm" disabled={busy} aria-label={`J’ai comparé les deux contenus de ${i.label}`} onClick={() => void run(() => call('projectfolder.settle', { documentId: i.documentId }))}>
                  J’ai comparé
                </Button>
              )}
            </div>
          ))}
          {s.move === null && (
            <p>
              {writable && s.status === 'workspace' && s.former === null && (
                <Button disabled={busy} onClick={() => void choose()}>
                  Choisir le dossier de ce projet…
                </Button>
              )}
              {writable && (s.former !== null || s.status === 'missing' || s.status === 'otherProject') && (
                <>
                  <Button variant="primary" disabled={busy} onClick={() => void relocate()}>
                    Retrouver le dossier…
                  </Button>{' '}
                </>
              )}
              {writable && s.former !== null && (
                <Button disabled={busy} onClick={() => void choose()}>
                  Choisir un autre dossier…
                </Button>
              )}
              {writable && s.cause === 'noMarker' && (
                <Button disabled={busy} onClick={() => void run(() => call('projectfolder.restoreMarker', { projectId }), 'Fiche remise')}>
                  Remettre la fiche
                </Button>
              )}
              {s.folder !== null && s.status !== 'reachable' && (
                <Button disabled={busy} onClick={() => void run(() => call('projectfolder.state', { projectId, retry: true }))}>
                  Réessayer
                </Button>
              )}{' '}
              {(s.status === 'reachable' || s.status === 'readOnly') && (
                <>
                  <Button disabled={busy} onClick={() => void run(() => call('shell.showItemInFolder', { path: `${s.folder!}/${PROJECT_FOLDER_MARKER}` }))}>
                    Montrer le dossier
                  </Button>{' '}
                  {writable && (
                    <Button disabled={busy} onClick={() => void bringBack()}>
                      Ramener dans l’Espace de travail
                    </Button>
                  )}
                </>
              )}
            </p>
          )}
        </>
      )}
    </section>
  );
}
