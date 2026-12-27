/** Fenêtre de réglage d'un formulaire (D-702) : ce que la réponse crée, les questions, et où va chaque réponse. */
import { useId, useState } from 'react';
import type { FormRecord } from '../../../core/contracts/api/forms';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { move } from '../../../core/studio/editing';
import { FORM_MORE_PLACE, placeLabel, placesFor, slotsOf, starterForm, validateForm, type FormDefinition, type FormTarget } from '../../../core/forms';
import { SURVEY_MAX_QUESTIONS, newQuestion, questionnaireIssueText, type SurveyQuestion } from '../../../core/surveys';
import { call, toApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../ui';
import { QuestionRow } from './QuestionRow';

/** Une place qui ne convient plus à la question devient « à la suite du texte », ou la première possible. */
function placesAfter(def: FormDefinition, questions: readonly SurveyQuestion[], types: readonly ObjectTypeDef[]): FormDefinition['places'] {
  const slots = slotsOf(def.target, types);
  if (!slots) return def.places;
  return Object.fromEntries(
    questions.map((q) => {
      const offered = placesFor(q, slots);
      const now = def.places[q.field.key];
      return [q.field.key, now !== undefined && offered.includes(now) ? now : offered.includes(FORM_MORE_PLACE) ? FORM_MORE_PLACE : (offered[0] ?? FORM_MORE_PLACE)];
    }),
  );
}

export function startOf(target: FormTarget, types: readonly ObjectTypeDef[]): FormDefinition | null {
  const slots = slotsOf(target, types);
  return slots && starterForm(target, slots);
}

export function FormEditor({ projectId, types, form, start, onSaved, onClose }: { projectId: string | null; types: readonly ObjectTypeDef[]; form: FormRecord | null; start: FormDefinition; onSaved: () => void; onClose: () => void }) {
  const id = useId();
  // La méthode a pu perdre un champ depuis : chaque question montre la place qui sera gardée.
  const [def, setDef] = useState(() => ({ ...start, places: placesAfter(start, start.questionnaire.questions, types) }));
  // Texte du formulaire tel qu'il a été ouvert, ou refait pour un autre type : ce qui s'en écarte est une saisie.
  const [base, setBase] = useState(() => JSON.stringify(def));
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState<{ message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const slots = slotsOf(def.target, types);
  const q = def.questionnaire;
  const setQuestions = (questions: SurveyQuestion[]) => setDef((d) => ({ ...d, questionnaire: { ...d.questionnaire, questions }, places: placesAfter(d, questions, types) }));
  const setText = (patch: Partial<Pick<typeof q, 'title' | 'intro'>>) => setDef((d) => ({ ...d, questionnaire: { ...d.questionnaire, ...patch } }));
  const retarget = (typeKey: string) => {
    const next = startOf({ kind: 'item', typeKey }, types);
    if (!next) return;
    setDef(next);
    setBase(JSON.stringify(next));
    setProblems([]);
  };

  const save = async () => {
    if (busy || !slots) return;
    const checked = validateForm(def, slots);
    setProblems(checked.ok ? [] : checked.issues.map(questionnaireIssueText));
    setError(null);
    if (!checked.ok) return;
    setBusy(true);
    try {
      await call('form.save', { projectId, definition: checked.definition, ...(form ? { id: form.id, rev: form.rev } : {}) });
      onSaved();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      wide
      title={form ? 'Modifier le formulaire' : 'Nouveau formulaire'}
      unsaved={JSON.stringify(def) !== base}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy} data-shortcut="save">
            Enregistrer le formulaire
          </Button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        className="form-editor"
        autoComplete="off"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {def.target.kind === 'item' && !form && types.length > 1 && (
          <FormField label="La réponse crée" htmlFor={`${id}-type`} hint="Changer ce choix refait les questions.">
            <select id={`${id}-type`} value={def.target.typeKey} onChange={(e) => retarget(e.target.value)}>
              {types.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Titre du formulaire" htmlFor={`${id}-title`} required>
          <input id={`${id}-title`} type="text" maxLength={200} value={q.title} onChange={(e) => setText({ title: e.target.value })} data-autofocus />
        </FormField>
        <FormField label="Message en tête (facultatif)" htmlFor={`${id}-intro`} hint="À quoi sert le formulaire, qui lira la réponse, jusqu’à quand répondre.">
          <textarea id={`${id}-intro`} rows={2} maxLength={2000} value={q.intro} onChange={(e) => setText({ intro: e.target.value })} />
        </FormField>
        <h3>Questions</h3>
        <p className="small muted">Le nom de la personne est toujours demandé en premier.</p>
        <ol className="survey-edit-list">
          {q.questions.map((question, i) => (
            <QuestionRow
              key={question.field.key}
              fold
              q={question}
              index={i}
              count={q.questions.length}
              onChange={(next) => setQuestions(q.questions.map((x, k) => (k === i ? next : x)))}
              onMove={(delta) => setQuestions(move(q.questions, i, delta))}
              onRemove={() => setQuestions(q.questions.filter((_, k) => k !== i))}
            >
              {slots && (
                <div className="form-field">
                  <label htmlFor={`${id}-place-${question.field.key}`}>Où va la réponse</label>
                  <select id={`${id}-place-${question.field.key}`} value={def.places[question.field.key] ?? ''} onChange={(e) => setDef((d) => ({ ...d, places: { ...d.places, [question.field.key]: e.target.value } }))}>
                    {placesFor(question, slots).map((p) => (
                      <option key={p} value={p}>
                        {placeLabel(p, slots)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </QuestionRow>
          ))}
        </ol>
        <Button disabled={q.questions.length >= SURVEY_MAX_QUESTIONS} onClick={() => setQuestions([...q.questions, newQuestion(q.questions, `Question ${q.questions.length + 1}`, 'longtext')])}>
          Ajouter une question
        </Button>
        {problems.length > 0 && (
          <div className="banner banner-error" role="alert">
            <strong>Ce formulaire n’est pas encore complet.</strong>
            <ul>
              {problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        )}
        <ErrorBanner error={error} />
      </form>
    </Modal>
  );
}
