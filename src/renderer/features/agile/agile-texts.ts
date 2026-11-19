/**
 * Textes de l'onglet « Sprints » (BAO-19), écrits par le produit en français. Feuille sans dépendance d'écran.
 */
import { formatAmount } from '../../../core/finance/format';
import { plural } from '../../components/text';

/** « 12 points » ; l'unité vient de la méthode (bloc `modules.agile`). */
export function pointsText(value: number, unit: string): string {
  return `${formatAmount(value)} ${unit}`;
}

export const SCOPE_NOTE = 'Totaux et vélocité d’après l’appartenance actuelle des éléments aux sprints et leurs points actuels.';
export const COPY_SCOPE_NOTE = 'Copie partielle : les totaux ne portent que sur les éléments visibles dans votre périmètre ; d’autres éléments peuvent exister dans ce projet.';

export function cancelledNote(n: number): string {
  return `${plural(n, 'élément annulé est exclu', 'éléments annulés sont exclus')} des totaux.`;
}

export function velocitySentence(average: number | null, counted: number, window: number, unit: string): string {
  if (average === null) return 'Vélocité : aucun sprint terminé pour l’instant.';
  const asked = counted < window ? ` (la méthode en prévoit ${window})` : '';
  return `Vélocité moyenne sur ${plural(counted, 'sprint terminé', 'derniers sprints terminés')}${asked} : ${pointsText(average, unit)}, d’après l’appartenance actuelle des éléments aux sprints.`;
}
