/**
 * Panneau « Sondages de la réunion » (chantier SONDAGES-REUNIONS, D-263), monté dans l'écran d'une réunion par le point
 * d'extension `meetingPanels` : aucun fichier des réunions n'est touché.
 *
 * - sondages rattachés à la réunion, « Nouveau sondage pour cette réunion » (modèles neutres) ; ouvrir, tenir l'urne, recopier
 *   et clore restent dans l'onglet « Sondages » : rien n'y est réécrit ici. Les fenêtres « Nouveau sondage » et « Saisir une
 *   réponse » sont celles de l'onglet (`NewSurveyDialog`, `EntryForm` : une seule forme, relance 1) ;
 * - **sondage nominatif** : les participants présents sont proposés comme répondants, avec « a répondu / pas encore » ;
 * - **sondage anonyme** : aucun nom, aucune liste de présents, aucun décompte — rien ne rapproche des présents et des bulletins ;
 * - « Ajouter la synthèse au compte rendu » : par un geste, pour un sondage clos, avec l'aperçu du texte exact et un
 *   avertissement ; le texte entre dans la section réservée « Sondages » du brouillon par `meetings.saveMinutesDraft` et reste
 *   corrigeable. Aucune proposition, aucune décision n'est écrite.
 * - Mandat D-288, atelier (S16) : « Proposer une action depuis la synthèse », pour un sondage clos, si l'écran de la réunion offre
 *   le geste (`propose` de son contexte : réunion modifiable). La synthèse s'ouvre ; une réponse ou une
 *   conclusion choisie ouvre la fenêtre « Proposer » des réunions, préremplie de l'extrait et du point d'origine (sondage,
 *   question) ; rien n'est écrit avant sa confirmation, et le panneau n'écrit toujours rien lui-même.
 * - Tranche atelier-exigence : la synthèse propose aussi une **exigence** quand la méthode déclare le rôle « Exigences »
 *   (`core/meetings/proposable.ts`) ; les boutons nomment les natures offertes. Aucune nature offerte : aucun geste.
 */
import { useContext, useState } from 'react';
import type { MeetingDetail } from '../../../core/contracts/api/meetings';
import type { Survey, SurveyListEntry, SurveyResponse } from '../../../core/contracts/api/surveys';
import { toIsoDate } from '../../../core/domain/dates';
import { SURVEYS_SECTION_KEY } from '../../../core/meetings/minutes';
import type { MethodDefinition } from '../../../core/contracts/method';
import { naturesPhrase, offeredNatures, type ProposalNature } from '../../../core/meetings/proposable';
import {
  SURVEY_MODE_LABELS,
  SURVEY_STATE_LABELS,
  presentRespondents,
  surveyMinutesText,
  type NamedMinutesResponse,
  type PresentRespondent,
  type SurveyMode,
  type SurveySummary,
} from '../../../core/surveys';
import { isShared, projectWritable, teamRightNote } from '../../../core/domain/project-writable';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { afterLeaveGuards } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import type { MeetingPanelContext, MeetingProposalSource } from '../types';
import { SummaryView, summaryExcerpt, type SummaryPick } from './SummaryView';
import { EntryForm, NewSurveyDialog } from './SurveysTab';

export const TAB_NOTE = 'Régler le questionnaire, ouvrir, clore et lire la synthèse d’un sondage se font dans la rubrique « Sondages » du projet.';
export const ANONYMOUS_NOTE = 'Sondage anonyme : aucun nom n’est montré ici, et rien n’indique qui s’est exprimé. L’urne, la recopie d’un bulletin et la clôture se font dans la rubrique « Sondages ».';
export const NO_DRAFT_NOTE = 'Pour ajouter cette synthèse au compte rendu, cliquez d’abord sur « Commencer le compte rendu », dans l’onglet « Compte rendu » de la réunion.';
export const NO_PRESENT_NOTE = 'Aucun participant n’est noté présent à cette réunion : la saisie d’une réponse reste possible sous un nom libre.';
export const UNREADABLE_NOTE = 'La synthèse de ce sondage n’a pas pu être lue : rien n’est ajouté.';
export const UNREADABLE_PROPOSE_NOTE = 'La synthèse de ce sondage n’a pas pu être lue : rien n’est proposé.';
export const PROPOSE_NOTE = 'Choisissez une réponse ou une conclusion : la fenêtre « Proposer » s’ouvre avec l’extrait et son origine. Rien n’est enregistré avant votre confirmation, et la proposition attend ensuite son examen.';

/**
 * Avertissement de l'aperçu : où part le compte rendu et ce que le texte emporte. Rien ne part avant la publication (réponse du
 * propriétaire, D-272), et rien ne part ensuite sans un geste (G-reunions-7).
 */
export const minutesWarning = (mode: SurveyMode): string =>
  `Ce texte entrera dans le compte rendu de la réunion. Rien n’est remis tout seul aux invités. Une fois publié, le compte rendu s’exporte en Word ou en page web, ou s’envoie par courriel, par un geste. Les textes des commentaires en font partie, ${
    mode === 'named' ? 'avec le nom de leur auteur' : 'sans nom (un commentaire peut tout de même révéler son auteur par ce qu’il dit)'
  }. Vous pourrez corriger ce texte dans le brouillon avant de publier.`;

export type MinutesGate = 'hidden' | 'no-draft' | 'ready';

/**
 * Le bouton « Ajouter la synthèse au compte rendu » existe-t-il ? Sondage **clos** seulement, réunion modifiable.
 */
export function minutesGate(input: { survey: Pick<SurveyListEntry, 'state'>; hasDraft: boolean; editable: boolean }): MinutesGate {
  if (input.survey.state !== 'closed' || !input.editable) return 'hidden';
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

/* ------------------------------------------------------------------ proposer depuis la synthèse (atelier, S16) */

/** Libellé de l'extrait dans la fenêtre « Proposer ». */
export const SUMMARY_EXCERPT_LABEL = 'Extrait source (synthèse du sondage)';

/**
 * Natures proposables depuis une synthèse : une action ou une exigence (si la méthode déclare le rôle « Exigences ») ; jamais
 * une décision : un vote n'en est pas une (`VOTE_NOT_DECISION`).
 */
export const SURVEY_NATURES: readonly ProposalNature[] = ['action', 'requirement'];

/** Natures offertes depuis une synthèse dans la méthode du projet ; vide : aucun geste. */
export function surveyNatures(def: MethodDefinition): ProposalNature[] {
  return offeredNatures(def, SURVEY_NATURES);
}

/**
 * Source remise à l'écran de la réunion (`MeetingPanelContext.propose`) : sondage et question (point d'origine, sans guillemets
 * imbriqués dans le titre « Proposer depuis « … » »), extrait de la synthèse.
 */
export function proposalSource(surveyTitle: string, pick: SummaryPick): MeetingProposalSource {
  return { label: `Sondage : ${surveyTitle} — question : ${pick.question}`, excerpt: summaryExcerpt(surveyTitle, pick), excerptLabel: SUMMARY_EXCERPT_LABEL, natures: [...SURVEY_NATURES] };
}

/**
 * Le geste existe-t-il ? Sondage **clos** et geste offert par l'écran de la réunion (`propose` présent : réunion modifiable, type
 * proposable).
 */
export function proposeGate(input: { survey: Pick<SurveyListEntry, 'state'>; offered: boolean }): boolean {
  return input.offered && input.survey.state === 'closed';
}


/* ------------------------------------------------------------------ carte d'un sondage */

export function MeetingSurveyCard({
  survey,
  presents,
  editable,
  minutes,
  onEnter,
  onAdd,
  onPropose,
  proposeWords = 'une action',
}: {
  survey: SurveyListEntry;
  /** Présents rapprochés des réponses ; `null` : non lus. Ignorés pour un sondage anonyme. */
  presents: readonly PresentRespondent[] | null;
  editable: boolean;
  minutes: MinutesGate;
  onEnter: (present: PresentRespondent | null) => void;
  onAdd: () => void;
  /** Atelier (S16) : ouvre la synthèse pour proposer une action ou une exigence ; absent, pas de bouton. */
  onPropose?: (() => void) | undefined;
  /** Natures offertes, pour le bouton (« une action ou une exigence ») ; par défaut « une action ». */
  proposeWords?: string | undefined;
}) {
  const named = survey.mode === 'named';
  // Garde de l'écran, en plus de celle de l'appelant : jamais une liste de présents pour un sondage anonyme.
  const shown = named && survey.state !== 'draft' ? presents : null;
  const canEnter = named && editable && survey.state === 'open';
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
        {onPropose && (
          <Button data-survey-propose-from={survey.id} onClick={onPropose}>
            Proposer {proposeWords} depuis la synthèse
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
  participants,
  editable,
  minutes,
  onEnter,
  onAdd,
  onPropose,
  proposeWords,
}: {
  survey: SurveyListEntry;
  participants: MeetingDetail['participants'] | null;
  editable: boolean;
  minutes: MinutesGate;
  onEnter: (present: PresentRespondent | null) => void;
  onAdd: () => void;
  onPropose?: (() => void) | undefined;
  proposeWords: string;
}) {
  const wanted = survey.mode === 'named' && survey.state !== 'draft';
  const responses = useQuery<SurveyResponse[] | null>(
    () => (wanted ? call('survey.responses', { surveyId: survey.id }) : Promise.resolve(null)),
    [survey.id, survey.rev, wanted],
  );
  const presents = wanted && participants && responses.data ? presentRespondents(participants, responses.data) : null;
  return (
    <>
      <MeetingSurveyCard survey={survey} presents={presents} editable={editable} minutes={minutes} onEnter={onEnter} onAdd={onAdd} onPropose={onPropose} proposeWords={proposeWords} />
      <ErrorBanner error={responses.error} />
    </>
  );
}

/* ------------------------------------------------------------------ fenêtres */

/**
 * « Nouveau sondage pour cette réunion » : la fenêtre de l'onglet « Sondages » (une seule forme, règle CH-12), avec la réunion,
 * son titre et une phrase de note.
 */
export function MeetingNewSurveyDialog({ projectId, meetingId, shared, onClose, onCreated }: { projectId: string; meetingId: string; shared?: boolean; onClose: () => void; onCreated: (s: Survey) => void }) {
  return <NewSurveyDialog projectId={projectId} meetingId={meetingId} shared={shared} title="Nouveau sondage pour cette réunion" note={TAB_NOTE} onClose={onClose} onCreated={onCreated} />;
}

/**
 * Saisie d'une réponse nominative : le formulaire de l'onglet « Sondages » (une seule forme), avec le présent proposé au
 * départ.
 */
export function MeetingEntryBody({ survey, present, onRecorded, replaceNote, onTyping }: { survey: Survey; present: PresentRespondent | null; onRecorded: () => void; replaceNote?: string | undefined; onTyping?: (typing: boolean) => void }) {
  return <EntryForm survey={survey} start={present} onRecorded={onRecorded} replaceNote={replaceNote} onTyping={onTyping} />;
}

function MeetingEntryDialog({ surveyId, present, onClose, replaceNote }: { surveyId: string; present: PresentRespondent | null; onClose: () => void; replaceNote: string | undefined }) {
  const detail = useQuery(() => call('survey.get', { id: surveyId }), [surveyId]);
  const survey = detail.data ?? null;
  const [typing, setTyping] = useState(false);
  return (
    <Modal title="Saisir une réponse" onClose={() => (typing ? afterLeaveGuards(onClose) : onClose())} wide footer={<Button onClick={onClose}>Ne rien enregistrer</Button>}>
      {detail.loading && detail.data === undefined ? (
        <Spinner />
      ) : !survey || survey.mode !== 'named' ? (
        // Jamais un bulletin anonyme depuis une réunion : la recopie se fait dans l'onglet « Sondages ».
        <p className="small muted">Ce sondage n’a pas pu être lu.</p>
      ) : (
        <MeetingEntryBody survey={survey} present={present} onRecorded={onClose} replaceNote={replaceNote} onTyping={setTyping} />
      )}
    </Modal>
  );
}

/** Aperçu du texte exact, avertissement, puis écriture dans la section réservée du brouillon. */
function AddToMinutesDialog({ meetingId, surveyId, onClose }: { meetingId: string; surveyId: string; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Photo prise une fois, à l'ouverture de la fenêtre : le texte montré est le texte envoyé.
  const loaded = useQuery(
    async () => {
      const survey = await call('survey.get', { id: surveyId });
      if (!survey || survey.state !== 'closed') return null;
      const summary = await call('survey.results', { id: surveyId });
      if (!summary) return null;
      const responses = survey.mode === 'named' ? await call('survey.responses', { surveyId }) : null;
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
        const draft = (await call('meetings.get', { meetingId }))?.minutesDraft ?? null;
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

/**
 * Synthèse du sondage, lue à l'ouverture ; une réponse ou une conclusion choisie ferme cette fenêtre et ouvre celle des réunions.
 * Rien n'est écrit ici.
 */
function ProposeFromSummaryDialog({
  survey,
  words,
  onPick,
  onClose,
}: {
  survey: SurveyListEntry;
  words: string;
  onPick: (pick: SummaryPick) => void;
  onClose: () => void;
}) {
  const loaded = useQuery(() => call('survey.results', { id: survey.id }), [survey.id, survey.rev], () => false);
  const summary = loaded.data ?? null;
  return (
    <Modal title={`Proposer ${words} depuis « ${survey.title} »`} onClose={onClose} wide footer={<Button onClick={onClose}>Ne rien proposer</Button>}>
      {loaded.loading && loaded.data === undefined ? (
        <Spinner />
      ) : !summary ? (
        <p className="small muted" role="note">
          {UNREADABLE_PROPOSE_NOTE}
        </p>
      ) : (
        <>
          <p className="small muted" role="note">
            {PROPOSE_NOTE}
          </p>
          <SummaryView summary={summary} onPropose={onPick} proposeWords={words} />
        </>
      )}
      <ErrorBanner error={loaded.error} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ panneau */

type Dialog = { kind: 'new' } | { kind: 'entry'; surveyId: string; present: PresentRespondent | null } | { kind: 'add'; surveyId: string } | { kind: 'propose'; survey: SurveyListEntry } | null;

export function MeetingSurveysPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const projectId = ctx.project.project.id;
  const meetingId = ctx.meetingId;
  const nav = useContext(NavigationContext);
  const toast = useToast();
  const list = useQuery(() => call('survey.list', { projectId, meetingId }), [projectId, meetingId]);
  const meeting = useQuery(() => call('meetings.get', { meetingId }), [projectId, meetingId]);
  const [dialog, setDialog] = useState<Dialog>(null);

  if (!list.data) return list.error ? <ErrorBanner error={list.error} /> : null;
  const surveys = list.data;
  const detail = meeting.data ?? null;
  const hasDraft = !!detail?.minutesDraft;
  // Natures offertes par la méthode du projet (action ; exigence si le rôle « Exigences » est déclaré) : aucune, aucun geste.
  const natures = surveyNatures(ctx.project.method.definition);
  const proposeWords = naturesPhrase(natures);
  const propose = natures.length > 0 ? ctx.propose : undefined;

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
              participants={detail?.participants ?? null}
              editable={ctx.editable}
              minutes={minutesGate({ survey: s, hasDraft, editable: ctx.editable })}
              onEnter={(present) => setDialog({ kind: 'entry', surveyId: s.id, present })}
              onAdd={() => setDialog({ kind: 'add', surveyId: s.id })}
              proposeWords={proposeWords}
              onPropose={proposeGate({ survey: s, offered: !!propose }) ? () => setDialog({ kind: 'propose', survey: s }) : undefined}
            />
          ))}
        </ul>
      )}
      <p className="survey-actions">
        {ctx.editable && projectWritable(ctx.project.project, 'pilotage') && (
          <Button onClick={() => setDialog({ kind: 'new' })} data-survey="nouveau-reunion">
            Nouveau sondage pour cette réunion
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => nav?.navigate({ kind: 'project', projectId, tab: 'tab:surveys' })} data-survey="vers-onglet">
          Ouvrir la rubrique « Sondages »
        </Button>
      </p>
      <p className="small muted" role="note">
        {TAB_NOTE}
      </p>
      {dialog?.kind === 'new' && (
        <MeetingNewSurveyDialog
          projectId={projectId}
          meetingId={meetingId}
          shared={isShared(ctx.project.project)}
          onClose={() => setDialog(null)}
          onCreated={(s) => {
            setDialog(null);
            toast.success(`« ${s.title} » créé en brouillon pour cette réunion`);
          }}
        />
      )}
      {dialog?.kind === 'entry' && <MeetingEntryDialog surveyId={dialog.surveyId} present={dialog.present} onClose={() => setDialog(null)} replaceNote={teamRightNote(ctx.project.project, 'pilotage', 'delete') ?? undefined} />}
      {dialog?.kind === 'propose' && propose && (
        <ProposeFromSummaryDialog
          survey={dialog.survey}
          words={proposeWords}
          onClose={() => setDialog(null)}
          onPick={(pick) => {
            const title = dialog.survey.title;
            setDialog(null);
            propose(proposalSource(title, pick));
          }}
        />
      )}
      {dialog?.kind === 'add' && <AddToMinutesDialog meetingId={meetingId} surveyId={dialog.surveyId} onClose={() => setDialog(null)} />}
    </section>
  );
}
