/**
 * Découpage du projet (BAO-2, D-259, UC-16) : un élément peut avoir un parent dans le même projet (`Item.parentId`).
 * Règle unique du cycle et de la profondeur (CH-12), employée par le service (`core/items.ts`) et par l'écran.
 *
 * Fonctions pures, sans importation : le service lit la chaîne des parents et la hauteur du sous-arbre par SQL, puis
 * passe ces valeurs ici ; l'écran les tire des éléments qu'il a lus.
 */

/** Nombre de niveaux au plus (décision de la coordination, moment A de D-259). La racine est le niveau 1. */
export const WBS_MAX_DEPTH = 10;

export const WBS_DEPTH_MESSAGE = `Trop de niveaux : ${WBS_MAX_DEPTH} au plus.`;

export function wbsCycleMessage(parentRef: string, itemRef: string): string {
  return `Boucle : ${parentRef} est déjà un sous-élément de ${itemRef}.`;
}

export interface ParentMoveInput {
  /** Élément déplacé (ou à créer : un identifiant que personne ne porte encore). */
  itemId: string;
  itemRef: string;
  /** Parent choisi. */
  parentId: string;
  parentRef: string;
  /**
   * Ancêtres du parent choisi, du plus proche au plus lointain, sans le parent lui-même. La lecture s'arrête au premier
   * élément sans parent, à un identifiant déjà vu (données fausses) ou après `WBS_MAX_DEPTH` tours : une chaîne plus longue
   * que `WBS_MAX_DEPTH - 1` dit à elle seule que la profondeur est dépassée.
   */
  ancestorsOfParent: readonly string[];
  /** Hauteur du sous-arbre de l'élément déplacé, lui compris : 1 pour un élément sans enfant (toujours 1 à la création). */
  subtreeHeight: number;
}

export type ParentMoveVerdict = { ok: true; level: number } | { ok: false; reason: 'self' | 'cycle' | 'depth'; message: string };

/**
 * Jugement d'un parent : refus si l'élément serait son propre parent, si le parent choisi est un de ses descendants (cycle),
 * ou si le niveau le plus bas de la branche déplacée dépasserait `WBS_MAX_DEPTH`. `level` : niveau de l'élément sous ce parent.
 */
export function judgeParentMove(input: ParentMoveInput): ParentMoveVerdict {
  if (input.parentId === input.itemId) return { ok: false, reason: 'self', message: 'Un élément ne peut pas être son propre parent.' };
  if (input.ancestorsOfParent.includes(input.itemId)) return { ok: false, reason: 'cycle', message: wbsCycleMessage(input.parentRef, input.itemRef) };
  const parentLevel = 1 + input.ancestorsOfParent.length;
  const level = parentLevel + 1;
  const deepest = parentLevel + Math.max(1, input.subtreeHeight);
  if (deepest > WBS_MAX_DEPTH) return { ok: false, reason: 'depth', message: WBS_DEPTH_MESSAGE };
  return { ok: true, level };
}
