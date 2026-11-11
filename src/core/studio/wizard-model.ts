/** SM-25 — squelette (essais rouges d'abord) : le corps est écrit au commit suivant. */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import type { ObligationEffectKind } from '../contracts/method-v2';

export interface WizardItem {
  label: string;
  /** Position de l'étape dans la liste des étapes ; `null` : la fin du projet. */
  step: number | null;
  required: boolean;
}
export type WizardTemplateKey = 'criticite' | 'type' | 'budget' | 'fournisseur' | 'donnees_personnelles' | 'point';
export interface WizardRule {
  template: WizardTemplateKey;
  /** `deliverable:‹position›` ou `meeting:‹position›` (positions dans les pages 4 et 5) ; vide : pas encore choisi. */
  target: string;
  effect: ObligationEffectKind;
}
export interface WizardAnswers {
  name: string;
  appliesTo: string;
  stepsText: string;
  validations: Record<number, string>;
  documents: WizardItem[];
  meetings: WizardItem[];
  levelsText: string;
  rules: WizardRule[];
}
export interface WizardTemplateOffer {
  key: WizardTemplateKey;
  label: string;
  help: string;
  available: boolean;
  why?: string;
}

const todo = (): never => {
  throw new Error('SM-25 : non écrit');
};
export const emptyWizardAnswers = (): WizardAnswers => ({ name: '', appliesTo: '', stepsText: '', validations: {}, documents: [], meetings: [], levelsText: '', rules: [] });
export const wizardSteps = (_a: WizardAnswers): string[] => todo();
export const wizardLevels = (_a: WizardAnswers): string[] => todo();
export const validateWizard = (_a: WizardAnswers): Issue[] => todo();
export const buildWizardDefinition = (_a: WizardAnswers): MethodDefinition => todo();
export const availableRuleTemplates = (_a: WizardAnswers): WizardTemplateOffer[] => todo();
