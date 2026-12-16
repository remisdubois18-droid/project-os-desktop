/**
 * Onglet « Sondages » d'un projet (chantier SONDAGES, D-258) : liste, « Nouveau sondage » (quatre modèles neutres), éditeur du
 * brouillon, ouverture, saisie (nominative, ou bulletin anonyme recopié), urne plein écran, clôture, synthèse et export.
 *
 * Droits : toute lecture facultative passe par `callIfAllowed` (jamais un appel « pour voir », qui inscrirait un refus au
 * Journal en équipe) ; les gestes d'écriture ne sont proposés qu'à qui peut modifier le projet (`survey.create`).
 * Un bulletin anonyme n'écrit aucun événement : l'écran recharge lui-même le nombre de bulletins après un dépôt.
 */
import { useContext, useId, useRef, useState, type FormEvent } from 'react';
import { surveyDefinition, type Survey, type SurveyExportContent, type SurveyExportFormat, type SurveyListEntry } from '../../../core/contracts/api/surveys';
import { portableFileName } from '../../../core/domain/archive-paths';
import {
  SURVEY_MIN_THRESHOLD,
  SURVEY_MODE_LABELS,
  SURVEY_MODES,
  SURVEY_STATE_LABELS,
  SURVEY_TEMPLATES,
  checkAnswers,
  effectiveThreshold,
  fromTemplate,
  respondentAccountFor,
  type SurveyMode,
} from '../../../core/surveys';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { Badge, Button, EmptyState, ErrorBanner, Modal, Spinner, formatDateTime } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { AnonymityNotice } from './AnonymityNotice';
import { AnswerForm, issuesByPath, type Answers } from './AnswerForm';
import { AnswerFileDialog, FilePanel } from './FileResponses';
import { sendWithDuplicateChoice } from './duplicate';
import {
  COPY_BALLOT_NOTE,
  NAMED_ENTRY_NOTE,
  NO_WRITE_NOTE,
  OTHER_STATION_NOTE,
  REMOVE_OPEN_ANONYMOUS,
  SEND_CANCELLED,
  THRESHOLD_HINT,
  URN_CODE_HINT,
  URN_ELSEWHERE_NOTE,
  BACKUP_OPEN_NOTE,
  TEAM_REFUSED_ANSWER_NOTE,
  closingUndoneNamedNote,
  closingUndoneNote,
  heldBallotsRemovedNote,
  uncountedClosedNote,
  uncountedNamedNote,
  uncountedDraftNote,
  uncountedOpenNote,
} from './messages';
import { QuestionsEditor, type DraftValues } from './QuestionsEditor';
import { SummaryView } from './SummaryView';
import { openUrn } from './Urn';

const isSurveyNotice = (n: { entityKind: string }[]) => n.some((x) => x.entityKind === 'survey' || x.entityKind.startsWith('access_') || x.entityKind === 'project');

/** « Nouveau sondage » : un modèle neutre, un mode ; le questionnaire se règle ensuite dans le brouillon. */
export function NewSurveyDialog({
  projectId,
  onClose,
  onCreated,
  meetingId,
  title,
  note,
}: {
  projectId: string;
  onClose: () => void;
  onCreated: (s: Survey) => void;
  /** Facultatif (panneau d'une réunion) : réunion à laquelle le sondage est rattaché à sa création. */
  meetingId?: string;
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
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      onCreated(await call('survey.create', { projectId, ...(meetingId ? { meetingId } : {}), mode, questionnaire: fromTemplate(template), ...(mode === 'anonymous' ? { threshold: effectiveThreshold(threshold) } : {}) }));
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
          <Button variant="primary" disabled={busy} onClick={() => void create()}>
            Créer le brouillon
          </Button>
          <Button onClick={onClose}>Ne rien créer</Button>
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
          <AnonymityNotice />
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
}: {
  survey: Survey;
  onRecorded: () => void;
  /** Facultatif (panneau d'une réunion) : nom proposé au départ et compte relié de cette personne. */
  start?: { name: string; accountId: string | null } | null;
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
        // Compte relié du répondant proposé au départ : transmis seulement si le nom saisi est resté le sien.
        const accountId = respondentAccountFor(start, name);
        const sent = await sendWithDuplicateChoice((onDuplicate) =>
          call('survey.answer', { surveyId: survey.id, respondentName: name, ...(accountId ? { respondentAccountId: accountId } : {}), answers: checked.values, ...(onDuplicate ? { onDuplicate } : {}) }),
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
    <form className="survey-entry" autoComplete="off" noValidate onSubmit={(e) => void submit(e)} data-survey={anonymous ? 'recopie' : 'saisie'}>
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

function ResponsesList({ survey, canWrite }: { survey: Survey; canWrite: boolean }) {
  const list = useQuery(() => (canWrite ? callIfAllowed('survey.responses', { surveyId: survey.id }, survey.projectId) : Promise.resolve(null)), [survey.id, canWrite], isSurveyNotice);
  const [error, setError] = useState<ApiError | null>(null);
  if (!canWrite || list.data === null) return null;
  if (!list.data) return <Spinner />;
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
      {list.data.length === 0 ? (
        <p className="small muted">Aucune réponse pour l’instant.</p>
      ) : (
        <ul className="survey-responses">
          {list.data.map((r) => (
            <li key={r.id}>
              <span>
                {r.respondentName} <span className="small muted">— {formatDateTime(r.updatedAt)}</span>
              </span>
              {survey.state === 'open' && (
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

function ExportBar({ survey, canWrite }: { survey: Survey; canWrite: boolean }) {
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
          canWrite &&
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

function SurveyDetail({ id, projectId, canWrite, onGone, onSelect }: { id: string; projectId: string; canWrite: boolean; onGone: () => void; onSelect: (id: string) => void }) {
  const toast = useToast();
  const nav = useContext(NavigationContext);
  const detail = useQuery(() => callIfAllowed('survey.get', { id }, projectId), [id], isSurveyNotice);
  const results = useQuery(() => callIfAllowed('survey.results', { id }, projectId), [id], isSurveyNotice);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [askCode, setAskCode] = useState(false);
  const survey = detail.data ?? null;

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
  if (detail.error) return <ErrorBanner error={detail.error} />;
  if (!survey) return <p className="small muted">Ce sondage ne vous est pas lisible.</p>;
  const anonymous = survey.mode === 'anonymous';
  // Bulletins anonymes bruts encore tenus sur ce poste sans pouvoir être comptés. Le serveur dit s'il en reste (`uncountedRaw`) :
  // le nombre gardé ne le dit pas (clos, clôture défaite, ou clos puis rouvert : ils sont déjà supprimés).
  const heldRaw = survey.uncountedRaw && survey.uncounted !== null ? survey.uncounted : null;

  const save = async (values: DraftValues): Promise<boolean> => {
    const r = await run(() => call('survey.update', { id: survey.id, rev: survey.rev, questionnaire: values.questionnaire, mode: values.mode, threshold: values.threshold }));
    if (r) toast.success('Brouillon enregistré');
    return r !== null;
  };
  const open = async () => {
    const message = anonymous
      ? 'Une fois ouvert, le questionnaire, le mode et le seuil ne changent plus. Ce poste devient le poste de l’urne : les bulletins y restent jusqu’à la clôture. Un sondage anonyme clos ne se rouvre pas.'
      : 'Une fois ouvert, le questionnaire et le mode ne changent plus.';
    // Bulletins d'une ouverture non retenue encore tenus ici : leur suppression est dite avant d'être demandée.
    // Sondage nominatif : ouvrir ne supprime aucun bulletin (ils partent à la clôture, et l'écran le dit).
    const held = anonymous ? survey.uncounted : null;
    if (!(await askConfirm({ title: 'Ouvrir ce sondage ?', message: held ? `${message}\n\n${uncountedDraftNote(held)}` : message, confirmLabel: held ? 'Ouvrir le sondage et supprimer ces bulletins' : 'Ouvrir le sondage', cancelLabel: 'Le laisser en brouillon', danger: held !== null }))) return;
    // L'ouverture dit ce qu'elle fige (questionnaire, mode, seuil) : le point la refuse si ce n'est pas le sondage de l'équipe,
    // et les autres postes reçoivent ce questionnaire avec elle.
    await run(() => call('survey.open', { id: survey.id, rev: survey.rev, station: survey.station, definition: surveyDefinition(survey), ...(held ? { discardBallots: true } : {}) }));
  };
  const close = async () => {
    const message = anonymous
      ? `La synthèse sera calculée maintenant, puis les bulletins seront supprimés. Sous ${effectiveThreshold(survey.threshold)} réponses, aucune synthèse ne sera montrée. Un sondage anonyme clos ne se rouvre pas.`
      : `Le sondage ne recevra plus de réponse. Vous pourrez le rouvrir.${heldRaw ? ` ${heldBallotsRemovedNote(heldRaw)}` : ''}`;
    if (!(await askConfirm({ title: 'Clore ce sondage ?', message, confirmLabel: 'Clore le sondage', cancelLabel: 'Le laisser ouvert', danger: anonymous }))) return;
    // La clôture dit le sondage que cet écran montre : la révision seule est un compteur, deux postes peuvent en être au même
    // numéro sur deux questionnaires. Le point refuse si ce n'est pas le sondage de l'équipe.
    if (await run(() => call('survey.close', { id: survey.id, rev: survey.rev, definition: surveyDefinition(survey) }))) results.reload();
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
    const message = `Le sondage passe à la corbeille avec ses réponses et sa synthèse : vous pourrez le restaurer depuis la rubrique « Éléments supprimés ».${anonymous && survey.state === 'open' ? ` ${REMOVE_OPEN_ANONYMOUS}` : ''}`;
    if (!(await askConfirm({ title: 'Mettre ce sondage à la corbeille ?', message, confirmLabel: 'Mettre à la corbeille', cancelLabel: 'Garder le sondage', danger: false }))) return;
    // Le retrait dit aussi le sondage montré : le point ne retire jamais, pour l'équipe, un sondage que ce poste n'a pas vu.
    if (await run(() => call('survey.remove', { id: survey.id, rev: survey.rev, definition: surveyDefinition(survey) }))) onGone();
  };
  const startUrn = async (code: string) => {
    setAskCode(false);
    // Droit d'écrire et projet modifiable vérifiés AVANT l'urne : un refus arrive ici, jamais au milieu d'un passage.
    if ((await permissionFor('survey.castBallot', projectId)) !== 'yes') {
      setError(toApiError(new Error('Vous n’avez pas le droit de tenir une urne dans ce projet.')));
      return;
    }
    if (!(await run(() => call('survey.checkUrn', { id: survey.id })))) return;
    // L'urne vit dans sa propre racine, sur une copie figée : aucun rechargement de cet écran ne peut la démonter.
    openUrn({ survey, code, nav, onClosed: () => detail.reload() });
  };

  return (
    <article className="survey-detail" data-survey="detail" data-survey-state={survey.state} data-survey-mode={survey.mode}>
      <header className="survey-detail-head">
        <h3>{survey.title}</h3>
        <span>
          <Badge tone={survey.state === 'open' ? 'success' : undefined}>{SURVEY_STATE_LABELS[survey.state]}</Badge> <Badge tone={anonymous ? 'info' : undefined}>{SURVEY_MODE_LABELS[survey.mode]}</Badge>
        </span>
      </header>
      <ErrorBanner error={error} />
      {survey.closingUndone && (
        <p className="banner banner-warning" role="alert" data-survey="cloture-defaite">
          {anonymous ? closingUndoneNote(survey.uncounted, survey.state) : closingUndoneNamedNote(survey.uncounted)}
        </p>
      )}
      {!survey.closingUndone && survey.uncounted !== null && (
        <p className="banner banner-warning" role="alert" data-survey="non-comptes">
          {!anonymous ? uncountedNamedNote(survey.uncounted, survey.state, survey.uncountedRaw) : survey.state === 'closed' ? uncountedClosedNote(survey.uncounted) : survey.state === 'open' ? uncountedOpenNote(survey.uncounted) : uncountedDraftNote(survey.uncounted)}
        </p>
      )}

      {survey.state === 'draft' &&
        (canWrite ? (
          <>
            <QuestionsEditor key={`${survey.id}-${survey.rev}`} survey={survey} busy={busy} onSave={save} />
            <p className="survey-actions">
              <Button variant="primary" disabled={busy} onClick={() => void open()}>
                Ouvrir le sondage
              </Button>
              <Button disabled={busy} onClick={() => void copy()}>
                Copier
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => void remove()}>
                Retirer
              </Button>
            </p>
          </>
        ) : (
          <p className="small muted">Ce sondage est en brouillon : {survey.questions.length} question{survey.questions.length > 1 ? 's' : ''}.</p>
        ))}

      {survey.state === 'open' && anonymous && (
        <section data-survey="urne-bloc">
          {survey.urn === 'here' ? (
            <>
              <p data-survey="compteur">
                <strong>{survey.responses ?? 0}</strong> bulletin{(survey.responses ?? 0) > 1 ? 's' : ''} reçu{(survey.responses ?? 0) > 1 ? 's' : ''}. La synthèse sera montrée après la clôture, à partir de {effectiveThreshold(survey.threshold)} réponses.
              </p>
              <p className="small muted" role="note" data-survey="sauvegarde">
                {BACKUP_OPEN_NOTE}
              </p>
              {canWrite && (
                <>
                  <p className="survey-actions">
                    <Button variant="primary" disabled={busy} onClick={() => setAskCode(true)}>
                      Ouvrir l’urne
                    </Button>
                    <Button variant="danger" disabled={busy} onClick={() => void close()}>
                      Clore le sondage
                    </Button>
                  </p>
                  <details className="survey-recopy">
                    <summary>Recopier un bulletin</summary>
                    <EntryForm survey={survey} onRecorded={() => detail.reload()} />
                  </details>
                </>
              )}
            </>
          ) : (
            <p className="banner banner-info" role="note" data-survey="urne-ailleurs">
              {URN_ELSEWHERE_NOTE}
            </p>
          )}
          <p className="small muted" role="note">
            {OTHER_STATION_NOTE}
          </p>
        </section>
      )}

      {survey.state === 'open' && !anonymous && (
        <>
          <p data-survey="compteur">
            <strong>{survey.responses ?? 0}</strong> réponse{(survey.responses ?? 0) > 1 ? 's' : ''} reçue{(survey.responses ?? 0) > 1 ? 's' : ''}.
          </p>
          {canWrite && (
            <>
              <details className="survey-recopy" open>
                <summary>Saisir une réponse</summary>
                <EntryForm survey={survey} onRecorded={() => detail.reload()} />
              </details>
              <FilePanel survey={survey} />
              <p className="survey-actions">
                <Button disabled={busy} onClick={() => void close()}>
                  Clore le sondage
                </Button>
              </p>
            </>
          )}
          <ResponsesList survey={survey} canWrite={canWrite} />
          <p className="small muted" role="note">
            {OTHER_STATION_NOTE}
          </p>
        </>
      )}

      {!anonymous && survey.station !== null && survey.state !== 'draft' && (
        <p className="small muted" role="note" data-survey="equipe-refus">
          {TEAM_REFUSED_ANSWER_NOTE}
        </p>
      )}

      {(survey.state === 'closed' || (survey.state === 'open' && !anonymous)) && (
        <section data-survey="resultats">
          <h4>Synthèse</h4>
          {results.data ? <SummaryView summary={results.data} /> : results.loading ? <Spinner /> : <p className="small muted">La synthèse ne vous est pas lisible.</p>}
        </section>
      )}

      {survey.state === 'closed' && (
        <>
          {!anonymous && <ResponsesList survey={survey} canWrite={canWrite} />}
          {results.data?.status === 'ok' && <ExportBar survey={survey} canWrite={canWrite} />}
          {canWrite && (
            <p className="survey-actions">
              {!anonymous && (
                <Button disabled={busy} onClick={() => void reopen()}>
                  Rouvrir le sondage
                </Button>
              )}
              <Button disabled={busy} onClick={() => void copy()}>
                Copier
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => void remove()}>
                Retirer
              </Button>
            </p>
          )}
        </>
      )}

      {askCode && <UrnCodeDialog onClose={() => setAskCode(false)} onChosen={(code) => void startUrn(code)} />}
    </article>
  );
}

export function SurveysTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const list = useQuery(() => callIfAllowed('survey.list', { projectId }, projectId), [projectId], isSurveyNotice);
  const write = useQuery(async () => (await permissionFor('survey.create', projectId)) === 'yes', [projectId], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [answering, setAnswering] = useState(false);
  const canWrite = write.data === true;

  if (list.loading && list.data === undefined) return <Spinner />;
  const surveys: SurveyListEntry[] = list.data ?? [];
  const selected = surveys.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="surveys" data-survey="racine">
      <aside className="surveys-side" aria-label="Sondages du projet">
        <h2>Sondages</h2>
        <ErrorBanner error={list.error} />
        {list.data === null ? (
          <p className="small muted" role="note">
            Vous n’avez pas le droit de lire les sondages de ce projet.
          </p>
        ) : surveys.length === 0 ? (
          <p className="small muted">Aucun sondage dans ce projet.</p>
        ) : (
          <ul className="surveys-list" data-survey="liste">
            {surveys.map((s) => (
              <li key={s.id}>
                <button type="button" className="surveys-item" aria-current={s.id === selectedId} onClick={() => setSelectedId(s.id)}>
                  <span>{s.title}</span>
                  <span className="small muted">
                    {SURVEY_STATE_LABELS[s.state]} · {SURVEY_MODE_LABELS[s.mode]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {canWrite ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nouveau sondage
          </Button>
        ) : (
          write.data === false && (
            <p className="small muted" role="note">
              {NO_WRITE_NOTE}
            </p>
          )
        )}
        <p className="survey-actions">
          <Button size="sm" onClick={() => setAnswering(true)}>
            Répondre à un questionnaire reçu
          </Button>
        </p>
      </aside>
      <section className="surveys-main" aria-label="Sondage">
        {selected ? (
          <SurveyDetail key={selected.id} id={selected.id} projectId={projectId} canWrite={canWrite} onGone={() => setSelectedId(null)} onSelect={setSelectedId} />
        ) : (
          <EmptyState title="Choisissez un sondage">{canWrite ? 'Choisissez un sondage dans la liste, ou créez-en un : satisfaction après une réunion, retour d’expérience, choix d’une date ou vote.' : 'Choisissez un sondage dans la liste.'}</EmptyState>
        )}
      </section>
      {answering && <AnswerFileDialog onClose={() => setAnswering(false)} />}
      {creating && (
        <NewSurveyDialog
          projectId={projectId}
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
