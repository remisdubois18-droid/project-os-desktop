/**
 * Calque des tracés du tableau blanc (chantier TABLEAU-BLANC, étape TB-4), **notre code** : les tracés rangés sont dessinés
 * dans la vue de la brique (`ViewportPortal`, coordonnées du dessin : ils suivent le déplacement de la vue et le zoom) ; avec
 * le crayon, une couche reçoit les événements du pointeur, convertit chaque position en points du dessin
 * (`screenToFlowPosition`) et confie la suite à la logique pure du crayon (`whiteboard-ink-points.ts`). Avec la gomme, un
 * clic sur un tracé le retire entier.
 *
 * Sûreté : chaque `<polyline>` est écrit par React ; son attribut `points` n'est fait que de nombres (`strokePointsAttr`),
 * ses couleur et épaisseur viennent d'une liste fermée (classe par jeton, table du noyau) ; aucune valeur libre du fichier
 * n'entre dans un style.
 */
import { memo, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useReactFlow, ViewportPortal } from '@xyflow/react';
import { DIAGRAM_COLORS, WHITEBOARD_STROKE_PX, type DiagramColor, type WhiteboardStroke, type WhiteboardStrokeWidth } from '../../../core/diagrams';
import { strokePointsAttr } from './whiteboard-flow';
import { addInkPoint, finishInk, startInk, type InkCapture, type InkResult } from './whiteboard-ink-points';

/** Pointe d'une flèche libre : un repère SVG par couleur, défini dans le calque (référence interne au document, aucune adresse). */
const markerId = (prefix: string, color: DiagramColor) => `${prefix}-pointe-${color}`;

const StrokeLine = memo(function StrokeLine({ stroke, erasing, marker, onErase }: { stroke: WhiteboardStroke; erasing: boolean; marker: string; onErase(id: string): void }) {
  return (
    <polyline
      className={`whiteboard-stroke whiteboard-stroke--${stroke.color}${erasing ? ' is-erasable' : ''}`}
      points={strokePointsAttr(stroke.points)}
      strokeWidth={WHITEBOARD_STROKE_PX[stroke.width]}
      markerEnd={stroke.arrow === true ? `url(#${markerId(marker, stroke.color)})` : undefined}
      data-whiteboard-stroke={stroke.id}
      onClick={erasing ? () => onErase(stroke.id) : undefined}
    />
  );
});

export interface WhiteboardInkProps {
  strokes: readonly WhiteboardStroke[];
  /** Crayon actif : la couche reçoit le pointeur. */
  drawing: boolean;
  /** Gomme active : un clic sur un tracé le retire. */
  erasing: boolean;
  color: DiagramColor;
  width: WhiteboardStrokeWidth;
  /** Fin d'un geste : tracé prêt à ranger (ou refus en texte). */
  onInk(result: InkResult): void;
  onErase(strokeId: string): void;
}

export default function WhiteboardInk({ strokes, drawing, erasing, color, width, onInk, onErase }: WhiteboardInkProps) {
  const flow = useReactFlow();
  const marker = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const capture = useRef<InkCapture | null>(null);
  // Geste en cours : la suite reste dans `capture` (aucune copie) ; un compteur fait redessiner à chaque position gardée.
  const [, setTick] = useState(0);
  const live = capture.current?.points ?? null;

  const at = (e: ReactPointerEvent) => flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
  const end = () => {
    const c = capture.current;
    capture.current = null;
    setTick((t) => t + 1);
    if (c) onInk(finishInk(c));
  };

  return (
    <>
      <ViewportPortal>
        <svg className="whiteboard-ink" aria-hidden="true" data-testid="whiteboard-ink">
          <defs>
            {DIAGRAM_COLORS.map((c) => (
              <marker key={c} id={markerId(marker, c)} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
                <path className={`whiteboard-stroke__tip whiteboard-stroke--${c}`} d="M0,0 L10,5 L0,10 z" />
              </marker>
            ))}
          </defs>
          {strokes.map((s) => (
            <StrokeLine key={s.id} stroke={s} erasing={erasing} marker={marker} onErase={onErase} />
          ))}
          {live && <polyline className={`whiteboard-stroke whiteboard-stroke--${color} is-live`} points={strokePointsAttr(live)} strokeWidth={WHITEBOARD_STROKE_PX[width]} />}
        </svg>
      </ViewportPortal>
      {drawing && (
        <div
          className="whiteboard-ink__capture nodrag nopan nowheel"
          data-testid="whiteboard-ink-capture"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const c = startInk();
            const p = at(e);
            addInkPoint(c, p.x, p.y);
            capture.current = c;
            setTick((t) => t + 1);
          }}
          onPointerMove={(e) => {
            const c = capture.current;
            if (!c) return;
            const p = at(e);
            if (addInkPoint(c, p.x, p.y)) setTick((t) => t + 1);
          }}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={end}
        />
      )}
    </>
  );
}
