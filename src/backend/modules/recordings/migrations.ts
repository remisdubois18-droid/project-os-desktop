/** Schéma du module Enregistrements (UC-30, UC-31). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const recordingsMigrations: Migration[] = [
  {
    id: 'recordings.0001_init',
    description: 'Enregistrements : réglages (notice, conservation), accords, audio importé, transcriptions, extractions, applications de la conservation',
    up(db) {
      db.exec(`
        -- Réglages de l'espace : notice aux participants, règles de conservation (aucune ligne = aucune règle).
        CREATE TABLE recording_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        -- Accords (enregistrement par réunion ; envoi externe à chaque envoi), refus et retraits : constats en ajout
        -- seul, sauf la marque d'usage du jeton d'un accord d'envoi (jamais le jeton lui-même : son empreinte).
        CREATE TABLE recording_consents (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects(id),
          kind TEXT NOT NULL CHECK (kind IN ('recording', 'external_send')),
          decision TEXT NOT NULL CHECK (decision IN ('granted', 'refused', 'withdrawn')),
          participants_informed INTEGER NOT NULL,
          notice TEXT,
          note TEXT,
          recording_id TEXT,
          config_id TEXT,
          destination TEXT,
          data_sent TEXT NOT NULL,
          language TEXT,
          token_sha256 TEXT,
          expires_at TEXT,
          used_at TEXT,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL
        );
        CREATE INDEX recording_consents_meeting ON recording_consents (meeting_id, at);
        CREATE TABLE recordings (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects(id),
          consent_id TEXT NOT NULL REFERENCES recording_consents(id),
          file_path TEXT NOT NULL,
          file_name TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          audio_deleted_at TEXT,
          audio_deleted_by TEXT,
          retention_run_id TEXT
        );
        CREATE INDEX recordings_meeting ON recordings (meeting_id, created_at);
        CREATE INDEX recordings_project ON recordings (project_id, created_at);
        CREATE TABLE recording_transcripts (
          id TEXT PRIMARY KEY,
          recording_id TEXT NOT NULL REFERENCES recordings(id),
          meeting_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects(id),
          version INTEGER NOT NULL,
          text TEXT NOT NULL,
          segments TEXT NOT NULL,
          language TEXT,
          provider_label TEXT NOT NULL,
          model TEXT NOT NULL,
          destination TEXT NOT NULL,
          send_consent_id TEXT NOT NULL REFERENCES recording_consents(id),
          text_sha256 TEXT NOT NULL,
          characters INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          deleted_at TEXT,
          deleted_by TEXT,
          retention_run_id TEXT
        );
        CREATE INDEX recording_transcripts_recording ON recording_transcripts (recording_id, version);
        -- Extractions d'actions par l'assistant : version du texte (empreinte) et envoi de l'assistant (doublons signalés).
        CREATE TABLE recording_extractions (
          id TEXT PRIMARY KEY,
          transcript_id TEXT NOT NULL REFERENCES recording_transcripts(id),
          text_sha256 TEXT NOT NULL,
          run_id TEXT NOT NULL,
          proposal_ids TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL
        );
        CREATE TABLE recording_retention_runs (
          id TEXT PRIMARY KEY,
          kind TEXT NOT NULL CHECK (kind IN ('audio', 'transcript')),
          days INTEGER NOT NULL,
          justification TEXT NOT NULL,
          deleted_ids TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'recordings.0002_captures',
    description: 'Enregistrements : captures du micro (état, fichier partiel écrit en flux, durée active, enregistrement produit)',
    up(db) {
      db.exec(`
        -- Capture du micro (mission 3, point 1) : une ligne par capture ; le fichier partiel est écrit en flux sous
        -- files/recordings/<réunion>/ et publié à l'arrêt ; une capture restée ouverte à la fermeture est « interrompue ».
        CREATE TABLE recording_captures (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects(id),
          consent_id TEXT NOT NULL REFERENCES recording_consents(id),
          file_path TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('active', 'paused', 'finished', 'aborted', 'interrupted', 'discarded', 'recovered')),
          bytes INTEGER NOT NULL DEFAULT 0,
          chunks INTEGER NOT NULL DEFAULT 0,
          last_seq INTEGER NOT NULL DEFAULT -1,
          active_ms INTEGER NOT NULL DEFAULT 0,
          active_since TEXT,
          started_at TEXT NOT NULL,
          started_by TEXT NOT NULL,
          ended_at TEXT,
          recording_id TEXT REFERENCES recordings(id),
          note TEXT
        );
        CREATE INDEX recording_captures_meeting ON recording_captures (meeting_id, started_at);
      `);
    },
  },
];
