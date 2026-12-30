/**
 * Préparer le compte rendu après la clôture (mandat D-288, tranche r2-source, RD-3a ; décision D-300 du propriétaire).
 *
 * À la clôture d'une réunion enregistrée, un bloc **propose** « Transcrire et préparer le brouillon » : un seul clic lance la
 * transcription sur ce poste (même chaîne que « Transcrire » : `transcribeOnPoste`, aucune donnée ne quitte le poste), puis
 * régénère le brouillon avec le texte parlé (fusion r1-regen : les corrections enregistrées sont gardées). Rien n'est lancé sans
 * ce clic : jamais d'office, aucun réglage gardé par réunion. Un service en ligne reste soumis à l'aperçu et à l'accord d'envoi du
 * panneau « Transcription » (R-31 inchangée) : le bloc ne l'appelle jamais.
 *
 * L'avancement se suit dans l'onglet « Compte rendu » : en attente, en cours, terminé, annulé, échec, interrompu (« Relancer »).
 * La chaîne vit dans l'écran (le son est préparé par l'écran) : application fermée pendant la chaîne → au retour, « interrompue »
 * (marque gardée sur ce poste, jamais dans l'espace) ; rien n'est relancé seul.
 *
 * Le moteur du poste est fourni par le module « recordings » et lu par le registre (`meetingTranscriber()`, passage 1 posé par
 * la coordination) : un module d'interface n'en importe pas un autre. Sans fournisseur, le bloc renvoie au panneau « Transcription ».
 */
import { useEffect, useRef, useState, useSyncExternalStore, type Ref } from 'react';
import type { MeetingDetail, MinutesSourceInfo } from '../../../core/contracts/api/meetings';
import { partialUntilLabel, type MeetingRecordingState, type RecordingSummary } from '../../../core/contracts/api/recordings';
import { localClock } from '../../../core/recordings/collection-gaps';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { plural } from '../../components/text';
import { Button } from '../../components/ui';
import { meetingTranscriber } from '../registry';
import type { MeetingTranscriber } from '../types';
import { readRecoveryCopy } from './common';
import { marksList, marksSummary } from './SpokenText';
import './minutes-processing.css';

/* ----------------------------------------------------------------------------------------------- Fournisseur du moteur */

/** Étape de la transcription du poste dite pendant la chaîne. */
export type TranscriberStage = 'engine' | 'sound' | 'running';

/**
 * Transcription par le moteur du poste, fournie par le module « recordings » (même chaîne que son bouton « Transcrire » :
 * moteur prêt ou préparé, son préparé par l'écran, aperçu, accord du seul moteur du poste) : `FeatureModule.meetingTranscriber`
 * (passage 1, posé par la coordination).
 */
export type ClosureTranscriber = MeetingTranscriber;

/** Fournisseur du moteur du poste, lu par le registre ; sans fournisseur, le bloc renvoie au panneau « Transcription ». */
export function closureTranscriber(): ClosureTranscriber | null {
  return meetingTranscriber();
}

/* ----------------------------------------------------------------------------------------------- État de la chaîne */

export type ChainStep = 'transcribing' | 'drafting';

export type ChainState =
  | { phase: 'idle' }
  | { phase: 'running'; step: ChainStep; recordingId: string; stage?: TranscriberStage }
  /** `note` : enregistrement retenu différent de celui transcrit (relance 1, R3), dit sans changer le retenu. */
  | { phase: 'done'; at: string; note?: string }
  | { phase: 'cancelled' }
  | { phase: 'failed'; step: ChainStep; message: string; advice?: string }
  | { phase: 'interrupted'; step: ChainStep; recordingId: string }
  | { phase: 'unsaved' }
  | { phase: 'conflict' }
  /** Brouillon ancien, sans base de régénération : la chaîne ne le remplace jamais (relance 1, R1). */
  | { phase: 'old_draft' };

/** Marque de la chaîne en cours, propre au poste (stockage local) : relue au retour pour dire « interrompue ». */
export const CLOSURE_MARK_PREFIX = 'project-os.meetings.cloture.';

export interface ClosureMark {
  recordingId: string;
  step: ChainStep;
  at: string;
}

export function readClosureMark(meetingId: string): ClosureMark | null {
  try {
    const raw = window.localStorage.getItem(CLOSURE_MARK_PREFIX + meetingId);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ClosureMark>;
    return typeof v.recordingId === 'string' && (v.step === 'transcribing' || v.step === 'drafting') && typeof v.at === 'string' ? { recordingId: v.recordingId, step: v.step, at: v.at } : null;
  } catch {
    return null;
  }
}

function writeClosureMark(meetingId: string, mark: ClosureMark | null): void {
  try {
    if (mark) window.localStorage.setItem(CLOSURE_MARK_PREFIX + meetingId, JSON.stringify(mark));
    else window.localStorage.removeItem(CLOSURE_MARK_PREFIX + meetingId);
  } catch {
    /* stockage local indisponible : l'état reste en mémoire */
  }
}

const chains = new Map<string, ChainState>();
const cancels = new Map<string, { cancelled: boolean }>();
const listeners = new Set<() => void>();
const IDLE: ChainState = { phase: 'idle' };

function setChain(meetingId: string, state: ChainState): void {
  chains.set(meetingId, state);
  if (state.phase === 'running') writeClosureMark(meetingId, { recordingId: state.recordingId, step: state.step, at: new Date().toISOString() });
  else if (state.phase !== 'interrupted') writeClosureMark(meetingId, null);
  for (const l of listeners) l();
}

/** État de la chaîne d'une réunion : en mémoire pendant la session ; sinon, marque laissée par une chaîne interrompue. */
export function closureState(meetingId: string): ChainState {
  const live = chains.get(meetingId);
  if (live) return live;
  const mark = readClosureMark(meetingId);
  if (!mark) return IDLE;
  // Gardé en mémoire : la même valeur est rendue à chaque lecture (abonnement de l'écran).
  const interrupted: ChainState = { phase: 'interrupted', step: mark.step, recordingId: mark.recordingId };
  chains.set(meetingId, interrupted);
  return interrupted;
}

export function useClosureState(meetingId: string): ChainState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => closureState(meetingId),
    // Rendu statique (essais) : aucun état de chaîne.
    () => IDLE,
  );
}

/** Vrai si la personne a demandé l'annulation de la transcription de la chaîne en cours (relance 1, R4). */
export function closureCancelRequested(meetingId: string): boolean {
  return cancels.get(meetingId)?.cancelled === true;
}

/** Demande l'annulation de la transcription de la chaîne (le moteur est arrêté ; rien n'est conservé). */
export async function cancelClosure(meetingId: string): Promise<void> {
  const s = chains.get(meetingId);
  const flag = cancels.get(meetingId);
  if (!s || s.phase !== 'running' || s.step !== 'transcribing' || !flag) return;
  flag.cancelled = true;
  await call('recordings.cancelTranscription', { recordingId: s.recordingId }).catch(() => undefined);
}

/**
 * La chaîne, d'un clic : transcription sur ce poste (si le texte manque), puis le choix « Le texte parlé » pour cette réunion
 * (seulement si le choix était « Mes notes » ou absent ; un choix IA est gardé) et la régénération du brouillon (r1-regen).
 * Corrections non enregistrées dans l'écran du brouillon : rien n'est régénéré (« Relancer » après les avoir enregistrées).
 * Une seule chaîne à la fois par réunion.
 */
export async function runClosure(meetingId: string, recordingId: string, opts: { transcribe: boolean; transcriber: ClosureTranscriber | null; language?: string | null }): Promise<ChainState> {
  if (chains.get(meetingId)?.phase === 'running') return chains.get(meetingId)!;
  if (opts.transcribe) {
    if (!opts.transcriber) {
      setChain(meetingId, { phase: 'failed', step: 'transcribing', message: TRANSCRIBER_MISSING });
      return closureState(meetingId);
    }
    const flag = { cancelled: false };
    cancels.set(meetingId, flag);
    setChain(meetingId, { phase: 'running', step: 'transcribing', recordingId });
    try {
      const r = await opts.transcriber.transcribeOnPoste({
        recordingId,
        language: opts.language ?? 'fr',
        isCancelled: () => flag.cancelled,
        onStage: (stage) => {
          const cur = chains.get(meetingId);
          if (cur?.phase === 'running' && cur.step === 'transcribing') setChain(meetingId, { ...cur, stage });
        },
      });
      // Annulation demandée trop tard pour arrêter le moteur : la chaîne s'arrête quand même, le brouillon n'est pas régénéré (R4).
      if (r.kind === 'cancelled' || flag.cancelled) {
        setChain(meetingId, { phase: 'cancelled' });
        return closureState(meetingId);
      }
    } catch (e) {
      const f = opts.transcriber.failureOf(e);
      setChain(meetingId, flag.cancelled ? { phase: 'cancelled' } : { phase: 'failed', step: 'transcribing', message: f.message, advice: f.advice });
      return closureState(meetingId);
    } finally {
      cancels.delete(meetingId);
    }
  }
  if (await readRecoveryCopy(`minutes:${meetingId}`)) {
    setChain(meetingId, { phase: 'unsaved' });
    return closureState(meetingId);
  }
  setChain(meetingId, { phase: 'running', step: 'drafting', recordingId });
  try {
    const src = await call('meetings.minutesSource', { meetingId });
    // Brouillon ancien sans base : le service remplacerait tout ; jamais en silence (« Régénérer » demande confirmation). La garde
    // passe avant tout changement : rien n'est écrit, pas même le choix (relance 2, R1 : le choix entre dans l'empreinte).
    const before = await call('meetings.get', { meetingId });
    if (before.minutesDraft && before.minutesDraft.regenerationBase !== true) {
      setChain(meetingId, { phase: 'old_draft' });
      return closureState(meetingId);
    }
    let rev = before.minutesDraft?.rev;
    if (src.chosenMode === null || src.chosenMode === 'notes') {
      await call('meetings.setMinutesMode', { meetingId, mode: 'transcription', ...(src.recordings.some((r) => r.recordingId === recordingId) ? { recordingId } : {}) });
      rev = (await call('meetings.get', { meetingId })).minutesDraft?.rev;
    }
    const draft = await call('meetings.generateMinutes', { meetingId, ...(rev !== undefined ? { expectedRev: rev } : {}) });
    // Choix déjà « texte parlé » avec un autre enregistrement retenu : rien n'est changé, c'est dit (lecture prudente, R3).
    const kept = src.chosenMode === 'transcription' && src.selectedRecordingId && src.selectedRecordingId !== recordingId && !src.joinedRecordingIds?.includes(recordingId) ? src.recordings.find((r) => r.recordingId === src.selectedRecordingId) : undefined;
    const note = kept ? otherRetainedNote(src.joinedRecordingIds ? null : kept.fileName, src.recordings.find((r) => r.recordingId === recordingId)?.fileName ?? 'le nouvel enregistrement') : undefined;
    setChain(meetingId, { phase: 'done', at: draft.generatedAt, ...(note ? { note } : {}) });
  } catch (e) {
    const d = e instanceof ApiError && e.code === 'CONFLICT' ? (e.details as { sections?: unknown } | undefined) : undefined;
    if (d && Array.isArray(d.sections) && d.sections.length > 0) setChain(meetingId, { phase: 'conflict' });
    else setChain(meetingId, { phase: 'failed', step: 'drafting', message: toApiError(e).message });
  }
  return closureState(meetingId);
}

/** Essais : remet l'état en mémoire à zéro. */
export function resetClosureStates(): void {
  chains.clear();
  cancels.clear();
  for (const l of listeners) l();
}

/* ----------------------------------------------------------------------------------------------- Vue pure */

export const CLOSURE_TITLE = 'Préparer le compte rendu';
export const START_LABEL = 'Transcrire et préparer le brouillon';
export const DRAFT_ONLY_LABEL = 'Préparer le brouillon avec le texte parlé';
export const TRANSCRIBER_MISSING = 'La transcription sur ce poste n’est pas disponible depuis ce bloc : utilisez « Transcrire » dans le panneau « Transcription », plus bas.';
/**
 * Phrase près du bouton (relance 1, R2) : le choix de la réunion n'est dit que s'il change (« Mes notes » ou aucun choix) ; un
 * choix « texte parlé » ou IA est gardé tel quel.
 */
export function startNote(switchesChoice: boolean): string {
  return `Un seul clic : la transcription se fait sur ce poste (rien ne quitte le poste), puis le brouillon est régénéré ; vos corrections enregistrées sont gardées. Enregistrez d’abord vos corrections en cours.${switchesChoice ? ' Le choix « Le texte parlé » est pris pour cette réunion.' : ''} Rien n’est lancé sans ce clic.`;
}
export const ONLINE_ONLY_NOTE =
  'Seul un service en ligne est activé pour la transcription : il passe par l’aperçu des données envoyées et votre accord, dans le panneau « Transcription », plus bas. Le brouillon se prépare ensuite ici.';
export const ENGINE_UNREAD_NOTE = 'Le moteur de transcription n’a pas pu être lu. Le brouillon tiré de vos notes reste disponible.';
/** Moteur de transcription du poste ; `unread` : la lecture a échoué. */
type EngineKind = 'local' | 'online_only' | 'none' | 'unread';
export const NO_ENGINE_NOTE = 'Aucun moteur de transcription activé : la transcription reste facultative. Le brouillon tiré de vos notes reste disponible.';
/** Relance 1, R3 : enregistrement retenu (Y) différent de celui que la chaîne vient de transcrire (X). */
export function otherRetainedNote(retained: string | null, transcribed: string): string {
  if (retained === null) return `Brouillon préparé avec les enregistrements réunis ; « ${transcribed} » est transcrit : ajoutez-le dans « Compte rendu » si besoin.`;
  return `Brouillon préparé avec « ${retained} », l’enregistrement retenu ; « ${transcribed} » est transcrit : changez l’enregistrement retenu dans « Compte rendu » si besoin, ou réunissez-les.`;
}

export const OLD_DRAFT_TEXT = 'ancien, sans base de régénération : utilisez « Régénérer à partir de la réunion » ci-dessous, qui vous demandera confirmation.';
export const INTERRUPTED_TEXT = 'interrompue : l’application a été fermée avant la fin. Rien n’est relancé sans vous.';

export interface ProcessingInput {
  recording: { fileName: string; seconds: number | null; audioDeleted: boolean; transcriptOnly: boolean };
  /** Dernière transcription gardée ; `partialUntilMs` (mandat D-288, rd-4g) : transcription partielle, fin du texte reçu. */
  transcript: { version: number; partialUntilMs?: number | null } | null;
  chain: ChainState;
  /** Avancement de la transcription du poste (0 à 100), lu sur le service ; `null` si rien ne tourne. */
  progress: number | null;
  marks: { marked: number; total: number; bySession: number } | null;
  /** Brouillon relu : heure de génération, texte parlé repris (`draftBase.spokenIncluded`), données changées depuis. */
  draft: { generatedAt: string; spoken: boolean; sourceChanged?: boolean; old?: boolean } | null;
  /** Vrai si le clic changera le choix de la réunion (« Mes notes » ou aucun choix → « Le texte parlé »). */
  switchesChoice?: boolean;
  /**
   * `local` : moteur du poste installé et fournisseur présent ; `unavailable` : moteur installé, fournisseur absent ;
   * `online_only` : seulement un service en ligne ; `none` : aucun moteur.
   */
  engine: EngineKind | 'unavailable';
  editable: boolean;
}

export type StepState = 'todo' | 'running' | 'done' | 'failed' | 'interrupted';

export interface ProcessingView {
  steps: { key: 'recording' | 'transcription' | 'marks' | 'draft'; label: string; text: string; state: StepState }[];
  primary: { action: 'start' | 'restart' | 'draft'; label: string } | null;
  cancel: boolean;
  note: string | null;
}

const duration = (s: number | null): string => (s === null ? '' : s < 60 ? ` (${plural(Math.max(0, Math.round(s)), 'seconde', 'secondes')})` : ` (${Math.round(s / 60)} min)`);

/** Lignes du bloc et geste proposé (règle pure, essayée sans écran). */
export function processingView(i: ProcessingInput): ProcessingView {
  // « Terminé » ne vaut que pour le brouillon que la chaîne a produit : régénéré ou changé ensuite, l'état ordinaire revient (R2).
  const doneStale = i.chain.phase === 'done' && (!i.draft || i.draft.generatedAt !== i.chain.at || i.draft.sourceChanged === true);
  // « Brouillon ancien » se relit du brouillon (relance 2, R2) : régénéré depuis par « Régénérer », l'état ordinaire revient.
  const oldStale = i.chain.phase === 'old_draft' && i.draft?.old !== true;
  const c: ChainState = doneStale || oldStale ? IDLE : i.chain;
  const oldDraft = i.draft?.old === true;
  const running = c.phase === 'running' ? c.step : null;
  const stoppedAt = c.phase === 'failed' || c.phase === 'interrupted' ? c.step : null;

  const recording = i.recording.transcriptOnly
    ? { text: 'transcription importée, sans son', state: 'done' as StepState }
    : i.recording.audioDeleted
      ? { text: 'son supprimé', state: 'done' as StepState }
      : { text: `conservé${duration(i.recording.seconds)}`, state: 'done' as StepState };

  // Mandat D-288, rd-4g : une transcription partielle n'est pas « faite » ; la relance complète est proposée.
  const partialUntil = i.transcript && i.transcript.partialUntilMs !== null && i.transcript.partialUntilMs !== undefined ? i.transcript.partialUntilMs : null;
  const complete = i.transcript !== null && partialUntil === null;
  let transcription: { text: string; state: StepState };
  if (running === 'transcribing') transcription = { text: `en cours${i.progress !== null ? ` : ${Math.round(i.progress)} %` : ''}`, state: 'running' };
  else if (stoppedAt === 'transcribing' && c.phase === 'interrupted') transcription = { text: INTERRUPTED_TEXT, state: 'interrupted' };
  else if (stoppedAt === 'transcribing' && c.phase === 'failed') transcription = { text: `échec : ${c.message}${c.advice ? ` ${c.advice}` : ''}`, state: 'failed' };
  else if (i.transcript && partialUntil !== null) transcription = { text: `partielle (${partialUntilLabel(partialUntil)}, version ${i.transcript.version}) : relancez la transcription pour obtenir le texte complet`, state: 'todo' };
  else if (i.transcript) transcription = { text: `faite (version ${i.transcript.version})`, state: 'done' };
  else if (c.phase === 'cancelled') transcription = { text: 'annulée : rien n’a été conservé', state: 'todo' };
  else transcription = { text: 'à faire', state: 'todo' };

  const marks = i.transcript && i.marks ? { text: marksSummary(i.marks.marked, i.marks.total, i.marks.bySession), state: 'done' as StepState } : { text: 'après la transcription', state: 'todo' as StepState };

  let draft: { text: string; state: StepState };
  if (running === 'drafting') draft = { text: 'en cours de préparation', state: 'running' };
  else if (stoppedAt === 'drafting' && c.phase === 'interrupted') draft = { text: 'interrompu avant la préparation du brouillon', state: 'interrupted' };
  else if (stoppedAt === 'drafting' && c.phase === 'failed') draft = { text: `échec : ${c.message}`, state: 'failed' };
  else if (c.phase === 'conflict') draft = { text: 'à trancher : vos corrections touchent des sections que le texte parlé change. Utilisez « Régénérer à partir de la réunion » dans le brouillon ci-dessous.', state: 'failed' };
  else if (c.phase === 'old_draft' || (oldDraft && c.phase === 'idle')) draft = { text: OLD_DRAFT_TEXT, state: 'todo' };
  else if (c.phase === 'unsaved') draft = { text: 'en attente : enregistrez d’abord vos corrections du brouillon, puis « Relancer ».', state: 'todo' };
  else if (c.phase === 'done') draft = { text: `régénéré à ${localClock(c.at)}, ${i.draft?.spoken ? 'avec le texte parlé' : 'sans texte parlé'} ; vos corrections enregistrées sont gardées`, state: 'done' };
  else if (i.draft?.spoken) draft = { text: `tiré du texte parlé à ${localClock(i.draft.generatedAt)}`, state: 'done' };
  else if (i.draft) draft = { text: `tiré de vos notes à ${localClock(i.draft.generatedAt)}`, state: 'todo' };
  else draft = { text: 'à préparer', state: 'todo' };

  const steps: ProcessingView['steps'] = [
    { key: 'recording', label: 'Enregistrement', ...recording },
    { key: 'transcription', label: 'Transcription', ...transcription },
    { key: 'marks', label: 'Repères', ...marks },
    { key: 'draft', label: 'Brouillon', ...draft },
  ];

  if (!i.editable) return { steps, primary: null, cancel: false, note: 'Lecture seule : rien ne peut être lancé ici.' };
  if (running) return { steps, primary: null, cancel: running === 'transcribing', note: null };
  const canTranscribe = i.engine === 'local' && !i.recording.audioDeleted && !i.recording.transcriptOnly;
  if (c.phase === 'interrupted' || c.phase === 'failed' || c.phase === 'unsaved' || c.phase === 'cancelled') {
    const needsTranscript = !complete;
    if (needsTranscript && !canTranscribe) return { steps, primary: null, cancel: false, note: engineNote(i) };
    // Annulée trop tard, texte gardé : seul le brouillon reste à préparer.
    if (c.phase === 'cancelled' && complete) return { steps, primary: { action: 'draft', label: DRAFT_ONLY_LABEL }, cancel: false, note: null };
    return { steps, primary: { action: 'restart', label: c.phase === 'failed' ? 'Réessayer' : c.phase === 'cancelled' ? START_LABEL : 'Relancer' }, cancel: false, note: null };
  }
  if (c.phase === 'done') return { steps, primary: null, cancel: false, note: c.note ?? null };
  if (c.phase === 'conflict' || c.phase === 'old_draft') return { steps, primary: null, cancel: false, note: null };
  // Brouillon ancien et texte déjà là : la chaîne ne régénérerait rien ; « Régénérer à partir de la réunion » reste le geste.
  if (complete) return i.draft?.spoken || oldDraft ? { steps, primary: null, cancel: false, note: null } : { steps, primary: { action: 'draft', label: DRAFT_ONLY_LABEL }, cancel: false, note: null };
  if (canTranscribe) return { steps, primary: { action: 'start', label: START_LABEL }, cancel: false, note: startNote(i.switchesChoice === true) };
  return { steps, primary: null, cancel: false, note: engineNote(i) };
}

/** Pourquoi le bloc ne propose pas la transcription d'un clic. */
function engineNote(i: ProcessingInput): string {
  if (i.recording.audioDeleted) return 'Le son a été supprimé : il ne peut plus être transcrit.';
  if (i.engine === 'unavailable') return TRANSCRIBER_MISSING;
  if (i.engine === 'unread') return ENGINE_UNREAD_NOTE;
  return i.engine === 'online_only' ? ONLINE_ONLY_NOTE : NO_ENGINE_NOTE;
}

export function MinutesProcessingView({ view, onPrimary, onCancel, busy, headingRef }: { view: ProcessingView; onPrimary: () => void; onCancel: () => void; busy?: boolean; headingRef?: Ref<HTMLHeadingElement> }) {
  return (
    <section className="meetings-block minutes-processing" aria-labelledby="minutes-processing-h" data-minutes-processing>
      <h3 id="minutes-processing-h" tabIndex={-1} ref={headingRef}>
        {CLOSURE_TITLE}
      </h3>
      <ol className="minutes-processing-steps">
        {view.steps.map((s) => (
          <li key={s.key} data-step={s.key} data-step-state={s.state}>
            <strong>{s.label}</strong> : <span role={s.key === 'transcription' || s.key === 'draft' ? 'status' : undefined}>{s.text}</span>
          </li>
        ))}
      </ol>
      {view.note && <p className="small muted">{view.note}</p>}
      {(view.primary || view.cancel) && (
        <p className="minutes-processing-tools">
          {view.primary && (
            <Button variant="primary" disabled={busy} onClick={onPrimary} data-closure-action={view.primary.action}>
              {view.primary.label}
            </Button>
          )}
          {view.cancel && (
            <Button variant="ghost" onClick={onCancel}>
              Annuler la transcription
            </Button>
          )}
        </p>
      )}
    </section>
  );
}

/* ----------------------------------------------------------------------------------------------- Conteneur */

/** Enregistrement suivi par le bloc : celui d'une chaîne en cours ou interrompue, sinon le dernier son à transcrire, sinon le retenu. */
export function targetRecording(recordings: readonly RecordingSummary[], chain: ChainState, selectedRecordingId: string | null): RecordingSummary | null {
  const byId = (id: string | null) => recordings.find((r) => r.id === id) ?? null;
  if (chain.phase === 'running' || chain.phase === 'interrupted') {
    const r = byId(chain.recordingId);
    if (r) return r;
  }
  const selected = byId(selectedRecordingId);
  const latest = [...recordings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Un son à transcrire plus récent que l'enregistrement retenu (ou, sans retenu, le dernier) ; sinon le retenu.
  const toDo = latest.find((r) => r.source !== 'transcript' && !r.audioDeletedAt && r.transcripts.every((t) => t.deletedAt) && (!selected || r.createdAt > selected.createdAt));
  return toDo ?? selected ?? latest[0] ?? null;
}

/** Données lues par le bloc : enregistrements et captures, source du compte rendu, moteur du poste, services en ligne. */
export function useClosureData(detail: MeetingDetail) {
  const meetingId = detail.meeting.id;
  const recs = useQuery(() => call('recordings.meeting', { meetingId }), [meetingId]);
  const src = useQuery(() => call('meetings.minutesSource', { meetingId }), [meetingId]);
  const engine = useQuery(() => call('providers.localEngine', {}), [], exceptProjectContent);
  const configs = useQuery(() => call('providers.list', undefined), [], exceptProjectContent);
  const online = (configs.data ?? []).some((c) => c.enabled && c.capability === 'transcription' && !c.embedded);
  const local = (engine.data && engine.data.state !== 'not_installed') || (configs.data ?? []).some((c) => c.enabled && c.capability === 'transcription' && c.embedded);
  // Moteur ou connexions non lus : jamais « Aucun moteur activé ».
  const kind: EngineKind = local ? 'local' : online ? 'online_only' : (engine.failed && !engine.data) || (configs.failed && !configs.data) ? 'unread' : 'none';
  return { recs: recs.data ?? null, src: src.data ?? null, engine: kind, reload: () => (recs.reload(), src.reload()) };
}

/** Entrées de la vue tirées des lectures (pur). */
export function processingInput(
  detail: MeetingDetail,
  state: { recs: Pick<MeetingRecordingState, 'recordings' | 'captures'>; src: MinutesSourceInfo | null; engine: EngineKind },
  chain: ChainState,
  progress: number | null,
  transcriberPresent: boolean,
): { input: ProcessingInput; recording: RecordingSummary } | null {
  const rec = targetRecording(state.recs.recordings, chain, state.src?.selectedRecordingId ?? null);
  if (!rec) return null;
  const live = rec.transcripts.filter((t) => !t.deletedAt);
  // Chaîne interrompue pendant la transcription, mais le texte existe depuis (bouton « Transcrire » du panneau, ou transcription
  // finie avant la fermeture) : seule la préparation du brouillon reste à faire.
  if (chain.phase === 'interrupted' && chain.step === 'transcribing' && live.length > 0) chain = { ...chain, step: 'drafting' };
  const capture = state.recs.captures.find((c) => c.recordingId === rec.id);
  const marks = state.src && state.src.selectedRecordingId === rec.id ? marksList(detail.agenda, state.src.marks, state.src.session) : null;
  return {
    recording: rec,
    input: {
      recording: { fileName: rec.fileName, seconds: capture ? capture.seconds : null, audioDeleted: !!rec.audioDeletedAt, transcriptOnly: rec.source === 'transcript' },
      transcript: live.length ? (({ version, partialUntilMs }) => ({ version, partialUntilMs: partialUntilMs ?? null }))(live.reduce((a, b) => (b.version > a.version ? b : a))) : null,
      chain,
      progress,
      marks: marks ? { marked: marks.length, total: detail.agenda.length, bySession: marks.filter((m) => m.origin === 'session').length } : null,
      draft: detail.minutesDraft
        ? {
            generatedAt: detail.minutesDraft.generatedAt,
            spoken: state.src?.draftBase?.mode === 'transcription' && state.src.draftBase.spokenIncluded,
            sourceChanged: detail.minutesDraft.sourceChanged === true,
            old: detail.minutesDraft.regenerationBase !== true,
          }
        : null,
      switchesChoice: !!state.src && (state.src.chosenMode === null || state.src.chosenMode === 'notes'),
      engine: state.engine === 'local' && !transcriberPresent ? 'unavailable' : state.engine,
      editable: detail.editable.content,
    },
  };
}

/**
 * Avancement de la transcription du poste lu sur le service tant que la chaîne transcrit (toutes les 500 ms). Annulation demandée
 * avant que le suivi n'existe : redemandée dès qu'il apparaît (comme le panneau « Transcription », R4).
 */
function useProgress(meetingId: string, chain: ChainState): number | null {
  const [percent, setPercent] = useState<number | null>(null);
  const recordingId = chain.phase === 'running' && chain.step === 'transcribing' ? chain.recordingId : null;
  useEffect(() => {
    setPercent(null);
    if (!recordingId) return;
    let alive = true;
    const tick = () =>
      void call('recordings.transcriptionProgress', { recordingId }).then(
        (p) => {
          if (p && !p.cancelRequested && closureCancelRequested(meetingId)) void call('recordings.cancelTranscription', { recordingId }).catch(() => undefined);
          if (alive) setPercent(p ? Math.min(100, Math.max(0, Math.round(p.percent))) : null);
        },
        () => undefined,
      );
    tick();
    const t = setInterval(tick, 500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [meetingId, recordingId]);
  return percent;
}

/** Réunions dont le bloc de suivi doit prendre le focus à son affichage (clic dans le bloc de clôture). */
const focusFollow = new Set<string>();

/** Lance la chaîne pour l'enregistrement suivi (geste de la personne seulement). */
export function startClosure(detail: MeetingDetail, recording: RecordingSummary, hasTranscript: boolean): Promise<ChainState> {
  return runClosure(detail.meeting.id, recording.id, { transcribe: !hasTranscript, transcriber: closureTranscriber() });
}

/** Bloc de suivi dans l'onglet « Compte rendu » (réunion tenue, enregistrée). */
export function MinutesProcessing({ detail }: { detail: MeetingDetail }) {
  const meetingId = detail.meeting.id;
  const chain = useClosureState(meetingId);
  const data = useClosureData(detail);
  const progress = useProgress(meetingId, chain);
  const [busy, setBusy] = useState(false);
  const runningStep = chain.phase === 'running' ? chain.step : '';
  // Chaque étape franchie relit les enregistrements et la source du compte rendu.
  useEffect(() => {
    data.reload();
  }, [chain.phase, runningStep]);
  const heading = useRef<HTMLHeadingElement>(null);
  // Arrivée depuis le bloc de clôture : le focus va au titre du bloc de suivi.
  useEffect(() => {
    // La demande attend que le bloc soit affiché (lectures arrivées) : jamais consommée par un rendu vide (relance 1, R6).
    if (heading.current && focusFollow.delete(meetingId)) heading.current.focus();
  });
  if (detail.category !== 'done' || !data.recs || !data.src) return null;
  const built = processingInput(detail, { recs: data.recs, src: data.src, engine: data.engine }, chain, progress, closureTranscriber() !== null);
  if (!built) return null;
  const view = processingView(built.input);
  const primary = async () => {
    // Le bouton disparaît pendant la chaîne : le focus reste dans le bloc, sur son titre.
    heading.current?.focus();
    setBusy(true);
    try {
      // rd-4g : une partielle se relance (transcription complète), jamais prise pour un texte complet.
      await startClosure(detail, built.recording, built.input.transcript !== null && (built.input.transcript.partialUntilMs ?? null) === null);
    } finally {
      setBusy(false);
    }
  };
  return <MinutesProcessingView view={view} busy={busy} headingRef={heading} onPrimary={() => void primary()} onCancel={() => void cancelClosure(meetingId)} />;
}

/**
 * Bloc de clôture sous l'en-tête de la réunion (D-300) : réunion tenue et enregistrée, transcription à faire. Le clic lance la
 * chaîne et ouvre l'onglet « Compte rendu », où l'avancement se suit. Rien d'autre n'est montré ici.
 */
export function ClosurePrompt({ detail, onFollow }: { detail: MeetingDetail; onFollow: () => void }) {
  const chain = useClosureState(detail.meeting.id);
  const data = useClosureData(detail);
  if (detail.category !== 'done' || !data.recs || !data.src) return null;
  const built = processingInput(detail, { recs: data.recs, src: data.src, engine: data.engine }, chain, null, closureTranscriber() !== null);
  if (!built) return null;
  const view = processingView(built.input);
  if (view.primary?.action !== 'start') return null;
  return (
    <div className="banner meetings-banner-info minutes-processing-prompt" data-closure-prompt>
      <strong>Réunion enregistrée.</strong> {view.note}{' '}
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          void startClosure(detail, built.recording, false);
          focusFollow.add(detail.meeting.id);
          onFollow();
        }}
      >
        {START_LABEL}
      </Button>
    </div>
  );
}
