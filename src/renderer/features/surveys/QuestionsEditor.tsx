/**
 * Éditeur léger d'un sondage en brouillon (chantier SONDAGES, D-258) : titre, consigne, texte d'information, mode, seuil et
 * questions (`components/forms/QuestionList`, commun aux formulaires). Le questionnaire est contrôlé par `validateQuestionnaire` avant l'envoi, puis par le serveur.
 *
 * `DraftPanel` tient la saisie (`draft.ts`), l'enregistre et ouvre le sondage : c'est toujours le questionnaire qui est à l'écran
 * qui s'ouvre. Une autre version enregistrée pendant la saisie n'efface rien : la personne choisit.
 */
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { Survey, SurveyDefinition } from '../../../core/contracts/api/surveys';
import {
  SURVEY_MAX_THRESHOLD,
  SURVEY_MIN_THRESHOLD,
  SURVEY_MODE_LABELS,
  SURVEY_MODES,
  questionnaireIssueText,
  anonymousConditionProblem,
  validateQuestionnaire,
  type Questionnaire,
  type SurveyMode,
  type SurveyQuestion,
} from '../../../core/surveys';
import { Button, formatDateTime } from '../../components/ui';
import { askConfirm } from '../../components/confirm-dialog';
import { DraftNotKept, ownCopy, useDraftCopy } from '../../components/draft-copy';
import { useDirtyGuard } from '../../components/leave-guard';
import { QuestionList } from '../../components/forms/QuestionList';
import { SurveyPreview } from '../../components/forms/SurveyPreview';
import type { UndoStep } from '../../components/undo/undo-history';
import { UndoButtons } from '../../components/undo/UndoButtons';
import { useToast } from '../../components/toast';
import { AnonymityNotice } from './AnonymityNotice';
import { changedParts, useSurveyDraft } from './draft';
import { DRAFT_CHOICE_HINT, DRAFT_KEEP_AS_NEW, DRAFT_KEEP_MINE, DRAFT_OPENED_NOTE, DRAFT_TAKE_SAVED, SHARED_NAMED_NOTE, THRESHOLD_HINT, openSurveyMessage } from './messages';

function QuestionsEditor({ values, shared, onChange, problems, dirty, busy, undo, onSave }: { values: SurveyDefinition; shared: boolean; onChange: (next: (v: SurveyDefinition) => SurveyDefinition) => void; problems: readonly string[]; dirty: boolean; busy: boolean; undo: ReactNode; onSave: () => void }) {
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
      <QuestionList questions={q.questions} onChange={setQuestions} always={values.mode === 'anonymous'} />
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
        {undo}
        {dirty && <span className="small muted">Modifications non enregistrées.</span>}
      </p>
    </form>
  );
}

export interface ResumedSurvey {
  id: string;
  values: SurveyDefinition;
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
  resumed,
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
  /** Vrai : le nouveau sondage est créé. */
  onKeepAsNew: (values: SurveyDefinition) => Promise<boolean>;
  /** Saisie non enregistrée, ou non : l'écran garde ce panneau même si le sondage cesse d'être un brouillon. */
  onTyping: (typing: boolean) => void;
  /** Brouillon gardé avant un arrêt, que la personne vient de reprendre. */
  resumed: ResumedSurvey | null;
  /** Autres gestes, à côté de « Ouvrir le sondage ». */
  children: ReactNode;
}) {
  const toast = useToast();
  const draft = useSurveyDraft(survey);
  const [problems, setProblems] = useState<string[]>([]);
  const [opening, setOpening] = useState(false);
  const [shown, setShown] = useState<Questionnaire | null>(null);
  const { dirty, values, other } = draft;
  const copy = useDraftCopy({ kind: 'survey', subjectId: survey.id, baseVersion: draft.base.rev, dirty, stamp: values, adopted: resumed?.id, dropOnExit: true, read: () => JSON.stringify(values) });
  // Pendant le rendu : l'écran qui retient ce panneau ne doit pas le voir un instant sans saisie.
  const [taken, setTaken] = useState<ResumedSurvey | null>(null);
  if (resumed && resumed !== taken) {
    setTaken(resumed);
    draft.resume(resumed.values);
  }
  const passed = survey.state !== 'draft';
  const waiting = dirty && (passed || other !== null);

  const step = (kind: UndoStep) => {
    setProblems([]);
    draft.step(kind);
  };
  /** Saisie contrôlée ; `null` : à corriger, l'éditeur dit quoi. */
  const checked = (): SurveyDefinition | null => {
    const r = validateQuestionnaire(values.questionnaire);
    const linked = r.ok && values.mode === 'anonymous' ? anonymousConditionProblem(r.questionnaire.questions) : null;
    setProblems(r.ok ? (linked ? [linked] : []) : r.issues.map(questionnaireIssueText));
    return r.ok && !linked ? { ...values, questionnaire: r.questionnaire } : null;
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
  useDirtyGuard(dirty, save, 'save', copy);
  useEffect(() => onTyping(dirty), [dirty, onTyping]);

  const open = async () => {
    if (dirty && !checked()) return;
    if (!(await askConfirm({ title: 'Ouvrir ce sondage ?', message: openSurveyMessage(values.mode, dirty, shared), confirmLabel: 'Ouvrir le sondage', cancelLabel: 'Le laisser en brouillon', danger: false }))) return;
    setOpening(true);
    const ready = dirty ? await store() : draft.base;
    if (ready) await onOpen(ready);
    setOpening(false);
  };
  const preview = () => setShown(checked()?.questionnaire ?? null);
  const keepAsNew = async () => {
    const ready = checked();
    if (ready && (await onKeepAsNew(ready))) copy.drop();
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
      <fieldset className="survey-draft" disabled={!writable || opening} aria-label="Questionnaire" {...ownCopy(copy)}>
        <QuestionsEditor values={values} shared={shared} onChange={draft.change} problems={problems} dirty={dirty} busy={busy || waiting} undo={<UndoButtons history={draft.history} onStep={step} disabled={busy || waiting} />} onSave={() => void save()} />
      </fieldset>
      <DraftNotKept copy={copy} />
      <p className="survey-actions">
        <Button variant="primary" disabled={busy || opening || waiting || !writable} onClick={() => void open()}>
          Ouvrir le sondage
        </Button>
        <Button onClick={preview}>Voir le sondage</Button>
        {children}
      </p>
      {shown && <SurveyPreview questionnaire={shown} onClose={() => setShown(null)} />}
    </>
  );
}
