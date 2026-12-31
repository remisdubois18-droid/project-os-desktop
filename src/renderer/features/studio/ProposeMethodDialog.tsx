/** Méthode proposée par l'IA (D-721) : relue ici, puis dans les sept pages de « Créer ma méthode », qui n'en font qu'un brouillon. */
import { useState } from 'react';
import { WIZARD_FOLLOWS, wizardLevels, wizardSteps, type WizardAnswers, type WizardItem } from '../../../core/studio/wizard-model';
import { ProposalDialog } from '../../components/ai-propose/ProposalDialog';
import { useProposal } from '../../components/ai-propose/use-proposal';
import { Button } from '../../components/ui';
import { CreateMethodWizard, type CreatedMethod } from './CreateMethodWizard';

const itemsText = (items: readonly WizardItem[]) => items.map((i) => `${i.label}${i.required ? ' (obligatoire)' : ''}`).join(', ');

/** Un point porte d'office le nom « Validation : Étude » : le mot n'est pas répété devant lui (GA-32). */
const pointText = (point: string) => (/^validation\s*:/i.test(point) ? point : `Validation : ${point}`);

export function MethodProposalView({ answers }: { answers: WizardAnswers }) {
  const levels = wizardLevels(answers);
  const at = (items: readonly WizardItem[], step: number) => items.filter((i) => i.step === step);
  return (
    <>
      <p><strong>{answers.name || 'Méthode sans nom'}</strong>{answers.appliesTo && ` : ${answers.appliesTo}`}</p>
      <p>
        Suivi, en plus des tâches : {WIZARD_FOLLOWS.filter((f) => answers.follows.includes(f.key)).map((f) => f.label.toLowerCase()).join(', ') || 'rien de plus'}.
        {levels.length > 0 && ` Niveaux de criticité : ${levels.join(', ')}.`}
      </p>
      <ol className="ai-propose-steps">
        {wizardSteps(answers).map((label, n) => {
          const [documents, meetings, point] = [at(answers.documents, n), at(answers.meetings, n), answers.validations[n]];
          return (
            <li key={label}>
              <h4>{n + 1}. {label}</h4>
              <ul>
                {point && <li>{pointText(point)}</li>}
                {documents.length > 0 && <li>Documents : {itemsText(documents)}</li>}
                {meetings.length > 0 && <li>Réunions : {itemsText(meetings)}</li>}
                {!point && documents.length + meetings.length === 0 && <li className="muted">Rien de demandé</li>}
              </ul>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export function ProposeMethodDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (m: CreatedMethod) => void }) {
  const proposal = useProposal('method');
  const [isFilling, setIsFilling] = useState(false);
  const answers = proposal.result?.answers;
  if (answers && isFilling) return <CreateMethodWizard initial={answers} onClose={onClose} onCreated={onCreated} />;
  return (
    <ProposalDialog
      title="Décrire une méthode et laisser l’IA proposer"
      proposal={proposal}
      label="Comment vos projets se déroulent-ils ?"
      example="Par exemple : nous organisons des formations. Il faut un accord avant de réserver, un bilan à la fin, et un point chaque semaine. Dites les grandes étapes, qui décide et quels documents il faut."
      subject={{ kind: 'method' }}
      result={answers && <MethodProposalView answers={answers} />}
      actions={<Button variant="primary" onClick={() => setIsFilling(true)}>Relire page par page…</Button>}
      onClose={onClose}
    />
  );
}
