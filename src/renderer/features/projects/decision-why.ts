/**
 * Pourquoi « Validé » n'est pas proposé dans une fenêtre de décision (mandat D-288, tranche decision-motif, Demande D4 de s05 ;
 * UC-20). Fonction pure, sans appel : elle ne fait que reprendre ce que l'écran du jalon dit déjà.
 *
 * Une seule source de texte (CH-12) :
 * - la phrase du noyau quand l'approbation est réservée à un autre compte (`approval.reason`, même phrase que son refus) ;
 * - ce qui manque, par `missingTexts` (importée de la demande de décision, jamais recopiée) : prérequis non remplis tels que le noyau
 *   les rend, points obligatoires non décidés, autres manques déjà dits à l'écran (clôture : étapes non passées).
 *
 * Aucune ligne quand « Validé » est proposé : le motif ne s'affiche que lorsqu'il explique une décision absente. Les décisions
 * proposées restent celles de `pointKinds`, `exitKinds` et `closureKinds`, que cette fonction ne recalcule pas.
 */
import type { CheckResult, MilestoneApprovalView, MilestoneDecisionKind, PhaseOverview, PointOverview } from '../../../core/contracts/entities';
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
  /** Approbation réservée, vue par le compte de l'appel. */
  approval?: Pick<MilestoneApprovalView, 'canDecide' | 'reason'> | undefined;
}

/** Lignes du bloc « Pourquoi « Validé » n'est pas proposé » ; vide quand « Validé » est proposé ou que rien n'est à dire. */
export function decisionWhy(input: DecisionWhyInput): string[] {
  if (input.kinds.includes('approved')) return [];
  const out: string[] = [];
  if (input.approval && !input.approval.canDecide && input.approval.reason) out.push(input.approval.reason);
  out.push(...missingTexts({ checks: input.checks, missingPoints: input.missingPoints ?? [], extraMissing: input.extraMissing ?? [] }));
  return out;
}

/**
 * Motif de la fenêtre « Décider le point « … »… » : approbation réservée et prérequis du point (`kinds` : `pointKinds(p)`). Les
 * prérequis ne sont cités que s'ils arrêtent le point, selon l'aperçu du noyau (`canApprove`, toujours vrai pour un point « pour
 * information ») : aucune seconde règle (CH-12).
 */
export const pointWhy = (p: Pick<PointOverview, 'canApprove' | 'checks' | 'approval'>, kinds: readonly MilestoneDecisionKind[]): string[] =>
  decisionWhy({ kinds, checks: p.canApprove ? [] : p.checks, approval: p.approval });

/** Motif de la fenêtre « Décider le jalon… » : approbation réservée, prérequis et points obligatoires non décidés (`kinds` : `exitKinds(o)`). */
export const exitWhy = (o: Pick<PhaseOverview, 'checks' | 'missingPoints' | 'approval'>, kinds: readonly MilestoneDecisionKind[]): string[] =>
  decisionWhy({ kinds, checks: o.checks, missingPoints: o.missingPoints ?? [], approval: o.approval });

/** Titre du bloc (mêmes mots partout : point, jalon, clôture). */
export const DECISION_WHY_TITLE = 'Pourquoi « Validé » n’est pas proposé';
