/**
 * Commentaires libres d'une carte (D2B, UC-37) : le fil, le champ « Votre commentaire », modifier et supprimer les siens.
 * Deux niveaux : `useCardComments` (chargement, droits, gestes ; le serveur reste l'autorité) et `CommentsPanel` (affichage
 * pur, essayé sans écran). Le texte est rendu comme du texte : retours à la ligne gardés, aucune mise en forme, aucune adresse
 * cliquable (l'application n'ouvre aucun site). Un commentaire supprimé reste une ligne « supprimé par … », sans texte.
 * D-288 (Doc-C, ajout) : le même fil s'affiche sur la page d'un document ; `topics` y propose de rattacher le commentaire à une
 * version (mention « À propos de la version N : » placée en tête du texte, `commentWithTopic`), sans autre stockage.
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import type { CommentThread } from '../../../core/contracts/api/comments';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { MentionText, MentionTextarea } from '../../components/mentions';
import {
  COMMENT_CANCEL,
  COMMENT_DELETE,
  COMMENT_DELETED,
  COMMENT_DELETE_ASK,
  COMMENT_DELETE_CONFIRM,
  COMMENT_EDIT,
  COMMENT_EDITED,
  COMMENT_EDIT_FIELD,
  COMMENT_FIELD,
  COMMENT_PUBLISH,
  COMMENT_PUBLISHED,
  COMMENT_SAVE,
  COMMENTS_CARD_DELETED,
  COMMENTS_EMPTY,
  COMMENTS_PROJECT_CLOSED,
  COMMENTS_TITLE,
  commentAuthorLine,
  commentButtonName,
  commentHint,
  commentsCount,
  deletedLine,
  editedOn,
} from './card-notes-text';
import './card-notes.css';

/** D-288 (Doc-C) : mention d'un commentaire rattaché à une version (page du document). */
export function versionTopic(version: number): string {
  return `À propos de la version ${version}`;
}

/** D-288 (Doc-C) : texte publié — la mention choisie en tête (« À propos de la version N : … »), sinon le texte seul. */
export function commentWithTopic(topic: string | null, text: string): string {
  return topic ? `${topic} : ${text}` : text;
}

const NO_TOPICS: readonly string[] = [];

/** Ce que la fiche montre : le fil, le droit d'écrire, la raison d'une lecture seule. */
export interface CommentsModel {
  itemId: string;
  thread: CommentThread | undefined;
  /** Formulaire et boutons proposés : droit acquis, carte non supprimée, projet actif. */
  canWrite: boolean;
  /** Phrase de lecture seule (carte supprimée, projet clos) ; `null` sinon. */
  readOnlyNote: string | null;
  draft: string;
  editing: { id: string; text: string } | null;
  confirming: string | null;
  busy: boolean;
  error: ApiError | null;
  /** Annonce de la zone d'état. */
  status: string;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  /** D-288 (Doc-C) : mentions proposées (« À propos de la version N ») ; absent ou vide : aucun choix (fiche d'une carte). */
  topics?: readonly string[];
  /** Mention choisie ; `null` : le commentaire porte sur l'ensemble. */
  topic?: string | null;
  /**
   * D-288 (Doc-C) : portée des identifiants du bloc quand le même fil est affiché deux fois (page du document et fiche ouverte
   * par-dessus) ; absent : identifiants de la fiche, inchangés.
   */
  idScope?: string;
  actions: {
    setTopic?: (topic: string | null) => void;
    setDraft: (text: string) => void;
    publish: () => void;
    startEdit: (id: string, text: string) => void;
    setEditText: (text: string) => void;
    saveEdit: () => void;
    cancelEdit: () => void;
    askDelete: (id: string) => void;
    cancelDelete: () => void;
    confirmDelete: () => void;
  };
}

/** Le projet accepte les écritures (actif) ; droit de le lire inconnu ou refusé : actif (le serveur reste l'autorité). */
export function useProjectActive(projectId: string): boolean {
  const project = useQuery(() => call('projects.get', { id: projectId }), [projectId], (n) => n.some((x) => x.entityKind === 'project' && x.entityId === projectId));
  return project.data === null || project.data === undefined ? true : project.data.project.status === 'active' && project.data.project.handedBack === undefined;
}

/** Chargement, droits et gestes d'un fil. `null` : le compte ne lit pas les commentaires de cette carte (le bloc est absent). */
export function useCardComments(itemId: string, projectId: string, cardDeleted: boolean, options: { topics?: readonly string[]; idScope?: string } = {}): CommentsModel | null {
  const topics = options.topics ?? NO_TOPICS;
  const { idScope } = options;
  const thread = useQuery(
    () => call('comment.list', { itemId }),
    [itemId, projectId],
    (n) => n.some((x) => x.entityId === itemId || (x.entityKind === 'comment' && x.projectId === projectId) || x.entityKind.startsWith('access')),
  );
  // Projet clos ou archivé : le serveur refuse l'écriture ; l'écran ne propose pas de commande qu'il sait refusée.
  const projectActive = useProjectActive(projectId);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [status, setStatus] = useState('');
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  const inFlight = useRef(false);
  // D-288 (Doc-C) : première mention proposée par défaut (la dernière version) ; reprise quand elle change (version arrivée).
  const firstTopic = topics[0] ?? null;
  const [topic, setTopic] = useState<string | null>(firstTopic);
  useEffect(() => setTopic(firstTopic), [firstTopic]);
  // Où rendre le focus quand le geste est fait : le champ, ou le bouton « Modifier » du commentaire modifié.
  const [focusAfter, setFocusAfter] = useState<{ kind: 'field' } | { kind: 'edit-button'; id: string } | null>(null);
  const readOnlyNote = cardDeleted ? COMMENTS_CARD_DELETED : !projectActive ? COMMENTS_PROJECT_CLOSED : null;
  const canWrite = readOnlyNote === null;

  useEffect(() => {
    if (!focusAfter) return;
    if (focusAfter.kind === 'field') fieldRef.current?.focus();
    else document.querySelector<HTMLElement>(`[data-comments-scope="${idScope ?? 'fiche'}"] [data-comment-id="${focusAfter.id}"] [data-action="edit"]`)?.focus();
    setFocusAfter(null);
  }, [focusAfter, thread.data, idScope]);

  /** Un geste à la fois : un double clic n'envoie qu'un seul commentaire. */
  const run = async (fn: () => Promise<CommentThread>, announce: string, after: () => void): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
      thread.reload();
      setStatus(announce);
      after();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (thread.data === null) return null;
  return {
    itemId,
    thread: thread.data,
    canWrite,
    readOnlyNote,
    draft,
    editing,
    confirming,
    busy,
    error: thread.error ?? error,
    status,
    fieldRef,
    ...(topics.length ? { topics, topic } : {}),
    ...(idScope ? { idScope } : {}),
    actions: {
      ...(topics.length ? { setTopic } : {}),
      setDraft,
      publish: () => {
        if (!draft.trim()) return;
        const chosen = topic !== null && topics.includes(topic) ? topic : null;
        void run(() => call('comment.add', { itemId, text: commentWithTopic(chosen, draft) }), COMMENT_PUBLISHED, () => {
          setDraft('');
          setFocusAfter({ kind: 'field' });
        });
      },
      startEdit: (id, text) => {
        setConfirming(null);
        setEditing({ id, text });
      },
      setEditText: (text) => setEditing((e) => (e ? { ...e, text } : e)),
      saveEdit: () => {
        if (!editing || !editing.text.trim()) return;
        const { id, text } = editing;
        void run(() => call('comment.edit', { id, text }), COMMENT_EDITED, () => {
          setEditing(null);
          setFocusAfter({ kind: 'edit-button', id });
        });
      },
      cancelEdit: () => {
        const id = editing?.id;
        setEditing(null);
        if (id) setFocusAfter({ kind: 'edit-button', id });
      },
      askDelete: (id) => {
        setEditing(null);
        setConfirming(id);
      },
      cancelDelete: () => setConfirming(null),
      confirmDelete: () => {
        if (!confirming) return;
        const id = confirming;
        void run(() => call('comment.remove', { id }), COMMENT_DELETED, () => {
          setConfirming(null);
          setFocusAfter({ kind: 'field' });
        });
      },
    },
  };
}

/**
 * Bloc « Commentaires » de la fiche d'une carte (chargé).
 * `secondary` (audit du 18/12/2026, PAR-11 ; D-434) : « Publier » en bouton blanc, pour un fil posé dans une page qui a déjà son
 * bouton bleu (page d'un document) ; dans la fiche (fenêtre), il reste bleu.
 */
export function CardComments({ itemId, projectId, deleted, topics, idScope, secondary }: { itemId: string; projectId: string; deleted: boolean; topics?: readonly string[]; idScope?: string; secondary?: boolean }) {
  const model = useCardComments(itemId, projectId, deleted, { ...(topics ? { topics } : {}), ...(idScope ? { idScope } : {}) });
  return model ? <CommentsPanel model={model} {...(secondary ? { secondary } : {})} /> : null;
}

const onCtrlEnter = (submit: () => void) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    submit();
  }
};

/** Affichage pur du fil et de ses commandes. */
export function CommentsPanel({ model, secondary = false }: { model: CommentsModel; secondary?: boolean }) {
  const { thread, canWrite, actions } = model;
  const scope = model.idScope ? `${model.idScope}-` : '';
  const headingId = `comments-h-${scope}${model.itemId}`;
  const fieldId = `comment-new-${scope}${model.itemId}`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    actions.publish();
  };
  return (
    <section className="card-comments" data-testid="comments-block" data-comments-scope={model.idScope ?? 'fiche'} aria-labelledby={headingId}>
      <h3 id={headingId}>
        {COMMENTS_TITLE}{' '}
        {thread && (
          <span className="small muted" data-testid="comments-counter">
            {commentsCount(thread.count)}
          </span>
        )}
      </h3>
      <ErrorBanner error={model.error} />
      {thread && thread.comments.length === 0 && <p className="small muted card-comments-note">{COMMENTS_EMPTY}</p>}
      {thread && thread.comments.length > 0 && (
        <ol className="card-comments-list">
          {thread.comments.map((c) => {
            const date = formatDateTime(c.createdAt);
            if (c.deletedAt) {
              return (
                <li key={c.id} className="card-comment" data-comment-id={c.id} data-deleted="true">
                  <p className="small muted card-comment-text">{deletedLine(c.deletedBy ?? c.authorName, formatDateTime(c.deletedAt))}</p>
                </li>
              );
            }
            const own = canWrite && c.mine;
            const isEditing = model.editing?.id === c.id;
            return (
              <li key={c.id} className="card-comment" data-comment-id={c.id}>
                <div className="card-comment-head small muted">
                  <span>{commentAuthorLine(c.authorName, date)}</span>
                  {c.editedAt && <span>{editedOn(formatDateTime(c.editedAt))}</span>}
                </div>
                {isEditing ? (
                  <div className="card-comment-edit">
                    <label className="small" htmlFor={`comment-edit-${scope}${c.id}`}>
                      {COMMENT_EDIT_FIELD}
                    </label>
                    <MentionTextarea
                      id={`comment-edit-${scope}${c.id}`}
                      rows={3}
                      value={model.editing!.text}
                      autoFocus
                      onChange={(e) => actions.setEditText(e.target.value)}
                      onKeyDown={onCtrlEnter(actions.saveEdit)}
                    />
                    <div className="card-comment-actions">
                      <Button size="sm" variant={secondary ? 'secondary' : 'primary'} disabled={model.busy || !model.editing!.text.trim()} onClick={actions.saveEdit}>
                        {COMMENT_SAVE}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={model.busy} onClick={actions.cancelEdit}>
                        {COMMENT_CANCEL}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <MentionText className="card-comment-text" text={c.text} />
                )}
                {own && !isEditing && model.confirming !== c.id && (
                  <div className="card-comment-actions">
                    <Button size="sm" variant="ghost" data-action="edit" aria-label={commentButtonName(COMMENT_EDIT, c.authorName)} disabled={model.busy} onClick={() => actions.startEdit(c.id, c.text)}>
                      {COMMENT_EDIT}
                    </Button>
                    <Button size="sm" variant="ghost" data-action="delete" aria-label={commentButtonName(COMMENT_DELETE, c.authorName)} disabled={model.busy} onClick={() => actions.askDelete(c.id)}>
                      {COMMENT_DELETE}
                    </Button>
                  </div>
                )}
                {model.confirming === c.id && (
                  <div className="card-comment-confirm" role="group" aria-label="Confirmer la suppression" data-testid="comment-delete-confirm">
                    <p>{COMMENT_DELETE_ASK}</p>
                    <div className="card-comment-actions">
                      <Button size="sm" variant="danger" disabled={model.busy} onClick={actions.confirmDelete}>
                        {COMMENT_DELETE_CONFIRM}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={model.busy} onClick={actions.cancelDelete}>
                        {COMMENT_CANCEL}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {model.readOnlyNote && <p className="small muted card-comments-note">{model.readOnlyNote}</p>}
      {canWrite && (
        <form className="card-comment-form" onSubmit={submit}>
          {model.topics && model.topics.length > 0 && actions.setTopic && (
            <div className="card-comment-topic">
              <label className="small" htmlFor={`${fieldId}-topic`}>
                Rattacher le commentaire
              </label>{' '}
              <select id={`${fieldId}-topic`} data-testid="comment-topic" value={model.topic ?? ''} disabled={model.busy} onChange={(e) => actions.setTopic?.(e.target.value || null)}>
                {model.topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value="">Au document en général</option>
              </select>
            </div>
          )}
          <label htmlFor={fieldId}>{COMMENT_FIELD}</label>
          <MentionTextarea
            id={fieldId}
            ref={model.fieldRef}
            rows={3}
            value={model.draft}
            aria-describedby={`${fieldId}-hint`}
            onChange={(e) => actions.setDraft(e.target.value)}
            onKeyDown={onCtrlEnter(actions.publish)}
          />
          <div className="card-comment-form-actions">
            {/* GES-02 (audit du 18/12/2026) : dans la fiche, « Publier » est blanc (`secondary`) ; le seul bouton bleu est « Enregistrer » (D-434). */}
            <Button size="sm" variant={secondary ? 'secondary' : 'primary'} type="submit" disabled={model.busy || !model.draft.trim()}>
              {COMMENT_PUBLISH}
            </Button>
            <span id={`${fieldId}-hint`} className="small muted">
              {commentHint()}
            </span>
          </div>
        </form>
      )}
      <p className="sr-only" role="status" aria-live="polite" data-testid="comments-status">
        {model.status}
      </p>
    </section>
  );
}
