/** Formulaire décrit en une phrase (D-1015) : l'IA le propose, la personne le relit ici, puis le corrige dans l'éditeur ordinaire. */
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { placeLabel, slotsOf, type FormDefinition } from '../../../core/forms';
import { conditionText, kindOf, QUESTION_KIND_LABELS } from '../../../core/surveys';
import { ProposalDialog } from '../ai-propose/ProposalDialog';
import { useProposal } from '../ai-propose/use-proposal';
import { Button } from '../ui';

function FormProposalView({ definition: d, types }: { definition: FormDefinition; types: readonly ObjectTypeDef[] }) {
  const slots = slotsOf(d.target, types);
  const { title, intro, questions } = d.questionnaire;
  return (
    <>
      <p><strong>{title}</strong>{slots && ` : la réponse crée « ${slots.label} ».`}</p>
      {intro && <p className="ai-propose-message">{intro}</p>}
      <ol className="ai-propose-questions">
        {questions.map((q) => (
          <li key={q.field.key} data-proposed-question={q.field.label}>
            {q.field.label}
            <span className="small muted">
              {[QUESTION_KIND_LABELS[kindOf(q)], q.field.options?.map((o) => o.label).join(' / '), q.field.required && 'obligatoire', conditionText(questions, q), slots && `va dans : ${placeLabel(d.places[q.field.key] ?? '', slots)}`].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function ProposeFormDialog({ projectId, types, onClose, onPick }: { projectId: string | null; types: readonly ObjectTypeDef[]; onClose: () => void; onPick: (d: FormDefinition, warnings: readonly string[]) => void }) {
  const proposal = useProposal('form');
  const told = proposal.result;
  return (
    <ProposalDialog
      title="Décrire un formulaire et laisser l’IA proposer"
      proposal={proposal}
      label="Que doit demander le formulaire ?"
      example={
        projectId === null
          ? 'Par exemple : une demande de logiciel, avec le service, le besoin et la date voulue. Si la personne a déjà un devis, lui demander le montant.'
          : 'Par exemple : signaler un risque sur le chantier. Demander ce qui peut arriver, sa gravité, et, si quelqu’un est en danger, ce qui a déjà été fait.'
      }
      subject={{ kind: 'form', projectId }}
      result={told && <FormProposalView definition={told.definition} types={types} />}
      actions={<Button variant="primary" disabled={!told} onClick={() => told && onPick(told.definition, told.warnings)}>Relire dans l’éditeur…</Button>}
      onClose={onClose}
    />
  );
}
