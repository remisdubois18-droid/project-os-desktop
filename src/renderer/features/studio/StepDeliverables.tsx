/**
 * Documents attendus d'une étape (ou de la fin du projet) dans le Studio (SM-17, §7, §17).
 *
 * Étape 1 (essais rouges) : signature seulement, rend `null`.
 */
import type { MethodDefinition } from '../../../core/contracts/method';

export function StepDeliverables(_props: { def: MethodDefinition; stepKey: string | null; canEdit: boolean; onChange: (def: MethodDefinition) => void }) {
  return null;
}
