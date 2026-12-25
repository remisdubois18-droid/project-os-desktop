/**
 * Carte « Dossier du projet » de la Fiche projet (D-485) : où est rangé le projet, choix d'un dossier, déplacement et retour, dossier ou
 * fichier à retrouver. Lire l'état n'écrit jamais dans le dossier ; « Réessayer » refait l'essai d'écriture.
 */
import { useEffect, useState } from 'react';
import type { FolderProject } from '../../../core/contracts/project-copy';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_MARKER, PROJECT_FOLDER_STATUS_LABELS, type ProjectFolderFileIssue, type ProjectFolderState, type ProjectFolderStatus } from '../../../core/contracts/project-folder';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { useToast } from '../../components/toast';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { OpenFolderDialog } from './OpenFolderDialog';
import { ProjectCopyPart } from './ProjectCopyPart';
import { ACCEPT_LINES, bringBackLines, CARD_TITLE, CHOOSE_HINT, CHOOSE_OTHER, chooseLines, formerLines, IN_WORKSPACE, minutesLine, moveLine, OLD_VERSIONS, otherContentLine, OWN_FOLDER, RECOVER_LINES, RECOVER_WITHOUT, REMOVALS_PENDING, TAKE_COPY_LINES, TAKEN_ELSEWHERE, TEAM_COPY_ELSEWHERE, TEAM_FOLDER, TEAM_HINT } from './texts';

const TONES: Record<ProjectFolderStatus, string> = { workspace: 'neutral', reachable: 'success', toConfirm: 'warning', readOnly: 'warning', unreachable: 'warning', missing: 'danger', otherProject: 'danger' };
/** Pendant une copie, l'avancement est relu à ce rythme. */
const PROGRESS_MS = 700;

export function ProjectFolderCard({ projectId, writable }: { projectId: string; writable: boolean }) {
  const toast = useToast();
  const q = useQuery(() => call('projectfolder.state', { projectId }), [projectId]);
  const issues = useQuery(() => call('projectfolder.issues', { projectId }), [projectId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  /** Dossier à ouvrir avec ses copies : `found`, déjà montré ; sinon la fenêtre le demande. */
  const [opening, setOpening] = useState<{ found: FolderProject | null } | null>(null);
  const { reload } = q;
  const reloadAll = () => {
    reload();
    issues.reload();
  };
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
      reloadAll();
    }
  };

  /**
   * Rattache un dossier qui porte la fiche de ce projet. S'il a servi ailleurs, ses copies sont d'abord comparées à ce qui est ici ; un
   * dossier dont rien n'ouvre les copies est repris après un simple accord.
   */
  const attach = async (folderPath: string): Promise<ProjectFolderState | null> => {
    try {
      return await call('projectfolder.relocate', { projectId, folderPath });
    } catch (e) {
      const refusal = toApiError(e);
      const { reason } = (refusal.details ?? {}) as { reason?: string };
      if (reason === 'colleagueFolder') {
        if (!(await askConfirm({ title: 'Changer de dossier ?', message: refusal.message, confirmLabel: 'Changer de dossier', cancelLabel: 'Annuler' }))) return null;
        return call('projectfolder.relocate', { projectId, folderPath, change: true });
      }
      if (refusal.code !== 'CONFLICT' || (reason !== 'otherWorkspace' && reason !== 'otherFolder')) throw e;
      const found = await call('projectcopy.look', { folderPath });
      if (found.keyProblem === null && (found.opens || found.proofs.password || found.proofs.recovery)) {
        setOpening({ found });
        return null;
      }
      if (!(await askConfirm({ title: 'Reprendre ce dossier ?', message: refusal.message, confirmLabel: 'Reprendre ce dossier', cancelLabel: 'Annuler' }))) return null;
      return call('projectfolder.relocate', { projectId, folderPath, takeOver: true });
    }
  };

  const choose = () =>
    run(async () => {
      const folder = await call('shell.chooseDirectory', { title: 'Dossier de ce projet', purpose: 'projectFolder' });
      if (folder === null) return null;
      let check;
      try {
        check = await call('projectfolder.check', { projectId, folderPath: folder });
      } catch (e) {
        // Ce dossier porte déjà la fiche de ce projet (retour, annulation ou geste interrompu) : le reprendre est la seule issue.
        if ((toApiError(e).details as { reason?: string } | undefined)?.reason !== 'ownFolder') throw e;
        if (!(await askConfirm({ title: 'Reprendre ce dossier ?', message: OWN_FOLDER, confirmLabel: 'Reprendre ce dossier', cancelLabel: 'Annuler', danger: false }))) return null;
        return attach(folder);
      }
      if (!(await askConfirm({ title: 'Ranger le projet dans ce dossier ?', message: chooseLines(check).join('\n'), confirmLabel: 'Ranger le projet ici', cancelLabel: 'Annuler', danger: false }))) return null;
      return call('projectfolder.move', { projectId, folderPath: folder });
    }, 'Le projet est rangé dans son dossier');

  const relocate = () =>
    run(async () => {
      const folder = await call('shell.chooseDirectory', { title: 'Où est le dossier de ce projet ?', purpose: 'projectFolder' });
      return folder === null ? null : attach(folder);
    }, 'Dossier du projet retrouvé');

  const recover = () =>
    run(async () => {
      if (!(await askConfirm({ title: 'Reprendre le projet sans son dossier ?', message: RECOVER_LINES.join('\n'), confirmLabel: 'Reprendre sans le dossier', cancelLabel: 'Annuler' }))) return null;
      return call('projectfolder.recover', { projectId });
    }, 'Le projet est rangé dans l’Espace de travail');

  const accept = (folder: string) =>
    run(async () => {
      if (!(await askConfirm({ title: 'Utiliser ce dossier ?', message: [folder, ...ACCEPT_LINES].join('\n'), confirmLabel: 'Utiliser ce dossier', cancelLabel: 'Annuler', danger: false }))) return null;
      return call('projectfolder.accept', { projectId });
    });

  /** L'état affiché peut dater : le dossier est contrôlé juste avant. Injoignable, l'état relu le dit et rien ne s'ouvre. */
  const show = () =>
    run(async () => {
      const now = await call('projectfolder.state', { projectId });
      if (now.folder === null || (now.status !== 'reachable' && now.status !== 'readOnly')) return null;
      return call('shell.showItemInFolder', { path: `${now.folder}/${PROJECT_FOLDER_MARKER}` });
    });

  const bringBack = () =>
    run(async () => {
      // L'état affiché peut dater : le partage a pu commencer ou s'arrêter depuis.
      const message = bringBackLines(await call('projectfolder.state', { projectId })).join('\n');
      if (!(await askConfirm({ title: 'Ramener le projet dans l’Espace de travail ?', message, confirmLabel: 'Ramener le projet', cancelLabel: 'Annuler', danger: false }))) return null;
      return call('projectfolder.bringBack', { projectId });
    }, 'Le projet est rangé dans l’Espace de travail');

  const takeCopy = (folder: string) =>
    run(async () => {
      if (!(await askConfirm({ title: 'Garder la copie du projet ici ?', message: TAKE_COPY_LINES.join('\n'), confirmLabel: 'Prendre le relais', cancelLabel: 'Annuler', danger: false }))) return null;
      return call('projectfolder.relocate', { projectId, folderPath: folder, takeOver: true });
    }, 'La copie du projet est gardée par cet ordinateur');

  const cancel = () =>
    run(async () => {
      const { message } = await call('projectfolder.cancel', { projectId });
      if (message !== null) toast.info(message);
      return true;
    });

  const findFile = (fileId: string) =>
    run(async () => {
      const filePath = await call('shell.chooseFile', { title: 'Où est ce fichier ?', ...(q.data?.folder ? { defaultPath: q.data.folder } : {}) });
      return filePath === null ? null : call('projectfolder.findFile', { fileId, filePath });
    }, 'Fichier retrouvé');

  const recreate = (i: ProjectFolderFileIssue) =>
    run<unknown>(() => (i.of === 'document' ? call('documents.recreateWorkingCopy', { documentId: i.fileId }) : call('projectfolder.recreateAttachment', { fileId: i.fileId })), 'Fichier recréé');

  const s = q.data;
  const lost = s?.status === 'missing' || s?.status === 'otherProject' || s?.status === 'unreachable';
  /** Bouton de cette carte qui garde le projet sans le dossier d'avant : dit dans la fenêtre à qui ne peut pas l'ouvrir. */
  const keepWithout = !writable ? null : s?.former ? CHOOSE_OTHER : lost ? RECOVER_WITHOUT : null;
  return (
    <section className="card" aria-labelledby="project-folder-title" data-testid="project-folder">
      <h2 id="project-folder-title">{CARD_TITLE}</h2>
      <ErrorBanner error={error ?? q.error} />
      {s && (
        <>
          <p>
            <Badge tone={TONES[s.status]}>{s.cause === 'otherFolder' ? TAKEN_ELSEWHERE : PROJECT_FOLDER_STATUS_LABELS[s.status]}</Badge> {s.folder !== null && <span data-testid="project-folder-path">{s.folder}</span>}
          </p>
          {s.message !== null && <p role="status">{s.message}</p>}
          {s.status === 'workspace' && s.move === null && s.former === null && (
            <p className="small muted">
              {IN_WORKSPACE}
              {writable && ` ${CHOOSE_HINT}`}
              {s.shared && ` ${TEAM_HINT}`}
            </p>
          )}
          {s.former !== null && s.move === null && (
            <div className="banner banner-warning" role="status">
              {formerLines(s.former, formatDateTime(s.former.savedAt)).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          {s.folder !== null && s.shared && <p className="small" data-testid="project-folder-team">{TEAM_FOLDER}</p>}
          {s.folder !== null && <p className="small muted">{OLD_VERSIONS}</p>}
          {s.lastBackup?.taken === false && (
            <p role="status">La sauvegarde du {formatDateTime(s.lastBackup.at)} n’a pas pris les fichiers de ce dossier : il était injoignable.</p>
          )}
          {s.minutesWaiting > 0 && s.move === null && <p role="status">{minutesLine(s.minutesWaiting, s.status)}</p>}
          {s.removalsPending && <p role="status">{REMOVALS_PENDING}</p>}
          {s.move !== null && (
            <div className="banner banner-info" role="status" data-testid="project-folder-move">
              <p>{moveLine(s.move)}</p>
              {s.move.toConfirm && s.folder === null && <p>{PROJECT_FOLDER_CAUSES.otherStation.message} ({s.move.folder})</p>}
              {!s.move.running && !busy && (
                <p>
                  {s.move.toConfirm ? (
                    <Button size="sm" variant="primary" onClick={() => void accept(s.move!.folder)}>
                      Utiliser ce dossier
                    </Button>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => void run(() => call('projectfolder.resume', { projectId }))}>
                      Reprendre
                    </Button>
                  )}{' '}
                  <Button size="sm" onClick={() => void cancel()}>
                    {s.move.step === 'copying' ? 'Annuler le déplacement' : 'Laisser ces fichiers'}
                  </Button>
                </p>
              )}
            </div>
          )}
          {(issues.data ?? []).map((i) => (
            <div key={`${i.kind}:${i.fileId}`} className="banner banner-warning" role="status">
              <p>
                {i.kind === 'missing' ? `${i.label} : le fichier « ${i.fileName} » est introuvable dans le dossier.` : `${i.label} : le dossier et l’Espace de travail avaient deux contenus différents. Celui du dossier est utilisé.`}{' '}
                {i.kind === 'twoContents' && otherContentLine(i)}
              </p>
              {writable && i.kind === 'missing' && (
                <p>
                  <Button size="sm" disabled={busy} aria-label={`Retrouver le fichier de ${i.label}`} onClick={() => void findFile(i.fileId)}>
                    Retrouver le fichier…
                  </Button>{' '}
                  <Button size="sm" disabled={busy} aria-label={`Recréer le fichier de ${i.label}`} onClick={() => void recreate(i)}>
                    Le recréer
                  </Button>
                </p>
              )}
              {i.kind === 'twoContents' && (
                <Button size="sm" disabled={busy} aria-label={`J’ai comparé les deux contenus de ${i.label}`} onClick={() => void run(() => call('projectfolder.settle', { fileId: i.fileId }))}>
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
              )}{' '}
              {s.status === 'toConfirm' && (
                <>
                  <Button variant="primary" disabled={busy} onClick={() => void accept(s.folder!)}>
                    Utiliser ce dossier
                  </Button>{' '}
                </>
              )}
              {(s.former !== null || lost || s.status === 'toConfirm' || (s.shared && s.status === 'workspace')) && (
                <>
                  <Button variant={s.status === 'toConfirm' || (s.status === 'workspace' && s.former === null) ? 'secondary' : 'primary'} disabled={busy} onClick={() => void relocate()}>
                    Retrouver le dossier…
                  </Button>{' '}
                </>
              )}
              {writable && s.former !== null && (
                <Button disabled={busy} onClick={() => void choose()}>
                  {CHOOSE_OTHER}
                </Button>
              )}
              {writable && lost && (
                <>
                  <Button disabled={busy} onClick={() => void recover()}>
                    {RECOVER_WITHOUT}
                  </Button>{' '}
                </>
              )}
              {s.cause === 'noMarker' && (
                <Button disabled={busy} onClick={() => void run(() => call('projectfolder.restoreMarker', { projectId }), 'Fiche remise')}>
                  Remettre la fiche
                </Button>
              )}
              {s.folder !== null && s.status !== 'reachable' && s.status !== 'toConfirm' && (
                <Button disabled={busy} onClick={() => void run(() => call('projectfolder.state', { projectId, retry: true }))}>
                  Réessayer
                </Button>
              )}{' '}
              {(s.status === 'reachable' || s.status === 'readOnly') && (
                <>
                  <Button disabled={busy} onClick={() => void show()}>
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
          {s.folder !== null && s.shared && !s.keeper && s.move === null && (
            <p role="status" data-testid="project-folder-keeper">
              {TEAM_COPY_ELSEWHERE}{' '}
              {writable && s.status === 'reachable' && (
                <Button size="sm" disabled={busy} onClick={() => void takeCopy(s.folder!)}>
                  Prendre le relais…
                </Button>
              )}
            </p>
          )}
          {s.folder !== null && s.keeper && s.status !== 'toConfirm' && <ProjectCopyPart projectId={projectId} onCompare={() => setOpening({ found: null })} onFolderChange={reloadAll} />}
        </>
      )}
      {opening && (
        <OpenFolderDialog
          initial={opening.found}
          startAt={s?.folder ?? undefined}
          onClose={() => setOpening(null)}
          onOpenProject={() => setOpening(null)}
          onTaken={reloadAll}
          keepWithout={keepWithout}
        />
      )}
    </section>
  );
}
