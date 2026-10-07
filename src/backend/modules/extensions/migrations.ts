/** Schéma du module Extensions (UC-38). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const extensionsMigrations: Migration[] = [
  {
    id: 'extensions.0001_registry',
    description: 'Extensions : extensions installées, versions installées (manifeste, empreinte) et contributions avec leur origine',
    up(db) {
      db.exec(`
        CREATE TABLE extensions (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          publisher TEXT,
          license TEXT,
          current_version TEXT NOT NULL,
          state TEXT NOT NULL CHECK (state IN ('active', 'disabled', 'uninstalled')),
          state_reason TEXT,
          installed_at TEXT NOT NULL,
          installed_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE TABLE extension_versions (
          extension_id TEXT NOT NULL REFERENCES extensions(id),
          version TEXT NOT NULL,
          manifest TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          stored_path TEXT,
          complete INTEGER NOT NULL DEFAULT 0,
          installed_at TEXT NOT NULL,
          installed_by TEXT NOT NULL,
          PRIMARY KEY (extension_id, version)
        );
        CREATE TABLE extension_contributions (
          extension_id TEXT NOT NULL,
          version TEXT NOT NULL,
          contribution_id TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('method', 'template')),
          name TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          -- 'added' : apportée par l'extension ; 'identical' : déjà présente à l'identique avant l'installation.
          outcome TEXT NOT NULL CHECK (outcome IN ('added', 'identical')),
          method_key TEXT,
          method_version TEXT,
          template_id TEXT,
          -- Mise hors service par la désactivation de l'extension (remise en service à la réactivation).
          disabled_by_extension INTEGER NOT NULL DEFAULT 0,
          installed_at TEXT NOT NULL,
          PRIMARY KEY (extension_id, version, contribution_id),
          FOREIGN KEY (extension_id, version) REFERENCES extension_versions(extension_id, version)
        );
        CREATE INDEX extension_contributions_method ON extension_contributions (method_key, method_version);
        CREATE INDEX extension_contributions_template ON extension_contributions (template_id);
        -- Aucune suppression : une extension désinstallée reste connue, ses contributions gardent leur origine.
        CREATE TRIGGER extensions_no_delete BEFORE DELETE ON extensions BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une extension ne se supprime pas (désinstallation = changement d’état)');
        END;
        CREATE TRIGGER extension_versions_no_delete BEFORE DELETE ON extension_versions BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une version installée ne se supprime pas');
        END;
        CREATE TRIGGER extension_contributions_no_delete BEFORE DELETE ON extension_contributions BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une contribution installée ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'extensions.0002_code',
    description: 'Extensions à code (R-17, lot X2) : signature de chaque version, accords de permissions, politique de signature, exécutions et appels au courtier',
    up(db) {
      db.exec(`
        -- Signature vérifiée à l'installation (JSON : statut, éditeur déclaré, empreinte de clé, message).
        ALTER TABLE extension_versions ADD COLUMN signature TEXT;
        CREATE TABLE extension_grants (
          id TEXT PRIMARY KEY,
          extension_id TEXT NOT NULL REFERENCES extensions(id),
          permission TEXT NOT NULL,
          -- Portée (JSON) dans le modèle unique du produit : AccessScope du chantier K (CH-35).
          scope TEXT NOT NULL,
          version TEXT NOT NULL,
          granted_at TEXT NOT NULL,
          granted_by TEXT NOT NULL,
          revoked_at TEXT,
          revoked_by TEXT,
          revoke_reason TEXT
        );
        CREATE INDEX extension_grants_extension ON extension_grants (extension_id, permission);
        CREATE TABLE extension_policy (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          require_signature INTEGER NOT NULL DEFAULT 0,
          -- JSON : [{ fingerprint, name }]
          approved_publishers TEXT NOT NULL DEFAULT '[]',
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE TABLE extension_runs (
          id TEXT PRIMARY KEY,
          extension_id TEXT NOT NULL REFERENCES extensions(id),
          version TEXT NOT NULL,
          started_at TEXT NOT NULL,
          started_by TEXT NOT NULL,
          ended_at TEXT,
          outcome TEXT NOT NULL CHECK (outcome IN ('running', 'completed', 'failed', 'stopped', 'limit', 'isolation_unavailable')),
          message TEXT NOT NULL DEFAULT '',
          calls INTEGER NOT NULL DEFAULT 0,
          refused INTEGER NOT NULL DEFAULT 0,
          -- JSON : contrôles de l'isolation faits avant l'envoi du code.
          isolation TEXT
        );
        CREATE INDEX extension_runs_extension ON extension_runs (extension_id, started_at);
        CREATE TABLE extension_calls (
          run_id TEXT NOT NULL REFERENCES extension_runs(id),
          seq INTEGER NOT NULL,
          at TEXT NOT NULL,
          capability TEXT NOT NULL,
          target TEXT NOT NULL,
          allowed INTEGER NOT NULL,
          code TEXT,
          message TEXT NOT NULL,
          PRIMARY KEY (run_id, seq)
        );
        -- Traces et accords ne se suppriment pas : un retrait est un changement d'état.
        CREATE TRIGGER extension_grants_no_delete BEFORE DELETE ON extension_grants BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: un accord de permission ne se supprime pas (retrait = changement d’état)');
        END;
        CREATE TRIGGER extension_runs_no_delete BEFORE DELETE ON extension_runs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une exécution tracée ne se supprime pas');
        END;
        CREATE TRIGGER extension_calls_no_delete BEFORE DELETE ON extension_calls BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: un appel tracé ne se supprime pas');
        END;
        CREATE TRIGGER extension_calls_no_update BEFORE UPDATE ON extension_calls BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: un appel tracé ne se modifie pas');
        END;
      `);
    },
  },
  {
    id: 'extensions.0003_x3',
    description: 'Extensions à code, lot X3 (partie 1) : hôtes réseau accordés, plafond des accords',
    up(db) {
      db.exec(`
        -- network.hosts : origines accordées (JSON), NULL pour les autres permissions.
        ALTER TABLE extension_grants ADD COLUMN hosts TEXT;
        -- Plafond des accords (JSON : [{ permission, scope }]) ; NULL = aucun plafond.
        ALTER TABLE extension_policy ADD COLUMN ceiling TEXT;
      `);
    },
  },
  {
    id: 'extensions.0004_schedule',
    description: 'Extensions à code, lot X3 (partie 2) : exécutions planifiées, exécutions lancées depuis un panneau',
    up(db) {
      db.exec(`
        -- schedule : intervalle accordé (JSON : { everyMinutes }), NULL pour les autres permissions.
        ALTER TABLE extension_grants ADD COLUMN schedule TEXT;
        -- Compte qui a accordé (identifiant ; NULL pour les accords antérieurs) : compte des exécutions planifiées.
        ALTER TABLE extension_grants ADD COLUMN granted_by_id TEXT;
        -- Lancement d'une exécution : 'manual' (une personne), 'schedule' (planification accordée) ou 'panel' (depuis
        -- un panneau : « Afficher », « Actualiser » ou une action).
        ALTER TABLE extension_runs ADD COLUMN trigger TEXT NOT NULL DEFAULT 'manual' CHECK (trigger IN ('manual', 'schedule', 'panel'));
        -- Prochaine échéance de chaque accord de planification (heure du poste ; aucun rattrapage des échéances manquées).
        CREATE TABLE extension_schedule_state (
          grant_id TEXT PRIMARY KEY REFERENCES extension_grants(id),
          next_due_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'extensions.0005_station_grants',
    description: 'Extensions, mission 4 : accords propres au poste (EC-46, D3-1) ; packs d’éléments apportés',
    up(db) {
      db.exec(`
        -- Nœud du poste qui a donné l'accord (lu par sync.node) ; NULL : accord de l'espace, donné en mode individuel ou
        -- avant l'inscription du poste. Un accord d'un autre nœud est inerte sur ce poste.
        ALTER TABLE extension_grants ADD COLUMN node TEXT;
        -- Pack d'éléments apporté par une extension (mission 4) : nature « pack », clé et version dans la bibliothèque
        -- des packs. La contrainte de nature (migration figée 0001) ne se modifie pas en place : table reconstruite à
        -- l'identique (colonnes, clés, index, déclencheur « aucune suppression »), lignes recopiées telles quelles.
        CREATE TABLE extension_contributions_0005 (
          extension_id TEXT NOT NULL,
          version TEXT NOT NULL,
          contribution_id TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('method', 'template', 'pack')),
          name TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('added', 'identical')),
          method_key TEXT,
          method_version TEXT,
          template_id TEXT,
          disabled_by_extension INTEGER NOT NULL DEFAULT 0,
          installed_at TEXT NOT NULL,
          pack_key TEXT,
          pack_version TEXT,
          PRIMARY KEY (extension_id, version, contribution_id),
          FOREIGN KEY (extension_id, version) REFERENCES extension_versions(extension_id, version)
        );
        INSERT INTO extension_contributions_0005
          (extension_id, version, contribution_id, kind, name, sha256, outcome, method_key, method_version, template_id, disabled_by_extension, installed_at)
          SELECT extension_id, version, contribution_id, kind, name, sha256, outcome, method_key, method_version, template_id, disabled_by_extension, installed_at
          FROM extension_contributions;
        -- DROP TABLE n'exécute pas les déclencheurs de suppression ; il retire aussi les index et le déclencheur.
        DROP TABLE extension_contributions;
        ALTER TABLE extension_contributions_0005 RENAME TO extension_contributions;
        CREATE INDEX extension_contributions_method ON extension_contributions (method_key, method_version);
        CREATE INDEX extension_contributions_template ON extension_contributions (template_id);
        CREATE INDEX extension_contributions_pack ON extension_contributions (pack_key, pack_version);
        CREATE TRIGGER extension_contributions_no_delete BEFORE DELETE ON extension_contributions BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une contribution installée ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'extensions.0006_station_data',
    description: 'Extensions, mission 4 (MC10-N-2, MC10-N-4) : accords propres au poste non répliqués ; nœud de chaque exécution',
    up(db) {
      db.exec(`
        -- Accords et état des planifications déclarés propres au poste (stationTables, D3-1, D3-2) : retirés de l'état
        -- initial du point et d'un espace rejoint par le retrait générique des données propres au poste, qui les supprime.
        -- Le déclencheur « aucune suppression » (migration figée 0002) l'empêchait : retiré. Le service ne supprime
        -- jamais un accord (retrait = changement d'état, tracé par un événement) ; seul ce retrait générique supprime.
        DROP TRIGGER IF EXISTS extension_grants_no_delete;
        -- Nœud du poste au lancement de l'exécution (NULL : mode individuel ou poste non inscrit) : le compte rendu R-36
        -- d'une exécution passée garde ses accords réseau quel que soit le poste courant.
        ALTER TABLE extension_runs ADD COLUMN node TEXT;
      `);
    },
  },
  {
    id: 'extensions.0007_station_runs',
    description: 'Extensions, R-48 (LIV-20261006-1610-N) : exécutions et appels propres au poste',
    up(db) {
      db.exec(`
        -- Exécutions et journal des appels déclarés propres au poste (stationTables, R-48, choix réversible de N) : retirés
        -- de l'état initial du point et d'un espace rejoint par le retrait générique, qui les supprime. Les déclencheurs
        -- « aucune suppression » (migration figée 0002) l'empêchaient : retirés. Le service ne supprime jamais une
        -- exécution ni un appel ; le journal des appels reste non modifiable (extension_calls_no_update gardé).
        DROP TRIGGER IF EXISTS extension_runs_no_delete;
        DROP TRIGGER IF EXISTS extension_calls_no_delete;
      `);
    },
  },
  {
    id: 'extensions.0008_station_no_delete',
    description: 'Extensions (MC88-N-1b, K-L1a) : déclencheurs « aucune suppression » rétablis sur les tables propres au poste',
    up(db) {
      db.exec(`
        -- Déclencheurs « aucune suppression » de la migration figée 0002, retirés par 0006/0007 pour que le retrait
        -- générique des données propres au poste puisse vider ces tables : rétablis, car depuis K-L1a (MC88-N-2,
        -- choix R-42 de la coordination) le retrait (sync/station.ts) lève puis recrée dans sa transaction les
        -- déclencheurs BEFORE DELETE de chaque table retirée. Le service ne supprime jamais un accord, une exécution
        -- ni un appel ; seul le retrait générique le fait, dans la copie de préparation.
        CREATE TRIGGER IF NOT EXISTS extension_grants_no_delete BEFORE DELETE ON extension_grants BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: un accord de permission ne se supprime pas (retrait = changement d’état)');
        END;
        CREATE TRIGGER IF NOT EXISTS extension_runs_no_delete BEFORE DELETE ON extension_runs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une exécution tracée ne se supprime pas');
        END;
        CREATE TRIGGER IF NOT EXISTS extension_calls_no_delete BEFORE DELETE ON extension_calls BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: un appel tracé ne se supprime pas');
        END;
      `);
    },
  },
];
