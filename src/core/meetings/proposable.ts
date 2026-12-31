/**
 * Natures d'éléments qu'une réunion peut proposer (UC-33 ; mandat D-288, tranche atelier-exigence, suite de S16) : une action
 * (trait `action`), une décision (trait `decision`), une exigence, un risque (trait `risk`) ou une réserve (D-1407). Règle partagée
 * par la partie locale de l'application (`meetings.createProposal`, `meetings.checkProposal`) et l'écran (`ProposalDialog`, panneau
 * des sondages de la réunion).
 *
 * L'exigence n'a pas de trait : son type est celui que la méthode DÉCLARE dans le rôle « Exigences » de « Recette et qualité »
 * (`modules.quality.requirements.typeKey`), comme la matrice de traçabilité. Aucun nom de type n'est codé ici. Sans rôle déclaré
 * (ou bloc invalide), aucune exigence n'est proposable. La réserve suit la même règle : le type déclaré par « Réserves et visites »
 * (`modules.visits.reserves.typeKey`), et celui des réserves de « Recette et qualité » (`modules.quality.reserves.typeKey`).
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { resolveQualityConfig } from '../quality/config';
import { resolveVisitsConfig } from '../visits/config';

export type ProposalNature = 'action' | 'decision' | 'requirement' | 'risk' | 'reserve';

/** Ordre d'affichage des natures. */
export const PROPOSAL_NATURES: readonly ProposalNature[] = ['action', 'decision', 'requirement', 'risk', 'reserve'];

/** Article et nom de chaque nature, pour les libellés (« Proposer une action »). */
export const PROPOSAL_NATURE_WORDS: Record<ProposalNature, string> = {
  action: 'une action',
  decision: 'une décision',
  requirement: 'une exigence',
  risk: 'un risque',
  reserve: 'une réserve',
};

const notMeeting = (def: MethodDefinition, key: string | undefined): string | null => {
  const type = key ? def.objectTypes.find((t) => t.key === key) : undefined;
  return type && !type.traits.includes('meeting') ? type.key : null;
};

/** Type que la méthode déclare dans le rôle « Exigences » ; `null` sans déclaration valide ou si ce type est une réunion. */
export function requirementTypeKey(def: MethodDefinition): string | null {
  return notMeeting(def, resolveQualityConfig(def).config?.requirements?.typeKey);
}

/** Types qui portent les réserves : celles des visites, et celles de la recette. Vide sans déclaration valide. */
export function reserveTypeKeys(def: MethodDefinition): string[] {
  const keys = [resolveVisitsConfig(def).config?.reserves.typeKey, resolveQualityConfig(def).config?.reserves?.typeKey];
  return [...new Set(keys.map((k) => notMeeting(def, k)).filter((k) => k !== null))];
}

interface DeclaredTypes {
  requirement: string | null;
  reserves: string[];
}
const declaredTypes = (def: MethodDefinition): DeclaredTypes => ({ requirement: requirementTypeKey(def), reserves: reserveTypeKeys(def) });

const naturesWith = (declared: DeclaredTypes, type: ObjectTypeDef): ProposalNature[] =>
  PROPOSAL_NATURES.filter((n) => {
    if (n === 'requirement') return type.key === declared.requirement;
    if (n === 'reserve') return declared.reserves.includes(type.key);
    return type.traits.includes(n);
  });

/** Natures que porte un type (souvent une seule ; aucune : non proposable par une réunion). */
export function proposalNatures(def: MethodDefinition, type: ObjectTypeDef): ProposalNature[] {
  return naturesWith(declaredTypes(def), type);
}

/**
 * Types qu'une réunion peut proposer, rangés par nature (actions, décisions, exigences, risques, réserves ; ordre de la méthode à
 * l'intérieur) : le premier, présélectionné par la fenêtre, reste une action. Avec `natures`, seulement les types de ces natures ; un
 * type d'exigence qui serait aussi une décision n'est pas offert depuis une synthèse de sondage : un vote n'est pas une décision.
 */
export function proposableTypes(def: MethodDefinition, natures: readonly ProposalNature[] = PROPOSAL_NATURES): ObjectTypeDef[] {
  const declared = declaredTypes(def);
  const rank = (t: ObjectTypeDef) => Math.min(...naturesWith(declared, t).map((n) => PROPOSAL_NATURES.indexOf(n)));
  return def.objectTypes
    .filter((t) => {
      const own = naturesWith(declared, t);
      return own.some((n) => natures.includes(n)) && (natures.includes('decision') || !own.includes('decision'));
    })
    .map((t, i) => ({ t, i, r: rank(t) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.t);
}

/** Parmi `natures`, celles qui ont au moins un type dans la méthode (ordre d'affichage). */
export function offeredNatures(def: MethodDefinition, natures: readonly ProposalNature[]): ProposalNature[] {
  const declared = declaredTypes(def);
  const present = new Set(proposableTypes(def, natures).flatMap((t) => naturesWith(declared, t)));
  return PROPOSAL_NATURES.filter((n) => natures.includes(n) && present.has(n));
}

/** « une action », « une action ou une exigence », « une action, une décision ou une exigence ». */
export function naturesPhrase(natures: readonly ProposalNature[]): string {
  const words = PROPOSAL_NATURES.filter((n) => natures.includes(n)).map((n) => PROPOSAL_NATURE_WORDS[n]);
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} ou ${words[words.length - 1]}`;
}
