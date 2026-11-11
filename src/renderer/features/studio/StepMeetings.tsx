/** Réunions attendues d'une étape (SM-20) : squelette à ce commit (essais rouges d'abord). */
import type { MethodDefinition } from '../../../core/contracts/method';

export interface StepMeetingsProps {
  def: MethodDefinition;
  stepKey: string | null;
  canEdit: boolean;
  onChange: (def: MethodDefinition) => void;
}

export function StepMeetings(_props: StepMeetingsProps): null {
  return null;
}
