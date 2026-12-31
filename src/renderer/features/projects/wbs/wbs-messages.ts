/** Textes de l'arbre du découpage (BAO-2, D-259) : un seul endroit, en français. */
import { plural } from '../../../components/text';

export const SWITCH_LABEL = 'Affichage de la liste';
export const SWITCH_LIST = 'Liste';
export const SWITCH_TREE = 'Arbre';
export const SWITCH_GALLERY = 'Galerie';
export const TREE_LABEL = 'Découpage du projet';
export const COL_NUMBER = 'N°';
export const COL_LOAD = 'Charge cumulée';
export const COL_DATES = 'Dates cumulées';
export const COL_PROGRESS = 'Avancement';
export const OUT_OF_FILTER = 'hors filtre';
export const SEEN_ONLY = 'Cumuls des éléments que vous voyez dans cette vue ; rien n’est écrit dans les champs.';
export const COPY_FLAT = 'Copie partielle : le découpage n’est pas transmis, l’arbre est à plat.';
export const KEYS_HELP =
  '↑ ↓ : ligne ; → déplier ; ← replier ; Entrée : ouvrir la fiche ; Alt + ↑ ou ↓ : ranger la ligne ; Alt + Maj + → : abaisser sous la ligne au-dessus ; Alt + Maj + ← : remonter d’un niveau. À la souris : glissez un titre.';
export const SORTED_ROWS = 'Un tri range les lignes. Cliquez l’en-tête trié jusqu’à enlever le tri, puis rangez-les.';
export const KEYS_HELP_READ = '↑ ↓ : ligne ; → déplier ; ← replier ; Entrée : ouvrir la fiche.';
export const UNDO = 'Annuler';
export const SECTION_TITLE = 'Découpage';
export const PARENT_LABEL = 'Parent';
export const PARENT_NONE = '(aucun : à la racine)';
/** Le lien est gardé tant que le parent peut être restauré. */
export const PARENT_GONE = 'parent supprimé';
export const CHILDREN_LABEL = 'Sous-éléments';
export const CHILDREN_NONE = 'Aucun sous-élément.';
export const ADD_CHILD = 'Ajouter un sous-élément';
/** Nom accessible du champ d'ajout (relance 2) : sans le mot « titre », que la fiche réserve à son propre champ « Titre ». */
export const ADD_CHILD_LABEL = 'Nouveau sous-élément';
/** Texte d'aide (placeholder) du même champ. */
export const ADD_CHILD_TITLE = 'Titre du sous-élément';

export const DETACHED_TEXT: Readonly<Record<string, string>> = {
  cycle: 'boucle reçue : rangé à la racine',
  parent_deleted: PARENT_GONE,
  parent_missing: 'parent introuvable',
  parent_outside: 'parent hors de cette vue',
};

export const movedText = (ref: string, parentRef: string | null): string =>
  parentRef ? `${ref} est maintenant sous ${parentRef}.` : `${ref} est maintenant à la racine.`;
export const addedText = (refs: readonly string[], parentRef: string): string => (refs.length === 1 ? `${refs[0]} créé sous ${parentRef}.` : `${refs.length} sous-éléments créés sous ${parentRef}.`);
/** Après « Annuler » d'un ajout. */
export const removedText = (n: number): string => (n === 0 ? 'Rien n’a été annulé.' : `C’est annulé : ${plural(n, 'sous-élément mis', 'sous-éléments mis')} à la corbeille.`);
export const undoneText = (ref: string): string => `Annulé : ${ref} est revenu à sa place.`;
export const undoRefusedText = (ref: string, why: string): string => `Impossible d’annuler pour ${ref} : ${why}`;
export const deleteChildrenText = (n: number): string =>
  n === 1 ? '1 sous-élément remontera à la racine (il garde son parent, qui pourra être restauré).' : `${n} sous-éléments remonteront à la racine (ils gardent leur parent, qui pourra être restauré).`;
