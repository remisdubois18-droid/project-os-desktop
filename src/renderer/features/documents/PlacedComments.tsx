/**
 * Commenter un endroit précis d'un PDF ou d'une image (D-727) : la page montrée porte un repère numéroté par commentaire, la colonne voisine
 * en porte les textes, ou une bulle posée près du repère, au choix de la personne (D-757). Même fil que « Commentaires » de la page du document : rien n'est rangé à part.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { CommentPlace, CommentPlaceView, CommentRecord } from '../../../core/contracts/api/comments';
import { Button, ErrorBanner } from '../../components/ui';
import { askLeaveForm } from '../../components/leave-guard';
import { ViewerContentView, type ViewerContent } from '../../components/viewer/DocumentViewer';
import { PlaceLayer, type Spot } from '../../components/viewer/PlaceLayer';
import { useLook } from '../../shell/looks';
import { commentGroups } from '../../../core/domain/card-notes';
import { CommentEntry, CommentWriting, useCardComments } from '../projects/CardComments';
import { commentExcerpt, repliesCount } from '../projects/card-notes-text';

/** Demande de quitter la visionneuse : `false` si la personne garde son commentaire commencé. */
export type LeaveViewer = RefObject<(() => Promise<boolean>) | null>;

export interface PlacedCommentsAsk {
  projectId: string;
  typeKey: string;
  deleted: boolean;
  /** Commentaire à montrer ; un nouveau `turn` le montre de nouveau. */
  show?: { commentId: string; turn: number } | null;
}

type Placed = CommentRecord & { place: CommentPlaceView; number: number; replies: CommentRecord[] };

/**
 * Commentaires posés sur cette version, numérotés dans l'ordre du fil, avec leurs réponses. Un commentaire supprimé garde son numéro, et son
 * repère tant qu'une réponse reste. En équipe, un commentaire plus ancien qui arrive après coup prend sa place dans l'ordre : les numéros
 * suivants avancent.
 */
export function placedOn(versionId: string, comments: readonly CommentRecord[]): Placed[] {
  return commentGroups(comments)
    .filter((g): g is { root: CommentRecord & { place: CommentPlaceView }; replies: CommentRecord[] } => g.root.place?.versionId === versionId)
    .map(({ root, replies }, i) => ({ ...root, replies, number: i + 1 }))
    .filter((c) => !c.deletedAt || c.replies.some((r) => !r.deletedAt));
}

/** Dans l'ordre des pages, puis du fil. */
export const byPage = (placed: readonly Placed[]): Placed[] => [...placed].sort((a, b) => a.place.page - b.place.page || a.number - b.number);

/** Ce que dit un repère : qui, le début du texte, puis ses réponses. */
export function pinLabel(c: Placed): string {
  const replies = c.replies.filter((r) => !r.deletedAt).length;
  return [
    c.deletedAt ? `Commentaire ${c.number}, supprimé` : `Commentaire ${c.number}, de ${c.authorName} : ${commentExcerpt(c.text)}`,
    ...(replies > 0 ? [repliesCount(replies)] : []),
    ...(c.settled ? ['réglé'] : []),
  ].join(', ');
}

export function PlacedComments({
  documentId,
  versionId,
  content,
  title,
  ask,
  leave,
  onError,
}: {
  documentId: string;
  versionId: string;
  content: ViewerContent;
  title: string;
  ask: PlacedCommentsAsk;
  leave: LeaveViewer;
  onError: (message: string) => void;
}) {
  const [placing, setPlacing] = useState(false);
  const [draft, setDraft] = useState<CommentPlace | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [reveal, setReveal] = useState<string | null>(null);
  const [jump, setJump] = useState<{ page: number; turn: number } | null>(null);
  /** Page illisible pendant une saisie : dite au-dessus, le texte commencé reste. */
  const [broken, setBroken] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const model = useCardComments(documentId, ask.projectId, ask.deleted, { idScope: 'endroits', typeKey: ask.typeKey, place: draft, onPublished: () => setDraft(null) });
  const { canWrite, actions, fieldRef } = model;
  const unsaved = model.unsaved === true;
  const isImage = content.kind === 'image';
  const placed = placedOn(versionId, model.thread?.comments ?? []);
  const pages = byPage(placed);

  useEffect(() => {
    leave.current = () => (unsaved ? askLeaveForm() : Promise.resolve(true));
    return () => {
      leave.current = null;
    };
  }, [leave, unsaved]);

  // Le bouton employé a disparu (« Terminer », Échap, suppression) : le clavier revient à la barre, pas au début de la page.
  const seen = useRef({ placing, count: placed.length });
  useEffect(() => {
    const gone = (seen.current.placing && !placing) || placed.length < seen.current.count;
    seen.current = { placing, count: placed.length };
    if (gone && globalThis.document.activeElement === globalThis.document.body) bar.current?.querySelector('button')?.focus();
  }, [placing, placed.length]);

  // L'endroit choisi, on écrit aussitôt ; un autre clic déplace le repère et garde le texte.
  useEffect(() => {
    if (draft) fieldRef.current?.focus();
  }, [draft, fieldRef]);

  /** Un repère choisi montre tout son fil, même réglé. */
  const { fold } = actions;
  const choose = useCallback((id: string) => {
    setActive(id);
    fold?.(id, true);
  }, [fold]);
  const show = useCallback((c: Placed) => {
    choose(c.id);
    setReveal(c.id);
    setJump((j) => ({ page: c.place.page, turn: (j?.turn ?? 0) + 1 }));
  }, [choose]);
  const asked = ask.show ? placed.find((c) => c.id === ask.show!.commentId) : undefined;
  const shownTurn = useRef(0);
  useEffect(() => {
    if (!asked || shownTurn.current === ask.show!.turn) return;
    shownTurn.current = ask.show!.turn;
    show(asked);
  }, [asked, ask.show, show]);

  useEffect(() => {
    if (active) list.current?.querySelector(`[data-comment-id="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  /** Abandonne le commentaire commencé (une question s'il a du texte) ; `thenStop` : la page ne reçoit plus de clic non plus. */
  const drop = (thenStop: boolean) => {
    const quit = () => {
      actions.setDraft('');
      setDraft(null);
      if (thenStop) setPlacing(false);
    };
    if (model.draft.trim() === '') return quit();
    void askLeaveForm().then((ok) => {
      if (ok) quit();
    });
  };
  const onRevealed = useCallback(() => setReveal(null), []);
  const pick = (page: number) => (spot: Spot) => {
    setActive(null);
    setDraft({ versionId, page, ...spot });
  };
  const inBubble = useLook('comments') === 'bubble';
  const inHand = model.editing?.id ?? model.replying?.to ?? active;
  const opened = inBubble ? placed.find((c) => c.id === inHand || c.replies.some((r) => r.id === inHand)) : undefined;
  /** Une correction ou une réponse commencée garde sa bulle, même si l'on touche un autre repère. */
  const shownPin = opened?.id ?? active;
  const bubble = useRef<HTMLDivElement>(null);
  const openedId = opened?.id;
  // Le clavier suit la bulle qu'on ouvre ; en la fermant, il revient au repère.
  useEffect(() => {
    if (openedId) bubble.current?.focus({ preventScroll: true });
  }, [openedId]);
  const closeBubble = () => {
    const pin = bubble.current?.parentElement?.querySelector<HTMLElement>('.place-pin[aria-pressed="true"]');
    setActive(null);
    (pin ?? bar.current?.querySelector('button'))?.focus();
  };
  const choosing = placing && canWrite;
  const writing = draft !== null || model.draft.trim() !== '';
  const withList = !inBubble && (placed.length > 0 || writing);
  const writingBlock = (
    <div className="viewer-places-write">
      {draft && !isImage && <p className="small muted">Page {draft.page}</p>}
      <CommentWriting
        model={model}
        extra={
          <Button size="sm" variant="ghost" disabled={model.busy} onClick={() => drop(false)}>
            Annuler
          </Button>
        }
      />
    </div>
  );

  return (
    <div className="viewer-places" data-testid="placed-comments">
      <div className="viewer-places-bar" ref={bar}>
        {canWrite && !placing && (
          <Button size="sm" onClick={() => setPlacing(true)} data-testid="place-start">
            Commenter un endroit
          </Button>
        )}
        {choosing && (
          <>
            <p className="small" role="status">
              {draft ? 'Écrivez votre commentaire, ou cliquez ailleurs pour déplacer le repère.' : `Cliquez sur ${isImage ? 'l’image' : 'la page'}, à l’endroit à commenter.`}
            </p>
            <Button size="sm" onClick={() => drop(true)} data-testid="place-stop">
              Terminer
            </Button>
          </>
        )}
        {!canWrite && model.readOnlyNote && placed.length > 0 && <p className="small muted">{model.readOnlyNote}</p>}
      </div>
      {inBubble && pages.length > 0 && (
        <div className="viewer-places-all" role="group" aria-label={isImage ? 'Commentaires posés sur l’image' : 'Commentaires posés sur les pages'}>
          {pages.map((c) => (
            <Button key={c.id} size="sm" aria-pressed={c.id === shownPin} title={commentExcerpt(c.text)} onClick={() => show(c)}>
              Repère {c.number}
              {!isImage && `, page ${c.place.page}`}
            </Button>
          ))}
        </div>
      )}
      <ErrorBanner error={model.error ?? (broken === null ? null : { message: broken })} />
      <div className="viewer-places-body" data-with-list={withList || undefined}>
        <ViewerContentView
          content={content}
          presentation={false}
          alt={title}
          onError={(message) => (writing ? setBroken(message) : onError(message))}
          jump={jump}
          layer={(page) => (
            <PlaceLayer
              pins={placed.filter((c) => c.place.page === page).map((c) => ({ id: c.id, number: c.number, x: c.place.x, y: c.place.y, label: pinLabel(c), settled: c.settled !== undefined }))}
              active={shownPin}
              draft={draft?.page === page ? draft : null}
              chosen={draft !== null}
              placing={choosing}
              reveal={reveal}
              onRevealed={onRevealed}
              onSelect={choose}
              onPick={pick(page)}
              onCancel={() => drop(true)}
            />
          )}
        />
        {withList && (
          <div className="viewer-places-list" ref={list} role="region" aria-label={isImage ? 'Commentaires posés sur l’image' : 'Commentaires posés sur les pages'} data-comments-scope="endroits">
            {writing && writingBlock}
            {pages.map((c, i) => (
              <div key={c.id} className="viewer-places-entry">
                {!isImage && pages[i - 1]?.place.page !== c.place.page && <h4 className="small">Page {c.place.page}</h4>}
                <ol className="card-comments-list">
                  <CommentEntry
                    model={model}
                    comment={c}
                    replies={c.replies}
                    active={c.id === active}
                    place={
                      <div>
                        <Button size="sm" className="place-number" aria-label={`Montrer le repère ${c.number}`} onClick={() => show(c)}>
                          Repère {c.number}
                        </Button>
                      </div>
                    }
                  />
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
      {inBubble && (writing || opened) && (
        <div
          className="place-bubble"
          ref={bubble}
          tabIndex={-1}
          role="group"
          aria-label={writing ? 'Nouveau commentaire' : `Commentaire ${opened!.number}`}
          data-writing={writing || undefined}
          data-comments-scope="endroits"
          data-testid="place-bubble"
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || writing || model.editing || model.replying) return;
            e.stopPropagation();
            closeBubble();
          }}
        >
          {writing && writingBlock}
          {/* Un commentaire commencé n'empêche pas d'en lire un autre. */}
          {opened && (
            <>
              <ol className="card-comments-list">
                <CommentEntry model={model} comment={opened} replies={opened.replies} />
              </ol>
              {!model.editing && !model.replying && (
                <Button size="sm" variant="ghost" onClick={closeBubble}>
                  Fermer
                </Button>
              )}
            </>
          )}
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {model.status}
      </p>
    </div>
  );
}
