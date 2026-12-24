/**
 * Rubrique d'un type d'élément (D-275, D-535) : la première de cette liste dont le type porte le trait, sinon « Autres éléments ». L'ordre
 * est celui de la conception validée des droits simples ; le changer déplace des types d'une rubrique à l'autre chez tous les membres.
 */
import type { Trait } from '../../contracts/method';
import { TEAM_RUBRICS, type TeamRubric } from '../profiles';

const RUBRIC_OF_TRAIT: readonly (readonly [Trait, TeamRubric])[] = [
  ['meeting', 'reunions'],
  ['document', 'documents'],
  ['decision', 'decisions'],
  ['action', 'taches'],
  ['risk', 'risques'],
  ['cost', 'budget'],
  ['change', 'decisions'],
  ['deliverable', 'documents'],
  ['milestone', 'pilotage'],
];

export function rubricOfTraits(traits: readonly string[]): TeamRubric {
  return RUBRIC_OF_TRAIT.find(([trait]) => traits.includes(trait))?.[1] ?? 'autres';
}

/** Les rubriques qui portent des éléments : toutes, sauf Temps. Un geste qui peut toucher n'importe quel élément les demande toutes. */
export const ELEMENT_RUBRICS: readonly TeamRubric[] = TEAM_RUBRICS.filter((r) => r !== 'temps');
