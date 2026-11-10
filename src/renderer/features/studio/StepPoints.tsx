/**
 * Points de validation d'une étape dans le Studio (SM-14, D-139 Q-VALIDATIONS) : plusieurs par étape, deux niveaux
 * (« Pour information », « Obligatoire »), exception justifiée réglée point par point, couleur de l'étape toujours nommée.
 */
import type { MethodDefinition } from '../../../core/contracts/method';

export function StepPoints(_props: { def: MethodDefinition; stepKey: string; canEdit: boolean; onChange: (def: MethodDefinition) => void }) {
  return null;
}
