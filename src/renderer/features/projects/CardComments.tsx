/**
 * Commentaires libres d'une carte (D2B, UC-37) : le fil, le champ « Votre commentaire », modifier et supprimer les siens.
 * Deux niveaux : `useCardComments` (chargement, gestes ; le serveur reste l'autorité) et `CommentsPanel` (affichage
 * pur, essayé sans écran). Le texte est rendu comme du texte : retours à la ligne gardés, aucune mise en forme, aucune adresse
 * cliquable (l'application n'ouvre aucun site). Un commentaire supprimé reste une ligne « supprimé par … », sans texte.
 * D-288 (Doc-C, ajout) : le même fil s'affiche sur la page d'un document ; `topics` y propose de rattacher le commentaire à une
 * version (mention « À propos de la version N : » placée en tête du texte, `commentWithTopic`), sans autre stockage.
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import type { CommentPlace, CommentPlaceView, CommentRecord, CommentThread } from '../../../core/contracts/api/comments';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { askLeaveForm, useDirtyGuard, useLockSave } from '../../components/leave-guard';
import { MentionText, MentionTextarea } from '../../components/mentions';
import { CopyButton } from '../../components/CopyButton';
import { MentionReach } from './MentionReach';
import { ownCopy, useDraftCopy, WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
import {
  COMMENT_CANCEL,
  COMMENT_DELETE,
  COMMENT_COPY,
  COMMENT_KEPT,
  COMMENT_DELETED,
  COMMENT_DELETE_CONFIRM,
  COMMENT_EDIT,
  COMMENT_EDITED,
  COMMENT_DROP_PLACE,
  COMMENT_EDIT_FIELD,
  COMMENT_FIELD,
  COMMENT_HELD_PLACE,
  COMMENT_NOT_KEPT,
  COMMENT_PUBLISH,
  COMMENT_PUBLISHED,
  COMMENT_RESUME,
  COMMENT_RESUME_CLOSED,
  COMMENT_SAVE,
  COMMENT_SHOW_PLACE,
  COMMENTS_PROJECT_CLOSED,
  COMMENTS_TITLE,
  commentAuthorLine,
  commentButtonName,
  commentDeleteAsk,
  commentHint,
  commentsCount,
  commentsDeleted,
  commentsEmpty,
  deletedLine,
  editedOn,
  type CommentsAbout,
} from './card-notes-text';
import './card-notes.css';
import { commentPlaceText } from '../../../core/domain/card-notes';
import { commentNote, itemRightNote, teamRightNote } from '../../../core/domain/project-writable';
import type { TeamCellRight } from '../../../core/team/profiles';

/** D-288 (Doc-C) : mention d'un commentaire rattaché à une version (page du document). */
export function versionTopic(version: number): string {
  return `À propos de la version ${version}`;
}

/** D-288 (Doc-C) : texte publié — la mention choisie en tête (« À propos de la version N : … »), sinon le texte seul. */
export function commentWithTopic(topic: string | null, text: string): string {
  return topic ? `${topic} : ${text}` : text;
}

const NO_TOPICS: readonly string[] = [];

/** Commentaire commencé, tel que gardé en cas d'arrêt (D-1030) : le nouveau texte, sa mention, son endroit, et le commentaire repris. */
interface KeptComment {
  text: string;
  topic: string | null;
  place: CommentPlace | null;
  edit: { id: string; text: string } | null;
}

/** Ce que la fiche montre : le fil et la raison d'une lecture seule. */
export interface CommentsModel {
  itemId: string;
  /** Projet de l'élément : de quoi dire, dans une équipe, qui ne recevra pas d'avis (D-540). Absent : rien n'est dit. */
  projectId?: string;
  thread: CommentThread | undefined;
  /** Formulaire et boutons proposés : carte non supprimée, projet actif. */
  canWrite: boolean;
  /** Ce que porte le fil ; absent : une carte. */
  about?: CommentsAbout;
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
  /** Un commentaire commencé, ou repris et changé : fermer le perdrait. */
  unsaved?: boolean;
  /** Dernière copie de secours refusée : un arrêt perdrait le texte. */
  notKept?: boolean;
  /** Marque des cadres où l'on écrit : le brouillon du commentaire les garde déjà. */
  ownCopy?: ReturnType<typeof ownCopy>;
  /** Un commentaire repris vise l'endroit choisi avant l'arrêt. */
  heldPlace?: boolean;
  /** Montre l'endroit d'un commentaire (page d'un document) ; absent : l'endroit se lit seulement. */
  onShowPlace?: ((comment: CommentRecord) => void) | undefined;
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
    /** Reprend un commentaire gardé avant un arrêt. */
    resume?: (kept: DraftCopy) => void;
    dropPlace?: () => void;
  };
}

/**
 * Ce qui empêche d'écrire sur un élément : projet qui n'est plus actif, ou droit manquant dans un projet partagé (D-535), avec sa raison. Pas encore
 * lu, ou lecture en échec : rien (la partie locale reste l'autorité). `document` : la méthode range ce type parmi les documents.
 */
export function useProjectWrite(projectId: string, typeKey?: string, right: TeamCellRight | 'comment' = 'edit'): { active: boolean; note: string | null; document: boolean } {
  const project = useQuery(() => call('projects.get', { id: projectId }), [projectId], (n) => n.some((x) => (x.entityKind === 'project' && x.entityId === projectId) || (x.entityKind === 'team' && x.projectId === projectId)));
  if (project.data === undefined) return { active: true, note: null, document: false };
  const { project: p, method } = project.data;
  return {
    active: p.status === 'active' && p.handedBack === undefined,
    note: !p.teamRights ? null : right === 'comment' ? commentNote(p, method.definition, typeKey) : typeKey ? itemRightNote(p, method.definition, typeKey, right) : teamRightNote(p),
    document: method.definition.objectTypes.some((t) => t.key === typeKey && t.traits.includes('document')),
  };
}

/** Chargement et gestes d'un fil. */
export function useCardComments(itemId: string, projectId: string, cardDeleted: boolean, options: { topics?: readonly string[]; idScope?: string; typeKey?: string; /** Endroit du prochain commentaire (D-727). */ place?: CommentPlace | null; onPublished?: () => void } = {}): CommentsModel {
  const topics = options.topics ?? NO_TOPICS;
  const { idScope } = options;
  const thread = useQuery(
    () => call('comment.list', { itemId }),
    [itemId, projectId],
    (n) => n.some((x) => x.entityId === itemId || (x.entityKind === 'comment' && x.projectId === projectId)),
  );
  // Projet clos ou archivé : le serveur refuse l'écriture ; l'écran ne propose pas de commande qu'il sait refusée.
  const write = useProjectWrite(projectId, options.typeKey, 'comment');
  const [draft, setDraft] = useState('');
  const [heldPlace, setHeldPlace] = useState<CommentPlace | null>(null);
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
  // La page d'un document le dit par sa portée, avant toute lecture ; sa fiche, par le type de l'élément.
  const about: CommentsAbout = idScope === 'document' || write.document ? 'document' : 'card';
  const readOnlyNote = cardDeleted ? commentsDeleted(about) : !write.active ? COMMENTS_PROJECT_CLOSED : write.note;
  const canWrite = readOnlyNote === null;
  // Commentaire commencé, ou modifié sans être enregistré (planning-11) : fermer ou quitter le demande d'abord. Aucun `save` : publier prévient
  // les personnes citées, l'écran ne le fait jamais à la place de la personne.
  /** Commentaire repris et changé, pas encore enregistré. */
  const reworded = editing !== null && editing.text !== thread.data?.comments.find((c) => c.id === editing.id)?.text;
  // Élément supprimé ou projet clos entre-temps : le texte ne se publie plus, mais il se copie avant de partir.
  const unsaved = draft.trim() !== '' || reworded;
  const place = options.place ?? heldPlace;
  // Un arrêt brutal ne perd que les dernières secondes : la copie se propose dans ce fil, elle ne se publie jamais seule.
  const kept: KeptComment = { text: draft, topic: topic !== null && topics.includes(topic) ? topic : null, place, edit: reworded ? editing : null };
  const stamp = JSON.stringify(kept);
  const copy = useDraftCopy({ kind: 'comment', subjectId: itemId, baseVersion: 0, dirty: unsaved, stamp, read: () => stamp });
  // Verrouillage de l'espace : la copie suffit, et se reprend dans le fil ; celle des champs ne vaut plus que si elle a été refusée.
  useDirtyGuard(unsaved, undefined, 'copy', { isSheltered: copy.isSheltered });
  useLockSave(unsaved, () => copy.keepNow().then(() => true));
  /** Quitte le commentaire repris pour un autre geste : une question s'il a changé. */
  const leaveEdit = (go: () => void): void => {
    if (!reworded) return go();
    void askLeaveForm().then((ok) => {
      if (ok) go();
    });
  };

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

  return {
    itemId,
    projectId,
    thread: thread.data,
    canWrite,
    about,
    readOnlyNote,
    draft,
    editing,
    confirming,
    busy,
    error: thread.error ?? error,
    status,
    fieldRef,
    unsaved,
    notKept: copy.failed,
    ownCopy: ownCopy(copy),
    heldPlace: heldPlace !== null,
    ...(topics.length ? { topics, topic } : {}),
    ...(idScope ? { idScope } : {}),
    actions: {
      ...(topics.length ? { setTopic } : {}),
      setDraft,
      publish: () => {
        if (!draft.trim()) return;
        const chosen = topic !== null && topics.includes(topic) ? topic : null;
        void run(() => call('comment.add', { itemId, text: commentWithTopic(chosen, draft), ...(place ? { place } : {}) }), COMMENT_PUBLISHED, () => {
          // Tout de suite : l'écran a pu être quitté pendant l'envoi, et la copie proposerait de publier deux fois.
          if (!reworded) copy.drop();
          setDraft('');
          setHeldPlace(null);
          options.onPublished?.();
          setFocusAfter({ kind: 'field' });
        });
      },
      startEdit: (id, text) =>
        leaveEdit(() => {
          setConfirming(null);
          setEditing({ id, text });
        }),
      setEditText: (text) => setEditing((e) => (e ? { ...e, text } : e)),
      saveEdit: () => {
        if (!editing || !editing.text.trim()) return;
        const { id, text } = editing;
        void run(() => call('comment.edit', { id, text }), COMMENT_EDITED, () => {
          if (draft.trim() === '') copy.drop();
          setEditing(null);
          setFocusAfter({ kind: 'edit-button', id });
        });
      },
      cancelEdit: () => {
        const id = editing?.id;
        setEditing(null);
        if (id) setFocusAfter({ kind: 'edit-button', id });
      },
      askDelete: (id) =>
        leaveEdit(() => {
          setEditing(null);
          setConfirming(id);
        }),
      cancelDelete: () => setConfirming(null),
      confirmDelete: () => {
        if (!confirming) return;
        const id = confirming;
        void run(() => call('comment.remove', { id }), COMMENT_DELETED, () => {
          setConfirming(null);
          setFocusAfter({ kind: 'field' });
        });
      },
      resume: (keptCopy) => {
        const k = JSON.parse(keptCopy.content) as KeptComment;
        const known = k.edit && thread.data?.comments.find((c) => c.id === k.edit!.id && c.mine && !c.deletedAt);
        // Mention que ce fil ne propose pas (fiche du document) : écrite en tête, comme elle l'aurait été.
        const offered = k.topic === null || topics.includes(k.topic);
        const text = k.text.trim() === '' ? '' : commentWithTopic(offered ? null : k.topic, k.text);
        if (offered) setTopic(k.topic);
        if (known) setEditing(k.edit);
        // Commentaire supprimé entre-temps : son texte repris devient un commentaire à publier.
        setDraft(k.edit && !known ? [text, k.edit.text].filter(Boolean).join('\n\n') : text);
        setHeldPlace(text === '' ? null : k.place);
        copy.adopt(keptCopy.id);
        if (text !== '' || !known) setFocusAfter({ kind: 'field' });
      },
      dropPlace: () => setHeldPlace(null),
    },
  };
}

/** Bloc « Commentaires » de la fiche d'une carte (chargé). */
export function CardComments({ itemId, projectId, typeKey, deleted, said = false, topics, idScope, onShowPlace }: { itemId: string; projectId: string; typeKey?: string; deleted: boolean; /** La fiche dit déjà, en tête, pourquoi rien ne s'y modifie. */ said?: boolean; topics?: readonly string[]; idScope?: string; onShowPlace?: (comment: CommentRecord) => void }) {
  const model = useCardComments(itemId, projectId, deleted, { ...(topics ? { topics } : {}), ...(idScope ? { idScope } : {}), ...(typeKey ? { typeKey } : {}) });
  return (
    <CommentsPanel
      model={{ ...model, onShowPlace, ...(said ? { readOnlyNote: null } : {}) }}
      waiting={!model.unsaved && model.thread && <WaitingDrafts kind="comment" subjectId={itemId} resumeLabel={COMMENT_RESUME} closed={model.canWrite ? undefined : COMMENT_RESUME_CLOSED} onResume={model.actions.resume!} />}
    />
  );
}

const onCtrlEnter = (submit: () => void) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    submit();
  }
};

/** Où le commentaire est posé dans le document (D-726). */
function PlaceLine({ place, onShow }: { place: CommentPlaceView; onShow?: (() => void) | undefined }) {
  return (
    <p className="small card-comment-place" data-testid="comment-place">
      <span>{commentPlaceText(place)}</span>
      {onShow && place.version !== null && place.kind !== null && (
        <Button size="sm" variant="ghost" aria-label={`${COMMENT_SHOW_PLACE} : ${commentPlaceText(place)}`} onClick={onShow}>
          {COMMENT_SHOW_PLACE}
        </Button>
      )}
    </p>
  );
}

/** Un commentaire du fil et ses commandes. `place` : ce qui dit son endroit ; `active` : montré comme choisi. */
export function CommentEntry({ model, comment: c, place, active = false }: { model: CommentsModel; comment: CommentRecord; place?: ReactNode; active?: boolean }) {
  const { canWrite, actions, about = 'card' } = model;
  const scope = model.idScope ? `${model.idScope}-` : '';
  const date = formatDateTime(c.createdAt);
  if (c.deletedAt) {
    return (
      <li className="card-comment" data-comment-id={c.id} data-deleted="true">
        <p className="small muted card-comment-text">{deletedLine(c.deletedBy ?? c.authorName, formatDateTime(c.deletedAt))}</p>
      </li>
    );
  }
  const own = canWrite && c.mine;
  const isEditing = model.editing?.id === c.id;
  return (
    <li className="card-comment" data-comment-id={c.id} data-active={active || undefined}>
      <div className="card-comment-head small muted">
        <span>{commentAuthorLine(c.authorName, date)}</span>
        {c.editedAt && <span>{editedOn(formatDateTime(c.editedAt))}</span>}
      </div>
      {place}
      {isEditing ? (
        <div className="card-comment-edit" {...model.ownCopy}>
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
          {model.projectId && <MentionReach projectId={model.projectId} text={model.editing!.text} />}
          <div className="card-comment-actions">
            <Button size="sm" variant="primary" disabled={model.busy || !model.editing!.text.trim()} onClick={actions.saveEdit}>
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
          <p>{commentDeleteAsk(about)}</p>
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
}

/** Écrire un commentaire : le champ et « Publier » ; en lecture seule, le texte commencé, à copier. `extra` : une commande de plus. */
export function CommentWriting({ model, extra }: { model: CommentsModel; extra?: ReactNode }) {
  const { canWrite, actions } = model;
  const fieldId = `comment-new-${model.idScope ? `${model.idScope}-` : ''}${model.itemId}`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    actions.publish();
  };
  return (
    <>
      {!canWrite && model.draft.trim() !== '' && (
        <div className="card-comment-edit" data-testid="comment-kept">
          <p className="small">{COMMENT_KEPT}</p>
          <p className="card-comment-text">{model.draft}</p>
          <CopyButton text={model.draft} label={COMMENT_COPY} />
        </div>
      )}
      {canWrite && model.notKept && (
        <p className="small" role="status" data-draft-not-kept>
          {COMMENT_NOT_KEPT}
        </p>
      )}
      {canWrite && (
        <form className="card-comment-form" onSubmit={submit} {...model.ownCopy}>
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
          {model.projectId && <MentionReach projectId={model.projectId} text={model.draft} />}
          {model.heldPlace && (
            <p className="small card-comment-place" data-testid="comment-held-place">
              <span>{COMMENT_HELD_PLACE}</span>
              <Button size="sm" variant="ghost" disabled={model.busy} onClick={() => actions.dropPlace?.()}>
                {COMMENT_DROP_PLACE}
              </Button>
            </p>
          )}
          <div className="card-comment-form-actions">
            <Button size="sm" variant="primary" type="submit" disabled={model.busy || !model.draft.trim()}>
              {COMMENT_PUBLISH}
            </Button>
            {extra}
            <span id={`${fieldId}-hint`} className="small muted">
              {commentHint()}
            </span>
          </div>
        </form>
      )}
    </>
  );
}

/** Affichage pur du fil et de ses commandes. */
export function CommentsPanel({ model, waiting }: { model: CommentsModel; /** Commentaires commencés avant un arrêt. */ waiting?: ReactNode }) {
  const { thread, about = 'card' } = model;
  const headingId = `comments-h-${model.idScope ? `${model.idScope}-` : ''}${model.itemId}`;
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
      {thread && thread.comments.length === 0 && <p className="small muted card-comments-note">{commentsEmpty(about)}</p>}
      {thread && thread.comments.length > 0 && (
        <ol className="card-comments-list">
          {thread.comments.map((c) => (
            <CommentEntry key={c.id} model={model} comment={c} place={c.place && <PlaceLine place={c.place} onShow={model.onShowPlace && (() => model.onShowPlace!(c))} />} />
          ))}
        </ol>
      )}
      {model.readOnlyNote && <p className="small muted card-comments-note">{model.readOnlyNote}</p>}
      {waiting}
      <CommentWriting model={model} />
      <p className="sr-only" role="status" aria-live="polite" data-testid="comments-status">
        {model.status}
      </p>
    </section>
  );
}
