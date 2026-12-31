/** Aperçu d'un sondage avant de l'ouvrir (D-971) : les questions telles qu'elles seront posées, à essayer. Aucune réponse ne quitte cette fenêtre. */
import { useId, useState } from 'react';
import { checkAnswers, type Questionnaire } from '../../../core/surveys';
import { Button, Modal } from '../ui';
import { AnswerForm, issuesByPath, type Answers } from './AnswerForm';

export function SurveyPreview({ questionnaire: q, onClose }: { questionnaire: Questionnaire; onClose: () => void }) {
  const id = useId();
  const [values, setValues] = useState<Answers>({});
  const [issues, setIssues] = useState<Record<string, string> | null>(null);
  const wrong = issues !== null && Object.keys(issues).length > 0;
  return (
    // Un essai ne se garde pas : fermer ne demande rien.
    <Modal wide ownQuestion title="Aperçu du sondage" onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <form
        autoComplete="off"
        noValidate
        data-survey="apercu"
        data-typing-private
        onSubmit={(e) => {
          e.preventDefault();
          setIssues(issuesByPath(checkAnswers(q.questions, values).issues));
        }}
      >
        <p className="banner banner-info" role="note">
          Essayez les questions comme une personne qui répond. Rien n’est enregistré.
        </p>
        <h3>{q.title}</h3>
        {q.info && <p className="survey-urn-info">{q.info}</p>}
        {q.intro && <p>{q.intro}</p>}
        <AnswerForm
          idPrefix={`${id}-q`}
          questions={q.questions}
          layout={q.layout}
          values={values}
          onChange={(next) => {
            setValues(next);
            setIssues(null);
          }}
          issues={issues ?? undefined}
        />
        <Button type="submit">Vérifier les réponses</Button>
        {issues && (
          <p className={wrong ? 'banner banner-error' : 'small muted'} role="status">
            {wrong ? 'Certaines réponses sont à compléter ou à corriger.' : 'Ces réponses seraient acceptées.'}
          </p>
        )}
      </form>
    </Modal>
  );
}
