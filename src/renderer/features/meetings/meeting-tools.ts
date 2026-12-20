/**
 * Bloc des outils de la réunion (enregistrement, transcription, sondages, envois ; B2 de l'audit du 16/12, D-370) : préférence du poste
 * et ouverture demandée depuis l'onglet « Pendant la réunion » (D4 de l'audit du 18/12, GES-01, D-474). Préférence d'affichage seulement :
 * rien n'est écrit dans l'espace.
 */

/** Clé de la préférence du poste : « 1 » quand la personne a replié les outils, « 0 » quand elle les a ouverts ; sans choix : replié. */
export const MEETING_TOOLS_FOLDED_KEY = 'project-os.reunion.outils-replies';

/** Événement de la page : demande de déplier le bloc des outils de la réunion affichée. */
export const OPEN_MEETING_TOOLS_EVENT = 'project-os:reunion-ouvrir-outils';

export function toolsFolded(): boolean {
  try {
    return window.localStorage.getItem(MEETING_TOOLS_FOLDED_KEY) !== '0';
  } catch {
    return true;
  }
}

export function rememberTools(open: boolean): void {
  try {
    window.localStorage.setItem(MEETING_TOOLS_FOLDED_KEY, open ? '0' : '1');
  } catch {
    // Préférence d'affichage seulement.
  }
}

/** Déplie le bloc des outils de la réunion affichée et l'amène à l'écran (choix gardé comme un clic sur son titre). */
export function openMeetingTools(): void {
  rememberTools(true);
  window.dispatchEvent(new Event(OPEN_MEETING_TOOLS_EVENT));
}
