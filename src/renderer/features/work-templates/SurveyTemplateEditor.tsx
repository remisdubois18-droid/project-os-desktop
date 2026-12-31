/** Éditeur d'un modèle de sondage (D-736) : les questions d'un sondage, sans son mode ni son seuil, qui se choisissent dans chaque projet. */
import { useId, useState } from 'react';
import type { Issue } from '../../../core/contracts/errors';
import { questionnaireIssueText, validateQuestionnaire, type Questionnaire } from '../../../core/surveys';
import type { WorkTemplateOf } from '../../../core/work-templates/model';
import { QuestionList } from '../../components/forms/QuestionList';
import { SurveyPreview } from '../../components/forms/SurveyPreview';
import { TemplateFrame } from '../../components/templates/TemplateFrame';
import { useTemplateDraft } from '../../components/templates/use-template-draft';
import { Button, FormField } from '../../components/ui';
import type { WorkTemplateEditorProps } from '../types';

const invalid = (issues: readonly Issue[]): string => `Ce questionnaire n’est pas encore valide. ${issues.slice(0, 3).map(questionnaireIssueText).join(' ')}`;

export function SurveyTemplateEditor({ template, content, onClose, onCopied, onRestored }: WorkTemplateEditorProps<WorkTemplateOf<'survey'>>) {
  const id = useId();
  const draft = useTemplateDraft<Questionnaire>({
    family: 'work',
    template,
    content: content.questionnaire,
    ready: (q) => {
      const r = validateQuestionnaire(q);
      return r.ok ? { template: { family: 'work', content: { kind: 'survey', questionnaire: r.questionnaire } }, clean: r.questionnaire } : { problem: invalid(r.issues) };
    },
    onClose,
    onCopied,
  });
  const q = draft.content;
  const [shown, setShown] = useState<Questionnaire | null>(null);
  // Le message ne vaut que pour le questionnaire contrôlé : un changement, ou « Annuler », l'efface.
  const [checked, setChecked] = useState<{ of: Questionnaire; problem: string } | null>(null);
  const problem = checked?.of === q ? checked.problem : null;
  const preview = () => {
    const r = validateQuestionnaire(q);
    setChecked(r.ok ? null : { of: q, problem: invalid(r.issues) });
    setShown(r.ok ? r.questionnaire : null);
  };
  const set = (patch: Partial<Questionnaire>) => draft.setContent((now) => ({ ...now, ...patch }));
  return (
    <TemplateFrame family="work" draft={draft} kind="Modèle de sondage" testId="survey-template-editor" onRestored={onRestored}>
      <div className="survey-editor">
        <FormField label="Titre du sondage" htmlFor={`${id}-title`} required>
          <input id={`${id}-title`} maxLength={200} value={q.title} onChange={(e) => set({ title: e.target.value })} />
        </FormField>
        <FormField label="Consigne (facultatif)" htmlFor={`${id}-intro`}>
          <textarea id={`${id}-intro`} rows={2} maxLength={2000} value={q.intro} onChange={(e) => set({ intro: e.target.value })} />
        </FormField>
        <FormField label="Information sur l’usage des réponses (facultatif)" htmlFor={`${id}-info`} hint="À quoi servent les réponses, qui les lit, combien de temps elles sont gardées.">
          <textarea id={`${id}-info`} rows={2} maxLength={2000} value={q.info} onChange={(e) => set({ info: e.target.value })} />
        </FormField>
        <h2>Questions</h2>
        <QuestionList questions={q.questions} onChange={(questions) => set({ questions })} />
        <p className="survey-actions">
          <Button onClick={preview}>Voir le sondage</Button>
        </p>
        {problem && (
          <p className="banner banner-error" role="alert">
            {problem}
          </p>
        )}
        {shown && <SurveyPreview questionnaire={shown} onClose={() => setShown(null)} />}
      </div>
    </TemplateFrame>
  );
}
