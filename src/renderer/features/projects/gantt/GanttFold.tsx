/**
 * Bouton « plier / déplier » d'un parent dans la liste du Gantt (FINITIONS-D280 F2) : un vrai bouton (Tab, puis Entrée ou Espace), `aria-expanded`,
 * nom lu par les lecteurs d'écran ; aucun raccourci nouveau. L'état est celui de l'écran, rien n'est enregistré.
 */
import { foldLabel } from './gantt-messages';
import { Sign } from '../../../components/icons';

export function GanttFold({ refText, expanded, onToggle }: { refText: string; expanded: boolean; onToggle(): void }) {
  return (
    <button type="button" className="btn btn-link btn-sm gantt-fold" aria-expanded={expanded} aria-label={foldLabel(expanded, refText)} onClick={onToggle} data-testid="gantt-fold">
      <Sign kind={expanded ? 'open' : 'closed'} />
    </button>
  );
}
