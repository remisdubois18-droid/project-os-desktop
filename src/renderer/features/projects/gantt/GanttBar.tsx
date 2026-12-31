/** Dessin d'une barre du Gantt (BAO-3, D-329, D-333, D-555), hors de la vue : ce que la barre montre vient tout entier de `gantt-tasks.ts`. */
import { createContext, useContext } from 'react';
import type { ITask } from '@svar-ui/react-gantt';
import * as M from './gantt-messages';

/** Barres choisies (D-942) : par contexte, car changer les données du diagramme le redessinerait en entier à chaque clic. */
export const PickedRows = createContext<ReadonlySet<string>>(new Set());

/** Contenu d'une barre : le texte, et « ! » devant un élément critique (marqué autrement que par la couleur) ; barre d'un parent : `is-parent`. */
export function GanttBarText({ data }: { data: ITask }) {
  const cls = `pos-gantt-bar${data.posCritical ? ' is-critical' : ''}${data.posPhase ? ' is-step' : ''}${data.posCancelled ? ' is-cancelled' : ''}${data.posParent ? ' is-parent' : ''}${data.posBlocked ? ' is-blocked' : ''}${data.posFinished ? ' is-done' : ''}${data.posNarrow ? ' is-narrow' : ''}${useContext(PickedRows).has(String(data.id)) ? ' is-picked' : ''}`;
  const floatPx = typeof data.posFloatPx === 'number' ? data.posFloatPx : 0;
  const percent = typeof data.posPercent === 'number' ? data.posPercent : 0;
  const ref = data.posRef as { left: number; width: number } | undefined;
  const limit = data.posLimit as { left: number; missed: boolean; day: string } | undefined;
  const half = data.posHalf as { start: number; end: number } | undefined;
  const room = data.posRoom as { left: number; right: number } | undefined;
  const limitMark = limit && <span className={`pos-gantt-limit${limit.missed ? ' is-missed' : ''}`} style={{ left: `${limit.left}px` }} aria-hidden="true" title={M.limitTitle(limit.day, limit.missed)} data-testid="gantt-limit" />;
  return (
    <>
      {data.posColor && <span className="pos-gantt-tint" data-item-color={String(data.posColor)} aria-hidden="true" />}
      <span className={cls} data-pos-critical={data.posCritical ? 'true' : 'false'} {...(data.posParent ? { 'data-pos-parent': 'true' } : {})} title={String(data.text ?? '')} style={room ? { paddingLeft: `${room.left + 4}px`, paddingRight: `${room.right + 4}px` } : half?.start ? { paddingLeft: `${half.start + 4}px` } : undefined}>
        {data.type === 'milestone' ? '' : String(data.text ?? '')}
      </span>
      {/* D-329 : marge totale après la barre, référence sous la barre ; décoratifs (la liste sous le diagramme dit les mêmes valeurs). Jalon (D-333) :
          dessinés dans un repère remis droit au centre du losange (SVAR le tourne de 45°). */}
      {data.type === 'milestone' ? (
        (floatPx > 0 || ref || limit) && (
          <span className="pos-gantt-ms" aria-hidden="true">
            {floatPx > 0 && <span className="pos-gantt-ms-float" style={{ width: `${floatPx}px` }} data-testid="gantt-float" title={M.floatTitle(Number(data.posFloatDays))} />}
            {ref && <span className="pos-gantt-ms-ref" style={{ left: `${ref.left}px` }} data-testid="gantt-ref-bar" />}
            {limitMark}
          </span>
        )
      ) : (
        <>
          {floatPx > 0 && <span className="pos-gantt-float" style={{ width: `${floatPx}px` }} aria-hidden="true" data-testid="gantt-float" title={M.floatTitle(Number(data.posFloatDays))} />}
          {ref && <span className="pos-gantt-ref" style={{ left: `${ref.left}px`, width: `${ref.width}px` }} aria-hidden="true" data-testid="gantt-ref-bar" />}
          {typeof data.posLatePx === 'number' && <span className={`pos-gantt-late${data.posBlocked ? ' is-blocked' : ''}`} style={{ width: `${data.posLatePx}px` }} aria-hidden="true" data-testid="gantt-late-tail" />}
          {limitMark}
        </>
      )}
      {half && half.start > 0 && <span className="pos-gantt-half is-start" style={{ width: `${half.start}px` }} aria-hidden="true" title={M.STARTS_AFTERNOON} data-testid="gantt-half" />}
      {half && half.end > 0 && <span className="pos-gantt-half is-end" style={{ width: `${half.end}px` }} aria-hidden="true" title={M.ENDS_NOON} data-testid="gantt-half" />}
      {(data.posPauses as { left: number; width: number; text: string }[] | undefined)?.map((p) => <span key={p.left} className="pos-gantt-pause" style={{ left: `${p.left}px`, width: `${p.width}px` }} aria-hidden="true" title={p.text} data-testid="gantt-pause" />)}
      {/* D-333 : part achevée, trait sombre dans la barre (la colonne « % achevé » de la liste dit la même valeur). */}
      {percent > 0 && data.type !== 'milestone' && <span className="pos-gantt-done" style={{ width: `${percent}%` }} aria-hidden="true" data-testid="gantt-done" />}
    </>
  );
}
