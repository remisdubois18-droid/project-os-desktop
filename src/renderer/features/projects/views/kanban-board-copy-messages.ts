/**
 * Textes de « Copier le tableau » (T9b, UC-04, UC-05, UC-37) : une seule source, en français clair. « Seulement la structure » est proposé d'abord ;
 * « Le tableau avec ses cartes » suit les règles de la copie d'une carte décidées par T5 (jamais une règle à part). Chaque phrase est comparée au
 * comportement par un essai (`t9-copie-api`, `t9-copie-textes`). Un nom cité est coupé par une fonction idempotente (`cutName`).
 */
import { cutName, BOARD_COPY_CARDS_MAX } from '../../../../core/domain/board-copy';
import type { BoardCopyResult } from './board-copy-run';
import { plural } from '../../../../core/domain/text';

export const BOARD_COPY_ENTRY = 'Copier le tableau…';
export const BOARD_COPY_TITLE = 'Copier le tableau';
export const BOARD_COPY_NAME_FIELD = 'Nom du nouveau tableau';
export const BOARD_COPY_CHOICE = 'Que copier ?';
export const BOARD_COPY_STRUCTURE = 'Seulement la structure';
export const BOARD_COPY_STRUCTURE_HELP = 'Les colonnes, les limites de cartes, les étiquettes et les modèles de carte.';
export const BOARD_COPY_WITH_CARDS = `Le tableau avec ses cartes (jusqu’à ${BOARD_COPY_CARDS_MAX})`;
export const BOARD_COPY_SUBMIT = 'Copier';
export const BOARD_COPY_CANCEL = 'Annuler';
export const BOARD_COPY_STOP = 'Arrêter';
export const BOARD_COPY_OPEN = 'Ouvrir la copie';
export const BOARD_COPY_CLOSE = 'Fermer';

/** Ce qui est dit avant le clic, et qui est vrai (comparé par `t9-copie-api`). */
export const BOARD_COPY_PROMISES: readonly string[] = [
  'Les cartes archivées ne sont pas copiées.',
  'Les commentaires, les pièces jointes et la marque « Terminé » ne sont pas copiés.',
  'Les dates sont reprises : changez-les si besoin. Les contraintes de date et les dates limites aussi.',
  'Les cases à cocher sont décochées, sans responsable ni échéance.',
  'Les couvertures, les affichages gardés, les couleurs, les consignes et les minimums des colonnes ne sont pas copiés.',
  'Les boutons et les répétitions ne sont pas copiés.',
  'Le tableau d’origine n’est pas modifié.',
];
export const boardCopyWhyNoCards = (n: number): string => `Ce tableau compte ${n} cartes : on en copie ${BOARD_COPY_CARDS_MAX} au plus. Copiez seulement la structure.`;
export const BOARD_COPY_NAME_REQUIRED = 'Donnez un nom au nouveau tableau.';
export const BOARD_COPY_NAME_TOO_LONG = 'Ce nom est trop long : 200 signes au plus.';

export const boardCopyProgress = (done: number, total: number): string => `Copie en cours : ${done} cartes sur ${total}`;
export const BOARD_COPY_STEP: Record<string, string> = {
  project: 'Copie en cours : création du tableau',
  columns: 'Copie en cours : colonnes',
  limits: 'Copie en cours : limites de cartes',
  labels: 'Copie en cours : étiquettes',
  templates: 'Copie en cours : modèles de carte',
  intake: 'Copie en cours : colonne des cartes nouvelles',
};

/** Phrase finale : dit exactement ce qui est fait et ce qui ne l'est pas. */
export function boardCopyOutcome(r: BoardCopyResult, name: string): string {
  const shown = cutName(r.project?.name ?? name, 60);
  if (r.project === null && r.rolledBack && r.stopped) return 'La copie est arrêtée : rien n’a été créé.';
  if (r.project === null) return `Le tableau n’a pas été créé${r.failure ? ` : ${r.failure.message}` : '.'} Rien n’a été écrit.`;
  if (r.complete) {
    const parts = [plural(r.columnsDone, 'colonne', 'colonnes'), plural(r.labelsDone, 'étiquette', 'étiquettes'), plural(r.templatesDone, 'modèle de carte', 'modèles de carte')];
    if (r.cardsTotal > 0) parts.push(plural(r.cardsDone, 'carte', 'cartes'));
    return `Le tableau « ${shown} » est créé : ${parts.join(', ')}.`;
  }
  const why = r.failure ? ` ${r.failure.message}` : '';
  if (r.cardsTotal > 0) return `La copie n’est pas finie : ${r.cardsDone} cartes sur ${r.cardsTotal} sont faites.${why} Le tableau « ${shown} » existe : ouvrez-le pour le compléter ou le supprimer.`;
  return `La copie n’est pas finie.${why} Le tableau « ${shown} » existe : ouvrez-le pour le compléter ou le supprimer.`;
}
