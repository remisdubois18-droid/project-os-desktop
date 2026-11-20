/**
 * Types du point d'extension « échéances des modules » du centre « Rappels » (BAO-11, étape 4). Fichier sans dépendance sur
 * le calcul des rappels ni sur un module : un module écrit son aide avec ces types, `compute.ts` tient la liste fermée
 * `MODULE_DEADLINES`. Aucun cycle d'import.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { CalendarOfPerson } from './work';

/** Échéance rendue par l'aide d'un module : l'élément, sa date (`null` : sans date) et le titre de la ligne. */
export interface ModuleDeadline {
  item: Item;
  date: string | null;
  title: string;
}

/**
 * Aide pure « échéances des modules » : la définition, les éléments du projet (ni supprimés, ni copiés), la date du jour et le
 * calendrier des rappels du projet (`null` : jours non lus). Le groupe, le projet, l'écart et le compte en jours de travail sont posés par
 * `computeReminders` (une seule règle) ; un élément déjà placé dans un groupe précédent, ou par une aide précédente, n'y revient pas.
 */
export type ModuleDeadlineHelper = (definition: MethodDefinition, items: readonly Item[], today: string, calOf: CalendarOfPerson | null) => ModuleDeadline[];

/**
 * Entrée de la liste fermée : l'aide et le droit de lecture qu'elle exige (nom d'une méthode du catalogue des droits). Sans ce droit
 * dans le projet, l'aide n'est pas appelée : ses échéances ne sortent ni en ligne ni en nombre (centre et notification de bureau).
 */
export interface ModuleDeadlineEntry {
  needs: string;
  helper: ModuleDeadlineHelper;
}
