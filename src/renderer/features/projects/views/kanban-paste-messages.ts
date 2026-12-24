/**
 * Phrases du collage de plusieurs lignes en plusieurs cartes (T5b, UC-16). Français clair, sans jargon ; chaque promesse est vraie
 * (essai de textes). Les noms de colonne cités passent par `cutColumnName` (idempotent). Le mot « copie » n'y désigne jamais une carte.
 */
import { cutColumnName } from '../../../../core/domain/board';
import { PASTE_LINE_MAX, PASTE_MAX_LINES, PASTE_TEXT_MAX, type PasteRefusal } from '../../../../core/domain/board-paste';
import { plural } from '../../../../core/domain/text';

export const PASTE_HELP =
  'Collez plusieurs lignes : chaque ligne devient une carte. Les lignes vides sont ignorées et la puce du début de ligne n’est pas gardée. Jusqu’à 50 cartes à la fois.';
export const PASTE_CREATE = 'Créer';
export const PASTE_CANCEL = 'Annuler';
export const PASTE_STOP = 'Arrêter';
export const PASTE_CLOSE = 'Fermer';
export const PASTE_IN_GROUP = 'Dans un tableau regroupé, ajoutez les cartes une par une.';
export const PASTE_TOP_FORM = 'Le collage de plusieurs lignes se fait dans « + Ajouter une carte », en bas de la colonne.';
export const PASTE_NONE_CREATED = 'Aucune carte n’a été créée.';

export const pasteTitle = (count: number, column: string): string => `Créer ${plural(count, 'carte', 'cartes')} dans « ${cutColumnName(column)} » ?`;
export const pasteMore = (more: number): string => `et ${plural(more, 'autre', 'autres')}`;
export const pasteProgress = (done: number, total: number): string => `${plural(done, 'carte créée', 'cartes créées')} sur ${total}`;
export const pasteRunning = (done: number, total: number): string => `Création en cours : ${pasteProgress(done, total)}.`;
export const pasteDone = (total: number): string => `${plural(total, 'carte créée', 'cartes créées')} sur ${total}.`;
export const pasteStopped = (done: number, total: number): string => `Création arrêtée : ${pasteProgress(done, total)}. Les cartes déjà créées restent.`;
export const pasteFailed = (done: number, total: number, reason: string): string =>
  `${pasteProgress(done, total)} : la ligne ${done + 1} n’a pas pu être créée (${reason}). Les cartes déjà créées restent ; les suivantes ne sont pas faites.`;
export const pasteNotPlaced = (placed: number, column: string, reason: string): string =>
  `${plural(placed, 'carte créée', 'cartes créées')} dans « ${cutColumnName(column)} » : la suivante est restée dans la première colonne (${reason}). Les suivantes ne sont pas faites.`;
export const pasteHidden = (count: number): string =>
  count === 1 ? 'Une carte créée est masquée par le filtre actif.' : `${count} cartes créées sont masquées par le filtre actif.`;
export const pasteLimit = (column: string, counted: number, limit: number, adding: number): string =>
  `La colonne « ${cutColumnName(column)} » compte ${plural(counted, 'carte', 'cartes')} sur ${limit} : en ajouter ${adding} dépasse sa limite. Vous pouvez créer les cartes quand même.`;
export const pasteNeedsSheet = (typeLabel: string): string =>
  `Le type « ${typeLabel} » demande des champs obligatoires : le collage n’est pas proposé. Utilisez « Fiche complète… ».`;

/** Phrase d'un refus entier : rien n'est créé, aucune ligne n'est coupée. */
export function pasteRefusal(refusal: PasteRefusal): string {
  switch (refusal.kind) {
    case 'tooLong':
      return `Le texte collé compte ${refusal.length} signes : le maximum est ${PASTE_TEXT_MAX}. Aucune carte n’a été créée.`;
    case 'tooManyLines':
      return `Le texte collé compte ${refusal.count} lignes : le maximum est ${PASTE_MAX_LINES} cartes à la fois. Aucune carte n’a été créée ; collez-en moins.`;
    case 'lineTooLong':
      return `La ligne ${refusal.line} compte ${refusal.length} signes : le maximum est ${PASTE_LINE_MAX} par ligne. Aucune carte n’a été créée ; raccourcissez-la.`;
    case 'empty':
      return 'Le texte collé ne contient aucune ligne à créer.';
  }
}
/** D-550 : la fiche complète reprend les champs de la case, pas l'étiquette ni la phase. */
export const FULL_SHEET_BOARD = 'Donnez à la carte l’étiquette de ce tableau pour l’y voir.';
export const FULL_SHEET_GROUP = 'L’étiquette ou l’étape de cette ligne reste à choisir dans la fiche.';
