/**
 * Éditeur léger d'un sondage en brouillon (chantier SONDAGES, D-258) : titre, consigne, texte d'information, mode, seuil et
 * questions. Il appelle les fonctions pures du noyau (`newQuestion`, `changeQuestionKind`, `generatedOptions`, et `move` du
 * Studio) ; l'éditeur de champs du Studio n'est pas importable d'un autre module d'interface. Le questionnaire est contrôlé
 * par `validateQuestionnaire` avant l'envoi, puis par le serveur.
 *
 * `DraftPanel` tient la saisie (`draft.ts`), l'enregistre et ouvre le sondage : c'est toujours le questionnaire qui est à l'écran
 * qui s'ouvre. Une autre version enregistrée pendant la saisie n'efface rien : la personne choisit.
 */
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { Survey, SurveyDefinition } from '../../../core/contracts/api/surveys';
import { move } from '../../../core/studio/editing';
import {
  QUESTION_KINDS,
  QUESTION_KIND_LABELS,
  SURVEY_MAX_OPTIONS,
  SURVEY_MAX_QUESTIONS,
  SURVEY_MAX_THRESHOLD,
  SURVEY_MIN_THRESHOLD,
  SURVEY_MODE_LABELS,
  SURVEY_MODES,
  changeQuestionKind,
  generatedOptions,
  kindOf,
  newQuestion,
  questionnaireIssueText,
  validateQuestionnaire,
  type QuestionKind,
  type Questionnaire,
  type SurveyMode,
  type SurveyQuestion,
} from '../../../core/surveys';
import { Button, formatDateTime } from '../../components/ui';
import { askConfirm } from '../../components/confirm-dialog';
import { useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { AnonymityNotice } from './AnonymityNotice';
import { changedParts, useSurveyDraft } from './draft';
import { DRAFT_CHOICE_HINT, DRAFT_KEEP_AS_NEW, DRAFT_KEEP_MINE, DRAFT_OPENED_NOTE, DRAFT_TAKE_SAVED, SHARED_NAMED_NOTE, THRESHOLD_HINT, openSurveyMessage } from './messages';

function QuestionRow({ q, index, count, onChange, onMove, onRemove }: { q: SurveyQuestion; index: number; count: number; onChange: (q: SurveyQuestion) => void; onMove: (delta: number) => void; onRemove: () => void }) {
  const id = useId();
  const f = q.field;
  const kind = kindOf(q);
  const setField = (patch: Partial<SurveyQuestion['field']>) => onChange({ ...q, field: { ...f, ...patch } });
  const options = f.options ?? [];
  const number = (raw: string): number | undefined => (raw.trim() === '' || !Number.isFinite(Number(raw)) ? undefined : Number(raw));
  const bounds = (patch: { min?: number | undefined; max?: number | undefined }) => {
    const next = { ...f, ...patch };
    if (next.min === undefined) delete next.min;
    if (next.max === undefined) delete next.max;
    onChange({ ...q, field: next });
  };
  return (
    <li className="survey-edit-question" data-survey-edit={f.key}>
      <div className="survey-edit-head">
        <strong>Question {index + 1}</strong>
        <span className="survey-edit-tools">
          <Button size="sm" variant="ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Monter la question ${index + 1}`}>
            Monter
          </Button>
          <Button size="sm" variant="ghost" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Descendre la question ${index + 1}`}>
            Descendre
          </Button>
          <Button size="sm" variant="ghost" disabled={count <= 1} onClick={onRemove} aria-label={`Retirer la question ${index + 1}`}>
            Retirer
          </Button>
        </span>
      </div>
      <div className="survey-edit-grid">
        <div className="form-field">
          <label htmlFor={`${id}-label`}>Intitulé de la question</label>
          <input id={`${id}-label`} type="text" maxLength={120} value={f.label} onChange={(e) => setField({ label: e.target.value })} />
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-kind`}>Sorte de réponse</label>
          <select id={`${id}-kind`} value={kind} onChange={(e) => onChange(changeQuestionKind(q, e.target.value as QuestionKind))}>
            {QUESTION_KINDS.map((k) => (
              <option key={k} value={k}>
                {QUESTION_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="form-field">
        <label htmlFor={`${id}-help`}>Aide affichée sous la question (facultatif)</label>
        <input
          id={`${id}-help`}
          type="text"
          maxLength={2000}
          value={f.description ?? ''}
          onChange={(e) => {
            const next = { ...f };
            if (e.target.value === '') delete next.description;
            else next.description = e.target.value;
            onChange({ ...q, field: next });
          }}
        />
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={f.required === true}
          onChange={(e) => {
            const next = { ...f };
            if (e.target.checked) next.required = true;
            else delete next.required;
            onChange({ ...q, field: next });
          }}
        />
        Réponse obligatoire
      </label>
      {(kind === 'scale' || kind === 'number') && (
        <div className="survey-edit-grid">
          <div className="form-field">
            <label htmlFor={`${id}-min`}>{kind === 'scale' ? 'Première note' : 'Minimum (facultatif)'}</label>
            <input id={`${id}-min`} type="number" value={f.min ?? ''} onChange={(e) => bounds({ min: number(e.target.value) })} />
          </div>
          <div className="form-field">
            <label htmlFor={`${id}-max`}>{kind === 'scale' ? 'Dernière note' : 'Maximum (facultatif)'}</label>
            <input id={`${id}-max`} type="number" value={f.max ?? ''} onChange={(e) => bounds({ max: number(e.target.value) })} />
          </div>
        </div>
      )}
      {(kind === 'text' || kind === 'longtext') && (
        <div className="form-field">
          <label htmlFor={`${id}-len`}>Longueur maximale, en caractères (facultatif)</label>
          <input id={`${id}-len`} type="number" min={1} value={f.max ?? ''} onChange={(e) => bounds({ max: number(e.target.value) })} />
        </div>
      )}
      {(kind === 'enum' || kind === 'multienum') && (
        <fieldset className="survey-edit-options">
          <legend>Options proposées (une date ou un créneau s’écrit ici, en clair)</legend>
          <ul>
            {options.map((o, i) => (
              <li key={o.key}>
                <label className="sr-only" htmlFor={`${id}-opt-${o.key}`}>
                  Option {i + 1}
                </label>
                <input id={`${id}-opt-${o.key}`} type="text" maxLength={120} value={o.label} onChange={(e) => setField({ options: options.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)) })} />
                <Button size="sm" variant="ghost" disabled={options.length <= 2} onClick={() => setField({ options: options.filter((x) => x.key !== o.key) })} aria-label={`Retirer l’option ${i + 1}`}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <Button size="sm" disabled={options.length >= SURVEY_MAX_OPTIONS} onClick={() => setField({ options: [...options, ...generatedOptions([`Option ${options.length + 1}`], options.map((o) => o.key))] })}>
            Ajouter une option
          </Button>
        </fieldset>
      )}
    </li>
  );
}

function QuestionsEditor({ values, shared, onChange, problems, dirty, busy, onSave }: { values: SurveyDefinition; shared: boolean; onChange: (next: (v: SurveyDefinition) => SurveyDefinition) => void; problems: readonly string[]; dirty: boolean; busy: boolean; onSave: () => void }) {
  const id = useId();
  const q = values.questionnaire;
  const setQ = (patch: Partial<Questionnaire>) => onChange((d) => ({ ...d, questionnaire: { ...d.questionnaire, ...patch } }));
  const setQuestions = (questions: SurveyQuestion[]) => setQ({ questions });

  return (
    <form
      className="survey-editor"
      data-survey="editeur"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="form-field">
        <label htmlFor={`${id}-title`}>Titre du sondage</label>
        <input id={`${id}-title`} type="text" maxLength={200} value={q.title} onChange={(e) => setQ({ title: e.target.value })} />
      </div>
      <div className="form-field">
        <label htmlFor={`${id}-intro`}>Consigne (facultatif)</label>
        <textarea id={`${id}-intro`} rows={2} maxLength={2000} value={q.intro} onChange={(e) => setQ({ intro: e.target.value })} />
      </div>
      <div className="form-field">
        <label htmlFor={`${id}-info`}>Information sur l’usage des réponses (facultatif)</label>
        <textarea id={`${id}-info`} rows={2} maxLength={2000} value={q.info} onChange={(e) => setQ({ info: e.target.value })} aria-describedby={`${id}-info-hint`} />
        <div className="hint" id={`${id}-info-hint`}>
          Montrée en tête de la page de réponse : à quoi servent les réponses, qui les lit, combien de temps elles sont gardées.
        </div>
      </div>
      <div className="survey-edit-grid">
        <div className="form-field">
          <label htmlFor={`${id}-mode`}>Mode</label>
          <select id={`${id}-mode`} value={values.mode} onChange={(e) => onChange((d) => ({ ...d, mode: e.target.value as SurveyMode }))}>
            {SURVEY_MODES.map((m) => (
              <option key={m} value={m}>
                {SURVEY_MODE_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
        {values.mode === 'anonymous' && (
          <div className="form-field">
            <label htmlFor={`${id}-threshold`}>Seuil d’anonymat</label>
            <input
              id={`${id}-threshold`}
              type="number"
              min={SURVEY_MIN_THRESHOLD}
              max={SURVEY_MAX_THRESHOLD}
              step={1}
              value={values.threshold}
              aria-describedby={`${id}-threshold-hint`}
              onChange={(e) => onChange((d) => ({ ...d, threshold: Math.max(SURVEY_MIN_THRESHOLD, Math.min(SURVEY_MAX_THRESHOLD, Math.floor(Number(e.target.value) || SURVEY_MIN_THRESHOLD))) }))}
            />
            <div className="hint" id={`${id}-threshold-hint`}>
              {THRESHOLD_HINT}
            </div>
          </div>
        )}
      </div>
      {values.mode === 'anonymous' && <AnonymityNotice shared={shared} />}
      {values.mode === 'named' && shared && (
        <p className="small muted" role="note" data-survey="nominatif-partage">
          {SHARED_NAMED_NOTE}
        </p>
      )}
      <h4>Questions</h4>
      <ol className="survey-edit-list">
        {q.questions.map((question, i) => (
          <QuestionRow
            key={question.field.key}
            q={question}
            index={i}
            count={q.questions.length}
            onChange={(next) => setQuestions(q.questions.map((x, k) => (k === i ? next : x)))}
            onMove={(delta) => setQuestions(move(q.questions, i, delta))}
            onRemove={() => setQuestions(q.questions.filter((_, k) => k !== i))}
          />
        ))}
      </ol>
      <Button disabled={q.questions.length >= SURVEY_MAX_QUESTIONS} onClick={() => setQuestions([...q.questions, newQuestion(q.questions, `Question ${q.questions.length + 1}`, 'longtext')])}>
        Ajouter une question
      </Button>
      {problems.length > 0 && (
        <div className="banner banner-error" role="alert" data-survey="editeur-problemes">
          Ce questionnaire n’est pas encore valide :
          <ul>
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="survey-actions">
        <Button data-shortcut="save" variant="primary" type="submit" disabled={busy || !dirty}>
          Enregistrer le brouillon
        </Button>
        {dirty && <span className="small muted">Modifications non enregistrées.</span>}
      </p>
    </form>
  );
}

export function DraftPanel({
  survey,
  shared,
  writable,
  busy,
  onSave,
  onOpen,
  onKeepAsNew,
  onTyping,
  children,
}: {
  survey: Survey;
  /** Projet partagé avec une équipe. */
  shared: boolean;
  writable: boolean;
  busy: boolean;
  /** Enregistre `values` à la place de `base` ; `null` : refusé, l'écran le dit. */
  onSave: (base: Survey, values: SurveyDefinition) => Promise<Survey | null>;
  onOpen: (survey: Survey) => Promise<unknown>;
  onKeepAsNew: (values: SurveyDefinition) => Promise<unknown>;
  /** Saisie non enregistrée, ou non : l'écran garde ce panneau même si le sondage cesse d'être un brouillon. */
  onTyping: (typing: boolean) => void;
  /** Autres gestes, à côté de « Ouvrir le sondage ». */
  children: ReactNode;
}) {
  const toast = useToast();
  const draft = useSurveyDraft(survey);
  const [problems, setProblems] = useState<string[]>([]);
  const [opening, setOpening] = useState(false);
  const { dirty, values, other } = draft;
  const passed = survey.state !== 'draft';
  const waiting = dirty && (passed || other !== null);

  /** Saisie contrôlée ; `null` : à corriger, l'éditeur dit quoi. */
  const checked = (): SurveyDefinition | null => {
    const r = validateQuestionnaire(values.questionnaire);
    setProblems(r.ok ? [] : r.issues.map(questionnaireIssueText));
    return r.ok ? { ...values, questionnaire: r.questionnaire } : null;
  };
  const store = async (): Promise<Survey | null> => {
    const ready = waiting ? null : checked();
    return ready && draft.save(() => onSave(draft.base, ready));
  };
  const save = async (): Promise<boolean> => {
    const saved = await store();
    if (saved) toast.success('Brouillon enregistré');
    return saved !== null;
  };
  useDirtyGuard(dirty, save, 'save');
  useEffect(() => onTyping(dirty), [dirty, onTyping]);

  const open = async () => {
    if (dirty && !checked()) return;
    if (!(await askConfirm({ title: 'Ouvrir ce sondage ?', message: openSurveyMessage(values.mode, dirty, shared), confirmLabel: 'Ouvrir le sondage', cancelLabel: 'Le laisser en brouillon', danger: false }))) return;
    setOpening(true);
    const ready = dirty ? await store() : draft.base;
    if (ready) await onOpen(ready);
    setOpening(false);
  };
  const keepAsNew = async () => {
    const ready = checked();
    if (ready) await onKeepAsNew(ready);
  };

  return (
    <>
      {waiting && (
        <div className="banner banner-warning" role="alert" data-survey="brouillon-change">
          {passed ? (
            <p>{DRAFT_OPENED_NOTE}</p>
          ) : (
            <p>
              {survey.updatedBy} a enregistré ce brouillon le {formatDateTime(survey.updatedAt)}, pendant votre saisie. Ce qui a changé : {changedParts(draft.base, survey).join(', ')}. {DRAFT_CHOICE_HINT}
            </p>
          )}
          <p className="survey-actions">
            {passed ? (
              <Button disabled={busy || !writable} onClick={() => void keepAsNew()}>
                {DRAFT_KEEP_AS_NEW}
              </Button>
            ) : (
              <Button onClick={draft.keepMine}>{DRAFT_KEEP_MINE}</Button>
            )}
            <Button onClick={draft.takeSaved}>{DRAFT_TAKE_SAVED}</Button>
          </p>
        </div>
      )}
      <fieldset className="survey-draft" disabled={!writable || opening} aria-label="Questionnaire">
        <QuestionsEditor values={values} shared={shared} onChange={draft.change} problems={problems} dirty={dirty} busy={busy || waiting} onSave={() => void save()} />
      </fieldset>
      <p className="survey-actions">
        <Button variant="primary" disabled={busy || opening || waiting || !writable} onClick={() => void open()}>
          Ouvrir le sondage
        </Button>
        {children}
      </p>
    </>
  );
}
