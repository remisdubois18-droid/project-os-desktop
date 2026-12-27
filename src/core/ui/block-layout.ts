/**
 * Mise en place des encarts d'une page composée à la souris (D-698) — pur. Les encarts se rangent dans l'ordre choisi par la personne, de
 * gauche à droite, par bandes. Dans une bande, un petit encart se glisse sous un autre s'il y tient en entier : trois nombres se
 * superposent à côté d'un grand graphique. Les bas d'une bande s'alignent, sauf pour un encart dont la personne a fixé la hauteur.
 */
import { BLOCK_COLS, BLOCK_MAX_H, BLOCK_MIN_H, BLOCK_MIN_W, BLOCK_STEP, type BlockSize } from '../contracts/block-size';

/** Écart entre deux encarts, en points. */
export const BLOCK_GAP = 16;

export interface BlockBox {
  id: string;
  /** Largeur en douzièmes. */
  w: number;
  /** Hauteur en points. */
  height: number;
  /** Hauteur fixée par la personne : jamais étirée jusqu'au bas de la bande. */
  fixed: boolean;
}

export interface PlacedBlock extends BlockBox {
  /** Première colonne occupée, de 0 à 11. */
  x: number;
  y: number;
}

export function placeBlocks(boxes: readonly BlockBox[]): { blocks: PlacedBlock[]; height: number } {
  const blocks: PlacedBlock[] = [];
  let top = 0;
  let bottom = 0;
  /** Première hauteur libre de chaque colonne dans la bande en cours. */
  let free: number[] = new Array<number>(BLOCK_COLS).fill(0);
  let band: PlacedBlock[] = [];

  const closeBand = () => {
    for (const b of band) {
      if (b.fixed) continue;
      const below = band.filter((o) => o.y > b.y && o.x < b.x + b.w && b.x < o.x + o.w).map((o) => o.y - BLOCK_GAP);
      b.height = Math.min(bottom, ...below) - b.y;
    }
    band = [];
  };

  for (const box of boxes) {
    let spot: { x: number; y: number } | null = null;
    for (let x = 0; x + box.w <= BLOCK_COLS; x += 1) {
      const y = Math.max(...free.slice(x, x + box.w));
      if ((y === top || y + box.height <= bottom) && (!spot || y < spot.y)) spot = { x, y };
    }
    if (!spot) {
      closeBand();
      top = bottom + BLOCK_GAP;
      bottom = top;
      free = new Array<number>(BLOCK_COLS).fill(top);
      spot = { x: 0, y: top };
    }
    const placed = { ...box, ...spot };
    blocks.push(placed);
    band.push(placed);
    bottom = Math.max(bottom, placed.y + placed.height);
    free.fill(placed.y + placed.height + BLOCK_GAP, placed.x, placed.x + placed.w);
  }
  closeBand();
  return { blocks, height: bottom };
}

/** Largeur montrée quand la page est étroite : les choix de la personne sont gardés, seul le dessin change. */
export function shownWidth(w: number, pageWidth: number): number {
  if (pageWidth < 560) return BLOCK_COLS;
  if (pageWidth < 820) return w <= 4 ? 6 : BLOCK_COLS;
  return w;
}

export interface BlockRect {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface DropSpot {
  /** Encart à côté duquel celui qu'on glisse se posera. */
  id: string;
  side: 'before' | 'after';
  /** Trait vertical entre deux encarts d'une bande, horizontal au-dessus ou au-dessous d'un encart de toute la largeur. */
  line: 'vertical' | 'horizontal';
}

/** Où se poserait l'encart `dragged` si on le lâchait en (x, y) : à côté de l'encart le plus proche. */
export function dropSpot(rects: readonly BlockRect[], dragged: string, x: number, y: number, pageWidth: number): DropSpot | null {
  let best: { r: BlockRect; far: number } | null = null;
  for (const r of rects) {
    if (r.id === dragged) continue;
    const far = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    if (!best || far < best.far) best = { r, far };
  }
  if (!best) return null;
  const { r } = best;
  const full = r.right - r.left > pageWidth * 0.9;
  return { id: r.id, side: (full ? y < (r.top + r.bottom) / 2 : x < (r.left + r.right) / 2) ? 'before' : 'after', line: full ? 'horizontal' : 'vertical' };
}

/** Ordre après avoir posé `dragged` à l'endroit dit. */
export function dropInto(ids: readonly string[], dragged: string, spot: Pick<DropSpot, 'id' | 'side'>): string[] {
  const rest = ids.filter((id) => id !== dragged);
  const at = rest.indexOf(spot.id);
  if (at < 0) return [...ids];
  rest.splice(at + (spot.side === 'after' ? 1 : 0), 0, dragged);
  return rest;
}

/** Ordre après avoir avancé (-1) ou reculé (1) un encart. */
export function stepBlock(ids: readonly string[], id: string, step: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= ids.length) return [...ids];
  const next = [...ids];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const clampWidth = (w: number): number => clamp(Math.round(w), BLOCK_MIN_W, BLOCK_COLS);
export const clampHeight = (h: number): number => clamp(Math.round(h), BLOCK_MIN_H, BLOCK_MAX_H);
/** Hauteur en crans la plus proche d'une hauteur en points. */
export const stepsOf = (points: number): number => clampHeight(points / BLOCK_STEP);

/** Un geste surtout horizontal ne fixe pas la hauteur : l'encart continue de suivre ce qu'il montre. */
const HEIGHT_SLACK = 20;

/** Taille pendant qu'on tire le coin de (dx, dy) points ; `col` : largeur d'un douzième. */
export function stretched(start: BlockSize, startHeight: number, dx: number, dy: number, col: number): BlockSize {
  const h = Math.abs(dy) < HEIGHT_SLACK ? start.h : stepsOf(startHeight + dy);
  return { w: clampWidth(start.w + dx / col), ...(h === undefined ? {} : { h }) };
}

const FRACTIONS: readonly (readonly [number, string])[] = [[3, 'un quart'], [4, 'un tiers'], [6, 'la moitié'], [8, 'deux tiers'], [9, 'trois quarts'], [12, 'toute la largeur']];
/** Largeurs proposées par le menu d'un encart. */
export const BLOCK_WIDTHS = FRACTIONS;

/** Taille dite à une personne qui ne voit pas la page. */
export function sizeText(s: BlockSize): string {
  const w = FRACTIONS.find(([n]) => n === s.w)?.[1] ?? `${s.w} douzièmes`;
  return `Largeur : ${w}. Hauteur : ${s.h === undefined ? 'selon le contenu' : `${s.h} crans`}.`;
}
