/** Mot « Jalon » sur la pastille du calendrier d'un élément de trait `milestone` (BAO-26, étape 2). Rien pour un autre élément. */
import type { MethodDefinition } from '../../../../core/contracts/method';
import { isPointMilestone, MILESTONE_WORD } from './milestone-marks';

export function MilestoneWord({ def, typeKey }: { def: MethodDefinition; typeKey: string }) {
  if (!isPointMilestone(def, typeKey)) return null;
  return (
    <span className="milestone-word" data-milestone="true">
      {MILESTONE_WORD}{' '}
    </span>
  );
}
