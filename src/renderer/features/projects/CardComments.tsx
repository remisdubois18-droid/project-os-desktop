/**
 * Commentaires libres d'une carte (D2B, UC-37) : le fil, le champ « Votre commentaire », modifier et supprimer les siens.
 * Deux niveaux : `useCardComments` (chargement, gestes ; le serveur reste l'autorité) et `CommentsPanel` (affichage
 * pur, essayé sans écran). Le texte est rendu comme du texte : retours à la ligne gardés, aucune mise en forme ; mentions et adresses
 * y sont reconnues (`CommentText`). Un commentaire supprimé reste une ligne « supprimé par … », sans texte.
 * D-1390 : les réponses se rangent sous leur commentaire, sur un seul niveau ; un fil réglé se replie en une ligne, qui dit par qui et quand.
 * D-288 (Doc-C, ajout) : le même fil s'affiche sur la page d'un document ; `topics` y propose de rattacher le commentaire à une
 * version (mention « À propos de la version N : » placée en tête du texte, `commentWithTopic`), sans autre stockage.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import type { CommentPlace, CommentPlaceView, CommentRecord, CommentThread } from '../../../core/contracts/api/comments';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { askLeaveForm, useDirtyGuard, useLockSave } from '../../components/leave-guard';
import { MentionTextarea } from '../../components/mentions';
import { useToast } from '../../components/toast';
import { afterRefusal, screenOwner } from '../../components/undo/last-gestures';
import { CopyButton } from '../../components/CopyButton';
import { CommentText } from './CommentText';
import { MentionReach } from './MentionReach';
import { useDraftCopy, WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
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
  COMMENT_REOPEN,
  COMMENT_REPLY,
  COMMENT_REPLY_FIELD,
  COMMENT_REPLY_PUBLISH,
  COMMENT_RESUME,
  COMMENT_RESUME_CLOSED,
  COMMENT_SAVE,
  COMMENT_SETTLE,
  COMMENT_SETTLE_NAME,
  COMMENT_SHOW_PLACE,
  COMMENTS_PROJECT_CLOSED,
  COMMENTS_TITLE,
  REPLY_PUBLISHED,
  THREAD_FOLDED,
  THREAD_REOPENED,
  THREAD_SETTLED,
  THREAD_UNDO_FAILED,
  commentAuthorLine,
  commentButtonName,
  commentDeleteAsk,
  commentExcerpt,
  commentHint,
  commentsCount,
  commentsDeleted,
  commentsEmpty,
  deletedLine,
  editedOn,
  repliesCount,
  replyButtonName,
  settledLine,
  type CommentsAbout,
} from './card-notes-text';
import './card-notes.css';
import { commentGroups, commentPlaceText, threadView } from '../../../core/domain/card-notes';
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
  /** Réponse commencée. */
  reply?: Reply;
}

/** Réponse en cours d'écriture ; `to` : le commentaire qui commence le fil. */
interface Reply {
  to: string;
  text: string;
}

/** Où rendre le focus quand un geste est fait. `from` : commentaires attendus, les commandes du fil passent sous sa première réponse. `before` : le fil d'avant le geste. */
type FocusAfter = { kind: 'field' } | { kind: 'edit-button'; id: string } | { kind: 'reply'; id: string; from?: number } | { kind: 'settle' | 'fold'; id: string; before: CommentThread | undefined };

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
  replying?: Reply | null;
  /** Fils réglés que la personne a dépliés. */
  unfolded?: ReadonlySet<string>;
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
    startReply?: (threadId: string) => void;
    setReplyText?: (text: string) => void;
    publishReply?: () => void;
    cancelReply?: () => void;
    settle?: (threadId: string, settled: boolean) => void;
    /** Déplie ou replie un fil réglé ; `open` : le déplie seulement. */
    fold?: (threadId: string, open?: true) => void;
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
  const [replying, setReplying] = useState<Reply | null>(null);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [status, setStatus] = useState('');
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  const inFlight = useRef(false);
  // D-288 (Doc-C) : première mention proposée par défaut (la dernière version) ; reprise quand elle change (version arrivée).
  const firstTopic = topics[0] ?? null;
  const [topic, setTopic] = useState<string | null>(firstTopic);
  useEffect(() => setTopic(firstTopic), [firstTopic]);
  // Où rendre le focus quand le geste est fait : le champ, le bouton « Modifier » du commentaire modifié, ou une commande du fil.
  const [focusAfter, setFocusAfter] = useState<FocusAfter | null>(null);
  /** Dernier fil lu, pour un geste qui finit après son affichage. */
  const shown = useRef(thread.data);
  shown.current = thread.data;
  // La page d'un document le dit par sa portée, avant toute lecture ; sa fiche, par le type de l'élément.
  const about: CommentsAbout = idScope === 'document' || write.document ? 'document' : 'card';
  const readOnlyNote = cardDeleted ? commentsDeleted(about) : !write.active ? COMMENTS_PROJECT_CLOSED : write.note;
  const canWrite = readOnlyNote === null;
  // Commentaire commencé, ou modifié sans être enregistré (planning-11) : fermer ou quitter le demande d'abord. Aucun `save` : publier prévient
  // les personnes citées, l'écran ne le fait jamais à la place de la personne.
  /** Commentaire repris et changé, pas encore enregistré. */
  const reworded = editing !== null && editing.text !== thread.data?.comments.find((c) => c.id === editing.id)?.text;
  // Élément supprimé ou projet clos entre-temps : le texte ne se publie plus, mais il se copie avant de partir.
  const replyStarted = replying !== null && replying.text.trim() !== '';
  const unsaved = draft.trim() !== '' || reworded || replyStarted;
  const place = options.place ?? heldPlace;
  // Un arrêt brutal ne perd que les dernières secondes : la copie se propose dans ce fil, elle ne se publie jamais seule.
  const kept: KeptComment = { text: draft, topic: topic !== null && topics.includes(topic) ? topic : null, place, edit: reworded ? editing : null, ...(replyStarted ? { reply: replying } : {}) };
  const stamp = JSON.stringify(kept);
  const copy = useDraftCopy({ kind: 'comment', subjectId: itemId, baseVersion: 0, dirty: unsaved, stamp, read: () => stamp });
  // Verrouillage de l'espace : la copie suffit, et se reprend dans le fil ; celle des champs ne vaut plus que si elle a été refusée.
  const sheltered = useRef(false);
  sheltered.current = false;
  useDirtyGuard(() => unsaved && !sheltered.current);
  useLockSave(unsaved, async () => {
    sheltered.current = await copy.keepNow();
    return true;
  });
  const leaving = (losing: boolean, go: () => void): void => {
    if (!losing) return go();
    void askLeaveForm().then((ok) => {
      if (ok) go();
    });
  };
  /** Quitte le commentaire repris pour un autre geste : une question s'il a changé. */
  const leaveEdit = (go: () => void): void => leaving(reworded, go);

  useEffect(() => {
    if (!focusAfter) return;
    if ('from' in focusAfter && (thread.data?.comments.length ?? 0) < (focusAfter.from ?? 0)) return;
    if (focusAfter.kind === 'field') fieldRef.current?.focus();
    else {
      const inComment = `[data-comments-scope="${idScope ?? 'fiche'}"] [data-comment-id="${focusAfter.id}"]`;
      const button = document.querySelector<HTMLElement>(focusAfter.kind === 'edit-button' ? `${inComment} [data-action="edit"]` : `${inComment} [data-thread-action="${focusAfter.kind}"]`);
      // La commande d'un fil réglé ou rouvert n'apparaît qu'avec le fil relu.
      if (!button && 'before' in focusAfter && focusAfter.before === thread.data) return;
      // Relu, il ne la montre pas toujours : une réponse a pu le rouvrir. Le focus va à la commande qu'il montre, sans attendre une autre lecture.
      (button ?? document.querySelector<HTMLElement>(`${inComment} [data-thread-action]`))?.focus();
    }
    setFocusAfter(null);
  }, [focusAfter, thread.data, idScope]);

  /** Un geste à la fois : un double clic n'envoie qu'un seul commentaire. */
  const run = async (fn: () => Promise<CommentThread>, announce: string, after: (written: CommentThread) => void): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const written = await fn();
      thread.reload();
      setStatus(announce);
      after(written);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  /** `seen` : le fil tel que la personne le lit ; une réponse arrivée depuis n'est ni repliée ni effacée par une annulation. */
  const settle = (id: string, settled: boolean, seen: CommentThread | undefined): Promise<CommentThread> => call('comment.settle', { id, settled, ...(seen ? { from: threadView(seen.comments, id) } : {}) });
  const fold = useCallback((id: string, open?: true): void => setUnfolded((now) => (open || !now.has(id) ? new Set([...now, id]) : new Set([...now].filter((x) => x !== id)))), []);
  const foldAway = (id: string): void => setUnfolded((open) => new Set([...open].filter((x) => x !== id)));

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
    replying,
    unfolded,
    busy,
    error: thread.error ?? error,
    status,
    fieldRef,
    unsaved,
    notKept: copy.failed,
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
          if (!reworded && !replyStarted) copy.drop();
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
          if (draft.trim() === '' && !replyStarted) copy.drop();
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
        const reply = k.reply ?? null;
        const answered = reply !== null && commentGroups(thread.data?.comments ?? []).some((g) => g.root.id === reply.to && [g.root, ...g.replies].some((c) => !c.deletedAt));
        if (answered) setReplying(reply);
        // Plus personne à qui répondre : la réponse reprise devient, elle aussi, un commentaire à publier.
        const loose = [k.edit && !known ? k.edit.text : '', reply && !answered ? reply.text : ''].filter(Boolean);
        setDraft([text, ...loose].filter(Boolean).join('\n\n'));
        setHeldPlace(text === '' ? null : k.place);
        copy.adopt(keptCopy.id);
        if (text !== '' || loose.length > 0) setFocusAfter({ kind: 'field' });
      },
      dropPlace: () => setHeldPlace(null),
      startReply: (to) => leaving(replyStarted && replying!.to !== to, () => setReplying((r) => (r?.to === to ? r : { to, text: '' }))),
      setReplyText: (text) => setReplying((r) => (r ? { ...r, text } : r)),
      publishReply: () => {
        if (!replying || !replyStarted) return;
        const { to, text } = replying;
        // Le premier commentaire a pu être supprimé : on répond alors à la première réponse qui reste.
        const group = commentGroups(thread.data?.comments ?? []).find((g) => g.root.id === to);
        const target = (group ? [group.root, ...group.replies] : []).find((c) => !c.deletedAt)?.id ?? to;
        void run(() => call('comment.add', { itemId, text, replyTo: target }), REPLY_PUBLISHED, (written) => {
          if (draft.trim() === '' && !reworded) copy.drop();
          setReplying(null);
          setFocusAfter({ kind: 'reply', id: to, from: written.comments.length });
        });
      },
      cancelReply: () => {
        if (replying) setFocusAfter({ kind: 'reply', id: replying.to });
        setReplying(null);
      },
      settle: (id, settled) =>
        void run(() => settle(id, settled, thread.data), '', (written) => {
          foldAway(id);
          setFocusAfter({ kind: settled ? 'fold' : 'settle', id, before: shown.current });
          toast.success(settled ? THREAD_SETTLED : THREAD_REOPENED, {
            actions: [
              {
                label: 'Annuler',
                run: (byKey) =>
                  settle(id, !settled, written).then(
                    () => {
                      if (byKey) toast.info(settled ? THREAD_REOPENED : THREAD_SETTLED);
                    },
                    (e: unknown) => {
                      const err = toApiError(e);
                      toast.error(THREAD_UNDO_FAILED, [err.message]);
                      return afterRefusal(err);
                    },
                  ),
              },
            ],
            about: [itemId],
            owner: screenOwner(),
          });
        }),
      fold,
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

const scopeOf = (model: CommentsModel): string => (model.idScope ? `${model.idScope}-` : '');

/** Ce qui se lit d'un commentaire ou d'une réponse, avec les commandes de son auteur. `more` : celles du fil, sur la même ligne. */
function CommentBody({ model, comment: c, place, more }: { model: CommentsModel; comment: CommentRecord; place?: ReactNode; more?: ReactNode }) {
  const { canWrite, actions, about = 'card' } = model;
  const scope = scopeOf(model);
  if (c.deletedAt) {
    return (
      <>
        <p className="small muted card-comment-text">{deletedLine(c.deletedBy ?? c.authorName, formatDateTime(c.deletedAt))}</p>
        {place}
      </>
    );
  }
  const own = canWrite && c.mine;
  const isEditing = model.editing?.id === c.id;
  return (
    <>
      <div className="card-comment-head small muted">
        <span>{commentAuthorLine(c.authorName, formatDateTime(c.createdAt))}</span>
        {c.editedAt && <span>{editedOn(formatDateTime(c.editedAt))}</span>}
      </div>
      {place}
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
        <CommentText text={c.text} />
      )}
      {(own || more) && !isEditing && model.confirming !== c.id && (
        <div className="card-comment-actions">
          {more}
          {own && (
            <>
              <Button size="sm" variant="ghost" data-action="edit" aria-label={commentButtonName(COMMENT_EDIT, c.authorName)} disabled={model.busy} onClick={() => actions.startEdit(c.id, c.text)}>
                {COMMENT_EDIT}
              </Button>
              <Button size="sm" variant="ghost" data-action="delete" aria-label={commentButtonName(COMMENT_DELETE, c.authorName)} disabled={model.busy} onClick={() => actions.askDelete(c.id)}>
                {COMMENT_DELETE}
              </Button>
            </>
          )}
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
    </>
  );
}

/** Commandes d'un fil : répondre et régler, ou rouvrir. Pendant qu'on y répond, la place est au texte. */
function ThreadCommands({ model, threadId, author, settled }: { model: CommentsModel; threadId: string; author: string; settled: boolean }) {
  const { actions } = model;
  if (settled) {
    return (
      <Button size="sm" variant="ghost" data-thread-action="reopen" aria-label={commentButtonName(COMMENT_REOPEN, author)} disabled={model.busy} onClick={() => actions.settle?.(threadId, false)}>
        {COMMENT_REOPEN}
      </Button>
    );
  }
  return (
    <>
      <Button size="sm" variant="ghost" data-thread-action="reply" aria-label={replyButtonName(author)} disabled={model.busy} onClick={() => actions.startReply?.(threadId)}>
        {COMMENT_REPLY}
      </Button>
      <Button size="sm" variant="ghost" data-thread-action="settle" aria-label={commentButtonName(COMMENT_SETTLE_NAME, author)} title={COMMENT_SETTLE_NAME} disabled={model.busy} onClick={() => actions.settle?.(threadId, true)}>
        {COMMENT_SETTLE}
      </Button>
    </>
  );
}

function ReplyWriting({ model, reply }: { model: CommentsModel; reply: Reply }) {
  const { actions } = model;
  const fieldId = `comment-reply-${scopeOf(model)}${reply.to}`;
  return (
    <div className="card-comment-edit" data-testid="comment-reply">
      <label className="small" htmlFor={fieldId}>
        {COMMENT_REPLY_FIELD}
      </label>
      <MentionTextarea id={fieldId} rows={2} value={reply.text} autoFocus onChange={(e) => actions.setReplyText?.(e.target.value)} onKeyDown={onCtrlEnter(() => actions.publishReply?.())} />
      {model.projectId && <MentionReach projectId={model.projectId} text={reply.text} />}
      <div className="card-comment-actions">
        <Button size="sm" variant="primary" disabled={model.busy || !reply.text.trim()} onClick={() => actions.publishReply?.()}>
          {COMMENT_REPLY_PUBLISH}
        </Button>
        <Button size="sm" variant="ghost" disabled={model.busy} onClick={() => actions.cancelReply?.()}>
          {COMMENT_CANCEL}
        </Button>
      </div>
    </div>
  );
}

/** Un commentaire, ses réponses et leurs commandes ; réglé, une seule ligne à déplier. `place` : ce qui dit son endroit ; `active` : montré comme choisi. */
export function CommentEntry({ model, comment: c, replies = [], place, active = false }: { model: CommentsModel; comment: CommentRecord; replies?: readonly CommentRecord[]; place?: ReactNode; active?: boolean }) {
  const { actions } = model;
  const living = [c, ...replies].filter((x) => !x.deletedAt);
  const first = living[0];
  const reply = model.canWrite && model.replying?.to === c.id ? model.replying : null;
  // Réglé par une autre personne pendant qu'on y écrit : le fil reste ouvert, la saisie ne disparaît pas.
  const inUse = reply !== null || [c, ...replies].some((x) => x.id === model.editing?.id || x.id === model.confirming);
  const folded = c.settled !== undefined && !inUse && !model.unfolded?.has(c.id);
  const commands = model.canWrite && !reply && first && <ThreadCommands model={model} threadId={c.id} author={first.authorName} settled={c.settled !== undefined} />;
  // Sans réponse, tout tient sur la ligne du commentaire ; sinon les commandes du fil suivent la dernière réponse.
  const alone = replies.length === 0 && !c.deletedAt;
  return (
    <li className="card-comment" data-comment-id={c.id} data-deleted={(c.deletedAt !== null && replies.length === 0) || undefined} data-settled={c.settled !== undefined || undefined} data-active={active || undefined}>
      {folded && place}
      {c.settled && (
        <button type="button" className="card-comment-fold small muted" data-thread-action="fold" aria-expanded={!folded} title={settledLine(c.settled.by, formatDateTime(c.settled.at))} onClick={() => actions.fold?.(c.id)}>
          <span>{folded ? THREAD_FOLDED : settledLine(c.settled.by, formatDateTime(c.settled.at))}</span>
          {folded && first && <span className="card-comment-fold-text">{commentExcerpt(first.text)}</span>}
          {folded && living.length > 1 && <span>{repliesCount(living.filter((x) => x !== c).length)}</span>}
        </button>
      )}
      {!folded && (
        <>
          <CommentBody model={model} comment={c} place={place} more={alone && commands} />
          {replies.length > 0 && (
            <ol className="card-comment-replies">
              {replies.map((r) => (
                <li key={r.id} className="card-comment-reply" data-comment-id={r.id}>
                  <CommentBody model={model} comment={r} />
                </li>
              ))}
            </ol>
          )}
          {reply && <ReplyWriting model={model} reply={reply} />}
          {!alone && commands && <div className="card-comment-actions">{commands}</div>}
        </>
      )}
    </li>
  );
}

/** Écrire un commentaire : le champ et « Publier » ; en lecture seule, le texte commencé, à copier. `extra` : une commande de plus. */
export function CommentWriting({ model, extra }: { model: CommentsModel; extra?: ReactNode }) {
  const { canWrite, actions } = model;
  const fieldId = `comment-new-${model.idScope ? `${model.idScope}-` : ''}${model.itemId}`;
  const left = [model.draft, model.replying?.text ?? ''].filter((t) => t.trim() !== '').join('\n\n');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    actions.publish();
  };
  return (
    <>
      {!canWrite && left !== '' && (
        <div className="card-comment-edit" data-testid="comment-kept">
          <p className="small">{COMMENT_KEPT}</p>
          <p className="card-comment-text">{left}</p>
          <CopyButton text={left} label={COMMENT_COPY} />
        </div>
      )}
      {canWrite && model.notKept && (
        <p className="small" role="status" data-draft-not-kept>
          {COMMENT_NOT_KEPT}
        </p>
      )}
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
          {commentGroups(thread.comments).map(({ root: c, replies }) => (
            <CommentEntry key={c.id} model={model} comment={c} replies={replies} place={c.place && (!c.deletedAt || replies.length > 0) && <PlaceLine place={c.place} onShow={model.onShowPlace && (() => model.onShowPlace!(c))} />} />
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
