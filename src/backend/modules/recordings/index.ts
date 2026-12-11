/**
 * Module backend « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Migrations : identifiants `recordings.NNNN_nom`. Méthodes d'API : `recordings.*` (contrat :
 * src/core/contracts/api/recordings.ts). Fichiers audio : `files/recordings/<réunion>/`, copiés par `copyFileAtomic`
 * (`src/backend/util/files.ts`, coordination). Envoi à un moteur externe : méthode `providers.*` appelée par le
 * dispatcher (`ctx.app.call`), jamais un second client dans ce module ; la réunion est lue par `meetings.get`.
 */
import type { RecordingsApi, RecordingSharesApi } from '../../../core/contracts/api';
import { RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES, RECORDING_SHARE_READ_METHODS } from '../../../core/contracts/api/recordingShares';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, SharedContentDeclaration } from '../types';
import { recordingsMigrations } from './migrations';
import { RECORDING_SHARE_GAP_ENTITY, RecordingShareService, sweepInactivePublished, sweepRefusedPublished, sweepRetentionDue, watchInactivePublished, watchRetentionDue } from './shares';
import { PosError } from '../../../core/contracts/errors';
import {
  RECORDING_CAPTURE_ENTITY,
  RECORDING_CONSENT_ENTITY,
  RECORDING_ENTITY,
  RECORDING_RETENTION_ENTITY,
  RECORDING_TRANSCRIPT_ENTITY,
  RecordingService,
  endMicrophoneTest,
  resolveRecordingsAccessTarget,
} from './service';

type Call = ConstructorParameters<typeof RecordingService>[1];
type Media = ConstructorParameters<typeof RecordingService>[2];
const service = (s: WorkspaceSession, call: Call, media: Media) => s.service('recordings', (x) => new RecordingService(x, call, media));
/**
 * Service du partage d'une session, créé au premier appel `recordingShares.*` : retrait, avec l'appel par le dispatcher
 * de la même application, des lignes `published` des publications refusées au point (MC41-M-1 ; sur appel, MC43-M-1).
 */
const sharesService = (s: WorkspaceSession, call: Call) =>
  s.service('recordings.shares', (x) => {
    void sweepRefusedPublished(x, call).catch(() => undefined);
    return new RecordingShareService(x, call);
  });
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
  // Partage (lot K-14) : contenus publiés et reçus, file des appels nés hors d'un appel.
  'recording_share_contents',
  'recording_share_outbox',
] as const;

/** Tables répliquées du partage (lot K-14, docs/CONTRACTS.md §9.4 point 3) : métadonnées seulement, sans texte ni titre. */
export const RECORDINGS_REPLICATED_TABLES = ['recording_shares', 'recording_share_authorizations', 'recording_share_grants', 'recording_share_auto_retention'] as const;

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
  RECORDING_SHARE_GAP_ENTITY,
] as const;

/** Contenu partagé (ADR-K8 r4, docs/CONTRACTS.md §9.4 points 4 et 5) ; gestionnaires dans `./shares.ts`. */
export const RECORDINGS_SHARED_CONTENT: SharedContentDeclaration = {
  sharesTable: 'recording_shares',
  methods: {
    publish: ['recordingShares.publish'],
    stop: ['recordingShares.stop', 'recordingShares.stopAsManager', 'recordingShares.flagConsentWithdrawn'],
    purge: ['recordingShares.purge', 'recordingShares.purgeAsManager', 'recordingShares.retire'],
  },
  contentTable: 'recording_share_contents',
  outboxTable: 'recording_share_outbox',
  outboxMethods: ['recordingShares.flagConsentWithdrawn', 'recordingShares.purge', 'recordingShares.retire'],
  // Borne du producteur (enveloppe complète) : partage `audio` — enveloppe v2 (~96 Mio d'octets utiles + en-tête),
  // sous la borne de transport `CONTENT_MAX_BYTES`.
  maxContentBytes: RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES,
};

export const recordingsModule: BackendModule = {
  id: 'recordings',
  migrations: recordingsMigrations,
  replication: {
    replicatedTables: RECORDINGS_REPLICATED_TABLES,
    stationTables: RECORDINGS_STATION_TABLES,
    stationFileDirs: ['recordings'],
    uncapturedMethods: ['recordings.*', ...RECORDING_SHARE_READ_METHODS],
    stationEventKinds: RECORDINGS_STATION_EVENT_KINDS,
    sharedContent: RECORDINGS_SHARED_CONTENT,
  },
  // Portées des tables répliquées (R-48, lot L0 de K ; LIV-20261006-1610-M) : sans effet sur la capture.
  tableScopes: {
    recording_shares: { kind: 'project', project: { column: 'project_id' } },
    recording_share_grants: { kind: 'project', project: { column: 'project_id' } },
    recording_share_authorizations: { kind: 'workspace' },
    recording_share_auto_retention: { kind: 'workspace' },
  },
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM recordings WHERE project_id = ? LIMIT 1', projectId),
  resolveAccessTarget: resolveRecordingsAccessTarget,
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
    // Partage (MC34-M-4) : lignes `published` des partages devenus non actifs par une opération reçue, retirées hors
    // rejeu à l'ouverture, puis après chaque changement d'état reçu.
    try {
      sweepInactivePublished(session);
      watchInactivePublished(session);
      sweepRetentionDue(session);
      watchRetentionDue(session);
    } catch (e) {
      try {
        session.tx(() =>
          session.record({ projectId: null, entityKind: 'recording_capture', entityId: 'ouverture', action: 'open_failed', data: { ref: 'Enregistrement', summary: `Contenus publiés non revus à l’ouverture : ${e instanceof Error ? e.message : String(e)}` } }),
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
  createHandlers: (ctx): Handlers<(keyof RecordingsApi | keyof RecordingSharesApi) & string> => {
    // Appels imbriqués par le dispatcher (contrôles compris) : jamais le service d'un autre module (D2-6, D2-7).
    const call: Call = (method, params) => (ctx.app.call as (m: string, p: unknown) => Promise<never>)(method, params);
    openingMedia = ctx.media;
    const svc = () => service(ctx.requireSession(), call, ctx.media);
    const shares = () => sharesService(ctx.requireSession(), call);
    /**
     * Rejeu reçu du point (MC34-M-3) : une opération acceptée au point et refusée ici est une **divergence**, signalée
     * comme telle (`details.divergence`), jamais une ligne manquante en silence.
     */
    const diverged = <T>(run: () => Promise<T>): Promise<T> =>
      run().catch((e: unknown) => {
        if (e instanceof PosError && ctx.requireSession().callInfo().replaySource === 'received') {
          const details = e.details && typeof e.details === 'object' && !Array.isArray(e.details) ? (e.details as Record<string, unknown>) : { details: e.details };
          throw new PosError(e.code, `Divergence : opération acceptée au point, refusée sur ce poste — ${e.message}`, { ...details, divergence: true });
        }
        throw e;
      });
    return {
      'recordings.settings': () => svc().settings(),
      'recordings.setNotice': (p) => svc().setNotice(p.notice),
      'recordings.setRetention': (p) => svc().setRetention(p),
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
      'recordingShares.setAuthorization': (p) => diverged(() => shares().setAuthorization(p)),
      'recordingShares.requestGrant': (p) => diverged(() => shares().requestGrant(p)),
      'recordingShares.decideGrant': (p) => diverged(() => shares().decideGrant(p)),
      'recordingShares.publish': (p) => diverged(() => shares().publish(p)),
      'recordingShares.stop': (p) => diverged(() => shares().stop(p)),
      'recordingShares.stopAsManager': (p) => diverged(() => shares().stopAsManager(p)),
      'recordingShares.purge': (p) => diverged(() => shares().purge(p)),
      'recordingShares.purgeAsManager': (p) => diverged(() => shares().purgeAsManager(p)),
      'recordingShares.flagConsentWithdrawn': (p) => diverged(() => shares().flagConsentWithdrawn(p)),
      'recordingShares.retire': (p) => diverged(() => shares().retire(p)),
      'recordingShares.setAutoRetention': (p) => diverged(() => shares().setAutoRetention(p)),
      'recordingShares.publishProposals': (p) => diverged(() => shares().publishProposals(p)),
      'recordingShares.authorization': () => shares().authorization(),
      'recordingShares.grants': (p) => shares().grants(p ?? {}),
      'recordingShares.list': (p) => shares().list(p ?? {}),
      'recordingShares.received': (p) => shares().received(p ?? {}),
      'recordingShares.content': (p) => shares().content(p),
      'recordingShares.copyFile': (p) => shares().copyFile(p),
      'recordingShares.preview': (p) => shares().preview(p),
      'recordingShares.autoRetention': () => shares().autoRetention(),
      'recordingShares.retireNow': (p) => shares().retireNow(p),
    };
  },
};
