/**
 * Diapositives de la séance (SCR-E5c, UC-30, décision D-42) : dans l'étape « Tenue », on choisit une présentation
 * jointe à la réunion ; la console demande son PDF dérivé (`meetings.slideDeck`, convertisseur facultatif) et rend,
 * avec pdf.js, la diapositive courante et la suivante — **une page à la fois**, la suivante à l'avance, jamais tout le
 * document. La navigation entre diapositives est indépendante du point courant (D4 (a)). Les notes de l'orateur de la
 * diapositive courante restent dans la console ; seule l'image de la diapositive courante est remise à l'appelant pour
 * l'écran public. Images dérivées et jetables : rien n'est enregistré ni synchronisé. Sans convertisseur ou si le rendu
 * échoue : message clair et « Ouvrir le .pptx ».
 */
import { useEffect, useRef, useState } from 'react';
import type { Attachment } from '../../../core/contracts/api/meetings';
import { ApiError, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { DeckSession } from '../../components/viewer/deck-session';
import { LibreOfficeHelp } from '../../components/viewer/LibreOfficeHelp';
import { evictExcept, slideWindow } from '../../components/viewer/deck-window';

/** Pièces jointes que le convertisseur sait rendre en PDF (famille « présentation »). */
export const isPresentationFile = (fileName: string): boolean => /\.(pptx|ppsx|ppt|pps|odp)$/i.test(fileName);

interface LoadedDeck {
  attachment: Attachment;
  notes: Array<string | null> | undefined;
}

function bytesOf(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** LibreOffice absent ou incomplet pour les présentations : l'aide remplace le message (`details` du refus `UNSUPPORTED`). */
function helpOf(e: unknown): 'absent' | 'incomplete' | undefined {
  if (!(e instanceof ApiError) || e.code !== 'UNSUPPORTED') return undefined;
  const c = (e.details as { converter?: unknown } | undefined)?.converter;
  return c === 'absent' || c === 'incomplete' ? c : undefined;
}

export function SlidesPane({ meetingId, onSlide }: { meetingId: string; onSlide: (dataUrl: string | null) => void }) {
  const detail = useQuery(() => call('meetings.get', { meetingId }), [meetingId]);
  const decks = (detail.data?.attachments ?? []).filter((a) => isPresentationFile(a.fileName));
  const [choice, setChoice] = useState('');
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string; attachment: Attachment; help?: 'absent' | 'incomplete' } | { kind: 'ready' }>({ kind: 'idle' });
  const session = useRef(new DeckSession());
  const loaded = useRef<LoadedDeck | null>(null);
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [notes, setNotes] = useState<Array<string | null> | undefined>(undefined);
  const [images, setImages] = useState<Record<number, string>>({});
  const cache = useRef(new Map<number, string>());
  const token = useRef(0);
  const onSlideRef = useRef(onSlide);
  onSlideRef.current = onSlide;

  const close = () => {
    session.current.close();
    loaded.current = null;
    cache.current.clear();
    setImages({});
    setCount(0);
    setNotes(undefined);
    setPage(1);
    setState({ kind: 'idle' });
    onSlideRef.current(null);
  };
  // Quitter la console ou changer de réunion libère le document et retire l'image de l'écran public.
  useEffect(
    () => () => {
      session.current.close();
      loaded.current = null;
    },
    [],
  );

  const open = async (attachment: Attachment) => {
    close();
    const g = session.current.begin();
    token.current = g;
    setState({ kind: 'loading' });
    try {
      const r = await call('meetings.slideDeck', { id: attachment.id });
      if (!(await session.current.open(g, bytesOf(r.pdfBase64)))) return;
      loaded.current = { attachment, notes: r.notes };
      setCount(session.current.pageCount);
      setNotes(r.notes);
      setState({ kind: 'ready' });
    } catch (e) {
      if (session.current.isCurrent(g)) setState({ kind: 'error', message: messageOf(e), attachment, help: helpOf(e) });
    }
  };

  // Page courante d'abord, puis la suivante à l'avance (une seule page rendue à la fois) ; les pages hors fenêtre sont oubliées.
  useEffect(() => {
    const d = loaded.current;
    if (state.kind !== 'ready' || !d) return;
    const g = token.current;
    let live = true;
    const wanted = slideWindow(page, session.current.pageCount);
    evictExcept(cache.current, wanted);
    setImages(Object.fromEntries(cache.current));
    void (async () => {
      for (const n of wanted) {
        if (!cache.current.has(n)) {
          try {
            const url = await session.current.render(g, n, 1280);
            if (url === null) return;
            cache.current.set(n, url);
          } catch (e) {
            if (live && session.current.isCurrent(g) && n === page) setState({ kind: 'error', message: `la diapositive ${n} n’a pas pu être rendue : ${messageOf(e)}`, attachment: d.attachment });
            return;
          }
        }
        if (!live || !session.current.isCurrent(g)) return;
        setImages(Object.fromEntries(cache.current));
      }
    })();
    return () => {
      live = false;
    };
  }, [state.kind, page, count]);

  const current = images[page] ?? null;
  useEffect(() => {
    onSlideRef.current(state.kind === 'ready' ? current : null);
  }, [state.kind, current]);

  const selected = decks.find((a) => a.id === choice) ?? decks[0];
  if (decks.length === 0) return null;
  const openable = (a: Attachment) => a.file.state === 'available' || a.file.state === 'modified';
  const note = notes?.[page - 1] ?? null;
  return (
    <section className="meetings-slides" aria-label="Diapositives" data-slides>
      <div className="meetings-slides-bar">
        <label>
          Présentation{' '}
          <select value={selected?.id ?? ''} onChange={(e) => { setChoice(e.target.value); if (state.kind !== 'idle') close(); }}>
            {decks.map((a) => (
              <option key={a.id} value={a.id}>
                {a.fileName}
              </option>
            ))}
          </select>
        </label>
        {state.kind === 'ready' ? (
          <Button size="sm" variant="ghost" data-slides-close onClick={close}>
            Fermer les diapositives
          </Button>
        ) : (
          <Button size="sm" data-slides-open disabled={state.kind === 'loading' || !selected || !openable(selected)} onClick={() => selected && void open(selected)}>
            {state.kind === 'loading' ? 'Préparation des diapositives…' : 'Afficher les diapositives'}
          </Button>
        )}
      </div>
      {state.kind === 'error' && (
        <div className="banner" role="alert" data-slides-error>
          {state.help ? (
            <LibreOfficeHelp state={state.help} family="presentation" onFound={() => void open(state.attachment)} />
          ) : (
            <p>Les diapositives ne peuvent pas être affichées : {state.message}</p>
          )}
          {openable(state.attachment) && (
            <Button size="sm" onClick={() => void call('shell.openPath', { path: state.attachment.absolutePath }).catch(() => undefined)}>
              Ouvrir le .pptx
            </Button>
          )}
        </div>
      )}
      {state.kind === 'ready' && (
        <div className="meetings-slides-view">
          <div className="meetings-slides-nav" role="group" aria-label="Navigation des diapositives">
            <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Diapositive précédente
            </Button>
            <output className="small" data-slide-number>
              Diapositive {page} sur {count}
            </output>
            <Button size="sm" variant="primary" disabled={page >= count} onClick={() => setPage(page + 1)}>
              Diapositive suivante
            </Button>
          </div>
          <div className="meetings-slides-images">
            <figure>
              {current ? <img src={current} alt={`Diapositive ${page}`} data-slide-current /> : <p className="muted">Rendu de la diapositive…</p>}
              <figcaption className="small muted">Diapositive courante</figcaption>
            </figure>
            <figure>
              {page < count ? (
                images[page + 1] ? <img src={images[page + 1]} alt={`Diapositive ${page + 1} (suivante)`} data-slide-next /> : <p className="muted">Préparation de la suivante…</p>
              ) : (
                <p className="muted">Dernière diapositive.</p>
              )}
              <figcaption className="small muted">Suivante</figcaption>
            </figure>
          </div>
          <div className="meetings-slides-notes" data-slide-notes>
            <strong className="small">Notes de l’orateur (visibles ici seulement)</strong>
            <p>{note ?? <span className="muted">{notes ? 'Aucune note pour cette diapositive.' : 'Notes non disponibles pour ce fichier.'}</span>}</p>
          </div>
        </div>
      )}
    </section>
  );
}
