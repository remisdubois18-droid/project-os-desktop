/** Sortie d'une étape et clôture du projet, partagées par les réglages avancés et par le panneau du schéma (D-764). */
import { withClosure, withExit } from '../../../core/studio/milestone-editing';
import { MilestoneEditor } from './MilestoneEditor';
import { StepRoleField, withStep, type StepFieldProps } from './StepFields';
import { MilestoneApprovalControls } from './StepPanel';

/** Rôle décideur de la sortie, puis son approbation. */
export function StepExitDecider({ def, index: i, onChange }: StepFieldProps) {
  const p = def.phases[i];
  if (!p) return null;
  return (
    <>
      <StepRoleField def={def} index={i} as="decider" onChange={onChange} />
      <MilestoneApprovalControls def={def} milestone={p.exit} target={{ kind: 'exit', phaseKey: p.key }} base={['phases', i, 'exit']} name={`du jalon de l’étape ${i + 1}`} onChange={onChange} />
    </>
  );
}

/** Jalon de sortie de l'étape : libellé, prérequis, exception. */
export function StepExit({ def, index: i, onChange }: StepFieldProps) {
  const p = def.phases[i];
  if (!p) return null;
  return <MilestoneEditor def={def} milestone={p.exit} phase={p} base={['phases', i, 'exit']} title={`Jalon de sortie de l’étape ${i + 1}`} onChange={(exit) => onChange(withStep(def, i, (x) => withExit(x, exit)))} />;
}

/** Jalon de clôture du projet. */
export function ProjectClosure({ def, onChange }: Pick<StepFieldProps, 'def' | 'onChange'>) {
  return <MilestoneEditor def={def} milestone={def.closure} phase={null} base={['closure']} title="Jalon de clôture du projet" onChange={(closure) => onChange(withClosure(def, closure))} />;
}
