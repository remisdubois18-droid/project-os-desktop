/**
 * Visionneuse de documents (B1-VISIONNEUSE-DOCUMENTS ; UC-26, UC-27, UC-30 ; D-59) : montre un PDF page par page (vignettes,
 * saut direct, clavier) ou une image, à partir d'octets reçus en base64. Le moteur de rendu est celui de la séance
 * (`DeckSession`) ; images fixes seulement, rien n'est enregistré. Le panneau garde le dernier PDF ouvert : le changer de
 * version ou de document libère l'ancien (le parent change la clé).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '../ui';
import { DeckSession, pageAfter, slideKeyCommand } from './deck-session';
import { clampPage, evictExcept, renderWidthFor, THUMB_WIDTH, thumbWindow, viewerWindow } from './deck-window';
import { ImageView, PageNav, THUMB_ROW, ThumbnailStrip, ZoomNav } from './PageParts';
import { bytesFromBase64, pageNoun, pdfErrorMessage } from './viewer-text';
import './viewer.css';

/** Ce qui se pose par-dessus la page montrée (D-727) : `layer` reçoit son numéro, `jump` mène à une page à chaque nouveau `turn`. */
export interface ViewerOverlay {
  layer?: (page: number) => ReactNode;
  jump?: { page: number; turn: number } | null;
  /** La page s'agrandit (D-1408) : un plan se lit de près. Un document d'une seule page n'a alors ni vignettes ni barre de pages. */
  zoomable?: boolean;
}

export interface ViewerContent {
  kind: 'pdf' | 'image';
  imageType?: string;
  dataBase64: string;
  notes?: Array<string | null>;
}

export function ViewerFrame({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <section className="viewer" aria-label="Visionneuse" data-viewer>
      <header className="viewer-header">
        <h3>{title}</h3>
        <Button size="sm" data-viewer-close onClick={onClose}>
          Fermer la visionneuse
        </Button>
      </header>
      {children}
    </section>
  );
}

/** Pages d'un PDF : colonne de vignettes, page courante ajustée à la largeur, notes de l'orateur éventuelles. */
export function PagesView({ pdf, presentation, notes, layer, jump, zoomable = false, onError }: ViewerOverlay & { pdf: Uint8Array; presentation: boolean; notes?: Array<string | null>; onError: (message: string) => void }) {
  const noun = pageNoun(presentation);
  const session = useRef<DeckSession | null>(null);
  const token = useRef(0);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [images, setImages] = useState<Record<number, string>>({});
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [visible, setVisible] = useState<[number, number]>([1, 8]);
  const [width, setWidth] = useState(900);
  const [zoom, setZoom] = useState(1);
  const cache = useRef(new Map<number, string>());
  /** Largeur à laquelle chaque page gardée a été rendue : agrandie, elle se rend de nouveau, et l'ancienne image reste en attendant. */
  const drawn = useRef(new Map<number, number>());
  const thumbCache = useRef(new Map<number, string>());
  const stage = useRef<HTMLDivElement>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  // Ouverture : un nouveau PDF libère le précédent ; fermer le panneau (démontage) libère le document.
  useEffect(() => {
    const s = (session.current ??= new DeckSession());
    const t = s.begin();
    token.current = t;
    cache.current.clear();
    drawn.current.clear();
    thumbCache.current.clear();
    setCount(0);
    setZoom(1);
    setPage(1);
    setImages({});
    setThumbs({});
    void s.open(t, pdf).then(
      (ok) => {
        if (ok && s.isCurrent(t)) setCount(s.pageCount);
      },
      (e: unknown) => {
        if (s.isCurrent(t)) onErrorRef.current(pdfErrorMessage(e));
      },
    );
    return () => s.close();
  }, [pdf]);

  // Largeur de rendu : celle de la zone d'affichage, bornée.
  const hasPages = count > 0;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setWidth(renderWidthFor(el.clientWidth || 900, window.devicePixelRatio || 1, zoom));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasPages, zoom]);

  // Page courante, puis suivante et précédente ; les autres sont oubliées. Une page à la fois.
  useEffect(() => {
    const s = session.current;
    if (!s || count === 0) return;
    const t = token.current;
    let live = true;
    const wanted = zoom > 1 ? [page] : viewerWindow(page, count);
    evictExcept(cache.current, wanted);
    setImages(Object.fromEntries(cache.current));
    void (async () => {
      for (const n of wanted) {
        if (!cache.current.has(n) || (zoomable && (drawn.current.get(n) ?? 0) < width)) {
          try {
            const url = await s.render(t, n, width);
            if (url === null) return;
            cache.current.set(n, url);
            drawn.current.set(n, width);
          } catch (e) {
            if (live && s.isCurrent(t) && n === page) onErrorRef.current(pdfErrorMessage(e));
            return;
          }
        }
        if (!live || !s.isCurrent(t)) return;
        setImages(Object.fromEntries(cache.current));
      }
    })();
    return () => {
      live = false;
    };
  }, [page, count, width, zoom, zoomable]);

  // Vignettes : seulement celles qui sont visibles (plus une marge), une à la fois.
  useEffect(() => {
    const s = session.current;
    if (!s || count === 0) return;
    const t = token.current;
    let live = true;
    const wanted = thumbWindow(visible[0], visible[1], count, 3);
    evictExcept(thumbCache.current, wanted);
    setThumbs(Object.fromEntries(thumbCache.current));
    void (async () => {
      for (const n of wanted) {
        if (!thumbCache.current.has(n)) {
          try {
            const url = await s.render(t, n, THUMB_WIDTH);
            if (url === null) return;
            thumbCache.current.set(n, url);
          } catch {
            return;
          }
        }
        if (!live || !s.isCurrent(t)) return;
        setThumbs(Object.fromEntries(thumbCache.current));
      }
    })();
    return () => {
      live = false;
    };
  }, [visible, count]);

  const target = jump?.page;
  const turn = jump?.turn;
  useEffect(() => {
    if (target !== undefined && count > 0) setPage(clampPage(target, count));
  }, [target, turn, count]);

  const middle = useZoomMiddle(stage, zoom);
  const go = (n: number) => setPage(clampPage(n, count));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    // Page agrandie : les touches la font défiler.
    if (zoom > 1 && e.target === stage.current) return;
    const to = viewerKeyPage(e.key, page, count);
    if (to === null) return;
    e.preventDefault();
    go(to);
  };
  const onThumbScroll = (el: HTMLElement) => {
    const first = Math.floor(el.scrollTop / THUMB_ROW) + 1;
    const last = Math.ceil((el.scrollTop + el.clientHeight) / THUMB_ROW);
    setVisible([first, Math.max(first, last)]);
  };
  const note = notes?.[page - 1] ?? null;
  const current = images[page];
  if (count === 0) return <p className="muted" role="status" data-viewer-wait>Ouverture du document…</p>;
  const alone = zoomable && count === 1;
  return (
    <div className="viewer-pages" data-alone={alone || undefined} tabIndex={0} onKeyDown={onKey} aria-label={`Lecture : ${noun.toLowerCase()} ${page} sur ${count}`} data-viewer-pages>
      {!alone && <ThumbnailStrip noun={noun} count={count} current={page} images={thumbs} onSelect={go} onScroll={onThumbScroll} />}
      <div className="viewer-main">
        {!alone && <PageNav noun={noun} page={page} count={count} onPage={go} />}
        {zoomable && (
          <ZoomNav
            zoom={zoom}
            onZoom={(z) => {
              middle();
              setZoom(z);
            }}
          />
        )}
        <div className="viewer-stage" ref={stage} data-zoomed={zoom > 1 || undefined} {...(zoom > 1 ? { tabIndex: 0, role: 'group', 'aria-label': `${noun} agrandie : les flèches la font défiler` } : {})}>
          {current ? (
            <div className="viewer-sheet" style={zoom > 1 ? { width: `${zoom * 100}%` } : undefined}>
              <img src={current} alt={`${noun} ${page}`} data-viewer-page-image data-page={page} />
              {layer?.(page)}
            </div>
          ) : (
            <p className="muted">Rendu de la {noun.toLowerCase()}…</p>
          )}
        </div>
        {notes && (
          <div className="viewer-notes" data-viewer-notes>
            <strong className="small">Notes de l’orateur</strong>
            <p>{note ?? <span className="muted">Aucune note pour cette diapositive.</span>}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Agrandir ou réduire garde sous les yeux le repère choisi, sinon le milieu de ce qu'on voyait. Rend le geste qui note ce milieu avant le changement. */
function useZoomMiddle(stage: { current: HTMLDivElement | null }, zoom: number): () => void {
  const seen = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = stage.current;
    const at = seen.current;
    seen.current = null;
    if (!el || !at) return;
    const pin = el.querySelector<HTMLElement>('.place-pin-draft') ?? el.querySelector<HTMLElement>(".place-pin[aria-pressed='true']");
    if (pin && zoom > 1) {
      pin.scrollIntoView({ block: 'center', inline: 'center' });
      return;
    }
    el.scrollLeft = at.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = at.y * el.scrollHeight - el.clientHeight / 2;
  }, [stage, zoom]);
  return () => {
    const el = stage.current;
    if (el) seen.current = { x: (el.scrollLeft + el.clientWidth / 2) / Math.max(1, el.scrollWidth), y: (el.scrollTop + el.clientHeight / 2) / Math.max(1, el.scrollHeight) };
  };
}

/**
 * Page visée par une touche dans la visionneuse (tranche seance-points, suite de B-1) : **même table** que la séance
 * (`slideKeyCommand`, `pageAfter` de `deck-session.ts`), aucune seconde liste de touches. La touche d'écran noir n'y tourne
 * aucune page (`null`).
 */
export function viewerKeyPage(key: string, page: number, count: number): number | null {
  const command = slideKeyCommand(key);
  return command ? pageAfter(command, page, count) : null;
}

/** Contenu d'une vue prête : pages d'un PDF ou image. */
export function ViewerContentView({ content, presentation, alt, layer, jump, zoomable, onError }: ViewerOverlay & { content: ViewerContent; presentation: boolean; alt: string; onError: (message: string) => void }) {
  const pdf = useMemo(() => (content.kind === 'pdf' ? bytesFromBase64(content.dataBase64) : null), [content]);
  if (content.kind === 'image') return <ImageView src={`data:${content.imageType ?? 'image/png'};base64,${content.dataBase64}`} alt={alt} layer={layer} />;
  return pdf ? <PagesView pdf={pdf} presentation={presentation} notes={content.notes} layer={layer} jump={jump ?? null} zoomable={zoomable} onError={onError} /> : null;
}
