/** SM-25 — squelette (essais rouges d'abord) : le corps est écrit au commit suivant. */
import type { WizardAnswers } from '../../../core/studio/wizard-model';
import type { GuidedApi } from './guided-flow';

const todo = (): never => {
  throw new Error('SM-25 : non écrit');
};
export const WIZARD_PAGE_COUNT = 7;
export const WIZARD_PAGE_TITLES: readonly string[] = [];
export const pageLabel = (_page: number): string => todo();
export const nextPage = (_page: number): number => todo();
export const previousPage = (_page: number): number => todo();
export const pageProblem = (_a: WizardAnswers, _page: number): string | null => todo();
export const tryProblem = (_a: WizardAnswers, _page: number): string | null => todo();
export const createWizardMethod = (_api: GuidedApi, _a: WizardAnswers, _keyOf: (name: string, taken: readonly string[]) => string): Promise<{ key: string; version: string }> => todo();
