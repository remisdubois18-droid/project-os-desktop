/**
 * Contours des formes ajoutées à la procédure (D-722). Une seule écriture pour l'écran et pour l'export : le dessin exporté est celui
 * que l'écran montre. Chemins calculés d'après la seule taille ; aucune valeur de texte n'y entre. Fonctions pures.
 */
import type { DiagramShape } from './model';

/** Nom d'une forme, au plan, à l'écran et dans l'export Visio. */
export const SHAPE_NAMES: Readonly<Record<DiagramShape, string>> = {
  topic: 'Idée',
  start: 'Début',
  step: 'Étape',
  decision: 'Décision',
  end: 'Fin',
  document: 'Document',
  data: 'Données',
  database: 'Base de données',
  subprocess: 'Sous-processus',
  manual: 'Opération manuelle',
  delay: 'Attente',
  reference: 'Renvoi',
  note: 'Commentaire',
  person: 'Personne',
};

export interface ShapeDrawing {
  /** Contour fermé, dans un cadre `0 0 w h`. */
  outline: string;
  /** Traits intérieurs, sans fond. */
  lines?: string;
  /** Part de la largeur laissée au texte. */
  textWidth: number;
  /** Hauteur prise en haut par le dessin : le texte se centre dessous. */
  textTop?: number;
}

const n = (v: number) => String(Math.round(v * 100) / 100);

/** Dessin d'une forme ajoutée ; `null` : rectangle, arrondi ou losange, dessinés comme avant. */
export function shapeDrawing(shape: DiagramShape, w: number, h: number): ShapeDrawing | null {
  switch (shape) {
    case 'document': {
      const wave = Math.min(h * 0.2, 14);
      const y = h - wave;
      return { outline: `M0,0H${n(w)}V${n(y)}C${n(w * 0.75)},${n(y - wave)} ${n(w * 0.25)},${n(h + wave)} 0,${n(y)}Z`, textWidth: 0.88 };
    }
    case 'data': {
      const lean = Math.min(w * 0.12, 22);
      return { outline: `M${n(lean)},0H${n(w)}L${n(w - lean)},${n(h)}H0Z`, textWidth: 0.74 };
    }
    case 'database': {
      const ry = Math.min(h * 0.15, 12);
      const rx = n(w / 2);
      const top = `${rx},${n(ry)} 0 0 `;
      return { outline: `M0,${n(ry)}A${top}1 ${n(w)},${n(ry)}V${n(h - ry)}A${top}1 0,${n(h - ry)}Z`, lines: `M0,${n(ry)}A${top}0 ${n(w)},${n(ry)}`, textWidth: 0.86, textTop: 2 * ry };
    }
    case 'subprocess': {
      const bar = Math.min(w * 0.07, 12);
      return { outline: `M0,0H${n(w)}V${n(h)}H0Z`, lines: `M${n(bar)},0V${n(h)}M${n(w - bar)},0V${n(h)}`, textWidth: 0.8 };
    }
    case 'manual': {
      const lean = Math.min(w * 0.1, 20);
      return { outline: `M0,0H${n(w)}L${n(w - lean)},${n(h)}H${n(lean)}Z`, textWidth: 0.76 };
    }
    case 'delay': {
      const r = Math.min(h / 2, w / 2);
      return { outline: `M0,0H${n(w - r)}A${n(r)},${n(h / 2)} 0 0 1 ${n(w - r)},${n(h)}H0Z`, textWidth: 0.78 };
    }
    case 'reference':
      return { outline: `M0,${n(h / 2)}A${n(w / 2)},${n(h / 2)} 0 0 1 ${n(w)},${n(h / 2)}A${n(w / 2)},${n(h / 2)} 0 0 1 0,${n(h / 2)}Z`, textWidth: 0.76 };
    case 'note': {
      const fold = Math.min(w, h, 48) * 0.3;
      return { outline: `M0,0H${n(w - fold)}L${n(w)},${n(fold)}V${n(h)}H0Z`, lines: `M${n(w - fold)},0V${n(fold)}H${n(w)}`, textWidth: 0.86 };
    }
    default:
      return null;
  }
}

/** Contour de toute forme : le sien, ou losange, bouts ronds, rectangle. */
export function shapeOutline(shape: DiagramShape, w: number, h: number): string {
  const drawn = shapeDrawing(shape, w, h);
  if (drawn) return drawn.outline;
  if (shape === 'decision') return `M${w / 2},0L${w},${h / 2}L${w / 2},${h}L0,${h / 2}Z`;
  if (shape !== 'start' && shape !== 'end') return `M0,0H${w}V${h}H0Z`;
  const r = Math.min(h / 2, w / 2);
  return `M${r},0H${w - r}A${r},${h / 2} 0 0 1 ${w - r},${h}H${r}A${r},${h / 2} 0 0 1 ${r},0Z`;
}
