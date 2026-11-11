/** SM-23 — écran des scénarios (E10) : colonnes côte à côte. */
import type { MethodDefinition } from '../../../core/contracts/method';
import type { TrialScenario } from '../../../core/studio/trial';

export interface ScenarioActions {
  answer(id: string, key: string, value: unknown): void;
  add(): void;
  remove(id: string): void;
}

export function ScenarioCompare(_props: { def: MethodDefinition; scenarios: TrialScenario[]; actions: ScenarioActions }) {
  return null;
}
