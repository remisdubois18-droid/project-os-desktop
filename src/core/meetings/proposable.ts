/**
 * Natures d'éléments qu'une réunion peut proposer (UC-33 ; mandat D-288, tranche atelier-exigence, suite de S16) : une action
 * (trait `action`), une décision (trait `decision`) ou une exigence. Règle partagée par la partie locale de l'application
 * (`meetings.createProposal`, `meetings.checkProposal`) et l'écran (`ProposalDialog`, panneau des sondages de la réunion).
 *
 * L'exigence n'a pas de trait : son type est celui que la méthode DÉCLARE dans le rôle « Exigences » de « Recette et qualité »
 * (`modules.quality.requirements.typeKey`), comme la matrice de traçabilité. Aucun nom de type n'est codé ici. Sans rôle déclaré
 * (ou bloc invalide), aucune exigence n'est proposable : actions et décisions seulement, comme avant.
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { resolveQualityConfig } from '../quality/config';

export type ProposalNature = 'action' | 'decision' | 'requirement';

/** Ordre d'affichage des natures. */
export const PROPOSAL_NATURES: readonly ProposalNature[] = ['action', 'decision', 'requirement'];

/** Article et nom de chaque nature, pour les libellés (« Proposer une action »). */
export const PROPOSAL_NATURE_WORDS: Record<ProposalNature, string> = {
  action: 'une action',
  decision: 'une décision',
  requirement: 'une exigence',
};

/** Type que la méthode déclare dans le rôle « Exigences » ; `null` sans déclaration valide ou si ce type est une réunion. */
export function requirementTypeKey(def: MethodDefinition): string | null {
  const key = resolveQualityConfig(def).config?.requirements?.typeKey;
  if (!key) return null;
  const type = def.objectTypes.find((t) => t.key === key);
  return type && !type.traits.includes('meeting') ? key : null;
}

const naturesWith = (requirement: string | null, type: ObjectTypeDef): ProposalNature[] =>
  PROPOSAL_NATURES.filter((n) => (n === 'requirement' ? type.key === requirement : type.traits.includes(n)));

/** Natures que porte un type (souvent une seule ; aucune : non proposable par une réunion). */
export function proposalNatures(def: MethodDefinition, type: ObjectTypeDef): ProposalNature[] {
  return naturesWith(requirementTypeKey(def), type);
}

/**
 * Types qu'une réunion peut proposer, rangés par nature (actions, puis décisions, puis exigences ; ordre de la méthode à
 * l'intérieur) : le premier, présélectionné par la fenêtre, reste une action. Avec `natures`, seulement les types dont **toutes**
 * les natures sont demandées : un type d'exigence qui serait aussi une décision n'est pas offert depuis une synthèse de sondage.
 */
export function proposableTypes(def: MethodDefinition, natures: readonly ProposalNature[] = PROPOSAL_NATURES): ObjectTypeDef[] {
  const requirement = requirementTypeKey(def);
  const rank = (t: ObjectTypeDef) => Math.min(...naturesWith(requirement, t).map((n) => PROPOSAL_NATURES.indexOf(n)));
  return def.objectTypes
    .filter((t) => {
      const own = naturesWith(requirement, t);
      return own.length > 0 && own.every((n) => natures.includes(n));
    })
    .map((t, i) => ({ t, i, r: rank(t) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.t);
}

/** Parmi `natures`, celles qui ont au moins un type dans la méthode (ordre d'affichage). */
export function offeredNatures(def: MethodDefinition, natures: readonly ProposalNature[]): ProposalNature[] {
  const requirement = requirementTypeKey(def);
  const present = new Set(proposableTypes(def, natures).flatMap((t) => naturesWith(requirement, t)));
  return PROPOSAL_NATURES.filter((n) => natures.includes(n) && present.has(n));
}

/** « une action », « une action ou une exigence », « une action, une décision ou une exigence ». */
export function naturesPhrase(natures: readonly ProposalNature[]): string {
  const words = PROPOSAL_NATURES.filter((n) => natures.includes(n)).map((n) => PROPOSAL_NATURE_WORDS[n]);
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} ou ${words[words.length - 1]}`;
}
