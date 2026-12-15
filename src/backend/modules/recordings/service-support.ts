/**
 * Enregistrements — constantes, lignes de la base et aides sans état partagées par les couches du service (`service.ts`, US-053).
 */
import { createHash } from 'node:crypto';
import { rmSync, statSync } from 'node:fs';
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { CaptureMimeType, CaptureStatus, RetentionRule } from '../../../core/contracts/api/recordings';
import { PosError } from '../../../core/contracts/errors';
import { UUID_PATTERN } from '../../../core/domain/ids';
import type { MediaGate } from '../../app/media-gate';
import { PARTIAL_SUFFIX, publishWithoutReplace } from '../../util/files';


export const RECORDING_ENTITY = 'recording';
export const RECORDING_CONSENT_ENTITY = 'recording_consent';
export const RECORDING_TRANSCRIPT_ENTITY = 'recording_transcript';
export const RECORDING_RETENTION_ENTITY = 'recording_retention';

/** Règle de conservation enregistrée (réglage `retention.<genre>`). */
export interface StoredRule {
  days: number | null;
  justification: string | null;
  setBy?: string | null;
  setAt?: string | null;
  auto?: RetentionRule['auto'];
  lastAutoRun?: RetentionRule['lastAutoRun'];
}

/** Validité d'un jeton d'accord d'envoi (minutes) : l'envoi suit immédiatement l'accord. */
export const SEND_TOKEN_MINUTES = 15;

export type Call = <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

export interface ConsentRow {
  id: string;
  meeting_id: string;
  project_id: string;
  kind: 'recording' | 'external_send';
  decision: 'granted' | 'refused' | 'withdrawn';
  participants_informed: number;
  notice: string | null;
  note: string | null;
  recording_id: string | null;
  config_id: string | null;
  destination: string | null;
  data_sent: string;
  language: string | null;
  token_sha256: string | null;
  expires_at: string | null;
  used_at: string | null;
  at: string;
  by_name: string;
}

export interface RecordingRow {
  id: string;
  meeting_id: string;
  project_id: string;
  consent_id: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  size: number;
  sha256: string;
  created_at: string;
  created_by: string;
  audio_deleted_at: string | null;
  audio_deleted_by: string | null;
  retention_run_id?: string | null;
  /** NULL : un son ; 'transcript' : transcription importée, sans son (migration `recordings.0011_sources`). */
  source_kind?: string | null;
  source_platform?: string | null;
  authorized_by?: string | null;
  authorized_on?: string | null;
}

/** Refus commun des chemins du son pour une transcription importée (RD-1e). */
export const NO_SOUND_MESSAGE = 'Cette source est une transcription importée : elle n’a pas de son.';
export const isTranscriptSource = (r: { source_kind?: string | null }) => r.source_kind === 'transcript';

export interface TranscriptRow {
  id: string;
  recording_id: string;
  meeting_id: string;
  project_id: string;
  version: number;
  text: string;
  segments: string;
  language: string | null;
  provider_label: string;
  model: string;
  destination: string;
  send_consent_id: string;
  text_sha256: string;
  characters: number;
  created_at: string;
  created_by: string;
  deleted_at: string | null;
  corrected_from?: number | null;
  /** Mandat D-288, rd-4g : fin du dernier passage reçu d'une transcription partielle ; NULL : complète. */
  partial_until_ms?: number | null;
}

/** Durée d'un armement du micro, renouvelé à chaque morceau reçu (le client en envoie un par seconde environ). */
export const CAPTURE_ARM_MS = 60_000;

/**
 * Test du micro avant la séance (mandat D-288, tranche r3-micro ; D-304) : le test en cours, au plus un par garde du
 * micro (une garde par application). Gardé hors de la base et hors du service d'un espace : rien n'est écrit, et un test
 * lancé avant une fermeture de l'espace reste connu (et retiré) de la garde qui l'a armé.
 */
export interface MicrophoneTestRun {
  id: string;
  meetingId: string;
  /** Échéance, en millisecondes (même horloge que la garde du micro : celle du système). */
  until: number;
}
export const microphoneTests = new WeakMap<MediaGate, MicrophoneTestRun>();

/**
 * Fin d'un test du micro : retire l'armement **du test seulement** (jamais celui d'une capture), puis l'oublie. Sans
 * `testId`, termine le test en cours quel qu'il soit (fermeture de l'espace). Sans effet s'il n'y a pas de test.
 */
export function endMicrophoneTest(media: MediaGate | null, testId?: string): void {
  if (!media) return;
  const t = microphoneTests.get(media);
  if (!t || (testId !== undefined && t.id !== testId)) return;
  microphoneTests.delete(media);
  media.disarmMicrophone(t.id);
}
/** Fenêtre après la pause pendant laquelle un morceau livré en retard par l'enregistreur est encore accepté (LM4-3). */
export const CAPTURE_LATE_MS = 5_000;

export interface CaptureRow {
  id: string;
  meeting_id: string;
  project_id: string;
  consent_id: string;
  file_path: string;
  mime_type: CaptureMimeType;
  status: CaptureStatus;
  bytes: number;
  chunks: number;
  last_seq: number;
  active_ms: number;
  active_since: string | null;
  started_at: string;
  started_by: string;
  ended_at: string | null;
  recording_id: string | null;
  note: string | null;
  /** Intervalles non recueillis (JSON, RD-4f) ; NULL : capture ancienne sans relevé. */
  gaps?: string | null;
}

export const RECORDING_CAPTURE_ENTITY = 'recording_capture';

/** Signature attendue au début du premier morceau d'une capture (M3-M-5 : même contrôle que l'import, M2-M-7). */
export const CAPTURE_SIGNATURES: Record<CaptureMimeType, readonly number[]> = {
  'audio/webm': [0x1a, 0x45, 0xdf, 0xa3], // en-tête EBML
  'audio/ogg': [0x4f, 0x67, 0x67, 0x53], // « OggS »
};

/**
 * Empreinte d'un jeton d'accord d'envoi, liée au compte qui l'a émis (M2R2-K-4) : présenté sous un autre compte, le
 * jeton ne correspond à aucun accord (refus, rien n'est envoyé). Seule l'empreinte est gardée.
 */
export const tokenHash = (token: string, actorId: string) => createHash('sha256').update(`${actorId}\u0000${token}`).digest('hex');

/**
 * Liste fermée des causes d'arrêt ou de refus d'un envoi (données des traces `discarded` et `failed`) : aucune donnée
 * personnelle ; une cause hors de cette liste est remplacée par la cause générique (M2R6-M-4).
 */
export const SEND_CAUSES = new Set([
  'accord d’enregistrement retiré',
  'accord d’enregistrement refusé',
  'accord d’enregistrement absent',
  'accord d’enregistrement retiré pendant l’envoi',
  'accord d’enregistrement refusé pendant l’envoi',
  'repère de l’envoi introuvable',
  'transcription supprimée (conservation)',
  'audio supprimé (conservation)',
  'accord d’envoi non valable',
  'fichier audio introuvable',
  'fichier audio hors du dossier',
  'audio trop grand',
  'fichier audio modifié',
  'source sans son',
  'audio supprimé après la transcription',
]);

/** Cause vraie d'un son supprimé : règle de conservation (ligne de conservation) ou choix de la personne (RD-4d). */
export const goneBy = (r: { retention_run_id?: string | null }) =>
  r.retention_run_id ? { cause: 'audio supprimé (conservation)', words: '(conservation)' } : { cause: 'audio supprimé après la transcription', words: 'après la transcription, au choix de la personne' };
/** Mandat D-288, rd-4g : borne du nombre de passages repris d'un relevé (comme la lecture du texte parlé au compte rendu). */
export const PARTIAL_MAX_PASSAGES = 20_000;

export const GENERIC_SEND_CAUSE = 'échec de l’envoi ou du moteur';

/** Cause d'arrêt d'un envoi (libellé neutre « reçu après l'arrêt de l'envoi », M2R3-M-5). */
export interface SendStop {
  cause: string;
  message: string;
}

/**
 * Le dossier d'un enregistrement est `files/recordings/<réunion>/` : l'identifiant d'une réunion reçue d'un autre poste n'a
 * d'autre forme que celle d'un identifiant créé par l'application (SEC-REPLAY-IDENTIFIANTS). Refus avant toute écriture.
 */
export function assertMeetingDirId(meetingId: string): void {
  if (!UUID_PATTERN.test(meetingId)) throw new PosError('VALIDATION', 'Identifiant de réunion invalide : rien n’a été enregistré.');
}

/**
 * Fichier d'une capture publié sous son nom final alors que la transaction a échoué sans retrait d'accord
 * (D229-CAPTURE-ARRET) : il reprend son nom de fichier partiel, sans jamais remplacer un fichier existant. Si le partiel
 * est encore là et que c'est le même fichier (lien physique resté parce que son retrait a échoué, par exemple tenu par un
 * antivirus sous Windows ; revue, R2 et R3), seul le nom final est retiré : le son reste sous le nom partiel, à reprendre,
 * ou purgé avec lui si l'accord est retiré. Tout autre échec : le fichier reste sous son nom final, jamais effacé (limite
 * écrite) ; l'erreur d'origine est rendue par l'appelant.
 */
export function returnToPartial(abs: string): void {
  const partial = `${abs}${PARTIAL_SUFFIX}`;
  try {
    publishWithoutReplace(abs, partial);
  } catch {
    try {
      const a = statSync(abs);
      const b = statSync(partial);
      // Identité inconnue (numéro de nœud nul sur certains volumes) ou tailles différentes : rien n'est effacé.
      if (a.ino !== 0 && a.ino === b.ino && a.dev === b.dev && a.size === b.size) rmSync(abs, { force: true });
    } catch {
      /* le fichier reste sous son nom final */
    }
  }
}
