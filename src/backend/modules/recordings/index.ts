/**
 * Module backend « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Migrations : identifiants `recordings.NNNN_nom`. Méthodes d'API : `recordings.*` (contrat :
 * src/core/contracts/api/recordings.ts). Sons : dans le magasin chiffré (`workspace/kept-contents.ts`, D-500) ;
 * en cours d'enregistrement, sous `files/recordings/<réunion>/`, chiffrés aussi. Envoi à un moteur externe : méthode `providers.*` appelée par le
 * dispatcher (`ctx.app.call`), jamais un second client dans ce module ; la réunion est lue par `meetings.get`.
 */
import type { RecordingsApi } from '../../../core/contracts/api';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { recordingsMigrations } from './migrations';
import { RECORDING_CAPTURE_ENTITY, RECORDING_CONSENT_ENTITY, RECORDING_ENTITY, RECORDING_RETENTION_ENTITY, RECORDING_TRANSCRIPT_ENTITY, endMicrophoneTest } from './service-support';
import { RECORDING_NOTICES_PORT, type RecordingNotices } from '../../../core/recordings/retention-notice';
import { StationNotices } from './retention-notices';
import { RecordingService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

type Call = ConstructorParameters<typeof RecordingService>[1];
type Media = ConstructorParameters<typeof RecordingService>[2];
const service = (s: WorkspaceSession, call: Call, media: Media, notices: StationNotices) => s.service('recordings', (x) => new RecordingService(x, call, media, notices));
/**
 * Accès au micro reçu par `createHandlers` (une application par processus) : à l'ouverture d'un espace, l'armement d'une
 * capture restée ouverte par la session précédente est retiré aussitôt (M3-M-3), sans attendre son expiration.
 */
let openingMedia: Media = null;

/**
 * Données propres au poste : aucune donnée de voix, aucun texte issu de la voix, aucun accord ni réglage de conservation
 * n'entre dans un fichier de projet. Les accords et les règles portent sur l'audio présent sur ce poste seulement.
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

/** Conservation à l'ouverture : un échec est tracé, il n'arrête rien. */
function traced(session: WorkspaceSession, work: () => void): void {
  try {
    work();
  } catch (e) {
    try {
      session.tx(() =>
        session.record({ projectId: null, entityKind: 'recording_retention', entityId: 'auto', action: 'auto_failed', data: { ref: 'Enregistrement', summary: `Conservation automatique non appliquée : ${e instanceof Error ? e.message : String(e)}` } }),
      );
    } catch {
      /* espace illisible : l'ouverture elle-même le signalera */
    }
  }
}

export const recordingsModule: BackendModule = {
  id: 'recordings',
  /** Enregistrement en cours ou en pause (les captures d'une session précédente sont « interrompues » dès l'ouverture). */
  keepsWorkspaceOpen: (session) => session.db.get("SELECT 1 AS live FROM recording_captures WHERE status IN ('active', 'paused') LIMIT 1") !== undefined,
  /** Suppression définitive (D-326) : enregistrements d'une réunion effacée (fichiers audio compris), transcriptions, extraits, accords. */
  purgeItemData: (session, { itemIds }) => {
    const db = session.db;
    const listed = JSON.stringify(itemIds);
    const recordings = db.all<{ id: string }>(`SELECT id FROM recordings WHERE meeting_id IN (SELECT value FROM json_each(?))`, listed).map((r) => r.id);
    const transcripts = db.all<{ id: string }>(`SELECT id FROM recording_transcripts WHERE meeting_id IN (SELECT value FROM json_each(?))`, listed).map((r) => r.id);
    // Une capture interrompue ou en cours garde son audio dans `<fichier>.project-os-partial` (service.ts) : effacé aussi.
    const partials = db
      .all<{ file_path: string | null }>(`SELECT file_path FROM recording_captures WHERE meeting_id IN (SELECT value FROM json_each(?))`, listed)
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
    stationEventKinds: RECORDINGS_STATION_EVENT_KINDS,
  },
  onRestored: (settingsDir, space) => new StationNotices(settingsDir).set(space, null),
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM recordings WHERE project_id = ? LIMIT 1', projectId),
  // Une erreur n'empêche jamais l'ouverture de l'espace (elle est tracée). Service à part, sans appel imbriqué (aucun envoi ici).
  onSessionOpen: (session) => {
    const svc = new RecordingService(session, () => Promise.reject(new Error('Aucun appel imbriqué à l’ouverture.')), openingMedia);
    // Étapes indépendantes (LM3-7) : un échec des captures n'empêche pas les autres ; chacune est tracée sous son entité.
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
    traced(session, () => svc.retryAudioPurges());
  },
  createHandlers: (ctx): Handlers<keyof RecordingsApi & string> => {
    // Appels imbriqués par le dispatcher (contrôles compris) : jamais le service d'un autre module (D2-6, D2-7).
    const call: Call = (method, params) => (ctx.app.call as (m: string, p: unknown) => Promise<never>)(method, params);
    openingMedia = ctx.media;
    const notices = new StationNotices(ctx.app.opts.settingsDir);
    const serviceOf = (s: WorkspaceSession) => service(s, call, ctx.media, notices);
    const svc = () => serviceOf(ctx.requireSession());
    // Conservation automatique (R-31) : seulement les règles activées par le responsable et ce qui a été annoncé (D-1441). Une fois par
    // ouverture, quand tous les modules sont prêts : le gel d'un projet (D-1440) vient d'un autre.
    const opened = new WeakSet<WorkspaceSession>();
    ctx.app.onWorkspaceChanged(() => {
      const s = ctx.app.currentSession;
      if (!s || opened.has(s)) return;
      opened.add(s);
      s.service<RecordingNotices>(RECORDING_NOTICES_PORT, () => ({ restart: () => serviceOf(s).restartNotices() }));
      traced(s, () => void serviceOf(s).applyAutomaticRetention());
    });
    return {
      'recordings.settings': () => svc().settings(),
      'recordings.setNotice': (p) => svc().setNotice(p.notice),
      'recordings.setRetention': (p) => svc().setRetention(p),
      'recordings.setupRetention': (p) => svc().setupRetention(p),
      'recordings.setAutoRetention': (p) => svc().setAutoRetention(p),
      'recordings.previewRetention': (p) => svc().previewRetention(p.kind),
      'recordings.applyRetention': (p) => svc().applyRetention(p),
      'recordings.retentionNotice': () => svc().retentionNotice(),
      'recordings.retentionNoticeShown': () => svc().retentionNoticeShown(),
      'recordings.meeting': (p) => svc().meeting(p.meetingId),
      'recordings.recordConsent': (p) => svc().recordConsent(p),
      'recordings.importAudio': (p) => svc().importAudio(p),
      'recordings.importTranscript': (p) => svc().importTranscript(p),
      'recordings.list': (p) => svc().list(p ?? {}),
      'recordings.previewSend': (p) => svc().previewSend(p),
      'recordings.audioData': (p) => svc().audioData(p),
      'recordings.exportAudio': (p) => svc().exportAudio(p),
      'recordings.remove': (p) => svc().remove(p),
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
      'recordings.cutCaptures': () => svc().cutCaptures(),
      // Test du micro (r3-micro ; D-304) : rien n'est écrit ; à la fermeture de l'espace, le test en cours est retiré
      // aussitôt (service sans état, libéré avec les autres : `WorkspaceSession.disposeServices`).
      'recordings.testMicrophone': (p) => {
        ctx.requireSession().service('recordings.microphoneTest', () => ({ dispose: () => endMicrophoneTest(ctx.media) }));
        return svc().testMicrophone(p);
      },
      // Dictée d'une tâche (D-1104) : même garde que le test du micro, retirée avec l'espace.
      'recordings.dictation': (p) => {
        ctx.requireSession().service('recordings.microphoneTest', () => ({ dispose: () => endMicrophoneTest(ctx.media) }));
        return svc().dictation(p);
      },
      'recordings.recoverCapture': (p) => svc().recoverCapture(p),
      'recordings.transcript': (p) => svc().transcript(p.id),
      'recordings.correctTranscript': (p) => svc().correctTranscript(p),
      'recordings.separateVoices': (p) => svc().separateVoices(p),
      'recordings.previewExtraction': (p) => svc().previewExtraction(p),
      'recordings.extractActions': (p) => svc().extractActions(p),
      // Partage des transcriptions (lot K-14, §9.4 point 5).
    };
  },
};
