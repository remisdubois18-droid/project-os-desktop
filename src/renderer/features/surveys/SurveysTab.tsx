/**
 * Onglet « Sondages » d'un projet (chantier SONDAGES, D-258) : liste, « Nouveau sondage » (quatre modèles neutres), éditeur du
 * brouillon, ouverture, saisie (nominative, ou bulletin anonyme recopié), urne plein écran, clôture, synthèse et export.
 *
 * Lectures par `call` ; les gestes d'écriture ne sont proposés que sur un projet modifiable.
 * Un bulletin anonyme n'écrit aucun événement : l'écran recharge lui-même le nombre de bulletins après un dépôt.
 */
import { Fragment, useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { surveyDefinition, type Survey, type SurveyDefinition, type SurveyExportContent, type SurveyExportFormat, type SurveyListEntry, type SurveyResponse } from '../../../core/contracts/api/surveys';
import { portableFileName } from '../../../core/domain/archive-paths';
import {
  SURVEY_MIN_THRESHOLD,
  SURVEY_MODE_LABELS,
  SURVEY_MODES,
  SURVEY_STATE_LABELS,
  SURVEY_TEMPLATES,
  askedQuestions,
  checkAnswers,
  effectiveThreshold,
  fromTemplate,
  responsesTable,
  type Questionnaire,
  type SurveyMode,
} from '../../../core/surveys';
import { hasTeamRight, isShared, projectWritable, teamRightNote } from '../../../core/domain/project-writable';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { mayCoverWindow } from '../../components/before-close';
import { askConfirm } from '../../components/confirm-dialog';
import { SAME_AS_SAVED, WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { Badge, Button, EmptyState, ErrorBanner, Modal, Spinner, formatDateTime } from '../../components/ui';
import { PageActions } from '../../components/page-actions';
import { KEEP_ENTRY, KeepTemplateDialog } from '../../components/work-templates/KeepTemplateDialog';
import { templateHint, useWorkTemplates } from '../../components/work-templates/use-work-templates';
import { NavigationContext } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { AnonymityNotice } from './AnonymityNotice';
import { AnswerForm, hasAnswers, issuesByPath, type Answers } from '../../components/forms/AnswerForm';
import { AnswerFileDialog, FilePanel } from './FileResponses';
import { askDuplicateChoice, sendWithDuplicateChoice } from './duplicate';
import {
  CLOSE_WITHOUT_RESULTS,
  COPY_BALLOT_NOTE,
  NAMED_ENTRY_NOTE,
  READ_RESPONSE_NOTE,
  REMOVE_OPEN_ANONYMOUS,
  REMOVE_OPEN_ELSEWHERE,
  SEND_CANCELLED,
  SHARED_NAMED_NOTE,
  THRESHOLD_HINT,
  URN_CODE_HINT,
  BACKUP_OPEN_NOTE,
  openNotes,
} from './messages';
import { keptSurvey } from './draft';
import { DraftPanel, type ResumedSurvey } from './QuestionsEditor';
import { SummaryView } from './SummaryView';
import { openUrn } from './Urn';

/** D-715 : modèle de sondage gardé dans le Studio. */
const OWN = 'modele:';
const KEPT_NOTES = ['Le modèle garde le titre, les textes et les questions. Ni les réponses, ni le mode, ni le seuil.', 'Relisez les questions : un nom ou une date écrits dedans y restent.'];

const isSurveyNotice = (n: { entityKind: string }[]) => n.some((x) => x.entityKind === 'survey' || x.entityKind === 'project');

/** « Nouveau sondage » : un modèle neutre, un mode ; le questionnaire se règle ensuite dans le brouillon. */
export function NewSurveyDialog({
  projectId,
  onClose,
  onCreated,
  meetingId,
  shared = false,
  title,
  note,
}: {
  projectId: string;
  onClose: () => void;
  onCreated: (s: Survey) => void;
  /** Facultatif (panneau d'une réunion) : réunion à laquelle le sondage est rattaché à sa création. */
  meetingId?: string;
  /** Projet partagé avec une équipe : dire qui répondra, et qui lira. */
  shared?: boolean | undefined;
  /** Facultatif : titre de la fenêtre. */
  title?: string;
  /** Facultatif : une phrase de note, en fin de fenêtre. */
  note?: string;
}) {
  const id = useId();
  const [template, setTemplate] = useState<string>(SURVEY_TEMPLATES[0]!.key);
  const [mode, setMode] = useState<SurveyMode>('named');
  const [threshold, setThreshold] = useState<number>(SURVEY_MIN_THRESHOLD);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const own = useWorkTemplates('survey');
  const startingQuestionnaire = async (): Promise<Questionnaire> => {
    if (!template.startsWith(OWN)) return fromTemplate(template);
    const { content } = await call('worktemplate.read', { id: template.slice(OWN.length) });
    return content.kind === 'survey' ? content.questionnaire : fromTemplate('');
  };
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      onCreated(await call('survey.create', { projectId, ...(meetingId ? { meetingId } : {}), mode, questionnaire: await startingQuestionnaire(), ...(mode === 'anonymous' ? { threshold: effectiveThreshold(threshold) } : {}) }));
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title ?? 'Nouveau sondage'}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy} onClick={() => void create()}>
            Créer le brouillon
          </Button>
        </>
      }
    >
      <fieldset className="survey-templates" data-survey="modeles">
        <legend>Modèle de départ</legend>
        {SURVEY_TEMPLATES.map((t) => (
          <label key={t.key} className="survey-template">
            <input type="radio" name={`${id}-template`} value={t.key} checked={template === t.key} onChange={() => setTemplate(t.key)} data-autofocus={t.key === SURVEY_TEMPLATES[0]!.key || undefined} />
            <span>
              <strong>{t.label}</strong>
              <span className="small muted"> — {t.description}</span>
            </span>
          </label>
        ))}
        {(own.data ?? []).map((t) => (
          <label key={t.id} className="survey-template">
            <input type="radio" name={`${id}-template`} value={`${OWN}${t.id}`} checked={template === `${OWN}${t.id}`} onChange={() => setTemplate(`${OWN}${t.id}`)} />
            <span>
              <strong>{t.title}</strong>
              <span className="small muted"> — {templateHint(t)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="survey-modes" data-survey="modes">
        <legend>Mode</legend>
        {SURVEY_MODES.map((m) => (
          <label key={m} className="checkbox">
            <input type="radio" name={`${id}-mode`} value={m} checked={mode === m} onChange={() => setMode(m)} />
            {SURVEY_MODE_LABELS[m]}
          </label>
        ))}
        <p className="small muted">Nominatif : chaque réponse porte le nom du répondant. Anonyme : aucun nom, réponses par l’urne ou par recopie de bulletins, synthèse après la clôture seulement. Le mode est figé à l’ouverture du sondage.</p>
        {mode === 'named' && shared && (
          <p className="small muted" role="note" data-survey="nominatif-partage">
            {SHARED_NAMED_NOTE}
          </p>
        )}
      </fieldset>
      {mode === 'anonymous' && (
        <>
          <div className="form-field">
            <label htmlFor={`${id}-threshold`}>Seuil d’anonymat</label>
            <input id={`${id}-threshold`} type="number" min={SURVEY_MIN_THRESHOLD} step={1} value={threshold} aria-describedby={`${id}-threshold-hint`} onChange={(e) => setThreshold(Number(e.target.value) || SURVEY_MIN_THRESHOLD)} />
            <div className="hint" id={`${id}-threshold-hint`}>
              {THRESHOLD_HINT}
            </div>
          </div>
          <AnonymityNotice shared={shared} />
        </>
      )}
      {note && (
        <p className="small muted" role="note">
          {note}
        </p>
      )}
      <ErrorBanner error={error} />
    </Modal>
  );
}

/** Choix du code de l'urne : gardé dans la mémoire de l'écran seulement, jamais enregistré. */
function UrnCodeDialog({ onClose, onChosen }: { onClose: () => void; onChosen: (code: string) => void }) {
  const id = useId();
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length < 4) return setError('Choisissez un code d’au moins 4 caractères.');
    if (code !== again) return setError('Les deux saisies du code ne sont pas identiques.');
    onChosen(code);
  };
  return (
    <Modal title="Ouvrir l’urne" onClose={onClose}>
      <form autoComplete="off" onSubmit={submit} data-survey="code-urne">
        <p>L’urne occupe toute la fenêtre. Chaque personne répond à son tour ; la page se vide après chaque réponse.</p>
        <AnonymityNotice />
        <div className="form-field">
          <label htmlFor={`${id}-code`}>Code de l’urne</label>
          <input id={`${id}-code`} type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} aria-describedby={`${id}-hint`} data-autofocus />
          <div className="hint" id={`${id}-hint`}>
            {URN_CODE_HINT}
          </div>
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-again`}>Code de l’urne, une seconde fois</label>
          <input id={`${id}-again`} type="password" autoComplete="off" value={again} onChange={(e) => setAgain(e.target.value)} />
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <p className="survey-actions">
          <Button variant="primary" type="submit">
            Ouvrir l’urne
          </Button>
          <Button onClick={onClose}>Ne pas ouvrir l’urne</Button>
        </p>
      </form>
    </Modal>
  );
}

/** Saisie d'une réponse par le chef de projet : nominative (avec le nom), ou bulletin anonyme recopié (sans aucun nom). */
export function EntryForm({
  survey,
  onRecorded,
  start,
  replaceNote,
  onTyping,
}: {
  survey: Survey;
  onRecorded: () => void;
  /** Facultatif (panneau d'une réunion) : nom proposé au départ. */
  start?: { name: string } | null;
  /** Pourquoi remplacer une réponse déjà donnée sous ce nom n'est pas possible. */
  replaceNote?: string | undefined;
  /** Facultatif (fenêtre d'une réunion) : une réponse non enregistrée est à l'écran, ou non. */
  onTyping?: ((typing: boolean) => void) | undefined;
}) {
  const id = useId();
  const toast = useToast();
  const anonymous = survey.mode === 'anonymous';
  const [turn, setTurn] = useState(0);
  const [name, setName] = useState(start?.name ?? '');
  const [values, setValues] = useState<Answers>({});
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const typing = name !== (start?.name ?? '') || hasAnswers(values);
  // Un bulletin anonyme en cours de recopie n'est jamais mis en copie de secours : elle porterait son heure (`data-typing-private`, plus bas).
  useDirtyGuard(typing, undefined, anonymous ? 'refuse' : 'copy');
  useEffect(() => onTyping?.(typing), [typing, onTyping]);

  /**
   * D-373 (recette du 16/12/2026) : saisies faites depuis le début de l'envoi. Le formulaire n'est vidé après
   * l'enregistrement que si rien n'a été tapé entre-temps : une nouvelle saisie commencée pendant l'écriture est gardée.
   */
  const edits = useRef(0);
  const editName = (v: string) => {
    edits.current += 1;
    setName(v);
  };
  const editValues = (v: Answers) => {
    edits.current += 1;
    setValues(v);
  };
  const reset = (editsAtSubmit: number) => {
    if (edits.current === editsAtSubmit) {
      setName(start?.name ?? '');
      setValues({});
      setTurn((n) => n + 1);
    }
    setIssues({});
    setError(null);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const editsAtSubmit = edits.current;
    const checked = checkAnswers(survey.questions, values);
    if (checked.issues.length) {
      setIssues(issuesByPath(checked.issues));
      setError('Certaines réponses sont à compléter ou à corriger.');
      return;
    }
    if (!anonymous && name.trim() === '') return setError('Le nom du répondant est obligatoire.');
    setBusy(true);
    setError(null);
    setCancelled(false);
    try {
      if (anonymous) {
        await call('survey.castBallot', { id: survey.id, answers: checked.values });
        toast.success('Bulletin enregistré');
      } else {
        // Même nom déjà présent : choix explicite (remplacer, garder les deux, annuler) ; toute fermeture annule l'envoi.
        const sent = await sendWithDuplicateChoice((onDuplicate) =>
          call('survey.answer', { surveyId: survey.id, respondentName: name, answers: checked.values, ...(onDuplicate ? { onDuplicate } : {}) }),
          () => askDuplicateChoice(replaceNote),
        );
        if (sent === null) {
          // Envoi annulé : rien n'est enregistré, la saisie reste à l'écran.
          setCancelled(true);
          return;
        }
        toast.success('Réponse enregistrée');
      }
      reset(editsAtSubmit);
      onRecorded();
    } catch (err) {
      const api = toApiError(err);
      setIssues(issuesByPath(api.details));
      setError(api.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="survey-entry" autoComplete="off" noValidate onSubmit={(e) => void submit(e)} data-survey={anonymous ? 'recopie' : 'saisie'} data-typing-private={anonymous || undefined}>
      <p className="small muted" role="note">
        {anonymous ? COPY_BALLOT_NOTE : NAMED_ENTRY_NOTE}
      </p>
      {!anonymous && (
        <div className="form-field">
          <label htmlFor={`${id}-name`}>Nom du répondant</label>
          <input id={`${id}-name`} type="text" autoComplete="off" maxLength={200} value={name} onChange={(e) => editName(e.target.value)} />
        </div>
      )}
      <AnswerForm key={turn} idPrefix={`${id}-q`} questions={survey.questions} layout={survey.layout} values={values} onChange={editValues} issues={issues} disabled={busy} />
      {error && (
        <p className="banner banner-error" role="alert">
          {error}
        </p>
      )}
      {cancelled && (
        <p className="small muted" role="status" data-survey="envoi-annule">
          {SEND_CANCELLED}
        </p>
      )}
      <Button variant="primary" type="submit" disabled={busy}>
        {anonymous ? 'Enregistrer ce bulletin' : 'Enregistrer cette réponse'}
      </Button>
    </form>
  );
}

/** Une réponse nominative, question par question : mêmes colonnes et mêmes mots que l'export « une ligne par réponse ». */
function ResponseAnswers({ survey, response }: { survey: Survey; response: SurveyResponse }) {
  const { header, rows } = responsesTable(survey.questions, [response]);
  const asked = askedQuestions(survey.questions, response.answers);
  return (
    <details>
      <summary>
        Voir la réponse<span className="sr-only"> de {response.respondentName}</span>
      </summary>
      <dl>
        {survey.questions.map((q, i) => (
          <Fragment key={q.field.key}>
            <dt>{header[i + 1]}</dt>
            <dd>{rows[0]![i + 1] || (asked.includes(q) ? 'Sans réponse' : 'Question non posée')}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}

function ResponsesList({ survey, mayRead, mayRemove }: { survey: Survey; mayRead: boolean; mayRemove: boolean }) {
  const list = useQuery(() => call('survey.responses', { surveyId: survey.id }), [survey.id], isSurveyNotice);
  const [error, setError] = useState<ApiError | null>(null);
  if (!list.data) return list.error ? <ErrorBanner error={list.error} /> : <Spinner />;
  const remove = async (responseId: string, name: string) => {
    if (!(await askConfirm({ title: 'Retirer cette réponse ?', message: `La réponse de « ${name} » sera retirée du sondage.`, confirmLabel: 'Retirer la réponse', cancelLabel: 'Garder la réponse' }))) return;
    try {
      await call('survey.removeResponse', { id: responseId });
    } catch (e) {
      setError(toApiError(e));
    }
  };
  return (
    <section data-survey="reponses">
      <h4>Réponses reçues ({list.data.length})</h4>
      <ErrorBanner error={error} />
      {!mayRead && (
        <p className="small muted" role="note">
          {READ_RESPONSE_NOTE}
        </p>
      )}
      {list.data.length === 0 ? (
        <p className="small muted">Aucune réponse pour l’instant.</p>
      ) : (
        <ul className="survey-responses">
          {list.data.map((r) => (
            <li key={r.id}>
              <div>
                {r.respondentName} <span className="small muted">— {formatDateTime(r.updatedAt)}</span>
                {mayRead && <ResponseAnswers survey={survey} response={r} />}
              </div>
              {mayRemove && survey.state === 'open' && (
                <Button size="sm" variant="ghost" onClick={() => void remove(r.id, r.respondentName)}>
                  Retirer
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ExportBar({ survey }: { survey: Survey }) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (what: SurveyExportContent | 'responses', format: SurveyExportFormat) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const label = what === 'summary' ? 'synthèse' : what === 'comments' ? 'commentaires' : 'réponses';
      const target = await call('shell.chooseSaveTarget', {
        title: 'Exporter le sondage',
        defaultPath: `${portableFileName(`${survey.title} ${label}`, 'Sondage', 120)}.${format}`,
        filters: [{ name: format === 'csv' ? 'Fichier CSV' : 'Classeur OpenDocument', extensions: [format] }],
      });
      if (!target) return;
      const done =
        what === 'responses'
          ? await call('survey.exportResponses', { surveyId: survey.id, format, targetPath: target.path, overwrite: target.replaceConfirmed })
          : await call('survey.exportResults', { id: survey.id, content: what, format, targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Export écrit : ${done.path}`);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const formats: SurveyExportFormat[] = ['csv', 'ods'];
  return (
    <section className="survey-export" data-survey="export">
      <h4>Exporter</h4>
      <p className="survey-actions">
        {formats.map((f) => (
          <Button key={`s-${f}`} size="sm" disabled={busy} onClick={() => void run('summary', f)}>
            Synthèse ({f.toUpperCase()})
          </Button>
        ))}
        {formats.map((f) => (
          <Button key={`c-${f}`} size="sm" disabled={busy} onClick={() => void run('comments', f)}>
            Commentaires seuls ({f.toUpperCase()})
          </Button>
        ))}
        {survey.mode === 'named' &&
          formats.map((f) => (
            <Button key={`r-${f}`} size="sm" disabled={busy} onClick={() => void run('responses', f)}>
              Réponses, une ligne par réponse ({f.toUpperCase()})
            </Button>
          ))}
      </p>
      {survey.mode === 'anonymous' && <p className="small muted">Sondage anonyme : la synthèse et les commentaires seuls, dans un ordre tiré au hasard. Jamais une ligne par personne.</p>}
      <ErrorBanner error={error} />
    </section>
  );
}

function SurveyDetail({ project, id, onGone, onSelect }: { project: ProjectContext['project']; id: string; onGone: () => void; onSelect: (id: string) => void }) {
  const toast = useToast();
  const nav = useContext(NavigationContext);
  const detail = useQuery(() => call('survey.get', { id }), [id], isSurveyNotice);
  const results = useQuery(() => call('survey.results', { id }), [id], isSurveyNotice);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [askCode, setAskCode] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [typing, setTyping] = useState(false);
  const [resumed, setResumed] = useState<ResumedSurvey | null>(null);
  const onTyping = useCallback((now: boolean) => {
    setTyping(now);
    if (!now) setResumed(null);
  }, []);
  const survey = detail.data ?? null;
  const writable = projectWritable(project, 'pilotage');
  const mayRemove = projectWritable(project, 'pilotage', 'delete');
  const removeNote = teamRightNote(project, 'pilotage', 'delete') ?? undefined;
  // Répondre reste ouvert à qui peut modifier quelque chose dans le projet.
  const mayAnswer = projectWritable(project);
  const shared = isShared(project);

  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(toApiError(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (detail.loading && detail.data === undefined) return <Spinner />;
  // Une relecture en échec ne démonte pas la saisie en cours : elle se dit au-dessus.
  if (!survey) return detail.error ? <ErrorBanner error={detail.error} /> : <p className="small muted">Ce sondage n’a pas pu être lu.</p>;
  const anonymous = survey.mode === 'anonymous';
  // Tant que le sondage est ouvert, `updatedBy` est la personne qui l'a ouvert : rien ne le réécrit.
  const notes = openNotes({ mode: survey.mode, urn: survey.urn, shared, mayAnswer, reader: project.status === 'active' && !hasTeamRight(project), openedBy: survey.updatedBy });
  // Une saisie non enregistrée reste à l'écran même si quelqu'un d'autre vient d'ouvrir ce brouillon.
  const state = typing || resumed ? 'draft' : survey.state;
  // La révision envoyée est celle d'où part la saisie : l'enregistrement est refusé si le brouillon a changé depuis.
  const save = (base: Survey, values: SurveyDefinition) => run(() => call('survey.update', { id: base.id, rev: base.rev, questionnaire: values.questionnaire, mode: values.mode, threshold: values.threshold }));
  // L'ouverture dit ce qu'elle fige (questionnaire, mode, seuil) : elle est refusée si le sondage a changé depuis.
  const open = (survey: Survey) => run(() => call('survey.open', { id: survey.id, rev: survey.rev, definition: surveyDefinition(survey) }));
  const keepAsNew = async (values: SurveyDefinition) => {
    const r = await run(() => call('survey.create', { projectId: survey.projectId, ...values, ...(survey.meetingId ? { meetingId: survey.meetingId } : {}) }));
    if (r) {
      toast.success(`« ${r.title} » créé en brouillon`);
      onSelect(r.id);
    }
    return r !== null;
  };
  /** Le sondage a pu s'ouvrir depuis : la saisie reprise se garde alors en nouveau brouillon. */
  const resume = (kept: DraftCopy) => {
    const values = keptSurvey(kept);
    if (JSON.stringify(values) === JSON.stringify(surveyDefinition(survey))) return SAME_AS_SAVED;
    setResumed({ id: kept.id, values });
  };
  const close = async () => {
    const message = anonymous
      ? `La synthèse sera calculée maintenant, puis les bulletins seront supprimés. Sous ${effectiveThreshold(survey.threshold)} réponses, aucune synthèse ne sera montrée. Un sondage anonyme clos ne se rouvre pas.`
      : 'Le sondage ne recevra plus de réponse. Vous pourrez le rouvrir.';
    if (!(await askConfirm({ title: 'Clore ce sondage ?', message, confirmLabel: 'Clore le sondage', cancelLabel: 'Le laisser ouvert', danger: anonymous }))) return;
    // La clôture dit le sondage que cet écran montre : elle est refusée s'il a changé depuis.
    if (await run(() => call('survey.close', { id: survey.id, rev: survey.rev, definition: surveyDefinition(survey) }))) results.reload();
  };
  const closeWithoutResults = async () => {
    if (!(await askConfirm({ title: 'Clore ce sondage sans résultat ?', message: CLOSE_WITHOUT_RESULTS, confirmLabel: 'Clore sans résultat', cancelLabel: 'Le laisser ouvert' }))) return;
    if (await run(() => call('survey.close', { id: survey.id, rev: survey.rev, definition: surveyDefinition(survey), withoutResults: true }))) results.reload();
  };
  const reopen = () => run(() => call('survey.open', { id: survey.id, rev: survey.rev, definition: surveyDefinition(survey) }));
  const copy = async () => {
    const r = await run(() => call('survey.copy', { id: survey.id }));
    if (r) {
      toast.success(`« ${r.title} » créé en brouillon`);
      onSelect(r.id);
    }
  };
  const remove = async () => {
    const message = `Le sondage passe à la corbeille avec ses réponses et sa synthèse : vous pourrez le restaurer depuis la rubrique « Éléments supprimés ».${survey.urn === 'none' ? '' : ` ${survey.urn === 'here' ? REMOVE_OPEN_ANONYMOUS : REMOVE_OPEN_ELSEWHERE}`}`;
    if (!(await askConfirm({ title: 'Mettre ce sondage à la corbeille ?', message, confirmLabel: 'Mettre à la corbeille', cancelLabel: 'Garder le sondage', danger: false }))) return;
    if (await run(() => call('survey.remove', { id: survey.id, rev: survey.rev, definition: surveyDefinition(survey) }))) onGone();
  };
  const startUrn = async (code: string) => {
    setAskCode(false);
    // Projet modifiable vérifié AVANT l'urne : un refus arrive ici, jamais au milieu d'un passage.
    if (!(await run(() => call('survey.checkUrn', { id: survey.id })))) return;
    // L'urne couvre toute la fenêtre : un enregistrement en cours se met d'abord en pause, avec l'accord de la personne.
    if (!(await mayCoverWindow())) return;
    // L'urne vit dans sa propre racine, sur une copie figée : aucun rechargement de cet écran ne peut la démonter.
    openUrn({ survey, code, nav, onClosed: () => detail.reload() });
  };

  const copyAndRemove = (
    <>
      <Button disabled={busy || !writable} onClick={() => afterLeaveGuards(() => void copy())}>
        Copier
      </Button>
      <Button disabled={busy} onClick={() => afterLeaveGuards(() => setKeeping(true))}>
        {KEEP_ENTRY}
      </Button>
      <Button variant="danger" disabled={busy || !mayRemove} title={removeNote} onClick={() => afterLeaveGuards(() => void remove(), false)}>
        Retirer
      </Button>
    </>
  );

  return (
    <article className="survey-detail" data-survey="detail" data-survey-state={survey.state} data-survey-mode={survey.mode}>
      <header className="survey-detail-head">
        <h3>{survey.title}</h3>
        <span>
          <Badge tone={survey.state === 'open' ? 'success' : undefined}>{SURVEY_STATE_LABELS[survey.state]}</Badge> <Badge tone={anonymous ? 'info' : undefined}>{SURVEY_MODE_LABELS[survey.mode]}</Badge>
        </span>
      </header>
      <ErrorBanner error={detail.error ?? error} />
      {!typing && !resumed && <WaitingDrafts kind="survey" subjectId={survey.id} latestVersion={survey.rev} closed={writable ? undefined : 'Vous ne pouvez pas modifier ce sondage pour l’instant.'} onResume={resume} />}
      {state === 'draft' && (
        <DraftPanel survey={survey} shared={shared} writable={writable} busy={busy} onSave={save} onOpen={open} onKeepAsNew={keepAsNew} onTyping={onTyping} resumed={resumed}>
          {copyAndRemove}
        </DraftPanel>
      )}

      {state === 'open' && anonymous && (
        <section data-survey="urne-bloc">
          {survey.urn === 'here' ? (
            <>
              <p data-survey="compteur">
                <strong>{survey.responses ?? 0}</strong> bulletin{(survey.responses ?? 0) > 1 ? 's' : ''} reçu{(survey.responses ?? 0) > 1 ? 's' : ''}. La synthèse sera montrée après la clôture, à partir de {effectiveThreshold(survey.threshold)} réponses.
              </p>
              <p className="small muted" role="note" data-survey="sauvegarde">
                {BACKUP_OPEN_NOTE}
              </p>
              {notes.top && (
                <p className="small muted" role="note" data-survey="urne-ici-partage">
                  {notes.top}
                </p>
              )}
              <p className="survey-actions">
                <Button variant="primary" disabled={busy || !mayAnswer} onClick={() => setAskCode(true)}>
                  Ouvrir l’urne
                </Button>
                <Button variant="danger" disabled={busy || !writable} onClick={() => afterLeaveGuards(() => void close(), false)}>
                  Clore le sondage
                </Button>
                {copyAndRemove}
              </p>
              {mayAnswer && (
                <details className="survey-recopy">
                  <summary>Recopier un bulletin</summary>
                  <EntryForm survey={survey} onRecorded={() => detail.reload()} replaceNote={removeNote} />
                </details>
              )}
            </>
          ) : (
            <>
              <p className="banner banner-info" role="note" data-survey="urne-ailleurs">
                {notes.top}
              </p>
              <p className="survey-actions">
                <Button variant="danger" disabled={busy || !writable} onClick={() => void closeWithoutResults()}>
                  Clore sans résultat
                </Button>
                {copyAndRemove}
              </p>
            </>
          )}
          {notes.bottom && (
            <p className="small muted" role="note">
              {notes.bottom}
            </p>
          )}
        </section>
      )}

      {state === 'open' && !anonymous && (
        <>
          <p data-survey="compteur">
            <strong>{survey.responses ?? 0}</strong> réponse{(survey.responses ?? 0) > 1 ? 's' : ''} reçue{(survey.responses ?? 0) > 1 ? 's' : ''}.
          </p>
          {notes.top && (
            <p className="banner banner-info" role="note" data-survey="repondre-lecture">
              {notes.top}
            </p>
          )}
          {mayAnswer && (
            <details className="survey-recopy" open>
              <summary>Saisir une réponse</summary>
              <EntryForm survey={survey} onRecorded={() => detail.reload()} replaceNote={removeNote} />
            </details>
          )}
          {mayAnswer && <FilePanel survey={survey} shared={shared} replaceNote={removeNote} />}
          <p className="survey-actions">
            <Button disabled={busy || !writable} onClick={() => afterLeaveGuards(() => void close(), false)}>
              Clore le sondage
            </Button>
            {copyAndRemove}
          </p>
          <ResponsesList survey={survey} mayRead={hasTeamRight(project)} mayRemove={mayRemove} />
          {notes.bottom && (
            <p className="small muted" role="note">
              {notes.bottom}
            </p>
          )}
        </>
      )}

      {(state === 'closed' || (state === 'open' && !anonymous)) && (
        <section data-survey="resultats">
          <h4>Synthèse</h4>
          {results.data ? <SummaryView summary={results.data} /> : results.loading ? <Spinner /> : <p className="small muted">La synthèse n’a pas pu être lue.</p>}
        </section>
      )}

      {state === 'closed' && (
        <>
          {!anonymous && <ResponsesList survey={survey} mayRead={hasTeamRight(project)} mayRemove={mayRemove} />}
          {results.data?.status === 'ok' && <ExportBar survey={survey} />}
          <p className="survey-actions">
            {!anonymous && (
              <Button disabled={busy || !writable} onClick={() => void reopen()}>
                Rouvrir le sondage
              </Button>
            )}
            {copyAndRemove}
          </p>
        </>
      )}

      {keeping && <KeepTemplateDialog kind="survey" name={survey.title} projectId={survey.projectId} content={{ kind: 'survey', questionnaire: surveyDefinition(survey).questionnaire }} left={KEPT_NOTES} onClose={() => setKeeping(false)} />}
      {askCode && <UrnCodeDialog onClose={() => setAskCode(false)} onChosen={(code) => void startUrn(code)} />}
    </article>
  );
}

export function SurveysTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const list = useQuery(() => call('survey.list', { projectId }), [projectId], isSurveyNotice);
  // Ouvert depuis l'annonce d'un brouillon qui attend (D-1401).
  const [selectedId, setSelectedId] = useState<string | null>(ctx.opening?.anchor ?? null);
  const [creating, setCreating] = useState(false);
  const [answering, setAnswering] = useState(false);

  if (list.loading && list.data === undefined) return <Spinner />;
  const surveys: SurveyListEntry[] = list.data ?? [];
  const selected = surveys.find((s) => s.id === selectedId) ?? null;

  return (
    <div className={surveys.length > 0 ? 'surveys' : 'surveys is-empty'} data-survey="racine">
      <aside className="surveys-side" aria-label="Sondages du projet">
        <h2 className="sr-only">Sondages</h2>
        <ErrorBanner error={list.error} />
        {surveys.length > 0 && (
          <ul className="surveys-list" data-survey="liste">
            {surveys.map((s) => (
              <li key={s.id}>
                <button type="button" className="surveys-item" aria-current={s.id === selectedId} onClick={() => s.id !== selectedId && afterLeaveGuards(() => setSelectedId(s.id))}>
                  <span>{s.title}</span>
                  <span className="small muted">
                    {SURVEY_STATE_LABELS[s.state]} · {SURVEY_MODE_LABELS[s.mode]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <PageActions>
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" disabled={!projectWritable(ctx.project, 'pilotage')} onClick={() => afterLeaveGuards(() => setCreating(true))}>
            Nouveau sondage
          </Button>
        </PageActions>
        <p className="survey-actions">
          <Button size="sm" onClick={() => setAnswering(true)}>
            Répondre à un questionnaire reçu
          </Button>
        </p>
      </aside>
      <section className="surveys-main" aria-label="Sondage">
        {selected ? (
          <SurveyDetail key={selected.id} project={ctx.project} id={selected.id} onGone={() => setSelectedId(null)} onSelect={setSelectedId} />
        ) : surveys.length > 0 ? (
          <EmptyState title="Choisissez un sondage">Cliquez sur un sondage de la liste pour voir ses questions et ses réponses.</EmptyState>
        ) : (
          list.data && <EmptyState title="Aucun sondage dans ce projet.">Créez le premier avec « Nouveau sondage » : satisfaction après une réunion, retour d’expérience, choix d’une date ou vote.</EmptyState>
        )}
      </section>
      {answering && <AnswerFileDialog onClose={() => setAnswering(false)} />}
      {creating && (
        <NewSurveyDialog
          projectId={projectId}
          shared={isShared(ctx.project)}
          onClose={() => setCreating(false)}
          onCreated={(s) => {
            setCreating(false);
            setSelectedId(s.id);
          }}
        />
      )}
    </div>
  );
}
