/**
 * Édition des documents attendus dans le Studio (SM-17, UC-09, §7, §17) : fonctions pures sur la définition, sans React ni appel au
 * noyau. Identifiants neufs jamais tirés d'un libellé (ARB-I-12) ; format 2 écrit par le serveur à l'enregistrement (`minimalForm`).
 *
 * Étape 1 (essais rouges) : signatures seulement.
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import type { Deliverable, PointLevel } from '../contracts/method-v2';

export interface DeliverablePatch {
  label?: string;
  description?: string | null;
  typeKey?: string;
  obligation?: 'required' | 'optional';
  /** Catégorie ; `null` : aucune. */
  category?: string | null;
  /** Point de la même étape qui le demande ; `null` : la sortie de l'étape (ou la clôture). */
  point?: string | null;
}

const todo = (): never => {
  throw new Error('SM-17 : non implémenté');
};

/** Sortes d'élément qui portent un document : celles qui ont le trait « document » ou « livrable », sinon toutes. */
export function documentTypes(_def: MethodDefinition): ObjectTypeDef[] {
  return todo();
}
/** Documents attendus d'une étape (`null` : fin du projet), dans l'ordre de la méthode. */
export function deliverablesAt(_def: MethodDefinition, _phaseKey: string | null): Deliverable[] {
  return todo();
}
/** Points qu'un document de l'étape peut citer : points de l'étape, et sa sortie si elle porte un identifiant. */
export function pointChoices(_def: MethodDefinition, _phaseKey: string): { id: string; label: string; level: PointLevel }[] {
  return todo();
}
export function addDeliverable(_def: MethodDefinition, _phaseKey: string | null): { def: MethodDefinition; deliverableId: string } | { refused: string } {
  return todo();
}
export function updateDeliverable(_def: MethodDefinition, _id: string, _patch: DeliverablePatch): { def: MethodDefinition } | { refused: string } {
  return todo();
}
export function removeDeliverable(_def: MethodDefinition, _id: string): { def: MethodDefinition } | { refused: string } {
  return todo();
}
export function addCategory(_def: MethodDefinition, _label: string): { def: MethodDefinition; categoryId: string } | { refused: string } {
  return todo();
}
export function renameCategory(_def: MethodDefinition, _id: string, _label: string): MethodDefinition {
  return todo();
}
/** Retire une catégorie ; les documents qui l'avaient n'en ont plus (`released` : leurs libellés). */
export function removeCategory(_def: MethodDefinition, _id: string): { def: MethodDefinition; released: string[] } {
  return todo();
}
