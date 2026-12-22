/**
 * Pourquoi « Validé » n'est pas proposé dans une fenêtre de décision (mandat D-288, tranche decision-motif, Demande D4 de s05 ;
 * UC-20). Fonction pure, sans appel : elle ne fait que reprendre ce que l'écran du jalon dit déjà.
 *
 * Une seule source de texte (CH-12) : `missingTexts`, importée de la demande de décision : prérequis non remplis tels que le noyau les
 * rend, points obligatoires non décidés, autres manques déjà dits à l'écran (clôture : étapes non passées).
 *
 * Aucune ligne quand « Validé » est proposé : le motif ne s'affiche que lorsqu'il explique une décision absente. Les décisions
 * proposées restent celles de `pointKinds`, `exitKinds` et `closureKinds`, que cette fonction ne recalcule pas.
 */
import type { CheckResult, MilestoneDecisionKind, PhaseOverview, PointOverview } from '../../../core/contracts/entities';
import { missingTexts } from './DecisionRequestDialog';

export interface DecisionWhyInput {
  /** Décisions proposées dans la fenêtre (déjà calculées par l'écran). */
  kinds: readonly MilestoneDecisionKind[];
  /** Prérequis du point, du jalon ou de la clôture, tels que le noyau les a rendus. */
  checks: readonly CheckResult[];
  /** Points obligatoires encore à décider (sortie d'étape seulement). */
  missingPoints?: readonly { label: string }[];
  /** Autres manques que l'écran dit déjà hors des prérequis (clôture : `PHASES_FIRST_NOTE`). */
  extraMissing?: readonly string[];
}

/** Lignes du bloc « Pourquoi « Validé » n'est pas proposé » ; vide quand « Validé » est proposé ou que rien n'est à dire. */
export function decisionWhy(input: DecisionWhyInput): string[] {
  if (input.kinds.includes('approved')) return [];
  return missingTexts({ checks: input.checks, missingPoints: input.missingPoints ?? [], extraMissing: input.extraMissing ?? [] });
}

/**
 * Motif de la fenêtre « Décider le point « … »… » : prérequis du point (`kinds` : `pointKinds(p)`). Les
 * prérequis ne sont cités que s'ils arrêtent le point, selon l'aperçu du noyau (`canApprove`, toujours vrai pour un point « pour
 * information ») : aucune seconde règle (CH-12).
 */
export const pointWhy = (p: Pick<PointOverview, 'canApprove' | 'checks'>, kinds: readonly MilestoneDecisionKind[]): string[] =>
  decisionWhy({ kinds, checks: p.canApprove ? [] : p.checks });

/** Motif de la fenêtre « Décider le jalon… » : prérequis et points obligatoires non décidés (`kinds` : `exitKinds(o)`). */
export const exitWhy = (o: Pick<PhaseOverview, 'checks' | 'missingPoints'>, kinds: readonly MilestoneDecisionKind[]): string[] =>
  decisionWhy({ kinds, checks: o.checks, missingPoints: o.missingPoints ?? [] });

/** Titre du bloc (mêmes mots partout : point, jalon, clôture). */
export const DECISION_WHY_TITLE = 'Pourquoi « Validé » n’est pas proposé';
