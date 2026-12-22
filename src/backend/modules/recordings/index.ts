/**
 * Module backend « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Migrations : identifiants `recordings.NNNN_nom`. Méthodes d'API : `recordings.*` (contrat :
 * src/core/contracts/api/recordings.ts). Fichiers audio : `files/recordings/<réunion>/`, copiés par `copyFileAtomic`
 * (`src/backend/util/files.ts`, coordination). Envoi à un moteur externe : méthode `providers.*` appelée par le
 * dispatcher (`ctx.app.call`), jamais un second client dans ce module ; la réunion est lue par `meetings.get`.
 */
import type { RecordingsApi } from '../../../core/contracts/api';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { recordingsMigrations } from './migrations';
import { RECORDING_CAPTURE_ENTITY, RECORDING_CONSENT_ENTITY, RECORDING_ENTITY, RECORDING_RETENTION_ENTITY, RECORDING_TRANSCRIPT_ENTITY, endMicrophoneTest } from './service-support';
import { RecordingService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

type Call = ConstructorParameters<typeof RecordingService>[1];
type Media = ConstructorParameters<typeof RecordingService>[2];
const service = (s: WorkspaceSession, call: Call, media: Media) => s.service('recordings', (x) => new RecordingService(x, call, media));
/**
 * Accès au micro reçu par `createHandlers` (une application par processus) : à l'ouverture d'un espace, l'armement d'une
 * capture restée ouverte par la session précédente est retiré aussitôt (M3-M-3), sans attendre son expiration.
 */
let openingMedia: Media = null;

/**
 * Données propres au poste (EC-52, REP-20260929-1545-K-12, choix réversible) : aucune donnée de voix ni de texte issu de
 * la voix ne quitte le poste par la synchronisation (enregistrements, captures, transcriptions, extractions, fichiers
 * `files/recordings`). Les accords (`recording_consents`) et les réglages de conservation (`recording_settings`,
 * `recording_retention_runs`) restent aussi sur le poste : ils portent sur l'audio présent sur ce poste seulement
 * (un accord répliqué sans son audio laisserait croire à un autre poste qu'il peut enregistrer ou conserver ; une règle
 * répliquée supprimerait selon des dates que l'autre poste ne tient pas), et les accords nomment des personnes (R-31 :
 * rien n'est envoyé par défaut). Toutes les méthodes restent non captées.
 */
export const RECORDINGS_STATION_TABLES = [
  'recording_settings',
  'recording_consents',
  'recordings',
  'recording_transcripts',
  'recording_extractions',
  'recording_retention_runs',
  'recording_audio_purges',
  'recording_captures',
  // Citations des actions extraites (Q3, ADK9-6) : propres au poste dans tous les modes.
  'recording_excerpts',
] as const;

/**
 * Genres d'historique propres au poste (ADK9-5, `stationEventKinds`) : tous les genres que le module écrit dans
 * `events.entity_kind` (relevé exact des appels `record` du service).
 */
export const RECORDINGS_STATION_EVENT_KINDS = [
  RECORDING_ENTITY,
  RECORDING_CONSENT_ENTITY,
  RECORDING_TRANSCRIPT_ENTITY,
  RECORDING_RETENTION_ENTITY,
  RECORDING_CAPTURE_ENTITY,
] as const;

export const recordingsModule: BackendModule = {
  id: 'recordings',
  /** Enregistrement en cours ou en pause (les captures d'une session précédente sont « interrompues » dès l'ouverture). */
  keepsWorkspaceOpen: (session) => session.db.get("SELECT 1 AS live FROM recording_captures WHERE status IN ('active', 'paused') LIMIT 1") !== undefined,
  /** Suppression définitive (D-326) : enregistrements d'une réunion effacée (fichiers audio compris), transcriptions, extraits, accords. */
  purgeItemData: (session, { itemIds }) => {
    const db = session.db;
    const recordings = db.all<{ id: string }>(`SELECT id FROM recordings WHERE meeting_id IN (${itemIds.map(() => '?').join(', ')})`, ...itemIds).map((r) => r.id);
    const transcripts = db.all<{ id: string }>(`SELECT id FROM recording_transcripts WHERE meeting_id IN (${itemIds.map(() => '?').join(', ')})`, ...itemIds).map((r) => r.id);
    // Une capture interrompue ou en cours garde son audio dans `<fichier>.project-os-partial` (service.ts) : effacé aussi.
    const partials = db
      .all<{ file_path: string | null }>(`SELECT file_path FROM recording_captures WHERE meeting_id IN (${itemIds.map(() => '?').join(', ')})`, ...itemIds)
      .flatMap((c) => (c.file_path ? [`${c.file_path}.project-os-partial`] : []));
    return owned(
      { ids: [], files: partials, contents: [] },
      deleteRowsWhere(db, 'recording_excerpts', 'recording_id', recordings),
      deleteRowsWhere(db, 'recording_audio_purges', 'recording_id', recordings),
      deleteRowsWhere(db, 'recording_extractions', 'transcript_id', transcripts),
      deleteRowsWhere(db, 'recording_transcripts', 'meeting_id', itemIds),
      deleteRowsWhere(db, 'recording_captures', 'meeting_id', itemIds, { fileColumns: ['file_path'] }),
      deleteRowsWhere(db, 'recordings', 'meeting_id', itemIds, { fileColumns: ['file_path'], sha256Columns: ['sha256'] }),
      deleteRowsWhere(db, 'recording_consents', 'meeting_id', itemIds),
    );
  },
  migrations: recordingsMigrations,
  replication: {
    stationTables: RECORDINGS_STATION_TABLES,
    stationFileDirs: ['recordings'],
    uncapturedMethods: ['recordings.*'],
    stationEventKinds: RECORDINGS_STATION_EVENT_KINDS,
  },
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM recordings WHERE project_id = ? LIMIT 1', projectId),
  // Conservation automatique (R-31) : seulement les règles activées par le responsable ; une erreur n'empêche jamais
  // l'ouverture de l'espace (elle est tracée). Service à part, sans appel imbriqué (aucun envoi ici).
  onSessionOpen: (session) => {
    const svc = new RecordingService(session, () => Promise.reject(new Error('Aucun appel imbriqué à l’ouverture.')), openingMedia);
    // Deux étapes indépendantes (LM3-7) : un échec des captures n'empêche pas la conservation automatique, et
    // inversement ; chacun est tracé sous son entité.
    try {
      svc.markInterruptedCaptures();
    } catch (e) {
      try {
        session.tx(() =>
          session.record({ projectId: null, entityKind: 'recording_capture', entityId: 'ouverture', action: 'open_failed', data: { ref: 'Enregistrement', summary: `Captures interrompues non traitées à l’ouverture : ${e instanceof Error ? e.message : String(e)}` } }),
        );
      } catch {
        /* espace illisible : l'ouverture elle-même le signalera */
      }
    }
    // Fichiers de travail du moteur de transcription laissés par un arrêt brutal : la voix de la réunion ne reste pas sur le disque.
    try {
      svc.cleanEngineWorkDir();
    } catch (e) {
      try {
        session.tx(() =>
          session.record({ projectId: null, entityKind: 'recording_capture', entityId: 'ouverture', action: 'open_failed', data: { ref: 'Enregistrement', summary: `Fichiers de travail de la transcription non nettoyés à l’ouverture : ${e instanceof Error ? e.message : String(e)}` } }),
        );
      } catch {
        /* espace illisible : l'ouverture elle-même le signalera */
      }
    }
    try {
      svc.retryAudioPurges();
      svc.applyAutomaticRetention();
    } catch (e) {
      try {
        session.tx(() =>
          session.record({ projectId: null, entityKind: 'recording_retention', entityId: 'auto', action: 'auto_failed', data: { ref: 'Enregistrement', summary: `Conservation automatique non appliquée : ${e instanceof Error ? e.message : String(e)}` } }),
        );
      } catch {
        /* espace illisible : l'ouverture elle-même le signalera */
      }
    }
  },
  createHandlers: (ctx): Handlers<keyof RecordingsApi & string> => {
    // Appels imbriqués par le dispatcher (contrôles compris) : jamais le service d'un autre module (D2-6, D2-7).
    const call: Call = (method, params) => (ctx.app.call as (m: string, p: unknown) => Promise<never>)(method, params);
    openingMedia = ctx.media;
    const svc = () => service(ctx.requireSession(), call, ctx.media);
    return {
      'recordings.settings': () => svc().settings(),
      'recordings.setNotice': (p) => svc().setNotice(p.notice),
      'recordings.setRetention': (p) => svc().setRetention(p),
      'recordings.setupRetention': (p) => svc().setupRetention(p),
      'recordings.setAutoRetention': (p) => svc().setAutoRetention(p),
      'recordings.previewRetention': (p) => svc().previewRetention(p.kind),
      'recordings.applyRetention': (p) => svc().applyRetention(p),
      'recordings.meeting': (p) => svc().meeting(p.meetingId),
      'recordings.recordConsent': (p) => svc().recordConsent(p),
      'recordings.importAudio': (p) => svc().importAudio(p),
      'recordings.importTranscript': (p) => svc().importTranscript(p),
      'recordings.list': (p) => svc().list(p ?? {}),
      'recordings.previewSend': (p) => svc().previewSend(p),
      'recordings.audioData': (p) => svc().audioData(p),
      'recordings.transcribe': (p) => svc().transcribe(p),
      'recordings.transcriptionProgress': (p) => svc().transcriptionProgress(p),
      'recordings.cancelTranscription': (p) => svc().cancelTranscription(p),
      'recordings.measures': () => svc().measures(),
      'recordings.setMeasure': (p) => svc().setMeasure(p),
      'recordings.redeemSendConsent': (p) => svc().redeemSendConsent(p),
      'recordings.sendAllowed': (p) => svc().sendAllowed(p),
      'recordings.startCapture': (p) => svc().startCapture(p),
      'recordings.appendCapture': (p) => svc().appendCapture(p),
      'recordings.pauseCapture': (p) => svc().pauseCapture(p),
      'recordings.resumeCapture': (p) => svc().resumeCapture(p),
      'recordings.stopCapture': (p) => svc().stopCapture(p),
      'recordings.abortCapture': (p) => svc().abortCapture(p),
      'recordings.captures': (p) => svc().captures(p.meetingId),
      // Test du micro (r3-micro ; D-304) : rien n'est écrit ; à la fermeture de l'espace, le test en cours est retiré
      // aussitôt (service sans état, libéré avec les autres : `WorkspaceSession.disposeServices`).
      'recordings.testMicrophone': (p) => {
        ctx.requireSession().service('recordings.microphoneTest', () => ({ dispose: () => endMicrophoneTest(ctx.media) }));
        return svc().testMicrophone(p);
      },
      'recordings.recoverCapture': (p) => svc().recoverCapture(p),
      'recordings.transcript': (p) => svc().transcript(p.id),
      'recordings.correctTranscript': (p) => svc().correctTranscript(p),
      'recordings.previewExtraction': (p) => svc().previewExtraction(p),
      'recordings.extractActions': (p) => svc().extractActions(p),
      // Partage des transcriptions (lot K-14, §9.4 point 5).
    };
  },
};
