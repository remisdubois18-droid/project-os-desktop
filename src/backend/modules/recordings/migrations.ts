/** Schéma du module Enregistrements (UC-30, UC-31). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';
import { citationTriggers } from '../../workspace/stored-contents';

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
  {
    id: 'recordings.0003_author_account',
    description: 'Enregistrements et transcriptions : compte auteur (ADK9-4) ; anciennes lignes selon la règle prudente de la coordination',
    up(db) {
      db.exec(`
        ALTER TABLE recordings ADD COLUMN created_by_account_id TEXT;
        ALTER TABLE recording_transcripts ADD COLUMN created_by_account_id TEXT;
      `);
      // Anciennes lignes (point (f) de la fiche M, règle prudente de la coordination, choix réversible, à revoir) :
      // - créée avant le passage en équipe de ce poste (ou poste jamais passé en équipe) → compte dont l'identifiant est
      //   celui du profil du poste (premier compte au passage en équipe) ;
      // - créée en mode équipe → compte dont le nom est unique et identique au nom d'auteur, au moment de la migration ;
      // - sinon `NULL` : « auteur inconnu » (partage impossible ; arrêt et suppression par le responsable seulement).
      const has = (table: string) => !!db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", table);
      const setting = (key: string) => (has('access_settings') ? (db.get<{ value: string }>('SELECT value FROM access_settings WHERE key = ?', key)?.value ?? null) : null);
      const enabledAt = setting('enabled_at');
      const single = (rows: { id: string }[]) => (rows.length === 1 ? rows[0]!.id : null);
      // Profil du poste : celui du compte choisi au passage en équipe ; poste jamais passé en équipe : profil unique.
      const profileId = has('access_local_choices') && db.all('SELECT 1 FROM access_local_choices').length
        ? single(db.all<{ id: string }>('SELECT DISTINCT profile_id AS id FROM access_local_choices'))
        : has('actors')
          ? single(db.all<{ id: string }>('SELECT id FROM actors'))
          : null;
      const accounts = has('access_accounts') ? db.all<{ id: string; name: string }>('SELECT id, name FROM access_accounts') : [];
      const byName = (name: string) => {
        const key = name.trim().toLocaleLowerCase('fr');
        return single(accounts.filter((a) => a.name.trim().toLocaleLowerCase('fr') === key));
      };
      for (const table of ['recordings', 'recording_transcripts']) {
        for (const r of db.all<{ id: string; created_at: string; created_by: string }>(`SELECT id, created_at, created_by FROM ${table}`)) {
          const account = enabledAt === null || r.created_at < enabledAt ? profileId : byName(r.created_by);
          if (account !== null) db.run(`UPDATE ${table} SET created_by_account_id = ? WHERE id = ?`, account, r.id);
        }
      }
    },
  },
  {
    id: 'recordings.0004_excerpts',
    description: 'Citations des actions extraites d’une transcription, propres au poste dans tous les modes (Q3, ADK9-6)',
    up(db) {
      db.exec(`
        -- Passage de la transcription qui justifie une proposition extraite : jamais dans proposals (répliquée).
        CREATE TABLE recording_excerpts (
          proposal_id TEXT PRIMARY KEY,
          excerpt TEXT NOT NULL,
          recording_id TEXT REFERENCES recordings(id),
          created_at TEXT NOT NULL
        );
        CREATE INDEX recording_excerpts_recording ON recording_excerpts (recording_id);
      `);
    },
  },
  {
    id: 'recordings.0005_old_excerpts',
    description: 'Citations anciennes des propositions extraites d’un enregistrement copiées dans recording_excerpts (K14V-1), proposals inchangée',
    up(db) {
      // Préalable au remplacement par la coordination (docs/CONTRACTS.md §9.1 point 13) : la citation ancienne, écrite
      // dans `proposals.source_excerpt` avant `recordings.0004_excerpts` (« Assistant « … » (…) — « citation » »), est
      // copiée dans `recording_excerpts` ; **aucune écriture dans `proposals`**. Rejouable sans effet (`INSERT OR IGNORE`,
      // clé : la proposition). Propositions concernées : celles des extractions d'une transcription.
      const has = (table: string) => !!db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", table);
      if (!has('proposals')) return;
      // Transcription vidée par la conservation (R-31, `deleted_at` posé) : ses citations ne sont pas copiées (MC31-M-2,
      // option (a) de la coordination ; docs/CONTRACTS.md §9.1 point 13).
      const extractions = db.all<{ proposal_ids: string; recording_id: string | null }>(
        'SELECT e.proposal_ids, t.recording_id FROM recording_extractions e JOIN recording_transcripts t ON t.id = e.transcript_id WHERE t.deleted_at IS NULL',
      );
      for (const e of extractions) {
        let ids: unknown;
        try {
          ids = JSON.parse(e.proposal_ids);
        } catch {
          continue;
        }
        if (!Array.isArray(ids)) continue;
        for (const id of ids) {
          if (typeof id !== 'string') continue;
          const p = db.get<{ source_excerpt: string | null; created_at: string }>('SELECT source_excerpt, created_at FROM proposals WHERE id = ?', id);
          const excerpt = p?.source_excerpt ? /^Assistant « [\s\S]*? — « ([\s\S]*) »$/.exec(p.source_excerpt)?.[1] : undefined;
          if (!excerpt) continue;
          db.run('INSERT OR IGNORE INTO recording_excerpts (proposal_id, excerpt, recording_id, created_at) VALUES (?, ?, ?, ?)', id, excerpt, e.recording_id, p!.created_at);
        }
      }
    },
  },
  {
    id: 'recordings.0006_shares',
    description: 'Partage des transcriptions (lot K-14, ADR-K8 r4) : partages, autorisations et demandes répliqués ; contenus et file propres au poste',
    up(db) {
      // Colonnes imposées : docs/CONTRACTS.md §9 et `SharedContentDeclaration` (src/backend/modules/types.ts).
      // Tables répliquées : aucun texte issu de l'enregistrement ni titre de réunion (K14-12, K14L-5 : aucune colonne
      // qui corresponde à title|text|excerpt|transcript|summary), aucune clé étrangère vers une table propre au poste
      // (`recording_id` n'en est pas une : l'enregistrement reste sur le poste d'origine). Ni date de la réunion ni date
      // de l'enregistrement (R-46 D, MC31-M-1) : portée invoquée `covering_scope`, calculée à l'origine, et référence de
      // l'autorisation en vigueur à l'origine `authorization_ref` (MC32-M-1 : le point refuse un partage fait sous une
      // autorisation retirée ou remplacée). Aucune contrainte `CHECK` à liste de valeurs dans une table répliquée
      // (`docs/CONTRACTS.md` §9.1 point 1 ; MC31-M-7, MC32-M-4, MC33-M-3) : `kind`, `covering_scope` et les deux `state`
      // sont validés par le contrat à l'entrée et au rejeu ; une valeur nouvelle n'exige pas de reconstruire une table
      // répliquée. Demande : identifiant de la réunion seul (`meeting_id`, MC32-M-2), ni titre ni date.
      // Identifiants créés par les gestionnaires et imposés au rejeu (K14-13).
      db.exec(`
        -- Partages (sharesTable, répliquée) : une ligne par appel de publish.
        CREATE TABLE recording_shares (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          kind TEXT NOT NULL,
          author_account_id TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          size INTEGER NOT NULL CHECK (size > 0),
          state TEXT NOT NULL,
          state_at TEXT NOT NULL,
          state_by_account_id TEXT NOT NULL,
          retention_due_at TEXT,
          retention_auto INTEGER NOT NULL DEFAULT 0 CHECK (retention_auto IN (0, 1)),
          recording_id TEXT NOT NULL,
          version INTEGER NOT NULL CHECK (version >= 1),
          covering_scope TEXT NOT NULL,
          authorization_ref TEXT NOT NULL,
          retention_days INTEGER,
          retention_justification TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX recording_shares_project ON recording_shares (project_id, state);
        CREATE INDEX recording_shares_recording ON recording_shares (recording_id);
        CREATE INDEX recording_shares_sha ON recording_shares (sha256, project_id);
        -- Autorisations du responsable (Q1, répliquée) : une ligne par réglage ; la plus récente est en vigueur.
        CREATE TABLE recording_share_authorizations (
          id TEXT PRIMARY KEY,
          future_active INTEGER NOT NULL CHECK (future_active IN (0, 1)),
          future_since TEXT,
          past_active INTEGER NOT NULL CHECK (past_active IN (0, 1)),
          past_since TEXT,
          set_at TEXT NOT NULL,
          set_by_account_id TEXT NOT NULL
        );
        -- Demandes pour un enregistrement choisi (répliquée) : identifiant de la réunion seul, ni titre ni date.
        CREATE TABLE recording_share_grants (
          id TEXT PRIMARY KEY,
          recording_id TEXT NOT NULL,
          meeting_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects(id),
          requested_by_account_id TEXT NOT NULL,
          requested_at TEXT NOT NULL,
          state TEXT NOT NULL,
          decided_by_account_id TEXT,
          decided_at TEXT
        );
        CREATE INDEX recording_share_grants_recording ON recording_share_grants (recording_id, state);
        -- Contenus (contentTable, propre au poste) : published écrites par M dans publish ; received par sync seul.
        CREATE TABLE recording_share_contents (
          share_id TEXT NOT NULL,
          direction TEXT NOT NULL CHECK (direction IN ('published', 'received')),
          account_id TEXT NOT NULL,
          project_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          size INTEGER NOT NULL,
          content BLOB,
          state TEXT NOT NULL CHECK (state IN ('pending', 'held', 'masked', 'stopped', 'consent_withdrawn', 'expired')),
          received_at TEXT,
          notice TEXT,
          PRIMARY KEY (share_id, direction, account_id)
        );
        -- File (outboxTable, propre au poste) : appels nés hors d'un appel, exécutés par sync sous le compte attendu.
        CREATE TABLE recording_share_outbox (
          id TEXT PRIMARY KEY,
          method TEXT NOT NULL,
          params TEXT NOT NULL,
          created_at TEXT NOT NULL,
          account_id TEXT NOT NULL,
          account_name TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'recordings.0007_share_auto_retention',
    description: 'Réglage du responsable pour l’application automatique de la conservation des partages (R-31, ADK9-7), table répliquée portée espace',
    up(db) {
      // Réglage du responsable (répliquée, portée espace comme `recording_share_authorizations`) : une ligne par
      // réglage ; la plus récente est en vigueur. Aucune ligne : application automatique interdite, jamais activée
      // par défaut (R-31). Une partage publié « automatique » garde sa règle portée : il se retire à son échéance
      // même si le réglage est retiré ensuite ((c), « retrait automatique seulement si la règle portée est
      // automatique »).
      db.exec(`
        CREATE TABLE recording_share_auto_retention (
          id TEXT PRIMARY KEY,
          enabled INTEGER NOT NULL,
          set_at TEXT NOT NULL,
          set_by_account_id TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'recordings.0008_extraction_drafts',
    description: 'EC-54 : brouillons de propositions propres au poste — `recording_extractions` gagne `state` (created | to_publish | published) et `drafts` (JSON)',
    up(db) {
      // Table **propre au poste**. `state` : `created` = propositions créées à l'extraction (mode individuel et
      // lignes existantes) ; `to_publish` = brouillons présentés en mode équipe, non publiés (EC-54) ;
      // `published` = publiés par `recordingShares.publishProposals`. `drafts` : JSON des brouillons
      // [{ proposalId, targetTypeKey, title, fields }] — l'identifiant du brouillon est celui de la proposition.
      db.exec(`
        ALTER TABLE recording_extractions ADD COLUMN state TEXT NOT NULL DEFAULT 'created';
        ALTER TABLE recording_extractions ADD COLUMN drafts TEXT;
      `);
    },
  },
  {
    id: 'recordings.0009_audio_purge',
    description: 'Purge physique audio persistante, reprise des suppressions logiques antérieures (SEC-002)',
    up(db) {
      db.exec(`
        CREATE TABLE recording_audio_purges (
          recording_id TEXT PRIMARY KEY REFERENCES recordings(id),
          run_id TEXT,
          requested_at TEXT NOT NULL,
          completed_at TEXT,
          attempts INTEGER NOT NULL DEFAULT 0,
          last_error TEXT
        );
        -- Une ancienne suppression logique peut avoir laissé le fichier : vérifier chacune à l'ouverture.
        INSERT INTO recording_audio_purges (recording_id, run_id, requested_at)
          SELECT id, retention_run_id, audio_deleted_at FROM recordings WHERE audio_deleted_at IS NOT NULL;
      `);
    },
  },
  {
    id: 'recordings.0010_transcript_correction',
    description: 'C1 : correction à la main d’un texte transcrit = nouvelle version ; `recording_transcripts.corrected_from` (numéro de la version corrigée)',
    up(db) {
      // Table propre au poste. Additive, nullable : NULL = texte tel que rendu par le moteur.
      db.exec(`ALTER TABLE recording_transcripts ADD COLUMN corrected_from INTEGER;`);
    },
  },
  {
    id: 'recordings.0011_sources',
    description: 'Mandat D-288 (r1-sources) : transcription importée sans son et sa provenance (`recordings`), intervalles non recueillis mesurés (`recording_captures.gaps`)',
    up(db) {
      // Tables propres au poste. Ajout seul, colonnes nullables : les lignes existantes gardent leur sens (un son ; aucun
      // relevé d'intervalle). `source_kind` NULL : un son ; 'transcript' : transcription importée, sans son (`file_path`
      // vide, aucune copie du fichier source). Provenance en colonnes simples : l'export anonymisé traite le nom saisi.
      db.exec(`
        ALTER TABLE recordings ADD COLUMN source_kind TEXT;
        ALTER TABLE recordings ADD COLUMN source_platform TEXT;
        ALTER TABLE recordings ADD COLUMN authorized_by TEXT;
        ALTER TABLE recordings ADD COLUMN authorized_on TEXT;
        ALTER TABLE recording_captures ADD COLUMN gaps TEXT;
      `);
    },
  },
  {
    id: 'recordings.0012_partial',
    description: 'Mandat D-288 (rd-4g) : transcription partielle gardée après une annulation ou un arrêt du moteur du poste (`recording_transcripts.partial_until_ms`)',
    up(db) {
      // Table propre au poste. Ajout seul, colonne nullable : NULL = transcription complète (toutes les lignes existantes).
      db.exec(`ALTER TABLE recording_transcripts ADD COLUMN partial_until_ms INTEGER;`);
    },
  },
  {
    id: 'recordings.0013_drop_shares',
    description: 'Audit du 2026-12-11 (D-313) : la V1 est individuelle ; les tables du partage des transcriptions dans l’équipe sont retirées',
    up(db) {
      db.exec(`
        DROP TABLE IF EXISTS recording_share_auto_retention;
        DROP TABLE IF EXISTS recording_share_outbox;
        DROP TABLE IF EXISTS recording_share_contents;
        DROP TABLE IF EXISTS recording_share_grants;
        DROP TABLE IF EXISTS recording_share_authorizations;
        DROP TABLE IF EXISTS recording_shares;
      `);
    },
  },
  {
    id: 'recordings.0014_drop_author_account',
    description: 'Restes du mode équipe (D-460, suite de D-428) : la V1 est individuelle ; le compte de l’auteur d’un enregistrement et d’une transcription, jamais lu, est retiré',
    up(db) {
      // Colonnes posées par 0003 (mode équipe) et écrites sans jamais être lues depuis D-313 : `created_by` garde le nom de l'auteur.
      // Aucun index, déclencheur ni contrainte ne les cite. 0003 n'est pas modifiée (migration livrée).
      db.exec(`
        ALTER TABLE recordings DROP COLUMN created_by_account_id;
        ALTER TABLE recording_transcripts DROP COLUMN created_by_account_id;
      `);
    },
  },
  {
    id: 'recordings.0015_contents',
    description: 'Son de chaque enregistrement cité dans la table des contenus, tant qu’il n’est pas supprimé (D-500)',
    up(db) {
      db.exec(citationTriggers('recordings', 'recording', { sha256: 'sha256', size: (row) => `${row}size`, held: (row) => `${row}audio_deleted_at IS NULL`, columns: ['audio_deleted_at'] }));
      // Une capture gardée avant D-500 a encore la note de son interruption : l'écran n'y lit plus que ce qui manque au son.
      db.exec("UPDATE recording_captures SET note = NULL WHERE status = 'recovered'");
    },
  },
  {
    id: 'recordings.0016_removed_by_hand',
    description: 'Son supprimé à la main par une personne (D-1246) : `recordings.audio_deleted_cause`',
    up(db) {
      // Table propre au poste. Ajout seul : NULL = supprimé par la conservation ou après la transcription, comme avant.
      db.exec('ALTER TABLE recordings ADD COLUMN audio_deleted_cause TEXT;');
    },
  },
];
