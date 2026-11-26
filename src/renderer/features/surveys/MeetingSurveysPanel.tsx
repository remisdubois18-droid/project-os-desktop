/**
 * Panneau « Sondages de la réunion » (chantier SONDAGES-REUNIONS, D-263), monté dans l'écran d'une réunion par le point
 * d'extension `meetingPanels` : aucun fichier des réunions n'est touché.
 *
 * - sondages rattachés à la réunion, « Nouveau sondage pour cette réunion » (modèles neutres) ; ouvrir, tenir l'urne, recopier
 *   et clore restent dans l'onglet « Sondages » : rien n'y est réécrit ici ;
 * - **sondage nominatif** : les participants présents sont proposés comme répondants ; « a répondu / pas encore » n'est montré
 *   qu'à qui peut lire les réponses une à une ;
 * - **sondage anonyme** : aucun nom, aucune liste de présents, aucun décompte — rien ne rapproche des présents et des bulletins ;
 * - « Ajouter la synthèse au compte rendu » : par un geste, pour un sondage clos, avec l'aperçu du texte exact et un
 *   avertissement ; le texte entre dans la section réservée « Sondages » du brouillon par `meetings.saveMinutesDraft` et reste
 *   corrigeable. Aucune proposition, aucune décision n'est écrite.
 *
 * Droits : toute lecture passe par `callIfAllowed` (jamais un appel « pour voir », qui inscrirait un refus au Journal).
 */
import { useContext, useId, useState, type FormEvent } from 'react';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import type { Survey, SurveyListEntry, SurveyResponse } from '../../../core/contracts/api/surveys';
import { toIsoDate } from '../../../core/domain/dates';
import { sameName } from '../../../core/domain/workcal-resolve';
import { SURVEYS_SECTION_KEY } from '../../../core/meetings/minutes';
import {
  SURVEY_MIN_THRESHOLD,
  SURVEY_MODE_LABELS,
  SURVEY_MODES,
  SURVEY_STATE_LABELS,
  SURVEY_TEMPLATES,
  checkAnswers,
  effectiveThreshold,
  fromTemplate,
  presentRespondents,
  surveyMinutesText,
  type NamedMinutesResponse,
  type PresentRespondent,
  type SurveyMode,
  type SurveySummary,
} from '../../../core/surveys';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import type { MeetingPanelContext } from '../types';
import { AnonymityNotice } from './AnonymityNotice';
import { AnswerForm, issuesByPath, type Answers } from './AnswerForm';
import { sendWithDuplicateChoice } from './duplicate';
import { NAMED_ENTRY_NOTE, SEND_CANCELLED, THRESHOLD_HINT } from './messages';

export const TAB_NOTE = 'Régler le questionnaire, ouvrir, clore et lire la synthèse d’un sondage se font dans l’onglet « Sondages » du projet.';
export const ANONYMOUS_NOTE = 'Sondage anonyme : aucun nom n’est montré ici, et rien n’indique qui s’est exprimé. L’urne, la recopie d’un bulletin et la clôture se font dans l’onglet « Sondages ».';
export const NO_DRAFT_NOTE = 'Pour ajouter la synthèse de ce sondage au compte rendu, générez d’abord le brouillon du compte rendu de cette réunion.';
export const NO_PRESENT_NOTE = 'Aucun participant n’est noté présent à cette réunion : la saisie d’une réponse reste possible sous un nom libre.';
export const UNREADABLE_NOTE = 'La synthèse de ce sondage ne vous est pas lisible : rien n’est ajouté.';

/** Avertissement de l'aperçu : où part le compte rendu, dès le brouillon, et ce que le texte emporte. */
export const minutesWarning = (mode: SurveyMode): string =>
  `Ce texte entrera dans le compte rendu de la réunion. Le compte rendu est remis tel quel aux invités de la réunion dès le brouillon ; une fois publié, il sort aussi en Word, en page web et par courriel. Les textes des commentaires en font partie, ${
    mode === 'named' ? 'avec le nom de leur auteur' : 'sans nom (un commentaire peut tout de même révéler son auteur par ce qu’il dit)'
  }. Vous pourrez corriger ce texte dans le brouillon avant de publier.`;

export type MinutesGate = 'hidden' | 'no-draft' | 'ready';

/**
 * Le bouton « Ajouter la synthèse au compte rendu » existe-t-il ? Sondage **clos** seulement ; droit d'enregistrer le brouillon ;
 * réunion modifiable ; pour un nominatif, droit de lire les réponses une à une (les noms et les textes en viennent).
 */
export function minutesGate(input: { survey: Pick<SurveyListEntry, 'state' | 'mode'>; hasDraft: boolean; canSaveDraft: boolean; canReadResponses: boolean; editable: boolean }): MinutesGate {
  if (input.survey.state !== 'closed' || !input.canSaveDraft || !input.editable) return 'hidden';
  if (input.survey.mode === 'named' && !input.canReadResponses) return 'hidden';
  return input.hasDraft ? 'ready' : 'no-draft';
}

/**
 * Texte exact à ajouter. Anonyme : la synthèse seule — les réponses ne sont jamais transmises au noyau, même reçues par erreur.
 * Nominatif : `null` tant que les réponses une à une ne sont pas lues (aucun texte partiel).
 */
export function minutesTextFor(input: { survey: Survey; summary: SurveySummary; responses: readonly NamedMinutesResponse[] | null; asOf: string }): string | null {
  const { survey, summary, asOf } = input;
  const head = { title: survey.title, closedOn: survey.closedAt ? toIsoDate(new Date(survey.closedAt)) : null, asOf, summary };
  if (survey.mode === 'anonymous') return surveyMinutesText({ ...head, mode: 'anonymous' });
  if (input.responses === null) return null;
  return surveyMinutesText({ ...head, mode: 'named', questions: survey.questions, responses: input.responses });
}

/** Corps de la section « Sondages » après l'ajout : ce qu'elle porte déjà, puis le nouveau texte. */
export function joinSectionBody(existing: string, added: string): string {
  const before = existing.replace(/\s+$/u, '');
  return before === '' ? added : `${before}\n\n${added}`;
}

/** Brouillon modifié entre-temps (`CONFLICT`) : `send` relit et refait le geste, une seule fois ; tout autre refus remonte. */
export async function sendWithOneReload<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== 'CONFLICT') throw e;
  }
  return send();
}

/* ------------------------------------------------------------------ carte d'un sondage */

export function MeetingSurveyCard({
  survey,
  presents,
  canWrite,
  canReadResponses,
  minutes,
  onEnter,
  onAdd,
}: {
  survey: SurveyListEntry;
  /** Présents rapprochés des réponses ; `null` : non lus. Ignorés pour un sondage anonyme. */
  presents: readonly PresentRespondent[] | null;
  canWrite: boolean;
  canReadResponses: boolean;
  minutes: MinutesGate;
  onEnter: (present: PresentRespondent | null) => void;
  onAdd: () => void;
}) {
  const named = survey.mode === 'named';
  // Garde de l'écran, en plus de celle de l'appelant : jamais une liste de présents pour un sondage anonyme, ni sans le droit
  // de lire les réponses une à une.
  const shown = named && canReadResponses && survey.state !== 'draft' ? presents : null;
  const canEnter = named && canWrite && canReadResponses && survey.state === 'open';
  return (
    <li className="survey-meeting-item" data-survey-meeting-item={survey.id} data-survey-state={survey.state} data-survey-mode={survey.mode}>
      <div className="survey-meeting-head">
        <strong>{survey.title}</strong>
        <span>
          <Badge tone={survey.state === 'open' ? 'success' : undefined}>{SURVEY_STATE_LABELS[survey.state]}</Badge> <Badge tone={named ? undefined : 'info'}>{SURVEY_MODE_LABELS[survey.mode]}</Badge>
        </span>
      </div>
      {!named && (
        <p className="small muted" role="note">
          {ANONYMOUS_NOTE}
        </p>
      )}
      {shown &&
        (shown.length === 0 ? (
          canEnter && <p className="small muted">{NO_PRESENT_NOTE}</p>
        ) : (
          <ul className="survey-meeting-presents" aria-label="Participants présents">
            {shown.map((p, i) => (
              <li key={`${i}-${p.name}`} data-survey-present={p.answered ? 'oui' : 'non'}>
                <span>
                  {p.name} <span className="small muted">— {p.answered ? 'a répondu' : 'pas encore'}</span>
                </span>
                {canEnter && (
                  <Button size="sm" variant="ghost" onClick={() => onEnter(p)}>
                    Saisir sa réponse
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ))}
      <p className="survey-actions">
        {canEnter && (
          <Button size="sm" onClick={() => onEnter(null)}>
            Saisir une réponse sous un autre nom
          </Button>
        )}
        {minutes === 'ready' && (
          <Button data-survey-add={survey.id} onClick={onAdd}>
            Ajouter la synthèse au compte rendu
          </Button>
        )}
      </p>
      {minutes === 'no-draft' && (
        <p className="small muted" role="note" data-survey="sans-brouillon">
          {NO_DRAFT_NOTE}
        </p>
      )}
    </li>
  );
}

/** Carte d'un sondage de la réunion, avec ses lectures : les réponses une à une ne sont lues que pour un nominatif. */
function LoadedCard({
  survey,
  projectId,
  participants,
  canWrite,
  canReadResponses,
  minutes,
  onEnter,
  onAdd,
}: {
  survey: SurveyListEntry;
  projectId: string;
  participants: MeetingDetail['participants'] | null;
  canWrite: boolean;
  canReadResponses: boolean;
  minutes: MinutesGate;
  onEnter: (present: PresentRespondent | null) => void;
  onAdd: () => void;
}) {
  const wanted = survey.mode === 'named' && canReadResponses && survey.state !== 'draft';
  const responses = useQuery<SurveyResponse[] | null>(
    () => (survey.mode === 'named' && wanted ? callIfAllowed('survey.responses', { surveyId: survey.id }, projectId) : Promise.resolve(null)),
    [survey.id, survey.rev, wanted],
  );
  const presents = wanted && participants && responses.data ? presentRespondents(participants, responses.data) : null;
  return <MeetingSurveyCard survey={survey} presents={presents} canWrite={canWrite} canReadResponses={canReadResponses} minutes={minutes} onEnter={onEnter} onAdd={onAdd} />;
}

/* ------------------------------------------------------------------ fenêtres */

/** « Nouveau sondage pour cette réunion » : un modèle neutre, un mode ; le brouillon se règle ensuite dans l'onglet « Sondages ». */
function NewMeetingSurveyDialog({ projectId, meetingId, onClose, onCreated }: { projectId: string; meetingId: string; onClose: () => void; onCreated: (s: Survey) => void }) {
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
      onCreated(await call('survey.create', { projectId, meetingId, mode, questionnaire: fromTemplate(template), ...(mode === 'anonymous' ? { threshold: effectiveThreshold(threshold) } : {}) }));
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Nouveau sondage pour cette réunion"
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
        <p className="small muted">Nominatif : chaque réponse porte le nom du répondant, et les participants présents sont proposés. Anonyme : aucun nom, réponses par l’urne, synthèse après la clôture seulement.</p>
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
      <p className="small muted" role="note">
        {TAB_NOTE}
      </p>
      <ErrorBanner error={error} />
    </Modal>
  );
}

/** Saisie d'une réponse nominative, un présent proposé : son compte relié est transmis tant que le nom reste le sien. */
function PresentEntryDialog({ projectId, surveyId, present, onClose }: { projectId: string; surveyId: string; present: PresentRespondent | null; onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const detail = useQuery(() => callIfAllowed('survey.get', { id: surveyId }, projectId), [surveyId]);
  const [name, setName] = useState(present?.name ?? '');
  const [values, setValues] = useState<Answers>({});
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const survey = detail.data ?? null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !survey) return;
    const checked = checkAnswers(survey.questions, values);
    if (checked.issues.length) {
      setIssues(issuesByPath(checked.issues));
      setError('Certaines réponses sont à compléter ou à corriger.');
      return;
    }
    if (name.trim() === '') return setError('Le nom du répondant est obligatoire.');
    // Le compte relié du présent n'est transmis que si le nom saisi est resté le sien.
    const accountId = present && present.accountId !== null && sameName(present.name, name) ? present.accountId : null;
    setBusy(true);
    setError(null);
    setCancelled(false);
    try {
      const sent = await sendWithDuplicateChoice((onDuplicate) =>
        call('survey.answer', { surveyId: survey.id, respondentName: name, ...(accountId ? { respondentAccountId: accountId } : {}), answers: checked.values, ...(onDuplicate ? { onDuplicate } : {}) }),
      );
      if (sent === null) {
        setCancelled(true);
        return;
      }
      toast.success('Réponse enregistrée');
      onClose();
    } catch (err) {
      const api = toApiError(err);
      setIssues(issuesByPath(api.details));
      setError(api.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Saisir une réponse" onClose={onClose} wide>
      {detail.loading && detail.data === undefined ? (
        <Spinner />
      ) : !survey ? (
        <p className="small muted">Ce sondage ne vous est pas lisible.</p>
      ) : (
        <form className="survey-entry" autoComplete="off" noValidate onSubmit={(e) => void submit(e)} data-survey="saisie-reunion">
          <p className="small muted" role="note">
            {NAMED_ENTRY_NOTE}
          </p>
          <div className="form-field">
            <label htmlFor={`${id}-name`}>Nom du répondant</label>
            <input id={`${id}-name`} type="text" autoComplete="off" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} data-autofocus={present ? undefined : true} />
          </div>
          <AnswerForm idPrefix={`${id}-q`} questions={survey.questions} layout={survey.layout} values={values} onChange={setValues} issues={issues} disabled={busy} />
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
          <p className="survey-actions">
            <Button variant="primary" type="submit" disabled={busy}>
              Enregistrer cette réponse
            </Button>
            <Button onClick={onClose}>Ne rien enregistrer</Button>
          </p>
        </form>
      )}
    </Modal>
  );
}

/** Aperçu du texte exact, avertissement, puis écriture dans la section réservée du brouillon. */
function AddToMinutesDialog({ projectId, meetingId, surveyId, onClose }: { projectId: string; meetingId: string; surveyId: string; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Photo prise une fois, à l'ouverture de la fenêtre : le texte montré est le texte envoyé.
  const loaded = useQuery(
    async () => {
      const survey = await callIfAllowed('survey.get', { id: surveyId }, projectId);
      if (!survey || survey.state !== 'closed') return null;
      const summary = await callIfAllowed('survey.results', { id: surveyId }, projectId);
      if (!summary) return null;
      const responses = survey.mode === 'named' ? await callIfAllowed('survey.responses', { surveyId }, projectId) : null;
      const text = minutesTextFor({ survey, summary, responses, asOf: toIsoDate(new Date()) });
      return text === null ? null : { mode: survey.mode, text };
    },
    [surveyId],
    () => false,
  );
  const ready = loaded.data ?? null;

  const add = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await sendWithOneReload(async () => {
        // Brouillon relu à chaque essai : la révision envoyée est celle qui vient d'être lue.
        const draft = (await callIfAllowed('meetings.get', { meetingId }, projectId))?.minutesDraft ?? null;
        if (!draft) throw new Error(NO_DRAFT_NOTE);
        const existing = draft.sections.find((s) => s.key === SURVEYS_SECTION_KEY)?.body ?? '';
        return call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: SURVEYS_SECTION_KEY, body: joinSectionBody(existing, ready.text) }] });
      });
      toast.success('Synthèse ajoutée au brouillon du compte rendu, section « Sondages »');
      onClose();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Ajouter la synthèse au compte rendu"
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="primary" disabled={busy || !ready} onClick={() => void add()} data-survey="ajouter-confirmer">
            Ajouter ce texte au compte rendu
          </Button>
          <Button onClick={onClose}>Ne rien ajouter</Button>
        </>
      }
    >
      {loaded.loading && loaded.data === undefined ? (
        <Spinner />
      ) : !ready ? (
        <p className="small muted" role="note">
          {UNREADABLE_NOTE}
        </p>
      ) : (
        <>
          <p className="banner banner-warning" role="note" data-survey="avertissement-compte-rendu">
            {minutesWarning(ready.mode)}
          </p>
          <h4>Texte exact qui sera ajouté à la section « Sondages »</h4>
          <pre className="survey-meeting-preview" data-survey="apercu-compte-rendu">
            {ready.text}
          </pre>
        </>
      )}
      <ErrorBanner error={loaded.error ?? error} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ panneau */

type Dialog = { kind: 'new' } | { kind: 'entry'; surveyId: string; present: PresentRespondent | null } | { kind: 'add'; surveyId: string } | null;

export function MeetingSurveysPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const projectId = ctx.project.project.id;
  const meetingId = ctx.meetingId;
  const nav = useContext(NavigationContext);
  const toast = useToast();
  const list = useQuery(() => callIfAllowed('survey.list', { projectId, meetingId }, projectId), [projectId, meetingId]);
  const rights = useQuery(
    async () => ({
      write: (await permissionFor('survey.create', projectId)) === 'yes',
      responses: (await permissionFor('survey.responses', projectId)) === 'yes',
      saveDraft: (await permissionFor('meetings.saveMinutesDraft', projectId)) === 'yes',
    }),
    [projectId],
  );
  const meeting = useQuery(() => callIfAllowed('meetings.get', { meetingId }, projectId), [projectId, meetingId]);
  const [dialog, setDialog] = useState<Dialog>(null);

  // Sondages non lisibles (ou pas encore lus) : le panneau ne montre rien.
  if (!list.data) return list.error ? <ErrorBanner error={list.error} /> : null;
  const surveys = list.data;
  const canWrite = rights.data?.write === true;
  const canReadResponses = rights.data?.responses === true;
  const canSaveDraft = rights.data?.saveDraft === true;
  const detail = meeting.data ?? null;
  const hasDraft = !!detail?.minutesDraft;

  return (
    <section className="card survey-meeting" aria-label="Sondages de la réunion" data-survey="reunion">
      <h3>Sondages de la réunion</h3>
      {surveys.length === 0 ? (
        <p className="small muted">Aucun sondage n’est rattaché à cette réunion.</p>
      ) : (
        <ul className="survey-meeting-list">
          {surveys.map((s) => (
            <LoadedCard
              key={s.id}
              survey={s}
              projectId={projectId}
              participants={detail?.participants ?? null}
              canWrite={canWrite && ctx.editable}
              canReadResponses={canReadResponses}
              minutes={minutesGate({ survey: s, hasDraft, canSaveDraft, canReadResponses, editable: ctx.editable })}
              onEnter={(present) => setDialog({ kind: 'entry', surveyId: s.id, present })}
              onAdd={() => setDialog({ kind: 'add', surveyId: s.id })}
            />
          ))}
        </ul>
      )}
      <p className="survey-actions">
        {canWrite && ctx.editable && (
          <Button onClick={() => setDialog({ kind: 'new' })} data-survey="nouveau-reunion">
            Nouveau sondage pour cette réunion
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => nav?.navigate({ kind: 'project', projectId, tab: 'tab:surveys' })} data-survey="vers-onglet">
          Ouvrir l’onglet « Sondages »
        </Button>
      </p>
      <p className="small muted" role="note">
        {TAB_NOTE}
      </p>
      {dialog?.kind === 'new' && (
        <NewMeetingSurveyDialog
          projectId={projectId}
          meetingId={meetingId}
          onClose={() => setDialog(null)}
          onCreated={(s) => {
            setDialog(null);
            toast.success(`« ${s.title} » créé en brouillon pour cette réunion`);
          }}
        />
      )}
      {dialog?.kind === 'entry' && <PresentEntryDialog projectId={projectId} surveyId={dialog.surveyId} present={dialog.present} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'add' && <AddToMinutesDialog projectId={projectId} meetingId={meetingId} surveyId={dialog.surveyId} onClose={() => setDialog(null)} />}
    </section>
  );
}
