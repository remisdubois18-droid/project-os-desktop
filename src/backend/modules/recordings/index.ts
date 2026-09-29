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
import { RecordingService, resolveRecordingsAccessTarget } from './service';

type Call = ConstructorParameters<typeof RecordingService>[1];
type Media = ConstructorParameters<typeof RecordingService>[2];
const service = (s: WorkspaceSession, call: Call, media: Media) => s.service('recordings', (x) => new RecordingService(x, call, media));
/**
 * Accès au micro reçu par `createHandlers` (une application par processus) : à l'ouverture d'un espace, l'armement d'une
 * capture restée ouverte par la session précédente est retiré aussitôt (M3-M-3), sans attendre son expiration.
 */
let openingMedia: Media = null;

export const recordingsModule: BackendModule = {
  id: 'recordings',
  migrations: recordingsMigrations,
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM recordings WHERE project_id = ? LIMIT 1', projectId),
  resolveAccessTarget: resolveRecordingsAccessTarget,
  // Conservation automatique (R-31) : seulement les règles activées par le responsable ; une erreur n'empêche jamais
  // l'ouverture de l'espace (elle est tracée). Service à part, sans appel imbriqué (aucun envoi ici).
  onSessionOpen: (session) => {
    const svc = new RecordingService(session, () => Promise.reject(new Error('Aucun appel imbriqué à l’ouverture.')), openingMedia);
    try {
      svc.markInterruptedCaptures();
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
      'recordings.setAutoRetention': (p) => svc().setAutoRetention(p),
      'recordings.previewRetention': (p) => svc().previewRetention(p.kind),
      'recordings.applyRetention': (p) => svc().applyRetention(p),
      'recordings.meeting': (p) => svc().meeting(p.meetingId),
      'recordings.recordConsent': (p) => svc().recordConsent(p),
      'recordings.importAudio': (p) => svc().importAudio(p),
      'recordings.list': (p) => svc().list(p ?? {}),
      'recordings.previewSend': (p) => svc().previewSend(p),
      'recordings.transcribe': (p) => svc().transcribe(p),
      'recordings.redeemSendConsent': (p) => svc().redeemSendConsent(p),
      'recordings.sendAllowed': (p) => svc().sendAllowed(p),
      'recordings.startCapture': (p) => svc().startCapture(p),
      'recordings.appendCapture': (p) => svc().appendCapture(p),
      'recordings.pauseCapture': (p) => svc().pauseCapture(p),
      'recordings.resumeCapture': (p) => svc().resumeCapture(p),
      'recordings.stopCapture': (p) => svc().stopCapture(p),
      'recordings.abortCapture': (p) => svc().abortCapture(p),
      'recordings.captures': (p) => svc().captures(p.meetingId),
      'recordings.recoverCapture': (p) => svc().recoverCapture(p),
      'recordings.transcript': (p) => svc().transcript(p.id),
      'recordings.previewExtraction': (p) => svc().previewExtraction(p),
      'recordings.extractActions': (p) => svc().extractActions(p),
    };
  },
};
