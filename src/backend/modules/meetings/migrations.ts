/** Schéma du module Réunions. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import { citationTriggers } from '../../workspace/stored-contents';
import type { Migration } from '../../db/migrations';

export const meetingsMigrations: Migration[] = [
  {
    id: 'meetings.0001_init',
    description: 'Réunions : compléments, ordre du jour, participants, pièces jointes, propositions, comptes rendus',
    up(db) {
      db.exec(`
        -- Compléments d'un objet réunion (créés à la première écriture).
        CREATE TABLE meeting_details (
          meeting_id TEXT PRIMARY KEY REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          meeting_type TEXT NOT NULL,
          general_notes TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );

        CREATE TABLE meeting_agenda (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL REFERENCES items (id),
          position INTEGER NOT NULL,
          title TEXT NOT NULL,
          item_id TEXT REFERENCES items (id),
          notes TEXT NOT NULL DEFAULT '',
          uncertain INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX meeting_agenda_meeting ON meeting_agenda (meeting_id, position);

        CREATE TABLE meeting_participants (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL REFERENCES items (id),
          position INTEGER NOT NULL,
          name TEXT NOT NULL,
          role TEXT,
          attendance TEXT NOT NULL CHECK (attendance IN ('unknown', 'present', 'excused', 'absent'))
        );
        CREATE INDEX meeting_participants_meeting ON meeting_participants (meeting_id, position);

        -- Pièces jointes : fichiers copiés sous files/meetings/<réunion>/.
        CREATE TABLE meeting_attachments (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL REFERENCES items (id),
          file_name TEXT NOT NULL,
          relative_path TEXT NOT NULL UNIQUE,
          size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          added_at TEXT NOT NULL,
          added_by TEXT NOT NULL
        );
        CREATE INDEX meeting_attachments_meeting ON meeting_attachments (meeting_id);

        -- Rattachement d'une proposition du noyau à la réunion et au point d'où elle vient.
        CREATE TABLE meeting_proposals (
          proposal_id TEXT PRIMARY KEY REFERENCES proposals (id),
          meeting_id TEXT NOT NULL REFERENCES items (id),
          agenda_id TEXT
        );
        CREATE INDEX meeting_proposals_meeting ON meeting_proposals (meeting_id);

        -- Brouillon du compte rendu (un par réunion), corrigeable jusqu'à publication.
        CREATE TABLE meeting_minutes_drafts (
          meeting_id TEXT PRIMARY KEY REFERENCES items (id),
          meeting_type TEXT NOT NULL,
          sections TEXT NOT NULL,
          generated_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );

        -- Versions publiées : figées. Une correction est une nouvelle version.
        CREATE TABLE meeting_minutes (
          id TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL REFERENCES items (id),
          version INTEGER NOT NULL,
          meeting_type TEXT NOT NULL,
          sections TEXT NOT NULL,
          published_at TEXT NOT NULL,
          published_by TEXT NOT NULL,
          reason TEXT,
          checksum TEXT NOT NULL,
          UNIQUE (meeting_id, version)
        );
        CREATE TRIGGER meeting_minutes_no_update BEFORE UPDATE ON meeting_minutes
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: compte rendu publié'); END;
        CREATE TRIGGER meeting_minutes_no_delete BEFORE DELETE ON meeting_minutes
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: compte rendu publié'); END;
      `);
    },
  },
  {
    id: 'meetings.0002_participant_account',
    description: 'Réunions : participant relié à un compte de l’espace (invitation, R-48 lot L4)',
    up(db) {
      db.exec(`
        -- Compte de l'équipe relié au participant (invitation R-48, Q-2) ; NULL : nom libre (Q-8).
        -- Comptes tenus par le module access : pas de REFERENCES (ordre de remise non garanti — même
        -- choix que recordings.0003_author_account) ; la liaison est contrôlée par le service.
        ALTER TABLE meeting_participants ADD COLUMN account_id TEXT;
        CREATE INDEX meeting_participants_account ON meeting_participants (account_id);
      `);
    },
  },
  {
    id: 'meetings.0003_attachment_project',
    description: 'Réunions : projet porteur d’une pièce jointe (contenu adressé au point par (empreinte, projet), C5 lot L4.7)',
    up(db) {
      db.exec(`
        -- Projet du contenu de la pièce jointe (clé (empreinte, projet) du magasin de l'espace et du canal
        -- /v1/contents du point ; déclaration managedFiles.projectColumn). Pas de REFERENCES : colonne
        -- dénormalisée écrite par le service ; NULL pour une ligne dont la réunion n'est plus joignable
        -- (projet inconnu — jamais déposée ni servie, gardée telle quelle).
        ALTER TABLE meeting_attachments ADD COLUMN project_id TEXT;
        UPDATE meeting_attachments SET project_id = COALESCE(
          (SELECT d.project_id FROM meeting_details d WHERE d.meeting_id = meeting_attachments.meeting_id),
          (SELECT i.project_id FROM items i WHERE i.id = meeting_attachments.meeting_id)
        ) WHERE project_id IS NULL;
        CREATE INDEX meeting_attachments_sha256 ON meeting_attachments (sha256);
      `);
    },
  },
  {
    id: 'meetings.0004_minutes_source_fingerprint',
    description: 'Réunions : empreinte de la source du brouillon de compte rendu (publication refusée si les données ont changé, SCR-A4)',
    up(db) {
      db.exec(`
        -- Empreinte des données de la réunion à la génération du brouillon ; NULL : brouillon antérieur,
        -- publié comme avant (sans contrôle). Les versions publiées (meeting_minutes) ne sont pas touchées.
        ALTER TABLE meeting_minutes_drafts ADD COLUMN source_fingerprint TEXT;
      `);
    },
  },
  {
    id: 'meetings.0005_minutes_choice',
    description: 'C1 : choix du compte rendu (mode, enregistrement retenu) et repères de point dans l’enregistrement — tables propres au poste',
    up(db) {
      // Tables **propres au poste** (`stationTables`) : le texte parlé reste sur le poste (les enregistrements aussi).
      // Pas de REFERENCES : les tables des enregistrements sont facultatives ; les liaisons sont contrôlées par le service.
      db.exec(`
        CREATE TABLE meeting_minutes_choice (
          meeting_id TEXT PRIMARY KEY,
          mode TEXT CHECK (mode IN ('notes', 'transcription', 'ia')),
          recording_id TEXT,
          is_default INTEGER NOT NULL DEFAULT 0,
          drafted_mode TEXT,
          drafted_spoken INTEGER,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE TABLE meeting_spoken_marks (
          meeting_id TEXT NOT NULL,
          agenda_id TEXT NOT NULL,
          recording_id TEXT NOT NULL,
          start_ms INTEGER NOT NULL CHECK (start_ms >= 0),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (agenda_id, recording_id)
        );
        CREATE INDEX meeting_spoken_marks_meeting ON meeting_spoken_marks (meeting_id, recording_id);
      `);
    },
  },
  {
    id: 'meetings.0006_minutes_generated_base',
    description: 'Mandat D-288, r1-regen : texte de la dernière génération du brouillon de compte rendu (base de la régénération qui garde les corrections)',
    up(db) {
      db.exec(`
        -- Texte de la dernière génération, écrit dans la même transaction que le brouillon, avant toute correction ;
        -- NULL : brouillon ancien, régénéré comme avant (tout est remplacé). Table répliquée : la valeur voyage avec
        -- l'opération (paramètres transportés). Les versions publiées (meeting_minutes) ne sont pas touchées.
        ALTER TABLE meeting_minutes_drafts ADD COLUMN generated_sections TEXT;
      `);
    },
  },
  {
    id: 'meetings.0007_session_log',
    description: 'Mandat D-288, r2-seance : journal de séance et repères de séance retirés — tables propres au poste',
    up(db) {
      // Tables **propres au poste** (`stationTables`), ajout seul. Journal : heure, point, pièce de la réunion projetée (nom et
      // empreinte relus par le service), diapositive ; ni note, ni titre, ni image, aucune donnée vocale. Pas de REFERENCES :
      // liaisons contrôlées par le service (même règle que `meeting_spoken_marks`). Aucune colonne « transcrire à la clôture » (D-300).
      db.exec(`
        CREATE TABLE meeting_session_log (
          seq INTEGER PRIMARY KEY,
          meeting_id TEXT NOT NULL,
          at TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('point', 'slide', 'slides_closed')),
          agenda_id TEXT,
          attachment_id TEXT,
          file_name TEXT,
          sha256 TEXT,
          slide INTEGER CHECK (slide IS NULL OR slide >= 1)
        );
        CREATE INDEX meeting_session_log_meeting ON meeting_session_log (meeting_id, seq);
        CREATE TABLE meeting_session_mark_refusals (
          meeting_id TEXT NOT NULL,
          agenda_id TEXT NOT NULL,
          recording_id TEXT NOT NULL,
          refused_at TEXT NOT NULL,
          PRIMARY KEY (agenda_id, recording_id)
        );
        CREATE INDEX meeting_session_mark_refusals_meeting ON meeting_session_mark_refusals (meeting_id, recording_id);
      `);
    },
  },
  {
    id: 'meetings.0008_access_private_notes',
    description: 'Mandat D-288, r3-avant : modalité et lien d’accès d’une réunion ; notes privées de l’animateur — table propre au poste',
    up(db) {
      // Ajout seul. `meeting_details` est répliquée : la modalité et le lien voyagent avec la réunion (fichier du projet compris ;
      // le lien est retiré de l'export anonymisé). `meeting_private_notes` est **propre au poste** (`stationTables`, D-299) :
      // jamais répliquée, jamais exportée (`STATION_ONLY_TABLES`), gardée par la sauvegarde complète. `agenda_id` vide : note
      // générale. Pas de REFERENCES : liaisons contrôlées par le service (même règle que `meeting_spoken_marks`).
      db.exec(`
        ALTER TABLE meeting_details ADD COLUMN modality TEXT CHECK (modality IS NULL OR modality IN ('room', 'remote', 'hybrid'));
        ALTER TABLE meeting_details ADD COLUMN access_link TEXT;
        CREATE TABLE meeting_private_notes (
          meeting_id TEXT NOT NULL,
          agenda_id TEXT NOT NULL DEFAULT '',
          text TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (meeting_id, agenda_id)
        );
      `);
    },
  },
  {
    id: 'meetings.0009_minutes_speakers',
    description: 'Mandat D-288, anon-v2 : intervenants du texte parlé gardés avec le brouillon et les versions publiées du compte rendu (export anonymisé)',
    up(db) {
      // Ajout seul. Liste JSON `[{ "speaker": "…" }]` des intervenants distincts des passages repris par le texte parlé (union
      // à chaque régénération), recopiée à la publication : l'export anonymisé relève ces noms même après la suppression de la
      // transcription par la conservation. NULL : aucun texte parlé, ou brouillon et version d'avant cette étape (le déclencheur
      // de `meeting_minutes` refuse toute mise à jour : une version déjà publiée garde NULL). Tables répliquées : la valeur est
      // écrite par le service du poste qui génère ; un rejeu reçu ne la recalcule jamais.
      db.exec(`
        ALTER TABLE meeting_minutes_drafts ADD COLUMN speakers TEXT;
        ALTER TABLE meeting_minutes ADD COLUMN speakers TEXT;
      `);
    },
  },
  {
    id: 'meetings.0010_hours',
    description: 'Mandat D-288, heures : heures de début et de fin d’une réunion, avec le fuseau du poste qui les a posées',
    up(db) {
      // Ajout seul. Les trois colonnes sont posées ensemble ou toutes NULL (journée entière, comme avant). `HH:MM` sur 24 heures,
      // fin après le début (même jour). `meeting_details` est répliquée : les heures voyagent avec la réunion.
      db.exec(`
        ALTER TABLE meeting_details ADD COLUMN start_time TEXT CHECK (start_time IS NULL OR (length(start_time) = 5 AND start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time <= '23:59'));
        ALTER TABLE meeting_details ADD COLUMN end_time TEXT CHECK (end_time IS NULL OR (length(end_time) = 5 AND end_time GLOB '[0-2][0-9]:[0-5][0-9]' AND end_time <= '23:59' AND start_time IS NOT NULL AND end_time > start_time));
        ALTER TABLE meeting_details ADD COLUMN time_zone TEXT CHECK ((time_zone IS NULL AND start_time IS NULL AND end_time IS NULL) OR (time_zone IS NOT NULL AND start_time IS NOT NULL AND end_time IS NOT NULL AND length(time_zone) BETWEEN 1 AND 64));
      `);
    },
  },
  {
    id: 'meetings.0011_participant_email_day_items',
    description: 'Mandat D-288, suites-cr : adresse facultative d’un participant ; état des éléments liés au jour de la réunion, gardé par le brouillon du compte rendu',
    up(db) {
      // Ajout seul. `meeting_participants.email` : adresse facultative (D-310 Q6), NULL sans adresse ; donnée personnelle retirée
      // de l'export anonymisé (`WITHHELD_COLUMNS`). `meeting_minutes_drafts.day_items` : JSON `[{ "key", "body" }]` des sections
      // « éléments » gardées par le compte rendu (D-310 Q8), relevées à la publication de la version 1, puis seulement quand la
      // personne choisit « Reprendre l'état d'aujourd'hui » en régénérant ; `day_items_at` : moment de ce relevé. NULL avant la
      // première publication. Table répliquée : la valeur est lue du texte de la génération (transporté), jamais recalculée au rejeu.
      db.exec(`
        ALTER TABLE meeting_participants ADD COLUMN email TEXT CHECK (email IS NULL OR length(email) BETWEEN 3 AND 254);
        ALTER TABLE meeting_minutes_drafts ADD COLUMN day_items TEXT;
        ALTER TABLE meeting_minutes_drafts ADD COLUMN day_items_at TEXT CHECK ((day_items IS NULL) = (day_items_at IS NULL));
      `);
    },
  },
  {
    id: 'meetings.0012_unsaved_copies',
    description: 'Constat SAP-01 (audit du 21/12/2026) : copies de secours des saisies pas encore enregistrées, gardées dans la base chiffrée — table propre au poste',
    up(db) {
      // Ajout seul. Remplace la copie que l'écran gardait en clair dans le stockage du navigateur (profil du poste, hors de la
      // base chiffrée). Table **propre au poste** (`stationTables`) : jamais répliquée, jamais exportée (`STATION_ONLY_TABLES`),
      // gardée par la sauvegarde complète, effacée avec sa réunion (`purgeItemData`). `copy_key` : `general:<réunion>`,
      // `notes:<point>` ou `minutes:<réunion>`. Pas de REFERENCES : liaisons contrôlées par le service.
      db.exec(`
        CREATE TABLE meeting_unsaved_copies (
          copy_key TEXT PRIMARY KEY,
          meeting_id TEXT NOT NULL,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX meeting_unsaved_copies_meeting ON meeting_unsaved_copies (meeting_id);
      `);
    },
  },
  {
    id: 'meetings.0013_contents',
    description: 'Contenu d’origine de chaque fichier de réunion cité dans la table des contenus (D-500)',
    up(db) {
      db.exec(citationTriggers('meeting_attachments', 'meetingfile'));
    },
  },
  {
    id: 'meetings.0014_agenda_plan',
    description: 'Ordre du jour chronométré (D-565) : durée, intervenant, but et devenir de chaque point ; séries de réunions et points repris (D-566)',
    up(db) {
      // Ajout seul, colonnes facultatives : une réunion d'avant se lit comme avant. Tables répliquées : tout voyage avec la réunion.
      // `presenter` porte un nom de personne (`PERSON_NAME_TABLE_COLUMNS`). `carried_from` et `series_id` sans REFERENCES : le point ou
      // la série d'origine peut avoir été effacé, la valeur n'est qu'un repère, toujours lu dans le même projet.
      db.exec(`
        ALTER TABLE meeting_agenda ADD COLUMN duration_min INTEGER CHECK (duration_min IS NULL OR duration_min BETWEEN 1 AND 600);
        ALTER TABLE meeting_agenda ADD COLUMN presenter TEXT CHECK (presenter IS NULL OR length(presenter) BETWEEN 1 AND 200);
        ALTER TABLE meeting_agenda ADD COLUMN purpose TEXT CHECK (purpose IS NULL OR purpose IN ('inform', 'discuss', 'decide'));
        ALTER TABLE meeting_agenda ADD COLUMN outcome TEXT CHECK (outcome IS NULL OR outcome IN ('done', 'postponed'));
        ALTER TABLE meeting_agenda ADD COLUMN carried_from TEXT;
        ALTER TABLE meeting_details ADD COLUMN series_id TEXT;
        ALTER TABLE meeting_details ADD COLUMN series_unit TEXT CHECK (series_unit IS NULL OR series_unit IN ('day', 'week', 'month', 'month_weekday'));
        ALTER TABLE meeting_details ADD COLUMN series_interval INTEGER CHECK (series_interval IS NULL OR series_interval BETWEEN 1 AND 12);
        ALTER TABLE meeting_details ADD COLUMN series_origin TEXT;
        CREATE INDEX meeting_details_series ON meeting_details (series_id) WHERE series_id IS NOT NULL;
      `);
    },
  },
  {
    id: 'meetings.0015_briefing',
    description: 'Texte de la page à lire avant la réunion (D-1072)',
    up(db) {
      // Ajout seul, colonne facultative : NULL, aucun texte. Table répliquée : le texte voyage avec la réunion.
      db.exec(`ALTER TABLE meeting_details ADD COLUMN briefing TEXT CHECK (briefing IS NULL OR length(briefing) <= 20000);`);
    },
  },
  {
    id: 'meetings.0016_joined_recordings',
    description: 'Enregistrements réunis dans un compte rendu, dans leur ordre (D-1409)',
    up(db) {
      // Ajout seul, table propre au poste : liste JSON d'identifiants d'enregistrements ; NULL, un seul enregistrement est repris.
      db.exec(`ALTER TABLE meeting_minutes_choice ADD COLUMN joined_ids TEXT;`);
    },
  },
];
