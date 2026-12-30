/**
 * Textes d'insertion, de déplacement et de glisser des colonnes (T6a, UC-16, UC-37) : une seule source, en français clair.
 * Un nom de colonne cité est coupé par `cutColumnName` (idempotent, jamais une troncature à la main).
 */
import { cutColumnName } from '../../../../core/domain/board';
import { ordinalFr } from '../../../../core/domain/board-arrange';

export const INSERT_LEFT_ENTRY = 'Ajouter une colonne à gauche…';
export const INSERT_RIGHT_ENTRY = 'Ajouter une colonne à droite…';
export const MOVE_LEFT_ENTRY = 'Déplacer à gauche';
export const MOVE_RIGHT_ENTRY = 'Déplacer à droite';

export const insertTitle = (side: 'before' | 'after', anchor: string): string => `Ajouter une colonne à ${side === 'before' ? 'gauche' : 'droite'} de « ${cutColumnName(anchor)} »`;
export const INSERT_FIELD = 'Nom de la colonne';
export const INSERT_SUBMIT = 'Ajouter';
export const INSERT_CANCEL = 'Annuler';

/** Nom accessible de l'en-tête (cible du focus et du clavier) : le nom et la place. */
export const headerName = (column: string, position: number, total: number): string => `Colonne « ${cutColumnName(column)} », ${ordinalFr(position)} sur ${total}`;
export const HEADER_HINT = 'Alt + Maj + flèche gauche ou droite déplace la colonne. Sur une carte, Alt + flèche déplace la carte.';
/** Annonce après un déplacement ou une insertion. */
export const columnPlace = (column: string, position: number, total: number): string => `Colonne « ${cutColumnName(column)} » : ${ordinalFr(position)} sur ${total}`;
export const columnInserted = (column: string, side: 'before' | 'after', anchor: string): string =>
  `Colonne « ${cutColumnName(column)} » ajoutée à ${side === 'before' ? 'gauche' : 'droite'} de « ${cutColumnName(anchor)} ».`;
/** La première colonne change : l'ancienne première garde les cartes sans colonne. */
export const keptAsIntake = (column: string): string => `« ${cutColumnName(column)} » reste la colonne des cartes nouvelles : aucune carte n’a changé de colonne.`;
export const NO_EDGE_LEFT = 'Cette colonne est déjà la première.';
export const NO_EDGE_RIGHT = 'Cette colonne est déjà la dernière.';
/** Un réglage a été fait, puis le geste a échoué : l'état visible est celui d'avant, la colonne des cartes nouvelles est devenue un choix. */
export const arrangeFailedAfterIntake = (column: string, reason: string): string => `La colonne n’a pas été placée : ${reason} « ${cutColumnName(column)} » reste la colonne des cartes nouvelles ; les cartes n’ont pas bougé.`;
export const arrangeFailed = (reason: string): string => `La colonne n’a pas été placée : ${reason}`;
/** Le geste a échoué après le premier réglage : une autre colonne reçoit maintenant les cartes nouvelles, à rétablir par son menu. */
export const arrangeFailedIntakeMoved = (received: string, wanted: string, reason: string): string =>
  `La colonne n’a pas été placée : ${reason} Les cartes n’ont pas bougé, mais « ${cutColumnName(received)} » reçoit maintenant les cartes nouvelles : choisissez « ${cutColumnName(wanted)} » dans son menu pour la rétablir.`;
/** La colonne insérée a été créée, mais elle n'a pas pu être placée : elle est restée à la fin du tableau. */
export const insertedAtEnd = (column: string): string => `La colonne « ${cutColumnName(column)} » a été ajoutée, mais elle est à la fin du tableau.`;
