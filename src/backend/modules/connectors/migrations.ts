/** Schéma du module Connecteurs (UC-39). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const connectorsMigrations: Migration[] = [
  {
    id: 'connectors.0001_init',
    description: 'Connecteurs : connexions par fichier, dernier état synchronisé, trace de chaque synchronisation',
    up(db) {
      db.exec(`
        CREATE TABLE connector_connections (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          kind TEXT NOT NULL CHECK (kind IN ('spreadsheet', 'calendar')),
          label TEXT NOT NULL,
          file_path TEXT NOT NULL,
          -- JSON : correspondances et maître par champ (tableur) ou événements exportés (agenda)
          config TEXT NOT NULL,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT,
          archived_by TEXT,
          archive_reason TEXT
        );
        CREATE INDEX connector_connections_project ON connector_connections (project_id);
        -- Dernier état synchronisé (base de la comparaison à trois points) : un objet relié à une ligne du fichier,
        -- ou un événement exporté (clé : identifiant de l'objet ou UID de l'événement).
        CREATE TABLE connector_links (
          connection_id TEXT NOT NULL REFERENCES connector_connections(id),
          entry_key TEXT NOT NULL,
          item_id TEXT,
          row_key TEXT,
          base TEXT NOT NULL,
          sync_id TEXT NOT NULL,
          PRIMARY KEY (connection_id, entry_key)
        );
        CREATE TABLE connector_syncs (
          id TEXT PRIMARY KEY,
          connection_id TEXT NOT NULL REFERENCES connector_connections(id),
          project_id TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('applied', 'failed')),
          error TEXT,
          file_name TEXT NOT NULL,
          file_before TEXT,
          file_after TEXT,
          previous_copy TEXT,
          counts TEXT NOT NULL,
          pending_conflicts INTEGER NOT NULL DEFAULT 0,
          -- JSON : lignes analysées et appliquées (changements, conflits et choix, erreurs), avertissements
          details TEXT NOT NULL,
          decision_confirmation TEXT
        );
        CREATE INDEX connector_syncs_connection ON connector_syncs (connection_id, at);
        -- La trace d'une synchronisation est un constat : elle ne se modifie ni ne se supprime.
        CREATE TRIGGER connector_syncs_no_update BEFORE UPDATE ON connector_syncs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une synchronisation ne se modifie pas');
        END;
        CREATE TRIGGER connector_syncs_no_delete BEFORE DELETE ON connector_syncs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une synchronisation ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'connectors.0002_transport_politique',
    description: 'Connecteurs : transport réseau (WebDAV), politique d’écriture de la connexion, mode d’application de chaque synchronisation',
    up(db) {
      db.exec(`
        -- 'file' (fichier local, défaut) ou 'webdav' ; pour 'webdav', file_path garde l'adresse du fichier distant.
        ALTER TABLE connector_connections ADD COLUMN transport TEXT NOT NULL DEFAULT 'file' CHECK (transport IN ('file', 'webdav'));
        -- JSON : serveur (adresse, authentification, identifiant ; jamais de secret), NULL pour un fichier local.
        ALTER TABLE connector_connections ADD COLUMN remote TEXT;
        -- JSON : politique d'écriture (RC-01, RC-04) avec son auteur et le périmètre accordé ; NULL = confirmation.
        ALTER TABLE connector_connections ADD COLUMN policy TEXT;
        -- 'confirmed' (confirmation humaine) ou 'policy' (application par la politique) ; JSON de la politique appliquée.
        ALTER TABLE connector_syncs ADD COLUMN mode TEXT NOT NULL DEFAULT 'confirmed' CHECK (mode IN ('confirmed', 'policy'));
        ALTER TABLE connector_syncs ADD COLUMN policy TEXT;
      `);
    },
  },
  {
    id: 'connectors.0003_messagerie',
    description: 'Connecteurs : comptes de messagerie IMAP/SMTP (lecture seule, envoi confirmé), messages proposés, trace des envois',
    up(db) {
      db.exec(`
        -- Compte de messagerie d'un projet : serveurs IMAP (lecture) et SMTP (envoi facultatif) ; jamais de secret ici
        -- (mot de passe dans le coffre du poste, clé connectors/mail-<id>).
        CREATE TABLE connector_mail_accounts (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          label TEXT NOT NULL,
          imap TEXT NOT NULL,
          smtp TEXT,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT
        );
        CREATE INDEX connector_mail_accounts_project ON connector_mail_accounts(project_id);
        -- Message transformé en proposition (jamais son contenu : clé du message et proposition créée).
        CREATE TABLE connector_mail_proposals (
          account_id TEXT NOT NULL REFERENCES connector_mail_accounts(id),
          message_key TEXT NOT NULL,
          proposal_id TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          PRIMARY KEY (account_id, message_key)
        );
        -- Trace de chaque envoi (destinataires et objet saisis par l'utilisateur, empreinte et taille du texte).
        CREATE TABLE connector_mail_sends (
          id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL REFERENCES connector_mail_accounts(id),
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          recipients TEXT NOT NULL,
          subject TEXT NOT NULL,
          body_sha256 TEXT NOT NULL,
          size INTEGER NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('sent', 'failed')),
          error TEXT
        );
        CREATE TRIGGER connector_mail_sends_no_update BEFORE UPDATE ON connector_mail_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se modifie pas');
        END;
        CREATE TRIGGER connector_mail_sends_no_delete BEFORE DELETE ON connector_mail_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'connectors.0004_station_syncs',
    description: 'Connecteurs, R-48 (LIV-20261006-1800-M, MC88-M-1) : traces de synchronisation propres au poste',
    up(db) {
      db.exec(`
        -- Connexions de tableur ou d'agenda, liens et traces de synchronisation déclarés propres au poste (stationTables,
        -- R-48, choix réversible de M) : retirés de l'état initial du point et d'un espace rejoint par le retrait
        -- générique, qui les supprime. Le déclencheur « aucune suppression » de la migration figée 0001 l'empêchait :
        -- retiré. Le service ne supprime jamais une trace ; elle reste non modifiable (connector_syncs_no_update gardé).
        DROP TRIGGER IF EXISTS connector_syncs_no_delete;
      `);
    },
  },
  {
    id: 'connectors.0005_syncs_no_delete',
    description: 'Connecteurs (MC88-N-1 en symétrie, revue MC90, K-L1a) : déclencheur « aucune suppression » rétabli sur les traces de synchronisation',
    up(db) {
      db.exec(`
        -- Déclencheur « aucune suppression » de la migration figée 0001, retiré par 0004 pour que le retrait générique
        -- des données propres au poste puisse vider cette table : rétabli, car depuis K-L1a (MC88-M-1, choix R-42 de la
        -- coordination) le retrait (sync/station.ts) lève puis recrée dans sa transaction les déclencheurs BEFORE
        -- DELETE de chaque table retirée. Le service ne supprime jamais une trace ; elle reste non modifiable
        -- (connector_syncs_no_update gardé).
        CREATE TRIGGER IF NOT EXISTS connector_syncs_no_delete BEFORE DELETE ON connector_syncs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une synchronisation ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'connectors.0006_barriere_familles',
    description: 'Connecteurs (tranche CF0, familles) : barrière de version — index sans effet sur les données ; une version sans la règle d’usage refuse l’espace',
    up(db) {
      db.exec(`
        -- Barrière de version (fiche connecteurs-familles §2.19) : une version qui ne connaît pas cette migration refuse
        -- d'ouvrir l'espace (WORKSPACE_TOO_NEW) et d'en restaurer une sauvegarde (migrations inconnues). Elle ne lirait pas
        -- une source (REST, CardDAV, Git, LDAP, flux) ni un tableur « entrant » comme un fichier WebDAV ordinaire.
        -- Index seul, sans effet sur les données.
        CREATE INDEX IF NOT EXISTS connector_connections_transport ON connector_connections (transport);
      `);
    },
  },
  {
    id: 'connectors.0007_microsoft_365',
    description: 'Connecteurs (chantier CONN-M365) : comptes Microsoft 365 du poste (sans aucun jeton) et trace des envois (invitations, courriels)',
    up(db) {
      db.exec(`
        -- Compte Microsoft 365 de ce poste : identifiant d'application et annuaire saisis par l'organisation, origines,
        -- usages. Jamais un jeton ici (coffre du poste, clé connectors/m365-<id>). auth_state = 'reconnect' : le jeton a
        -- été refusé, ou le coffre a échoué après un renouvellement — plus aucun jeton conservé n'est envoyé.
        CREATE TABLE connector_m365_accounts (
          id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          tenant TEXT NOT NULL,
          client_id TEXT NOT NULL,
          authority TEXT NOT NULL,
          graph TEXT NOT NULL,
          uses TEXT NOT NULL,
          username TEXT,
          display_name TEXT,
          auth_state TEXT CHECK (auth_state IS NULL OR auth_state = 'reconnect'),
          -- Compte Project OS qui a relié ce compte Microsoft 365 : lui seul s'en sert (poste partagé).
          owner_id TEXT NOT NULL,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT
        );
        -- Trace de chaque envoi par Microsoft 365 (invitation ou courriel) : destinataires et objet saisis, empreinte et
        -- taille du texte, empreinte de l'accord ; jamais le texte, jamais un jeton.
        CREATE TABLE connector_m365_sends (
          id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL,
          project_id TEXT NOT NULL,
          meeting_id TEXT,
          kind TEXT NOT NULL CHECK (kind IN ('mail', 'invitation')),
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          recipients TEXT NOT NULL,
          subject TEXT NOT NULL,
          body_sha256 TEXT NOT NULL,
          size INTEGER NOT NULL,
          fingerprint TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('sent', 'failed')),
          error TEXT
        );
        CREATE INDEX connector_m365_sends_project ON connector_m365_sends(project_id, at);
        CREATE INDEX connector_m365_sends_fingerprint ON connector_m365_sends(fingerprint);
        CREATE TRIGGER connector_m365_sends_no_update BEFORE UPDATE ON connector_m365_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se modifie pas');
        END;
        CREATE TRIGGER connector_m365_sends_no_delete BEFORE DELETE ON connector_m365_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'connectors.0008_m365_evenement_cree',
    description: 'Connecteurs (chantier CONN-M365, relance 1) : identifiants de l’événement Outlook créé par une invitation, gardés dans la trace de l’envoi',
    up(db) {
      db.exec(`
        -- Invitation aboutie : identifiant Graph et iCalUId de l'événement créé dans Outlook, rendus par Graph. Ils servent
        -- au relevé d'agenda à ne pas reproposer en doublon l'événement d'une réunion du projet. NULL : courriel, échec, ou
        -- réponse sans identifiant. Colonnes ajoutées, aucune ligne réécrite (la trace reste non modifiable).
        ALTER TABLE connector_m365_sends ADD COLUMN event_id TEXT;
        ALTER TABLE connector_m365_sends ADD COLUMN event_ical_uid TEXT;
      `);
    },
  },
  {
    id: 'connectors.0009_m365_piece_jointe',
    description: 'Connecteurs (chantier CONN-M365-2) : nom, taille et empreinte de la pièce jointe à un courriel Microsoft 365, gardés dans la trace de l’envoi',
    up(db) {
      db.exec(`
        -- Courriel avec le compte rendu publié en pièce jointe : nom du fichier, taille et empreinte SHA-256, jamais le
        -- contenu. NULL : courriel sans pièce, invitation. Colonnes ajoutées, aucune ligne réécrite (trace non modifiable).
        ALTER TABLE connector_m365_sends ADD COLUMN attachment_name TEXT;
        ALTER TABLE connector_m365_sends ADD COLUMN attachment_size INTEGER;
        ALTER TABLE connector_m365_sends ADD COLUMN attachment_sha256 TEXT;
      `);
    },
  },
  {
    id: 'connectors.0010_mail_piece_jointe',
    description: 'Connecteurs (chantier CF-COURRIEL-SUITES) : nom, taille et empreinte de la pièce jointe à un message de la messagerie du projet, gardés dans la trace de l’envoi',
    up(db) {
      db.exec(`
        -- Message avec le compte rendu publié en pièce jointe (BAO-9, étape 2) : nom du fichier, taille et empreinte
        -- SHA-256, jamais le contenu. NULL : message sans pièce, et toute ligne d'avant cette migration. Colonnes
        -- ajoutées, aucune ligne réécrite, déclencheurs inchangés (trace en ajout seul, non modifiable).
        ALTER TABLE connector_mail_sends ADD COLUMN attachment_name TEXT;
        ALTER TABLE connector_mail_sends ADD COLUMN attachment_size INTEGER;
        ALTER TABLE connector_mail_sends ADD COLUMN attachment_sha256 TEXT;
      `);
    },
  },
  {
    id: 'connectors.0011_mail_envoi_reunion',
    description: 'Connecteurs (mandat D-288, tranche envois) : réunion d’un envoi par la messagerie du projet, gardée dans la trace de l’envoi',
    up(db) {
      db.exec(`
        -- Réunion de l'envoi (L2bis-E7 : liste unique des envois de la réunion). NULL : envoi sans réunion, et toute ligne
        -- d'avant cette migration. Colonne ajoutée, aucune ligne réécrite, déclencheurs inchangés (trace non modifiable).
        ALTER TABLE connector_mail_sends ADD COLUMN meeting_id TEXT;
        CREATE INDEX connector_mail_sends_meeting ON connector_mail_sends(meeting_id);
      `);
    },
  },
  {
    id: 'connectors.0012_mail_invitation',
    description: 'Connecteurs (audit du 2026-12-11, US-021, D-353) : nature d’un envoi par la messagerie du projet (message ou invitation), gardée dans la trace',
    up(db) {
      db.exec(`
        -- Invitation iCalendar envoyée par la messagerie du projet (INT-04). 'mail' pour toute ligne d'avant : colonne
        -- ajoutée avec sa valeur par défaut, aucune ligne réécrite, déclencheurs inchangés (trace non modifiable).
        ALTER TABLE connector_mail_sends ADD COLUMN kind TEXT NOT NULL DEFAULT 'mail' CHECK (kind IN ('mail', 'invitation'));
      `);
    },
  },
  {
    id: 'connectors.0013_m365_teams',
    description: 'Connecteurs (audit du 2026-12-11, US-039, D-358) : lien pour rejoindre la réunion Teams d’une invitation Microsoft 365, gardé dans la trace',
    up(db) {
      db.exec(`
        -- Lien rendu par Microsoft à la création d'une réunion Teams (https). NULL : courriel, invitation sans Teams, échec,
        -- et toute ligne d'avant. Colonne ajoutée, aucune ligne réécrite, déclencheurs inchangés (trace non modifiable).
        ALTER TABLE connector_m365_sends ADD COLUMN join_url TEXT;
      `);
    },
  },
  {
    id: 'connectors.0014_envoi_contenu',
    description: 'Connecteurs (audit du 21/12/2026, chantier accord-envoi) : empreinte du contenu d’un envoi, sans l’heure de son aperçu, gardée dans la trace',
    up(db) {
      db.exec(`
        -- Empreinte de ce qui est envoyé (compte, destinataires, objet, texte, pièce, heures d'une invitation), jamais le
        -- contenu : deux aperçus du même envoi, à deux minutes différentes, ont la même. NULL : toute ligne d'avant. Colonnes
        -- ajoutées, aucune ligne réécrite, déclencheurs inchangés (trace non modifiable).
        ALTER TABLE connector_mail_sends ADD COLUMN content_sha256 TEXT;
        ALTER TABLE connector_m365_sends ADD COLUMN content_sha256 TEXT;
      `);
    },
  },
  {
    id: 'connectors.0015_agenda_deux_sens',
    description: 'Connecteurs (D-586) : agendas reliés à un projet dans les deux sens, dernier état échangé de chaque événement, trace de chaque application',
    up(db) {
      db.exec(`
        -- Un projet relié à un agenda. 'server' : JSON {url, auth, username, allowInsecure}, jamais de secret (coffre du poste,
        -- clé connectors/agenda-<id>) ; NULL si l'agenda passe par un compte du poste ('account_id').
        CREATE TABLE connector_agenda_connections (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          provider TEXT NOT NULL,
          label TEXT NOT NULL,
          server TEXT,
          account_id TEXT,
          owner_id TEXT NOT NULL,
          calendar_id TEXT NOT NULL,
          calendar_label TEXT NOT NULL,
          include TEXT NOT NULL,
          propose_new INTEGER NOT NULL CHECK (propose_new IN (0, 1)),
          back_days INTEGER NOT NULL,
          ahead_days INTEGER NOT NULL,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT
        );
        CREATE INDEX connector_agenda_connections_project ON connector_agenda_connections(project_id);
        -- Dernier état échangé (base de la comparaison à trois points). 'own_key' : <objet>@project-os. 'base' NULL : à comparer
        -- sans dernier état. 'state' unfollowed : objet que la personne ne veut pas suivre. 'origin' agenda : né dans l'agenda.
        CREATE TABLE connector_agenda_links (
          connection_id TEXT NOT NULL REFERENCES connector_agenda_connections(id),
          own_key TEXT NOT NULL,
          item_id TEXT,
          event_id TEXT,
          event_uid TEXT,
          origin TEXT NOT NULL CHECK (origin IN ('project', 'agenda')),
          state TEXT NOT NULL CHECK (state IN ('followed', 'unfollowed')),
          base TEXT,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (connection_id, own_key)
        );
        CREATE INDEX connector_agenda_links_item ON connector_agenda_links(item_id);
        -- Trace d'une application : 'counts' et 'lines' en JSON, sans titre, lieu ni texte d'un événement.
        CREATE TABLE connector_agenda_runs (
          id TEXT PRIMARY KEY,
          connection_id TEXT NOT NULL REFERENCES connector_agenda_connections(id),
          project_id TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          counts TEXT NOT NULL,
          lines TEXT NOT NULL
        );
        CREATE INDEX connector_agenda_runs_connection ON connector_agenda_runs(connection_id, at);
        CREATE TRIGGER connector_agenda_runs_no_update BEFORE UPDATE ON connector_agenda_runs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une application ne se modifie pas');
        END;
        CREATE TRIGGER connector_agenda_runs_no_delete BEFORE DELETE ON connector_agenda_runs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une application ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'connectors.0016_google',
    description: 'Connecteurs (D-587) : comptes Google et dossiers Nextcloud ou WebDAV de ce poste, sans aucun jeton ni mot de passe',
    up(db) {
      db.exec(`
        -- Compte Google de ce poste : identifiant d'application saisi par l'organisation, usages. Jetons et code secret de
        -- l'application au coffre du poste seulement. auth_state = 'reconnect' : plus aucun jeton conservé n'est envoyé.
        CREATE TABLE connector_google_accounts (
          id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          client_id TEXT NOT NULL,
          uses TEXT NOT NULL,
          username TEXT,
          auth_state TEXT CHECK (auth_state IS NULL OR auth_state = 'reconnect'),
          owner_id TEXT NOT NULL,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT
        );
        -- Dossier Nextcloud ou WebDAV de ce poste ; mot de passe d'application au coffre du poste, lié à l'adresse.
        CREATE TABLE connector_storage_accounts (
          id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          url TEXT NOT NULL,
          username TEXT NOT NULL,
          owner_id TEXT NOT NULL,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT
        );
      `);
    },
  },
  {
    id: 'connectors.0017_canaux',
    description: 'Connecteurs (D-588) : canaux de discussion d’un projet (sans leur adresse, gardée au coffre du poste) et trace de leurs envois, sans le texte',
    up(db) {
      db.exec(`
        -- Ni l'adresse, ni le nom du serveur : l'adresse d'un webhook est un secret, au coffre du poste seulement.
        CREATE TABLE connector_channels (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          label TEXT NOT NULL,
          tool TEXT NOT NULL CHECK (tool IN ('teams', 'slack', 'mattermost', 'rocketchat', 'googlechat', 'discord')),
          rev INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT
        );
        CREATE INDEX connector_channels_project ON connector_channels(project_id);
        -- Trace d'un envoi : nature, élément, taille, empreinte et issue ; jamais le texte.
        CREATE TABLE connector_channel_sends (
          id TEXT PRIMARY KEY,
          channel_id TEXT NOT NULL REFERENCES connector_channels(id),
          project_id TEXT NOT NULL REFERENCES projects(id),
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('progress', 'minutes', 'item', 'text')),
          item_id TEXT,
          size INTEGER NOT NULL,
          content_sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('sent', 'failed', 'unknown')),
          error TEXT
        );
        CREATE INDEX connector_channel_sends_channel ON connector_channel_sends(channel_id, at);
        CREATE INDEX connector_channel_sends_item ON connector_channel_sends(item_id);
        CREATE TRIGGER connector_channel_sends_no_update BEFORE UPDATE ON connector_channel_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se modifie pas');
        END;
        CREATE TRIGGER connector_channel_sends_no_delete BEFORE DELETE ON connector_channel_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'connectors.0018_messagerie_comptes',
    description: 'Connecteurs (D-588) : messagerie par compte Google ou Microsoft (sans jeton), événement d’une invitation envoyée, pièces reçues reprises comme documents',
    up(db) {
      db.exec(`
        -- Fournisseur, identifiant d'application et annuaire (JSON) ; jamais un jeton. NULL : mot de passe.
        ALTER TABLE connector_mail_accounts ADD COLUMN login TEXT;
        -- Invitation ou annulation envoyée (JSON) : méthode, révision, heures. NULL : message, et toute ligne d'avant.
        ALTER TABLE connector_mail_sends ADD COLUMN event TEXT;
        -- Pièce jointe d'un message reçu, reprise comme document : jamais son contenu ni son nom.
        CREATE TABLE connector_mail_files (
          account_id TEXT NOT NULL REFERENCES connector_mail_accounts(id),
          message_key TEXT NOT NULL,
          part TEXT NOT NULL,
          document_id TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          PRIMARY KEY (account_id, message_key, part, document_id)
        );
        CREATE INDEX connector_mail_files_document ON connector_mail_files(document_id);
      `);
    },
  },
  {
    id: 'connectors.0019_renvoi_outils',
    description: 'Connecteurs (D-589) : réglages du renvoi vers l’outil et trace de chaque envoi, propres au poste, sans aucune valeur envoyée',
    up(db) {
      db.exec(`
        -- Réglages du renvoi : désactivé tant qu'aucune ligne n'existe. scope : empreinte de la connexion accordée.
        CREATE TABLE connector_writeback (
          connection_id TEXT PRIMARY KEY REFERENCES connector_connections(id),
          project_id TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
          fields TEXT NOT NULL,
          statuses TEXT NOT NULL,
          create_choices TEXT NOT NULL,
          scope TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        -- Trace d'un envoi, écrite AVANT la requête (pending) : un arrêt en cours d'envoi reste une issue inconnue. settled : issue
        -- inconnue relue depuis. Ni valeur envoyée, ni valeur reçue, ni secret.
        CREATE TABLE connector_writeback_sends (
          id TEXT PRIMARY KEY,
          connection_id TEXT NOT NULL REFERENCES connector_connections(id),
          project_id TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('update', 'create')),
          item_id TEXT NOT NULL,
          row_key TEXT,
          outcome TEXT NOT NULL CHECK (outcome IN ('pending', 'sent', 'partial', 'refused', 'unknown', 'not_sent')),
          targets TEXT NOT NULL,
          cause TEXT,
          settled INTEGER NOT NULL DEFAULT 0 CHECK (settled IN (0, 1))
        );
        CREATE INDEX connector_writeback_sends_connection ON connector_writeback_sends(connection_id, at);
        CREATE INDEX connector_writeback_sends_item ON connector_writeback_sends(item_id);
      `);
    },
  },
  {
    id: 'connectors.0020_secrets_a_oublier',
    description: 'Connecteurs : clés du coffre de ce poste à retirer après l’effacement définitif d’un projet, sans aucun secret',
    up(db) {
      db.exec(`
        -- Notées dans la transaction de l'effacement ; chaque ligne part quand le coffre a retiré sa clé (coffre verrouillé : repris plus tard).
        CREATE TABLE connector_secrets_to_forget (secret_key TEXT PRIMARY KEY);
      `);
    },
  },
  {
    id: 'connectors.0021_sante_connexions',
    description: 'Connecteurs (D-1020, D-1023) : dernière lecture, dernière erreur et surveillance de chaque connexion, propres au poste, sans aucune valeur lue',
    up(db) {
      db.exec(`
        -- project_id : NULL pour un compte commun à tous les projets. seen, fresh : empreintes seulement (JSON), jamais un titre ni une valeur.
        CREATE TABLE connector_checks (
          family TEXT NOT NULL,
          target_id TEXT NOT NULL,
          project_id TEXT,
          last_ok_at TEXT,
          last_error_at TEXT,
          last_error TEXT,
          ends_on TEXT,
          watch INTEGER NOT NULL DEFAULT 0 CHECK (watch IN (0, 1)),
          looked_at TEXT,
          seen TEXT,
          seen_to TEXT,
          fresh TEXT,
          changed_at TEXT,
          changed_count INTEGER,
          PRIMARY KEY (family, target_id)
        );
      `);
    },
  },
  {
    id: 'connectors.0022_avis_automatiques',
    description: 'Connecteurs (D-1350, D-1351) : avis automatiques d’un canal (accord, file d’attente), et canal vers un autre outil ; tables des canaux reconstruites sans perte, propres au poste',
    up(db) {
      db.exec(`
        -- Un CHECK ne se modifie pas : les deux tables sont refaites, colonnes copiées par leur nom.
        CREATE TABLE connector_channels_new (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          label TEXT NOT NULL,
          tool TEXT NOT NULL CHECK (tool IN ('teams', 'slack', 'mattermost', 'rocketchat', 'googlechat', 'discord', 'webhook')),
          rev INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT
        );
        INSERT INTO connector_channels_new (id, project_id, label, tool, rev, created_at, created_by, updated_at, updated_by, archived_at)
          SELECT id, project_id, label, tool, rev, created_at, created_by, updated_at, updated_by, archived_at FROM connector_channels ORDER BY rowid;
        CREATE TABLE connector_channel_sends_new (
          id TEXT PRIMARY KEY,
          channel_id TEXT NOT NULL REFERENCES connector_channels_new(id),
          project_id TEXT NOT NULL REFERENCES projects(id),
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('progress', 'minutes', 'item', 'text', 'auto')),
          item_id TEXT,
          size INTEGER NOT NULL,
          content_sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('sent', 'failed', 'unknown')),
          error TEXT
        );
        INSERT INTO connector_channel_sends_new (id, channel_id, project_id, at, by_name, kind, item_id, size, content_sha256, outcome, error)
          SELECT id, channel_id, project_id, at, by_name, kind, item_id, size, content_sha256, outcome, error FROM connector_channel_sends ORDER BY rowid;
        DROP TABLE connector_channel_sends;
        DROP TABLE connector_channels;
        ALTER TABLE connector_channels_new RENAME TO connector_channels;
        ALTER TABLE connector_channel_sends_new RENAME TO connector_channel_sends;
        CREATE INDEX connector_channels_project ON connector_channels(project_id);
        CREATE INDEX connector_channel_sends_channel ON connector_channel_sends(channel_id, at);
        CREATE INDEX connector_channel_sends_item ON connector_channel_sends(item_id);
        CREATE TRIGGER connector_channel_sends_no_update BEFORE UPDATE ON connector_channel_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se modifie pas');
        END;
        CREATE TRIGGER connector_channel_sends_no_delete BEFORE DELETE ON connector_channel_sends BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’un envoi ne se supprime pas');
        END;
        -- Accord donné d'avance : types et changements (JSON), personne, dossier de l'espace (empreinte), jeton du dernier message. Aucune ligne : jamais activé.
        CREATE TABLE connector_channel_autos (
          channel_id TEXT PRIMARY KEY REFERENCES connector_channels(id),
          project_id TEXT NOT NULL REFERENCES projects(id),
          spec TEXT NOT NULL,
          active INTEGER NOT NULL CHECK (active IN (0, 1)),
          since TEXT NOT NULL,
          owner_id TEXT NOT NULL,
          owner_name TEXT NOT NULL,
          place TEXT NOT NULL,
          token TEXT NOT NULL,
          stopped TEXT,
          failures INTEGER NOT NULL DEFAULT 0,
          retry_at TEXT,
          last_error TEXT
        );
        CREATE INDEX connector_channel_autos_project ON connector_channel_autos(project_id);
        -- Éléments changés, pas encore annoncés : valeurs changées, avant et après (JSON : statut, date, responsables), effacées après l'envoi.
        CREATE TABLE connector_channel_waiting (
          channel_id TEXT NOT NULL REFERENCES connector_channels(id),
          item_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects(id),
          created INTEGER NOT NULL CHECK (created IN (0, 1)),
          before TEXT NOT NULL,
          after TEXT NOT NULL,
          first_at TEXT NOT NULL,
          last_at TEXT NOT NULL,
          gestures INTEGER NOT NULL,
          PRIMARY KEY (channel_id, item_id)
        );
        CREATE INDEX connector_channel_waiting_item ON connector_channel_waiting(item_id);
      `);
    },
  },
];
