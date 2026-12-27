/** Éditeur d'un modèle de sondage (D-736) : les questions d'un sondage, sans son mode ni son seuil, qui se choisissent dans chaque projet. */
import { useId } from 'react';
import { move } from '../../../core/studio/editing';
import { newQuestion, questionnaireIssueText, SURVEY_MAX_QUESTIONS, validateQuestionnaire, type Questionnaire } from '../../../core/surveys';
import type { WorkTemplateOf } from '../../../core/work-templates/model';
import { QuestionRow } from '../../components/forms/QuestionRow';
import { TemplateFrame } from '../../components/templates/TemplateFrame';
import { useTemplateDraft } from '../../components/templates/use-template-draft';
import { Button, FormField } from '../../components/ui';
import type { WorkTemplateEditorProps } from '../types';

export function SurveyTemplateEditor({ template, content, onClose, onCopied, onRestored }: WorkTemplateEditorProps<WorkTemplateOf<'survey'>>) {
  const id = useId();
  const draft = useTemplateDraft<Questionnaire>({
    template,
    content: content.questionnaire,
    ready: (q) => {
      const r = validateQuestionnaire(q);
      return r.ok ? { template: { family: 'work', content: { kind: 'survey', questionnaire: r.questionnaire } }, clean: r.questionnaire } : { problem: `Ce questionnaire n’est pas encore valide. ${r.issues.slice(0, 3).map(questionnaireIssueText).join(' ')}` };
    },
    onClose,
    onCopied,
  });
  const q = draft.content;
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
        <ol className="survey-edit-list">
          {q.questions.map((question, i) => (
            <QuestionRow
              key={question.field.key}
              q={question}
              index={i}
              count={q.questions.length}
              onChange={(next) => set({ questions: q.questions.map((x, k) => (k === i ? next : x)) })}
              onMove={(delta) => set({ questions: move(q.questions, i, delta) })}
              onRemove={() => set({ questions: q.questions.filter((_, k) => k !== i) })}
            />
          ))}
        </ol>
        <Button disabled={q.questions.length >= SURVEY_MAX_QUESTIONS} onClick={() => set({ questions: [...q.questions, newQuestion(q.questions, `Question ${q.questions.length + 1}`, 'longtext')] })}>
          Ajouter une question
        </Button>
      </div>
    </TemplateFrame>
  );
}
