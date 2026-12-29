/**
 * Ce qu'une version plus récente de la méthode apporte à un écran du projet (relecture de la version 2) : un projet déjà créé garde sa
 * version, et l'écran dit pourquoi un geste annoncé n'y est pas. Fonctions pures ; rien n'est proposé pour ce que le projet règle déjà.
 */
import type { MethodDefinition } from '../contracts/method';
import { resolveChangesConfig } from '../changes/config';
import { resolveDeliverablesConfig } from '../deliverables/config';
import { resolveFinanceConfig } from '../finance/config';
import { compareSemver } from '../domain/semver';
import { resolveProcurementConfig } from '../procurement/config';
import { resolveQualityConfig } from '../quality/config';
import { resolveRaidConfig } from '../raid/config';
import { resolveRisksConfig } from '../risks/config';

export type SettingScreen = 'budget' | 'raid' | 'decisions' | 'changes' | 'deliverables' | 'procurement' | 'quality';

const budget = (d: MethodDefinition) => resolveFinanceConfig(d).config?.budget;
const risk = (d: MethodDefinition) => resolveRisksConfig(d).config?.types ?? [];
const decision = (d: MethodDefinition) => resolveRaidConfig(d).config?.decisions ?? [];
const change = (d: MethodDefinition) => resolveChangesConfig(d).config?.types ?? [];
const pieces = (d: MethodDefinition) => resolveProcurementConfig(d).config?.pieces ?? [];
const quality = (d: MethodDefinition) => resolveQualityConfig(d).config;
const dueDecision = (d: MethodDefinition) => d.objectTypes.some((t) => t.traits.includes('decision') && t.roles?.due) || decision(d).some((x) => x.dueField);

/** Par écran : ce qu'on y gagne, dans les mots de l'écran, et la façon de savoir si une méthode le règle. */
const SETTINGS: Record<SettingScreen, readonly (readonly [string, (d: MethodDefinition) => boolean])[]> = {
  budget: [
    ['les virements entre lignes', (d) => !!budget(d)?.transfers],
    ['la réserve pour imprévus', (d) => (budget(d)?.reserveCategories ?? []).length > 0],
    ['la date de paiement prévue', (d) => (budget(d)?.types ?? []).some((t) => t.plannedDateField)],
  ],
  raid: [
    ['les opportunités', (d) => risk(d).some((t) => t.natureField && t.opportunityOption)],
    ['le coût probable et la réserve conseillée', (d) => risk(d).some((t) => t.costField && t.probabilityPercents)],
    ['la revue des risques', (d) => (resolveRaidConfig(d).config?.riskReviews ?? []).length > 0],
  ],
  decisions: [
    ['la date limite', dueDecision],
    ['la date de relecture', (d) => decision(d).some((t) => t.reviewField)],
    ['les options étudiées', (d) => decision(d).some((t) => t.optionsField)],
  ],
  changes: [
    ['la personne qui décide', (d) => change(d).some((t) => t.deciderField)],
    ['l’urgence', (d) => change(d).some((t) => t.urgencyField)],
    ['la date de réponse', (d) => change(d).some((t) => t.dueField)],
  ],
  procurement: [
    ['le motif du choix d’une offre', (d) => pieces(d).some((p) => p.choiceReasonField)],
    ['l’accord avant la commande', (d) => pieces(d).some((p) => p.pendingStates)],
    ['le « bon à payer » et l’échéance des factures', (d) => pieces(d).some((p) => p.dueField)],
    ['les réceptions', (d) => (resolveProcurementConfig(d).config?.receiptLines ?? []).length > 0],
    ['le matériel remis', (d) => (resolveProcurementConfig(d).config?.equipment ?? []).length > 0],
  ],
  quality: [
    ['la matrice de traçabilité', (d) => !!quality(d)?.requirements && !!quality(d)?.tests],
    ['les anomalies', (d) => !!quality(d)?.anomalies],
    ['les campagnes', (d) => !!quality(d)?.campaigns],
  ],
  deliverables: [
    ['la remise et la validation', (d) => (resolveDeliverablesConfig(d).config?.types ?? []).some((t) => t.submittedState)],
    ['la personne qui valide', (d) => (resolveDeliverablesConfig(d).config?.types ?? []).some((t) => t.acceptorField)],
  ],
};

/** Ce que `latest` règle sur cet écran et que `current` ne règle pas ; vide si ce n'est pas une version plus récente de la même méthode. */
export function newerSettings(screen: SettingScreen, current: MethodDefinition, latest: MethodDefinition): string[] {
  if (latest.key !== current.key || compareSemver(latest.version, current.version) <= 0) return [];
  return SETTINGS[screen].filter(([, has]) => has(latest) && !has(current)).map(([label]) => label);
}
