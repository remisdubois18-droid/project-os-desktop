/** Fenêtre de réglage d'un formulaire (D-702) : ce que la réponse crée, les questions, et où va chaque réponse. */
import { useId, useState } from 'react';
import type { FormRecord } from '../../../core/contracts/api/forms';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { FORM_MORE_PLACE, placeLabel, placesFor, slotsOf, starterForm, validateForm, type FormDefinition, type FormTarget } from '../../../core/forms';
import { questionnaireIssueText, validateQuestionnaire, type SurveyQuestion } from '../../../core/surveys';
import { ApiError, call, toApiError } from '../../api/client';
import { newFormSubject } from '../../../core/contracts/api/ui';
import { DraftNotKept, ownCopy, useDraftCopy, type DraftCopy } from '../draft-copy';
import { useLockSave } from '../leave-guard';
import { Button, ErrorBanner, FormField, Modal } from '../ui';
import { ProposalNotes } from '../ai-propose/ProposalNotes';
import { typingSource } from '../undo/typing-source';
import { tracked, trackChange, trackStep } from '../undo/undo-history';
import { UndoButtons } from '../undo/UndoButtons';
import { usePagePreview } from './page-preview';
import { QuestionList } from './QuestionList';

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

/** Brouillon repris après un arrêt (D-1401) : le formulaire tel qu'il était écrit, ou le refus de le reprendre. */
export function keptForm(copy: DraftCopy, types: readonly ObjectTypeDef[]): FormDefinition {
  let kept: Partial<FormDefinition> | null = null;
  try {
    kept = JSON.parse(copy.content) as Partial<FormDefinition> | null;
  } catch {
    /* Dit plus bas. */
  }
  if (!kept?.target || !kept.places || !Array.isArray(kept.questionnaire?.questions)) throw new ApiError('VALIDATION', 'Ce brouillon est abîmé. Les formulaires enregistrés n’ont pas changé.');
  const def = kept as FormDefinition;
  if (!slotsOf(def.target, types)) throw new ApiError('VALIDATION', 'La méthode du projet n’a plus ce que ce formulaire devait créer, ou vous ne pouvez plus le créer.');
  return def;
}

export function FormEditor({ projectId, types, form, start, proposed, resumed, onSaved, onClose }: { projectId: string | null; types: readonly ObjectTypeDef[]; form: FormRecord | null; start: FormDefinition; /** Proposé par une IA (D-1015) : ce qui n'a pas été repris. Quitter sans enregistrer se confirme. */ proposed?: readonly string[] | undefined; /** Brouillon repris, et ce qu'il écrivait. */ resumed?: { id: string; subjectId: string } | undefined; onSaved: () => void; onClose: () => void }) {
  const id = useId();
  // La méthode a pu perdre un champ depuis : chaque question montre la place qui sera gardée.
  // `base` : le formulaire tel qu'il a été ouvert, ou refait pour un autre type ; ce qui s'en écarte est une saisie.
  const [trace, setTrace] = useState(() => {
    const def = { ...start, places: placesAfter(start, start.questionnaire.questions, types) };
    return tracked({ def, base: JSON.stringify(def) });
  });
  const { def, base } = trace.now;
  const change = (next: (now: typeof trace.now) => typeof trace.now) => {
    const source = typingSource();
    const at = Date.now();
    setTrace((t) => trackChange(t, next(t.now), source, at));
  };
  const setDef = (next: (d: FormDefinition) => FormDefinition) => change((now) => ({ ...now, def: next(now.def) }));
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState<{ message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const unsaved = proposed !== undefined || resumed !== undefined || JSON.stringify(def) !== base;
  const copy = useDraftCopy({ kind: 'form', subjectId: resumed?.subjectId ?? form?.id ?? newFormSubject(projectId), baseVersion: form?.rev ?? 0, dirty: unsaved, stamp: def, adopted: resumed?.id, dropOnExit: true, read: () => JSON.stringify(def) });
  // Verrouillage : la copie rend tout, questions et choix compris. Refusée, les champs se recopient comme ailleurs.
  useLockSave(unsaved, () => copy.keepNow().then(() => true));
  const leave = (then: () => void) => {
    copy.drop();
    then();
  };
  const slots = slotsOf(def.target, types);
  const q = def.questionnaire;
  const setQuestions = (questions: SurveyQuestion[]) => {
    // La liste des manques date d'avant ce changement.
    setProblems([]);
    setDef((d) => ({ ...d, questionnaire: { ...d.questionnaire, questions }, places: placesAfter(d, questions, types) }));
  };
  const setText = (patch: Partial<Pick<typeof q, 'title' | 'intro'>>) => setDef((d) => ({ ...d, questionnaire: { ...d.questionnaire, ...patch } }));
  const retarget = (typeKey: string) => {
    const next = startOf({ kind: 'item', typeKey }, types);
    if (!next) return;
    change(() => ({ def: next, base: JSON.stringify(next) }));
    setProblems([]);
  };

  const showPage = usePagePreview();
  const preview = async () => {
    const checked = validateQuestionnaire(q);
    setProblems(checked.ok ? [] : checked.issues.map(questionnaireIssueText));
    setError(null);
    if (checked.ok) await showPage(checked.questionnaire).catch((e: unknown) => setError(toApiError(e)));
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
      leave(onSaved);
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      wide
      title={form ? 'Modifier le formulaire' : 'Nouveau formulaire'}
      unsaved={unsaved}
      onClose={() => leave(onClose)}
      footer={
        <>
          <UndoButtons
            compact
            className="footer-left"
            history={trace.history}
            disabled={busy}
            onStep={(step) => {
              setProblems([]);
              setTrace((t) => trackStep(t, step));
            }}
          />
          <Button onClick={() => leave(onClose)}>Annuler</Button>
          <Button onClick={() => void preview()}>Voir la page</Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy} data-shortcut="save">
            Enregistrer le formulaire
          </Button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        className="form-editor"
        {...ownCopy(copy)}
        autoComplete="off"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <ProposalNotes notes={proposed} />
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
        <QuestionList
          fold
          questions={q.questions}
          onChange={setQuestions}
          extra={(question) =>
            slots && (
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
            )
          }
        />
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
        <DraftNotKept copy={copy} />
        <ErrorBanner error={error} />
      </form>
    </Modal>
  );
}
