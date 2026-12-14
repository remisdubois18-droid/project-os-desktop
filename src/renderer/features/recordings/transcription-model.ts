/**
 * Logique pure du panneau « Transcription » (C2, UC-31) : état du moteur lu à l'écran, préparation du moteur en un geste,
 * chaîne « préparer le son → annoncer la durée → transcrire », lecture des échecs. Aucun accès direct à l'API : l'appelant
 * passe `call` (essais : faux `call`). Aucune règle du module `recordings` n'est contournée : l'aperçu (`previewSend`, qui
 * porte l'empreinte) précède toujours `transcribe`, qui exige l'accord d'enregistrement et émet le jeton à usage unique.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { LocalEngineState } from '../../../core/contracts/api/providers';
import type { TranscriptDetail } from '../../../core/contracts/api/recordings';
import { estimateSeconds, formatDuration, planDuration, type DurationLevel } from '../../../core/recordings/transcription-plan';
import { ASK_ADMIN, failureText, LOCAL_SENTENCE, type FailureText } from './transcription-text';

export type CallFn = <M extends ApiMethod>(method: M, ...args: ApiParams<M> extends undefined ? [params?: ApiParams<M>] : [params: ApiParams<M>]) => Promise<ApiResult<M>>;

/* ------------------------------------------------------------------------------------------ État du moteur */

export type EngineAction = 'none' | 'prepare' | 'ask_admin' | 'install' | 'install_model';

export interface EngineView {
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  title: string;
  text: string;
  /** Marche à suivre quand le moteur n'est pas installé. */
  steps: string[];
  /** Détail technique : montré seulement dans le bloc replié « Détails techniques ». */
  technical: string | null;
  action: EngineAction;
}

/**
 * Ce que l'écran dit du moteur du poste. `state` est `null` quand le compte ne peut pas lire l'état (droit refusé, lu sans
 * refus inscrit) ; `canPrepare` : le compte peut configurer un fournisseur (droit d'administration en équipe).
 */
export function engineView(state: LocalEngineState | null, canPrepare: boolean): EngineView {
  if (!state) {
    return { tone: 'neutral', title: 'Moteur de transcription : état inconnu', text: `Votre compte ne peut pas lire l’état du moteur. ${ASK_ADMIN}`, steps: [], technical: null, action: 'ask_admin' };
  }
  switch (state.state) {
    case 'model_missing':
      return {
        tone: 'warning',
        title: 'Transcription sur ce poste : modèle à installer',
        text: `Le modèle de transcription n’est pas encore sur ce poste (${formatModelSize(state.modelBytes)}, une seule fois). Téléchargez-le, ou copiez-le depuis un dossier si ce poste n’a pas internet. Ensuite, la transcription se fait sans internet : rien ne quitte le poste.`,
        steps: [],
        technical: state.detail,
        action: 'install_model',
      };
    case 'not_installed':
      return {
        tone: 'warning',
        title: 'Moteur de transcription non installé : voici comment faire',
        text: 'Ce poste n’a pas le moteur de transcription. La transcription reste facultative : sans elle, vous pouvez enregistrer et relire vos réunions.',
        steps: [
          'Fermez l’application.',
          'Installez la version de l’application qui contient le moteur de transcription (demandez-la à la personne qui gère votre poste).',
          'Rouvrez l’application et revenez dans cette réunion.',
        ],
        technical: state.detail,
        action: 'install',
      };
    case 'to_prepare':
      return canPrepare
        ? { tone: 'neutral', title: 'Moteur de transcription : à préparer', text: 'Il sera préparé au premier clic sur « Transcrire » (une seule fois, quelques secondes).', steps: [], technical: state.detail, action: 'prepare' }
        : { tone: 'neutral', title: 'Moteur de transcription : à préparer', text: ASK_ADMIN, steps: [], technical: state.detail, action: 'ask_admin' };
    case 'failing':
      return canPrepare
        ? { tone: 'danger', title: 'Moteur de transcription : ne démarre pas', text: 'Le dernier contrôle du moteur a échoué. « Transcrire » refait le contrôle ; si cela échoue encore, voyez les détails techniques.', steps: [], technical: state.detail, action: 'prepare' }
        : { tone: 'danger', title: 'Moteur de transcription : ne démarre pas', text: `Le dernier contrôle du moteur a échoué. ${ASK_ADMIN}`, steps: [], technical: state.detail, action: 'ask_admin' };
    case 'ready':
      return { tone: 'success', title: 'Moteur de transcription : prêt', text: LOCAL_SENTENCE, steps: [], technical: null, action: 'none' };
  }
}

/** Taille lisible du modèle (« environ 358 Mo ») ; inconnue : « environ 360 Mo ». */
export function formatModelSize(bytes: number | undefined): string {
  if (!bytes) return 'environ 360 Mo';
  return `environ ${Math.round(bytes / 1024 / 1024)} Mo`;
}

/** Avancement lisible de l'installation du modèle (« 120 Mo sur 358 Mo »). */
export function modelProgressText(p: { mode: 'download' | 'import'; done: number; of: number }): string {
  const mb = (n: number) => Math.round(n / 1024 / 1024);
  return `${p.mode === 'download' ? 'Téléchargement' : 'Copie'} du modèle : ${mb(p.done)} Mo sur ${mb(p.of)} Mo`;
}

/* ------------------------------------------------------------------------- Préparation du moteur en un geste */

/** Échec de la préparation : porte la cause lisible et le détail technique. */
export class PrepareError extends Error {
  constructor(
    message: string,
    readonly technical: string,
  ) {
    super(message);
    this.name = 'PrepareError';
  }
}

/**
 * Prépare le moteur du poste avec les trois appels existants : `providers.create` (si aucune connexion), `providers.test`
 * (contrôle du moteur), `providers.enable` (activation avec accord : aucune donnée ne quitte le poste). Arrêt au premier
 * échec. Une connexion déjà prête est réutilisée sans aucun appel. Rend l'identifiant de la connexion.
 */
export async function prepareEngine(call: CallFn, state: LocalEngineState): Promise<string> {
  if (state.state === 'ready' && state.configId) return state.configId;
  if (state.state === 'not_installed') throw new PrepareError('Le moteur de transcription n’est pas installé sur ce poste.', state.detail);
  if (state.state === 'model_missing') throw new PrepareError('Le modèle de transcription n’est pas encore sur ce poste : téléchargez-le ou copiez-le depuis un dossier (bouton au-dessus).', state.detail);
  let id = state.configId;
  if (!id) id = (await call('providers.create', { providerId: 'transcription-local' })).id;
  const tested = await call('providers.test', { id });
  if (!tested.ok) {
    throw new PrepareError('Le contrôle du moteur a échoué : la transcription ne peut pas démarrer.', tested.error ?? tested.steps.filter((s) => !s.ok).map((s) => `${s.label} : ${s.detail}`).join(' ; '));
  }
  const fresh = await call('providers.get', { id });
  if (!fresh.enabled) await call('providers.enable', { id, rev: fresh.rev, consent: true });
  return id;
}

/* ------------------------------------------------------------------------------------- Durée annoncée avant */

export interface DurationNote {
  /** « Durée : 1 h 12 » ; `null` tant qu'elle est inconnue. */
  durationText: string | null;
  level: DurationLevel;
  warning: string | null;
  /** « Temps estimé : environ 25 min (estimation prudente) » ; `null` si la durée est inconnue. */
  estimateText: string | null;
}

export function durationNote(audioSeconds: number | null, medianRatio: number | null): DurationNote {
  if (audioSeconds === null || !Number.isFinite(audioSeconds)) return { durationText: null, level: 'ok', warning: null, estimateText: null };
  const plan = planDuration(audioSeconds);
  const estSeconds = estimateSeconds(audioSeconds, medianRatio);
  const est = estSeconds < 60 ? 'moins d’une minute' : `environ ${formatDuration(estSeconds)}`;
  return {
    durationText: `Durée : ${formatDuration(audioSeconds)}`,
    level: plan.level,
    warning: plan.message,
    estimateText: plan.level === 'refused' ? null : `Temps estimé : ${est}${medianRatio === null ? ' (estimation prudente, non mesurée sur ce poste)' : ' (d’après vos transcriptions mesurées)'}`,
  };
}

/** Durée du son préparé : PCM 16 bits mono 16 kHz, 32 000 octets par seconde après l'en-tête de 44 octets. */
export function wavSeconds(wav: Uint8Array): number {
  return Math.max(0, wav.byteLength - 44) / 32000;
}

/* ------------------------------------------------------------------------------ Aperçu et case : qui les exige */

/**
 * Le raccourci du moteur du poste (une phrase près du bouton, pas d'aperçu ni de case) ne s'applique **jamais** à un
 * service en ligne : celui-ci garde l'aperçu des données envoyées et sa case d'accord, sans exception (R-31, D-27).
 */
export function needsPreviewAndCheckbox(config: { embedded: boolean }): boolean {
  return !config.embedded;
}

/* ----------------------------------------------------------------------------------------------- Échecs */

export interface FailureView extends FailureText {
  kind: string;
  /** Message brut et détails : seulement dans « Détails techniques ». */
  technical: string | null;
}

export function failureOf(e: unknown): FailureView {
  if (e instanceof PrepareError) return { kind: 'engine_not_ready', ...failureText('engine_not_ready'), message: e.message, technical: e.technical };
  const err = e as { code?: string; message?: string; details?: unknown } | null;
  const details = err?.details && typeof err.details === 'object' && !Array.isArray(err.details) ? (err.details as { kind?: unknown; providerMessage?: unknown }) : {};
  const kind = err?.code === 'CANCELLED' ? 'cancelled' : typeof details.kind === 'string' ? details.kind : err instanceof DecodeError ? err.kind : 'unknown';
  const base = failureText(kind);
  // Les refus ordinaires (accord, droit, projet clôturé…) gardent leur phrase : elle est déjà écrite pour la personne.
  const plain = !details.kind && err?.code && err.code !== 'CANCELLED' && !(err instanceof DecodeError) && typeof err.message === 'string' && kind === 'unknown';
  const technical = [typeof err?.message === 'string' ? err.message : null, typeof details.providerMessage === 'string' ? details.providerMessage : null].filter(Boolean).join(' — ') || null;
  return plain ? { kind, message: err!.message!, advice: '', technical: null } : { kind, ...base, technical };
}

/** Échec de la préparation du son (lecture du fichier par le navigateur) : genre `sound_unreadable`, `memory` ou `too_long`. */
export class DecodeError extends Error {
  constructor(
    readonly kind: 'sound_unreadable' | 'memory' | 'too_long',
    message: string,
  ) {
    super(message);
    this.name = 'DecodeError';
  }
}

/* ----------------------------------------------------------------------------- Chaîne « moteur du poste » */

export type Stage = 'engine' | 'sound' | 'running';

export interface LocalRunDeps {
  call: CallFn;
  /** Prépare le son : WAV 16 kHz mono. */
  decode: (data: Uint8Array, fileName: string) => Promise<Uint8Array<ArrayBuffer>>;
  /** Vrai si la personne a demandé l'annulation (consultée aux points de passage avant l'envoi au moteur). */
  isCancelled: () => boolean;
  setStage: (stage: Stage) => void;
  /** Durée connue (secondes) : annoncée **avant** l'envoi au moteur. */
  onDuration: (seconds: number) => void;
  now?: () => number;
}

export type LocalRunResult = { kind: 'done'; transcript: TranscriptDetail } | { kind: 'cancelled' };

/**
 * Transcription par le moteur du poste, d'un seul geste : moteur prêt (ou préparé), son préparé et sa durée annoncée,
 * aperçu (empreinte), puis `transcribe` avec `consent: true` — la phrase près du bouton tient lieu de case pour le seul
 * moteur du poste (D-27, R-31 : l'accord d'enregistrement est exigé par le module, le jeton est à usage unique).
 * Une annulation demandée avant l'envoi au moteur n'appelle jamais `recordings.transcribe`.
 */
export async function transcribeOnPoste(deps: LocalRunDeps, p: { recordingId: string; language: string | null; engine: LocalEngineState; dropAudio?: boolean }): Promise<LocalRunResult> {
  const { call } = deps;
  const now = deps.now ?? Date.now;
  // « Préparation du moteur » n'est dite que si le moteur n'est pas déjà prêt.
  if (p.engine.state !== 'ready') deps.setStage('engine');
  const configId = await prepareEngine(call, p.engine);
  if (deps.isCancelled()) return { kind: 'cancelled' };
  deps.setStage('sound');
  const audio = await call('recordings.audioData', { recordingId: p.recordingId });
  const t0 = now();
  const wav = await deps.decode(audio.data, audio.fileName);
  const decodeMs = Math.max(0, Math.round(now() - t0));
  const seconds = wavSeconds(wav);
  deps.onDuration(seconds);
  if (planDuration(seconds).level === 'refused') throw new DecodeError('too_long', planDuration(seconds).message ?? 'Enregistrement trop long.');
  if (deps.isCancelled()) return { kind: 'cancelled' };
  const language = p.language ? { language: p.language } : {};
  const preview = await call('recordings.previewSend', { recordingId: p.recordingId, configId, ...language });
  if (deps.isCancelled()) return { kind: 'cancelled' };
  deps.setStage('running');
  try {
    const transcript = await call('recordings.transcribe', { recordingId: p.recordingId, configId, ...language, fingerprint: preview.fingerprint, consent: true, decodedWav: wav, decodeMs, ...(p.dropAudio ? { dropAudio: true as const } : {}) });
    return { kind: 'done', transcript };
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'CANCELLED') return { kind: 'cancelled' };
    throw e;
  }
}
