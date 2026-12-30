/**
 * Pièces jointes d'une carte (D2B, UC-37) : la liste, « Ajouter un fichier… », « Ouvrir » (dans le programme du poste, sauf un
 * programme), « Retirer » avec confirmation sur place. Deux niveaux : `useCardFiles` (chargement, gestes ; le serveur reste
 * l'autorité) et `CardFilesPanel` (affichage pur, essayé sans écran). Sans « Voir » : la vue dans l'application est reportée
 * (D2B-bis). Les phrases d'état viennent de l'état du fichier, jamais d'un détail technique.
 */
import { useEffect, useRef, useState } from 'react';
import type { CardFile, CardFileList } from '../../../core/contracts/api/cardfiles';
import { AWAITED_LABELS, awaitedSentence, REFUSED_LABEL, REFUSED_SENTENCES } from '../../../core/domain/team-files';
import { formatSize } from '../../../core/domain/text';
import { canOpenDirectly, NOT_OPENABLE_SHOWN, PROGRAM_OPEN_REFUSAL } from '../../../core/documents/program-files';
import { photoPlaceRemoved } from '../../../core/documents/photo-place';
import { ApiError, call, hasBridge, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { SectionFold } from '../../components/SectionFold';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { useProjectWrite } from './CardComments';
import {
  CARD_FILES_ADD,
  CARD_FILES_ADD_TITLE,
  CARD_FILES_CANCEL,
  CARD_FILES_CARD_DELETED,
  CARD_FILES_COPY_NOTE,
  CARD_FILES_EMPTY,
  CARD_FILES_EMPTY_READ,
  CARD_FILES_PROJECT_CLOSED,
  CARD_FILES_TITLE,
  FILE_ABSENT_HELP,
  FILE_ADDED,
  FILE_INACCESSIBLE,
  FILE_INACCESSIBLE_HELP,
  FILE_MISSING,
  FILE_MISSING_HELP,
  FILE_MODIFIED,
  FILE_OPEN,
  FILE_REMOVE,
  FILE_REMOVE_CONFIRM,
  FILE_REMOVED,
  cardFilesCount,
  cardFilesLimitsNote,
  fileButtonName,
  fileMeta,
  removeFileAsk,
} from './card-notes-text';
import './card-notes.css';
import { keptInFolder, openReceivedFile } from '../../components/open-received';

export interface CardFilesModel {
  itemId: string;
  list: CardFileList | undefined;
  /** « Ajouter » et « Retirer » proposés : carte non supprimée, projet actif. */
  canWrite: boolean;
  readOnlyNote: string | null;
  confirming: string | null;
  busy: boolean;
  error: ApiError | null;
  status: string;
  actions: {
    add: () => void;
    open: (file: CardFile) => void;
    askRemove: (id: string) => void;
    cancelRemove: () => void;
    confirmRemove: () => void;
  };
}

/** Chargement et gestes. */
export function useCardFiles(itemId: string, projectId: string, cardDeleted: boolean, typeKey?: string): CardFilesModel {
  const list = useQuery(
    () => call('cardfile.list', { itemId }),
    [itemId, projectId],
    (n) => n.some((x) => x.entityId === itemId || (x.entityKind === 'card_file' && x.projectId === projectId)),
  );
  const write = useProjectWrite(projectId, typeKey);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [status, setStatus] = useState('');
  const toast = useToast();
  const inFlight = useRef(false);
  const readOnlyNote = cardDeleted ? CARD_FILES_CARD_DELETED : !write.active ? CARD_FILES_PROJECT_CLOSED : write.note;
  const canWrite = readOnlyNote === null;

  const run = async (fn: () => Promise<unknown>, announce: string): Promise<boolean> => {
    // `fn` rend `false` quand il n'y a rien eu à faire (choix d'un fichier annulé) : rien n'est annoncé.
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const done = await fn();
      list.reload();
      setStatus(done === false ? '' : announce);
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  // Le focus revient au bouton « Ajouter un fichier… » quand la pièce retirée n'existe plus.
  const [refocusAdd, setRefocusAdd] = useState(false);
  useEffect(() => {
    if (!refocusAdd) return;
    document.querySelector<HTMLElement>('[data-card-files-add]')?.focus();
    setRefocusAdd(false);
  }, [refocusAdd, list.data]);

  return {
    itemId,
    list: list.data,
    canWrite,
    readOnlyNote,
    confirming,
    busy,
    error: list.error ?? error,
    status,
    actions: {
      add: () => {
        if (!hasBridge()) return;
        void run(async () => {
          const chosen = await call('shell.chooseFile', { title: CARD_FILES_ADD_TITLE });
          if (!chosen) return false;
          const added = await call('cardfile.add', { itemId, sourcePath: chosen });
          if (added.placeRemoved) toast.info(photoPlaceRemoved(1).trim());
          return true;
        }, FILE_ADDED);
      },
      open: (f) => {
        if (!f.absolutePath) return;
        // SEC-N18 (D-377) : un type hors de la liste autorisée est montré dans son dossier, jamais confié au système.
        // ATQ-03 : marque posée avant de montrer le fichier (`openReceivedFile`), avis visible ci-dessous.
        if (!canOpenDirectly(f.absolutePath)) void run(() => openReceivedFile(f.absolutePath!), NOT_OPENABLE_SHOWN);
        // SEC-N17 (lot G3) : marque « venu d'Internet » et avis de contenu actif avant l'ouverture, comme pour un document.
        else void run(() => openReceivedFile(f.absolutePath!), '');
      },
      askRemove: (id) => setConfirming(id),
      cancelRemove: () => setConfirming(null),
      confirmRemove: () => {
        if (!confirming) return;
        const id = confirming;
        void run(() => call('cardfile.remove', { id }), FILE_REMOVED).then((ok) => {
          if (ok) {
            setConfirming(null);
            setRefocusAdd(true);
          }
        });
      },
    },
  };
}

/** Bloc « Pièces jointes » de la fiche d'une carte (chargé). */
export function CardFiles({ itemId, projectId, typeKey, deleted, said = false }: { itemId: string; projectId: string; typeKey?: string; deleted: boolean; /** La fiche dit déjà, en tête, pourquoi rien ne s'y modifie. */ said?: boolean }) {
  const model = useCardFiles(itemId, projectId, deleted, typeKey);
  return <CardFilesPanel model={said ? { ...model, readOnlyNote: null } : model} />;
}

/** Phrase d'état d'une pièce : tirée de l'état, jamais du détail technique de l'état du fichier. */
function stateLine(f: CardFile): { label: string | null; help: string | null } {
  if (f.refused) return { label: REFUSED_LABEL, help: REFUSED_SENTENCES[f.refused] };
  if (f.awaited) return { label: AWAITED_LABELS[f.awaited], help: awaitedSentence('Le fichier', f.awaited) };
  if (f.program) return { label: null, help: PROGRAM_OPEN_REFUSAL };
  if (f.state === 'modified') return { label: null, help: FILE_MODIFIED };
  if (f.state === 'missing') return { label: FILE_MISSING, help: f.contentHere ? FILE_MISSING_HELP : FILE_ABSENT_HELP };
  if (f.state === 'inaccessible') return { label: FILE_INACCESSIBLE, help: FILE_INACCESSIBLE_HELP };
  return { label: null, help: null };
}

/** Affichage pur des pièces et de leurs commandes. */
export function CardFilesPanel({ model }: { model: CardFilesModel }) {
  const { list, actions } = model;
  const headingId = `files-h-${model.itemId}`;
  return (
    <section className="card-files" data-testid="files-block" aria-labelledby={headingId}>
      <SectionFold
        filled={(list?.files.length ?? 0) > 0 || !!model.error}
        heading={
          <h3 id={headingId}>
            {CARD_FILES_TITLE}{' '}
            {list && (
              <span className="small muted" data-testid="files-counter">
                {cardFilesCount(list.files.length)}
              </span>
            )}
          </h3>
        }
      >
      <ErrorBanner error={model.error} />
      {list && list.files.length === 0 && <p className="small muted card-comments-note">{model.canWrite ? CARD_FILES_EMPTY : CARD_FILES_EMPTY_READ}</p>}
      {list && list.files.length > 0 && (
        <ul className="card-files-list">
          {list.files.map((f) => {
            const line = stateLine(f);
            const openable = !f.program && f.absolutePath !== null && (f.state === 'available' || f.state === 'modified');
            return (
              <li key={f.id} className="card-file" data-file-name={f.fileName} data-file-state={f.state} data-file-id={f.id}>
                <span className="card-file-name">{f.fileName}</span>
                <span className="small muted">{fileMeta(formatSize(f.size), f.addedBy, formatDateTime(f.addedAt))}</span>
                {line.label && <span className="small card-file-state">{line.label}</span>}
                {line.help && <span className="small muted card-file-help">{line.help}</span>}
                <span className="card-file-actions">
                  {openable && (
                    <Button size="sm" variant="ghost" aria-label={fileButtonName(FILE_OPEN, f.fileName)} disabled={model.busy} onClick={() => actions.open(f)}>
                      {FILE_OPEN}
                    </Button>
                  )}
                  {model.canWrite && model.confirming !== f.id && (
                    <Button size="sm" variant="ghost" aria-label={fileButtonName(FILE_REMOVE, f.fileName)} disabled={model.busy} onClick={() => actions.askRemove(f.id)}>
                      {FILE_REMOVE}
                    </Button>
                  )}
                </span>
                {model.confirming === f.id && (
                  <div className="card-comment-confirm" role="group" aria-label="Confirmer le retrait" data-testid="file-remove-confirm">
                    <p>
                      {removeFileAsk(f.fileName, f.contentHere || f.state === 'available')}
                      {keptInFolder(f, f.state)}
                    </p>
                    <div className="card-comment-actions">
                      <Button size="sm" variant="danger" disabled={model.busy} onClick={actions.confirmRemove}>
                        {FILE_REMOVE_CONFIRM}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={model.busy} onClick={actions.cancelRemove}>
                        {CARD_FILES_CANCEL}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {model.readOnlyNote && <p className="small muted card-comments-note">{model.readOnlyNote}</p>}
      {model.canWrite && (
        <div className="card-files-add">
          <Button size="sm" data-card-files-add disabled={model.busy} onClick={actions.add}>
            {CARD_FILES_ADD}
          </Button>
          <p className="small muted card-comments-note">
            {cardFilesLimitsNote()} {CARD_FILES_COPY_NOTE}
          </p>
        </div>
      )}
      </SectionFold>
      {/* ATQ-03 : un fichier montré dans son dossier (type qui peut lancer un programme) est dit à l'écran, pas seulement lu. */}
      <p className={model.status === NOT_OPENABLE_SHOWN ? 'banner banner-warning small' : 'sr-only'} role="status" aria-live="polite" data-testid="files-status">
        {model.status}
      </p>
    </section>
  );
}
