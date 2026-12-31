/**
 * Un schéma sur sa feuille (D-1423) : taille du texte une fois imprimé, et découpage d'un grand dessin sur plusieurs pages A4. Une seule
 * règle pour l'écran qui propose le choix et pour l'impression (`print-html.ts`). Fonctions pures.
 */
import { laneBands, LANE_HEADER, nodeBox, type AnyDiagramModel } from '../diagrams';
import { MARGIN } from '../diagrams/svg-parts';

/** Feuilles proposées pour le PDF d'un schéma : une page A4 (d'office), une page A3, ou plusieurs pages A4 après une vue d'ensemble. */
export const DIAGRAM_SHEETS = ['a4', 'a3', 'a4-several'] as const;
export type DiagramSheet = (typeof DIAGRAM_SHEETS)[number];

/** Place du dessin sous le titre, page couchée, en millimètres. */
export const SHEET_ROOM = { a4: { w: 273, h: 130 }, a3: { w: 396, h: 215 } } as const;
/** Place d'un morceau du dessin sur sa page : la légende, un logo et un pied de page y tiennent aussi. */
const TILE_ROOM = { w: 273, h: 145 };

const MM_PER_PX = 25.4 / 96;
/** Texte d'une étape à sa taille, en points (13 points du dessin). */
const TEXT_PT = 13 * 0.75;
/** En dessous, le texte se lit mal sur le papier : l'écran propose une autre feuille. */
export const READABLE_PT = 7;
const LARGEST_PT = 9;
/** Au-delà, le texte rapetisse plutôt que d'ajouter des pages. */
const MAX_TILES = 40;

export interface DrawingSize {
  width: number;
  height: number;
}

const scaleOn = (d: DrawingSize, room: { w: number; h: number }) => Math.min(1, room.w / (d.width * MM_PER_PX), room.h / (d.height * MM_PER_PX));
/** Taille du texte du schéma sur une page entière, en points. */
export const printedTextSize = (d: DrawingSize, sheet: 'a4' | 'a3'): number => TEXT_PT * scaleOn(d, SHEET_ROOM[sheet]);

/** Morceau du dessin, dans son repère. `header` : largeur de la bande des couloirs, rappelée à gauche de la page. */
export interface DiagramTile {
  x: number;
  y: number;
  w: number;
  h: number;
  header: number;
}
export interface DiagramTiles {
  tiles: DiagramTile[];
  /** Ce que deux morceaux voisins ont en commun. */
  over: { w: number; h: number };
  /** Millimètres pour un point du dessin. */
  mm: number;
  /** Taille du texte, en points. */
  text: number;
}

/** Débuts des morceaux d'un côté : ils avancent de `room - over`, le dernier touche le bord. */
function starts(size: number, first: number, next: number, over: number): number[] {
  const out = [0];
  let end = first;
  while (end < size) {
    const at = Math.min(end - over, size - next);
    out.push(at);
    end = at + next;
  }
  return out;
}

/**
 * Découpage sur plusieurs pages A4 : le moins de pages qui garde un texte lisible. Deux pages voisines se recouvrent de la taille d'une
 * étape : coupée au bord de l'une, elle se lit entière sur l'autre. Les noms des acteurs sont rappelés sur chaque page.
 */
export function diagramTiles(model: AnyDiagramModel, d: DrawingSize): DiagramTiles {
  const boxes = model.kind === 'whiteboard' ? [] : model.nodes.map((n) => nodeBox(model, n));
  const lanes = model.kind !== 'whiteboard' && laneBands(model).length > 0 ? LANE_HEADER + MARGIN : 0;
  const step = boxes.reduce((most, b) => ({ w: Math.max(most.w, b.w + 20), h: Math.max(most.h, b.h + 20) }), { w: 60, h: 60 });
  const cut = (text: number): DiagramTiles => {
    const mm = (text / TEXT_PT) * MM_PER_PX;
    const [w, h] = [TILE_ROOM.w / mm, TILE_ROOM.h / mm];
    const header = lanes < w / 3 ? lanes : 0;
    const over = { w: Math.min(step.w, w / 3), h: Math.min(step.h, h / 3) };
    const [xs, ys] = [starts(d.width, w, w - header, over.w), starts(d.height, h, h, over.h)];
    return { mm, text, over, tiles: ys.flatMap((y) => xs.map((x, k) => ({ x, y, w: Math.min(k === 0 ? w : w - header, d.width), h: Math.min(h, d.height), header: k === 0 ? 0 : header }))) };
  };
  let best = cut(LARGEST_PT);
  for (let text = LARGEST_PT - 0.5; text >= READABLE_PT; text -= 0.5) {
    const next = cut(text);
    if (next.tiles.length < best.tiles.length) best = next;
  }
  for (let text = READABLE_PT * 0.9; best.tiles.length > MAX_TILES; text *= 0.9) best = cut(text);
  return best;
}
