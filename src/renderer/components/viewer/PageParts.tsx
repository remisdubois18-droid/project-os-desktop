/** Pièces d'affichage de la visionneuse (barre de pages, vignettes, image) : sans état de document, essayées en rendu statique. */
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '../ui';
import { clampPage, ZOOMS } from './deck-window';

/** Hauteur réservée à chaque vignette de la colonne (px) : sert à savoir lesquelles sont visibles. */
export const THUMB_ROW = 112;

export function PageNav({ noun, page, count, onPage }: { noun: 'Page' | 'Diapositive'; page: number; count: number; onPage: (n: number) => void }) {
  const [draft, setDraft] = useState(String(page));
  useEffect(() => setDraft(String(page)), [page]);
  const commit = () => {
    const n = clampPage(Number(draft), count);
    setDraft(String(n));
    onPage(n);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit();
    e.stopPropagation();
  };
  const lower = noun === 'Page' ? 'page' : 'diapositive';
  return (
    <div className="viewer-nav" role="group" aria-label={`Navigation des ${noun === 'Page' ? 'pages' : 'diapositives'}`}>
      <Button size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {noun} précédente
      </Button>
      <output className="small" data-viewer-number>
        {noun} {page} sur {count}
      </output>
      <Button size="sm" variant="primary" disabled={page >= count} onClick={() => onPage(page + 1)}>
        {noun} suivante
      </Button>
      <label className="small viewer-goto">
        Aller à la {lower}{' '}
        <input type="number" min={1} max={count} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={onKey} data-viewer-goto />
      </label>
    </div>
  );
}

/** Grandeur d'une page qui s'agrandit (D-1408). */
export function ZoomNav({ zoom, onZoom }: { zoom: number; onZoom: (zoom: number) => void }) {
  const at = ZOOMS.findIndex((z) => z === zoom);
  const button = (step: 1 | -1, label: string) => (
    <Button size="sm" disabled={ZOOMS[at + step] === undefined} onClick={() => onZoom(ZOOMS[at + step]!)}>
      {label}
    </Button>
  );
  return (
    <div className="viewer-nav" role="group" aria-label="Grandeur de la page">
      {button(1, 'Agrandir')}
      {button(-1, 'Réduire')}
      <output className="small" data-viewer-zoom-value>
        {Math.round(zoom * 100)} %
      </output>
    </div>
  );
}

export function ThumbnailStrip({
  noun,
  count,
  current,
  images,
  onSelect,
  onScroll,
}: {
  noun: 'Page' | 'Diapositive';
  count: number;
  current: number;
  images: Record<number, string>;
  onSelect: (n: number) => void;
  onScroll?: (el: HTMLElement) => void;
}) {
  const items = Array.from({ length: count }, (_, i) => i + 1);
  return (
    <nav className="viewer-thumbs" aria-label="Vignettes" data-viewer-thumbs onScroll={(e) => onScroll?.(e.currentTarget)}>
      <ul>
        {items.map((n) => (
          <li key={n} style={{ height: THUMB_ROW }}>
            <button type="button" className="viewer-thumb" aria-label={`${noun} ${n}`} aria-current={n === current ? 'true' : undefined} data-thumb={n} onClick={() => onSelect(n)}>
              {images[n] ? <img src={images[n]} alt="" /> : <span className="viewer-thumb-wait" aria-hidden="true" />}
              <span className="small">{n}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ImageView({ src, alt, layer }: { src: string; alt: string; layer?: ((page: number) => ReactNode) | undefined }) {
  const [fit, setFit] = useState(true);
  return (
    <div className="viewer-image" data-viewer-image-box>
      <div className="viewer-nav">
        <Button size="sm" data-viewer-zoom onClick={() => setFit(!fit)}>
          {fit ? 'Taille réelle' : 'Ajuster à la fenêtre'}
        </Button>
      </div>
      <div className={fit ? 'viewer-image-scroll viewer-image-fit' : 'viewer-image-scroll'}>
        <div className="viewer-sheet">
          <img src={src} alt={alt} data-viewer-image data-fit={fit ? 'true' : 'false'} />
          {layer?.(1)}
        </div>
      </div>
    </div>
  );
}
