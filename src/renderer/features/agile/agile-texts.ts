/**
 * Textes de l'onglet « Sprints » (BAO-19), écrits par le produit en français. Feuille sans dépendance d'écran.
 */
import { valueText } from '../../components/chart/model';
import { plural } from '../../components/text';

/** « 12 points » ; l'unité vient de la méthode (bloc `modules.agile`). Même mise en forme que les graphiques (unité `count`). */
export function pointsText(value: number, unit: string): string {
  return valueText({ kind: 'count', label: unit }, value);
}

export const SCOPE_NOTE = 'Totaux et vélocité d’après l’appartenance actuelle des éléments aux sprints et leurs points actuels.';
export const COPY_SCOPE_NOTE = 'Copie partielle : les totaux ne portent que sur les éléments de cette copie ; d’autres éléments peuvent exister dans le projet.';

export function cancelledNote(n: number): string {
  return `${plural(n, 'élément annulé est exclu', 'éléments annulés sont exclus')} des totaux.`;
}

export function velocitySentence(average: number | null, counted: number, window: number, unit: string): string {
  if (average === null) return 'Vélocité : aucun sprint terminé pour l’instant.';
  const asked = counted < window ? ` (la méthode en prévoit ${window})` : '';
  return `Vélocité moyenne sur ${plural(counted, 'sprint terminé', 'derniers sprints terminés')}${asked} : ${pointsText(average, unit)}, d’après l’appartenance actuelle des éléments aux sprints.`;
}

export const BURNDOWN_PARTIAL_COPY = 'Burndown indisponible : cette copie ne porte pas tout l’historique du projet.';
export const BURNDOWN_TOO_LONG = 'Burndown indisponible : l’historique du projet est trop long pour être relu ici.';
export const BURNDOWN_SCOPE = 'Calculé sur les éléments et les points actuels du sprint.';
export const BURNDOWN_CALENDAR_DAYS = 'Jours calendaires : les jours de travail de l’équipe n’ont pas pu être lus.';

/** Phrase de synthèse du burndown, écrite par le produit (lue par un lecteur d'écran et affichée sous le graphique). */
export function burndownSentence(r: {
  start: string | null;
  end: string | null;
  calendar: 'workdays' | 'calendar';
  days: { date: string; remaining: number | null; ideal: number }[];
  total: number;
  unknownStates: string[];
}, name: string, unit: string, formatDate: (iso: string) => string): string {
  const kind = r.calendar === 'workdays' ? 'jour de travail de l’équipe' : 'jour calendaire';
  const kinds = r.calendar === 'workdays' ? 'jours de travail de l’équipe' : 'jours calendaires';
  const parts = [`Burndown de ${name} : du ${formatDate(r.start!)} au ${formatDate(r.end!)}, ${plural(r.days.length, kind, kinds)} ; total ${pointsText(r.total, unit)}.`];
  const known = r.days.filter((d) => d.remaining !== null);
  const last = known[known.length - 1];
  if (!last) parts.push('Le sprint n’a pas encore commencé.');
  else parts.push(`Restant au ${formatDate(last.date)} : ${pointsText(last.remaining!, unit)} (ligne idéale : ${pointsText(last.ideal, unit)}).`);
  if (r.unknownStates.length) parts.push(`${plural(r.unknownStates.length, 'état inconnu', 'états inconnus')} de la méthode actuelle (${r.unknownStates.join(', ')}) ${r.unknownStates.length > 1 ? 'sont comptés' : 'est compté'} comme restant.`);
  parts.push(BURNDOWN_SCOPE);
  if (r.calendar === 'calendar') parts.push(BURNDOWN_CALENDAR_DAYS);
  return parts.join(' ');
}
