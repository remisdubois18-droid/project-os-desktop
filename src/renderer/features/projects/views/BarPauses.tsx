/** Interruptions dessinées sur une barre (D-1558) : le même trou pointillé dans la frise et le plan de l'équipe que dans le Gantt. Décoratif : le nom de la barre les dit. */
import type { CSSProperties } from 'react';
import type { BarCut } from '../../../../core/domain/task-pauses';
import './bar-pauses.css';

/** `size` : longueur CSS d'un nombre de jours de la barre. */
export function BarPauses({ cut, size }: { cut: BarCut | null; size: (days: number) => string }) {
  return cut?.holes.map((h) => <span key={h.from} className="bar-pause" aria-hidden="true" title={h.text} style={{ left: size(h.from), width: size(h.days) }} />);
}
/** Titre tenu dans la plus longue partie travaillée ; `pad` : retrait de la barre. */
export const roomStyle = (cut: BarCut | null, size: (days: number) => string, pad: number): CSSProperties | undefined =>
  cut ? { marginLeft: cut.room.from > 0 ? size(cut.room.from) : undefined, maxWidth: `calc(${size(cut.room.days)} - ${2 * pad}px)` } : undefined;
