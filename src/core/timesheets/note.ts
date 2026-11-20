/**
 * Note facultative d'un temps (BAO-4, relance D-264 étape R-b ; D-264 question 5 : « Note facultative » ; D-265 question 16 : « La
 * personne et le responsable (Recommandé) ») — règles pures, sans base ni horloge.
 *
 * Donnée personnelle : un texte libre par personne et par jour décrit son travail. Elle n'est lue que par la personne et par qui tient
 * `timesheets.setFor` sur le projet ; elle n'entre ni au Journal, ni dans le journal local des opérations (`sync_ops`), ni dans le
 * tableau, ni dans un envoi à l'assistant ; l'export anonymisé la retire. Une ligne de texte simple, 500 caractères au plus (borne de
 * transport, proposition de la fiche).
 */

/** Longueur maximale d'une note (unités de texte de JavaScript : jamais plus de caractères que le contrôle `CHECK` de la base n'en admet). */
export const TIME_NOTE_MAX = 500;

/** Phrase dite sous le champ (m11). */
export const NOTE_READERS = 'Lue par vous et par qui gère les temps du projet ; personne d’autre.';
/** Refus d'une note posée sur une case sans temps (m10). */
export const NOTE_NEEDS_TIME = 'Une note accompagne un temps : saisissez le temps, ou retirez la note.';
/** Refus d'une note qui n'est pas une ligne de texte simple. */
export const NOTE_ONE_LINE = 'La note tient sur une ligne de texte simple : retirez les sauts de ligne, tabulations et caractères de contrôle.';
/** Refus d'une note trop longue. */
export const NOTE_TOO_LONG = `La note fait ${TIME_NOTE_MAX} caractères au plus.`;

/** Caractères refusés dans une note : contrôles (sauts de ligne et tabulation compris) et séparateurs de ligne ou de paragraphe. */
const CONTROL = new RegExp('[\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029]');

/** La note tient-elle sur une ligne de texte simple ? */
export function isOneLine(text: string): boolean {
  return !CONTROL.test(text);
}

/** Note rognée de ses espaces ; vide après rognage (ou absente) : `null`, aucune note. */
export function cleanNote(note: string | null | undefined): string | null {
  if (note === null || note === undefined) return null;
  const t = note.trim();
  return t === '' ? null : t;
}

/** Tronque à `TIME_NOTE_MAX` unités sans couper un caractère hors du plan de base en deux. */
function cut(text: string): string {
  if (text.length <= TIME_NOTE_MAX) return text;
  let s = text.slice(0, TIME_NOTE_MAX);
  if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1);
  return s;
}

/**
 * Fusion de deux personnes (`personMerged`) : deux temps du même élément et du même jour sont additionnés, leurs notes **jointes par
 * « ; »** (la note de la personne gardée d'abord), tronquées à `TIME_NOTE_MAX`. Une seule note : gardée telle quelle.
 */
export function joinNotes(kept: string | null, absorbed: string | null): string | null {
  if (kept === null) return absorbed;
  if (absorbed === null) return kept;
  return cut(`${kept} ; ${absorbed}`);
}
