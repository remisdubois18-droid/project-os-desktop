/**
 * Repères posés sur une page montrée (D-727) : un bouton numéroté par commentaire, et la cible qui reçoit le clic quand la personne
 * choisit un endroit. Positions en dix-millièmes de la page (`COMMENT_PLACE_SCALE`) : elles suivent toute taille d'affichage.
 * Au clavier, les flèches déplacent la cible, Entrée choisit l'endroit et Échap arrête.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { COMMENT_PLACE_SCALE } from '../../../core/domain/card-notes';

export interface Spot {
  x: number;
  y: number;
}

export interface Pin extends Spot {
  id: string;
  number: number;
  /** Nom lu : le numéro et le début du commentaire. */
  label: string;
  /** Commentaire réglé (D-1390) : son repère s'efface sans partir. */
  settled?: boolean;
}

const bounded = (n: number): number => Math.min(COMMENT_PLACE_SCALE, Math.max(0, Math.round(n)));
const at = (s: Spot) => ({ left: `${(s.x / COMMENT_PLACE_SCALE) * 100}%`, top: `${(s.y / COMMENT_PLACE_SCALE) * 100}%` });

/** Endroit d'un clic dans la feuille. */
export function spotOf(point: { clientX: number; clientY: number }, sheet: { left: number; top: number; width: number; height: number }): Spot {
  return {
    x: bounded(((point.clientX - sheet.left) / Math.max(1, sheet.width)) * COMMENT_PLACE_SCALE),
    y: bounded(((point.clientY - sheet.top) / Math.max(1, sheet.height)) * COMMENT_PLACE_SCALE),
  };
}

const STEP = COMMENT_PLACE_SCALE / 50;
const MOVES: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Cible après une flèche ; Maj : pas cinq fois plus grand. `null` : une autre touche. */
export function movedSpot(s: Spot, key: string, big: boolean): Spot | null {
  const move = MOVES[key];
  if (!move) return null;
  const step = big ? STEP * 5 : STEP;
  return { x: bounded(s.x + move[0] * step), y: bounded(s.y + move[1] * step) };
}

const percent = (n: number) => Math.round((n / COMMENT_PLACE_SCALE) * 100);
export const spotText = (s: Spot): string => `${percent(s.x)} % depuis la gauche, ${percent(s.y)} % depuis le haut`;

export function PlaceLayer({
  pins,
  active,
  draft,
  chosen,
  placing,
  reveal,
  onRevealed,
  onSelect,
  onPick,
  onCancel,
  what = 'Endroit à commenter',
}: {
  pins: readonly Pin[];
  active: string | null;
  /** Endroit choisi, commentaire pas encore publié. */
  draft: Spot | null;
  /** Un endroit est déjà choisi, sur cette page ou sur une autre. */
  chosen: boolean;
  /** La personne choisit un endroit : la page reçoit le clic. */
  placing: boolean;
  /** Repère à amener à l'écran dès qu'il est posé. */
  reveal: string | null;
  onRevealed: () => void;
  onSelect: (id: string) => void;
  onPick: (spot: Spot) => void;
  onCancel: () => void;
  /** Ce que la personne place, dit au lecteur d'écran. */
  what?: string;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLButtonElement>(null);
  const aim = useRef<HTMLSpanElement>(null);
  const [cursor, setCursor] = useState<Spot>({ x: COMMENT_PLACE_SCALE / 2, y: COMMENT_PLACE_SCALE / 2 });
  const [keys, setKeys] = useState(false);
  const waiting = placing && !chosen;

  // Le clavier va droit à la cible quand le choix commence ou reprend : sans cela, une flèche tournerait la page. Une page qu'on tourne
  // repose la couche sans rien commencer : elle ne prend pas le clavier au bouton qui l'a demandée.
  const before = useRef(waiting);
  useEffect(() => {
    if (waiting && !before.current) target.current?.focus({ preventScroll: true });
    before.current = waiting;
  }, [waiting]);

  // Page agrandie : la cible déplacée au clavier reste à l'écran.
  useEffect(() => {
    if (keys) aim.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [keys, cursor]);

  useEffect(() => {
    if (reveal === null) return;
    const pin = [...(layer.current?.querySelectorAll<HTMLElement>('[data-place]') ?? [])].find((e) => e.dataset.place === reveal);
    if (!pin) return;
    pin.scrollIntoView({ block: 'center', inline: 'nearest' });
    onRevealed();
  }, [reveal, pins, onRevealed]);

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    // `detail` vaut 0 pour un « clic » venu du clavier (Entrée, Espace) ou d'une aide technique : l'endroit est alors celui de la cible.
    if (e.detail === 0) return onPick(cursor);
    const spot = spotOf(e, e.currentTarget.getBoundingClientRect());
    setKeys(false);
    setCursor(spot);
    onPick(spot);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const next = movedSpot(cursor, e.key, e.shiftKey);
    if (next) {
      setCursor(next);
      setKeys(true);
    } else if (e.key === 'Escape') onCancel();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="place-layer" ref={layer} data-placing={placing || undefined} data-testid="place-layer">
      {placing && (
        <button ref={target} type="button" className="place-target" aria-label={`${what} : flèches pour déplacer la cible, Entrée pour choisir, Échap pour arrêter`} onClick={onClick} onKeyDown={onKeyDown} data-testid="place-target">
          {keys && <span ref={aim} className="place-cursor" style={at(cursor)} />}
        </button>
      )}
      {pins.map((p) => (
        <button key={p.id} type="button" className="place-pin" style={at(p)} data-place={p.id} data-settled={p.settled || undefined} aria-pressed={p.id === active} aria-label={p.label} title={p.label} tabIndex={placing ? -1 : 0} onClick={() => onSelect(p.id)}>
          {p.number}
        </button>
      ))}
      {draft && (
        <span className="place-pin place-pin-draft" style={at(draft)} aria-hidden="true" data-testid="place-draft">
          +
        </span>
      )}
      <span className="sr-only" role="status">
        {keys && placing ? spotText(cursor) : ''}
      </span>
    </div>
  );
}
