/** Schéma du noyau. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import { drawContentsKey } from '../../workspace/contents-key';
import type { Migration } from '../../db/migrations';
import { extendEventChain } from '../../workspace/event-chain';
import { allJsonGuards, CORE_JSON_COLUMNS, invalidJsonCondition } from '../../workspace/json-guards';
import { PosError } from '../../../core/contracts/errors';

export const coreMigrations: Migration[] = [
  {
    id: 'core.0001_init',
    description: 'Espace, acteurs, méthodes, projets, objets, liens, propositions, historique',
    up(db) {
      db.exec(`
        CREATE TABLE workspace_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE actors (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          first_seen_at TEXT NOT NULL,
          last_seen_at TEXT NOT NULL
        );

        CREATE TABLE method_versions (
          method_key TEXT NOT NULL,
          version TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'deprecated')),
          origin TEXT NOT NULL CHECK (origin IN ('builtin', 'user', 'imported')),
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          definition TEXT NOT NULL,
          checksum TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          published_at TEXT,
          published_by TEXT,
          PRIMARY KEY (method_key, version)
        );

        -- Invariant : une version publiée est immuable (seul le passage à « deprecated » est permis).
        CREATE TRIGGER method_versions_immutable
        BEFORE UPDATE ON method_versions
        WHEN OLD.status <> 'draft' AND (
          NEW.definition IS NOT OLD.definition OR NEW.checksum IS NOT OLD.checksum
          OR NEW.method_key IS NOT OLD.method_key OR NEW.version IS NOT OLD.version
          OR NEW.status = 'draft'
        )
        BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: version de méthode publiée');
        END;

        CREATE TRIGGER method_versions_no_delete_published
        BEFORE DELETE ON method_versions
        WHEN OLD.status <> 'draft'
        BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: version de méthode publiée');
        END;

        CREATE TABLE projects (
          id TEXT PRIMARY KEY,
          code TEXT UNIQUE,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          method_key TEXT NOT NULL,
          method_version TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('active', 'closed', 'archived')),
          fields TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          FOREIGN KEY (method_key, method_version) REFERENCES method_versions (method_key, version)
        );

        CREATE TABLE ref_counters (
          project_id TEXT NOT NULL REFERENCES projects (id),
          prefix TEXT NOT NULL,
          next INTEGER NOT NULL,
          PRIMARY KEY (project_id, prefix)
        );

        CREATE TABLE items (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          type_key TEXT NOT NULL,
          ref TEXT NOT NULL,
          seq INTEGER NOT NULL,
          title TEXT NOT NULL,
          state TEXT,
          fields TEXT NOT NULL DEFAULT '{}',
          origin TEXT NOT NULL DEFAULT '{"kind":"manual"}',
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          deleted_at TEXT,
          UNIQUE (project_id, ref)
        );
        CREATE INDEX items_project_type ON items (project_id, type_key);

        CREATE TABLE links (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          from_id TEXT NOT NULL REFERENCES items (id),
          to_id TEXT NOT NULL REFERENCES items (id),
          kind TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          UNIQUE (from_id, to_id, kind)
        );
        CREATE INDEX links_to ON links (to_id);

        CREATE TABLE proposals (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          source_kind TEXT NOT NULL,
          source_id TEXT,
          source_excerpt TEXT,
          target_type_key TEXT NOT NULL,
          payload TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected')),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          decided_at TEXT,
          decided_by TEXT,
          decision_note TEXT,
          result_item_id TEXT REFERENCES items (id)
        );
        CREATE INDEX proposals_project ON proposals (project_id, status);

        CREATE TABLE events (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          id TEXT NOT NULL UNIQUE,
          at TEXT NOT NULL,
          actor_id TEXT,
          actor_name TEXT,
          project_id TEXT,
          entity_kind TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          action TEXT NOT NULL,
          changes TEXT NOT NULL DEFAULT '[]',
          data TEXT,
          correlation_id TEXT
        );
        CREATE INDEX events_project ON events (project_id, seq);
        CREATE INDEX events_entity ON events (entity_id, seq);

        -- Invariant : l'historique est en ajout seul.
        CREATE TRIGGER events_no_update BEFORE UPDATE ON events
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: historique en ajout seul'); END;
        CREATE TRIGGER events_no_delete BEFORE DELETE ON events
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: historique en ajout seul'); END;
      `);
    },
  },
  {
    id: 'core.0002_project_migrations',
    description: 'Migrations de méthode des projets : instantané pour retour arrière (UC-14)',
    up(db) {
      db.exec(`
        CREATE TABLE project_migrations (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          from_version TEXT NOT NULL,
          to_version TEXT NOT NULL,
          at TEXT NOT NULL,
          by TEXT NOT NULL,
          snapshot TEXT NOT NULL,
          event_seq INTEGER NOT NULL,
          reverted_at TEXT,
          reverted_by TEXT
        );
        CREATE INDEX project_migrations_project ON project_migrations (project_id, at);
      `);
    },
  },
  {
    id: 'core.0003_phases',
    description: 'Phases exécutées, décisions de jalon et de clôture (UC-09, UC-20, UC-22)',
    up(db) {
      db.exec(`
        ALTER TABLE items ADD COLUMN phase TEXT;
        ALTER TABLE projects ADD COLUMN current_phase TEXT;

        CREATE TABLE project_phases (
          project_id TEXT NOT NULL REFERENCES projects (id),
          phase_key TEXT NOT NULL,
          position INTEGER NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'passed')),
          entered_at TEXT,
          exited_at TEXT,
          PRIMARY KEY (project_id, phase_key)
        );

        CREATE TABLE milestone_decisions (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          phase_key TEXT,
          kind TEXT NOT NULL CHECK (kind IN ('approved', 'approved_with_reserves', 'rejected', 'derogation')),
          comment TEXT,
          reserves TEXT,
          checks TEXT NOT NULL,
          decided_by TEXT NOT NULL,
          decided_at TEXT NOT NULL
        );
        CREATE INDEX milestone_decisions_project ON milestone_decisions (project_id, decided_at);

        -- Une décision de jalon est un enregistrement officiel : ni modification ni suppression.
        CREATE TRIGGER milestone_decisions_no_update BEFORE UPDATE ON milestone_decisions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décision de jalon'); END;
        CREATE TRIGGER milestone_decisions_no_delete BEFORE DELETE ON milestone_decisions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décision de jalon'); END;
      `);
    },
  },
  {
    id: 'core.0004_baselines',
    description: 'Références de projet (instantanés immuables) pour les changements majeurs (UC-19)',
    up(db) {
      db.exec(`
        CREATE TABLE project_baselines (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          number INTEGER NOT NULL,
          label TEXT NOT NULL,
          change_id TEXT REFERENCES items (id),
          captured_at TEXT NOT NULL,
          captured_by TEXT NOT NULL,
          snapshot TEXT NOT NULL,
          UNIQUE (project_id, number)
        );
        CREATE TRIGGER project_baselines_no_update BEFORE UPDATE ON project_baselines
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: référence de projet'); END;
        CREATE TRIGGER project_baselines_no_delete BEFORE DELETE ON project_baselines
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: référence de projet'); END;
      `);
    },
  },
  {
    id: 'core.0005_method_deprecation',
    description: 'Dépréciation motivée des versions de méthode (réversible ; la définition reste immuable)',
    up(db) {
      db.exec(`
        ALTER TABLE method_versions ADD COLUMN deprecated_at TEXT;
        ALTER TABLE method_versions ADD COLUMN deprecated_by TEXT;
        ALTER TABLE method_versions ADD COLUMN deprecation_reason TEXT;
      `);
    },
  },
  {
    id: 'core.0006_phase_planning',
    description: 'Date prévue du jalon de sortie de chaque phase d’un projet (planification, demande F-3)',
    up(db) {
      db.exec(`ALTER TABLE project_phases ADD COLUMN planned_end TEXT;`);
    },
  },
  {
    id: 'core.0007_proposal_kinds',
    description: 'Propositions de modification et de transition d’un objet existant (pré-câblage P3-6, D2-8)',
    up(db) {
      db.exec(`
        ALTER TABLE proposals ADD COLUMN kind TEXT NOT NULL DEFAULT 'create' CHECK (kind IN ('create', 'update', 'transition'));
        ALTER TABLE proposals ADD COLUMN target_item_id TEXT REFERENCES items (id);
        ALTER TABLE proposals ADD COLUMN base_rev INTEGER;
        ALTER TABLE proposals ADD COLUMN expected TEXT;
        ALTER TABLE proposals ADD COLUMN to_state TEXT;
      `);
    },
  },
  {
    id: 'core.0008_proposal_decision',
    description: 'Mode de décision d’une proposition (personne ou politique) et source lisible écrite par le module appelant (revue P3-6)',
    up(db) {
      db.exec(`
        ALTER TABLE proposals ADD COLUMN decision_mode TEXT NOT NULL DEFAULT 'human' CHECK (decision_mode IN ('human', 'policy'));
        ALTER TABLE proposals ADD COLUMN decision_ref TEXT;
        ALTER TABLE proposals ADD COLUMN decision_operation TEXT;
        ALTER TABLE proposals ADD COLUMN source_label TEXT;
      `);
    },
  },
  {
    id: 'core.0009_project_roles',
    description: 'Attribution des rôles de projet déclarés par la méthode (UC-09, ADR-R7, chantier R) : information seulement',
    up(db) {
      db.exec(`ALTER TABLE projects ADD COLUMN role_assignments TEXT;`);
    },
  },
  {
    id: 'core.0010_link_ends',
    description:
      'Extrémités de remplacement des liens (lot L5, gel L5-0 REP-20261008-1715 §D1) : `links.to_id` sans clé étrangère (reconstruction) ; `link_ends`, une ligne posée par lien dont la cible peut être hors portée, retirée avec lui',
    up(db) {
      // Reconstruction : SQLite ne retire pas une clé étrangère (même geste que sync.0011_scope_ranges). `from_id`
      // garde sa clé vers `items` ; `to_id` la perd : sa cible peut être hors portée — l'extrémité de remplacement
      // est alors posée dans `link_ends` et le contrôle de complétude de `reduceToScope` (lot L5-2) fait foi (D1).
      db.exec(`
        CREATE TABLE links_v2 (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          from_id TEXT NOT NULL REFERENCES items (id),
          to_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          UNIQUE (from_id, to_id, kind)
        );
        INSERT INTO links_v2 (id, project_id, from_id, to_id, kind, created_at, created_by)
          SELECT id, project_id, from_id, to_id, kind, created_at, created_by FROM links;
        DROP TABLE links;
        ALTER TABLE links_v2 RENAME TO links;
        CREATE INDEX links_to ON links (to_id);

        -- Charge D8 de l'extrémité de remplacement, calculée au point (référence, titre, état, catégorie,
        -- suppression, horodatage du calcul ; jamais de nom ni de statut de projet, de type ni de dates — fuite,
        -- §D8) ; item_id est l'identifiant réel de l'objet cible (D4) : links.to_id le désigne déjà.
        CREATE TABLE link_ends (
          link_id TEXT PRIMARY KEY REFERENCES links (id) ON DELETE CASCADE,
          item_id TEXT NOT NULL,
          project_id TEXT NOT NULL,
          ref TEXT,
          title TEXT,
          state_label TEXT,
          category TEXT,
          deleted INTEGER,
          computed_at TEXT
        );
      `);
    },
  },
  {
    id: 'core.0011_method_derivation',
    description:
      'Changement de méthode vers une copie (stu-T4, REV-ST-1, contrat stu-C2) : filiation par clé `method_versions.derived_from_key` (parent direct, porté par toutes les versions de la clé, rattrapé depuis `draft_created.data.from`, immuable sur une version publiée) ; `project_migrations.from_key`/`to_key` (remplis pour les migrations existantes, toutes dans la même méthode)',
    up(db) {
      db.exec(`
        ALTER TABLE method_versions ADD COLUMN derived_from_key TEXT;
        ALTER TABLE project_migrations ADD COLUMN from_key TEXT;
        ALTER TABLE project_migrations ADD COLUMN to_key TEXT;
        UPDATE project_migrations SET
          from_key = (SELECT method_key FROM projects WHERE projects.id = project_migrations.project_id),
          to_key = (SELECT method_key FROM projects WHERE projects.id = project_migrations.project_id);

        -- Rattrapage, version par version (égalité exacte : index events_entity ; dernier draft_created de la version, une clé
        -- supprimée puis recréée ne garde pas l'ancienne source). Source d'une autre clé = copie : parent. Source de la même
        -- clé = nouvelle version : elle hérite du parent de sa clé. Aucun draft_created (version importée, journal tronqué
        -- ou réduit, limite O-STU-2) : rien, jamais deviné.
        UPDATE method_versions SET derived_from_key = (
          SELECT json_extract(e.data, '$.from.key') FROM events e
          WHERE e.entity_id = method_versions.method_key || '@' || method_versions.version
            AND e.entity_kind = 'method' AND e.action = 'draft_created'
          ORDER BY e.seq DESC LIMIT 1
        );
        UPDATE method_versions SET derived_from_key = (
          SELECT m2.derived_from_key FROM method_versions m2
          WHERE m2.method_key = method_versions.method_key AND m2.derived_from_key IS NOT NULL AND m2.derived_from_key <> m2.method_key
          ORDER BY m2.created_at, m2.version LIMIT 1
        ) WHERE derived_from_key = method_key;

        -- Invariant : une version publiée est immuable, filiation comprise.
        DROP TRIGGER method_versions_immutable;
        CREATE TRIGGER method_versions_immutable
        BEFORE UPDATE ON method_versions
        WHEN OLD.status <> 'draft' AND (
          NEW.definition IS NOT OLD.definition OR NEW.checksum IS NOT OLD.checksum
          OR NEW.method_key IS NOT OLD.method_key OR NEW.version IS NOT OLD.version
          OR NEW.derived_from_key IS NOT OLD.derived_from_key
          OR NEW.status = 'draft'
        )
        BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: version de méthode publiée');
        END;
      `);
    },
  },
  {
    id: 'core.0012_item_rank',
    description:
      'Ordre manuel des cartes (D1A, UC-16, UC-42) : colonne `items.rank` (clé fractionnaire en chaîne, comparée octet à octet), remplie dans l’ordre que le tableau montrait (par projet : numéro de séquence, type, identifiant ; éléments supprimés compris)',
    up(db) {
      db.exec(`ALTER TABLE items ADD COLUMN rank TEXT NOT NULL DEFAULT '';`);
      // Autonome : aucun import de `rank.ts` ni d'une fonction partagée (une migration livrée est figée, voir migrations-frozen).
      const rows = db.all<{ id: string; project_id: string }>(`SELECT id, project_id FROM items ORDER BY project_id, seq, type_key, id`);
      let current = '';
      let index = 0;
      for (const row of rows) {
        if (row.project_id !== current) {
          current = row.project_id;
          index = 0;
        }
        index += 1;
        db.run(`UPDATE items SET rank = ? WHERE id = ?`, encodeStartRank(index), row.id);
      }
    },
  },
  {
    id: 'core.0013_project_trash',
    description:
      'Projet supprimé (A5, UC-37, UC-42) : colonne facultative `projects.deleted_at` (nulle partout) ; le statut et le contenu du projet ne changent pas, rien n’est effacé',
    up(db) {
      db.exec(`ALTER TABLE projects ADD COLUMN deleted_at TEXT;`);
    },
  },
  {
    id: 'core.0014_method_draft_archive',
    description:
      'Versions des méthodes (SM-11, UC-13, UC-42) : table des brouillons archivés (rien n’est supprimé, un brouillon archivé se restaure), colonnes facultatives `release_note`, `applies_to`, `method_uid` et `derived_from_version` (nulles pour l’existant), déclencheur d’immuabilité complet (seuls `status` et `deprecated_*` bougent hors brouillon) ; à sens unique (D-139) ; aucune ligne réécrite',
    up(db) {
      // DDL seul, autonome : aucun import, aucune lecture. L'archive n'est jamais modifiée ; elle n'est retirée que par sa restauration.
      db.exec(`
        CREATE TABLE method_draft_archive (
          id TEXT PRIMARY KEY,
          method_key TEXT NOT NULL,
          version TEXT NOT NULL,
          origin TEXT NOT NULL CHECK (origin IN ('builtin', 'user', 'imported')),
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          definition TEXT NOT NULL,
          checksum TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          derived_from_key TEXT,
          derived_from_version TEXT,
          method_uid TEXT,
          applies_to TEXT,
          archived_at TEXT NOT NULL,
          archived_by TEXT NOT NULL,
          reason TEXT
        );
        CREATE INDEX method_draft_archive_key ON method_draft_archive (method_key, version);
        CREATE TRIGGER method_draft_archive_no_update
        BEFORE UPDATE ON method_draft_archive
        BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: brouillon archivé');
        END;

        ALTER TABLE method_versions ADD COLUMN release_note TEXT;
        ALTER TABLE method_versions ADD COLUMN applies_to TEXT;
        ALTER TABLE method_versions ADD COLUMN method_uid TEXT;
        ALTER TABLE method_versions ADD COLUMN derived_from_version TEXT;

        -- Invariant : une version publiée est immuable dans toutes ses colonnes, sauf \`status\` (publiée ↔ archivée) et \`deprecated_*\`.
        DROP TRIGGER method_versions_immutable;
        CREATE TRIGGER method_versions_immutable
        BEFORE UPDATE ON method_versions
        WHEN OLD.status <> 'draft' AND (
          NEW.status = 'draft'
          OR NEW.definition IS NOT OLD.definition OR NEW.checksum IS NOT OLD.checksum
          OR NEW.method_key IS NOT OLD.method_key OR NEW.version IS NOT OLD.version
          OR NEW.name IS NOT OLD.name OR NEW.description IS NOT OLD.description OR NEW.origin IS NOT OLD.origin
          OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
          OR NEW.published_at IS NOT OLD.published_at OR NEW.published_by IS NOT OLD.published_by
          OR NEW.derived_from_key IS NOT OLD.derived_from_key OR NEW.derived_from_version IS NOT OLD.derived_from_version
          OR NEW.method_uid IS NOT OLD.method_uid OR NEW.release_note IS NOT OLD.release_note OR NEW.applies_to IS NOT OLD.applies_to
        )
        BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: version de méthode publiée');
        END;
      `);
    },
  },
  {
    id: 'core.0015_decision_point_key',
    description:
      'Points de validation (SM-14, UC-20, UC-42) : colonne facultative `milestone_decisions.point_key` (identifiant du point d’étape décidé ; nulle pour toute décision de sortie ou de clôture et pour l’existant) ; aucune ligne réécrite, déclencheurs d’immuabilité inchangés ; à sens unique (D-139)',
    up(db) {
      db.exec(`ALTER TABLE milestone_decisions ADD COLUMN point_key TEXT;`);
    },
  },
  {
    id: 'core.0016_item_method_element',
    description:
      'Documents attendus (SM-17, UC-20, UC-42) : colonne facultative `items.method_element` (identifiant du document attendu que porte l’élément ; nulle pour tout élément d’avant et pour tout élément libre) ; aucune ligne réécrite, aucune obligation stockée ; à sens unique (D-139)',
    up(db) {
      db.exec(`ALTER TABLE items ADD COLUMN method_element TEXT;`);
    },
  },
  {
    id: 'core.0017_migration_resolutions',
    description:
      'Changement de version d’un projet (SM-26, UC-14, D-145) : table `migration_resolutions` en ajout seul (déclencheurs contre la modification et la suppression) qui garde, pour chaque élément nouveau resté derrière le projet (étape, document, réunion, point), la décision « à compléter » ou « non applicable », la personne, la date et la version sous laquelle le projet était géré ; aucune ligne réécrite, aucune obligation stockée ; à sens unique (D-139)',
    up(db) {
      // DDL seul, autonome : aucun import, aucune lecture. `migration_id` désigne la migration qui a posé la décision ; une décision reprise
      // plus tard (« repasser en à compléter ») garde la même migration et ajoute une ligne.
      db.exec(`
        CREATE TABLE migration_resolutions (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          migration_id TEXT NOT NULL,
          element_key TEXT NOT NULL,
          element_kind TEXT NOT NULL CHECK (element_kind IN ('phase', 'deliverable', 'meeting', 'point')),
          element_label TEXT NOT NULL,
          decision TEXT NOT NULL CHECK (decision IN ('complete', 'not_applicable')),
          from_version TEXT NOT NULL,
          decided_by_account_id TEXT NOT NULL,
          decided_by TEXT NOT NULL,
          decided_at TEXT NOT NULL
        );
        CREATE INDEX migration_resolutions_project ON migration_resolutions (project_id, element_key);
        CREATE TRIGGER migration_resolutions_no_update BEFORE UPDATE ON migration_resolutions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décisions de changement de version en ajout seul'); END;
        CREATE TRIGGER migration_resolutions_no_delete BEFORE DELETE ON migration_resolutions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décisions de changement de version en ajout seul'); END;
      `);
    },
  },
  {
    id: 'core.0018_link_timing',
    description:
      'Liens typés (GANTT-LIENS, UC-16, UC-21, D-258, CH-128) : colonnes facultatives `links.dep_type` (fs, ss, ff, sf) et `links.lag_days` (décalage en jours de travail) ; nulles pour tout lien existant, lues « fin → début, 0 jour » ; aucune ligne réécrite, aucune contrainte nouvelle ; à sens unique (D-139)',
    up(db) {
      db.exec(`ALTER TABLE links ADD COLUMN dep_type TEXT; ALTER TABLE links ADD COLUMN lag_days INTEGER;`);
    },
  },
  {
    id: 'core.0019_item_parent',
    description:
      'Sous-éléments et découpage du projet (BAO-2, D-259, UC-16, UC-42) : colonne facultative `items.parent_id` (élément parent dans le même projet ; nulle pour tout élément d’avant et pour tout élément à la racine) et index `items_parent` ; aucune clé étrangère (copies, rejeu et fichier du projet sans ordre d’insertion imposé), aucune ligne réécrite ; cycle et profondeur contrôlés par le service ; à sens unique (D-139)',
    up(db) {
      db.exec(`
        ALTER TABLE items ADD COLUMN parent_id TEXT;
        CREATE INDEX items_parent ON items (project_id, parent_id);
      `);
    },
  },
  {
    id: 'core.0020_item_actuals',
    description:
      'Avancement réel des éléments (D-333, UC-16, UC-19, comme Microsoft Project) : colonnes facultatives `items.percent_complete` (entier de 0 à 100), `items.actual_start` et `items.actual_end` (AAAA-MM-JJ) ; nulles pour tout élément d’avant (rien de saisi) ; aucune ligne réécrite ; règles contrôlées par le service (`actual-progress.ts`) ; à sens unique (D-139)',
    up(db) {
      db.exec(`ALTER TABLE items ADD COLUMN percent_complete INTEGER; ALTER TABLE items ADD COLUMN actual_start TEXT; ALTER TABLE items ADD COLUMN actual_end TEXT;`);
    },
  },
  {
    id: 'core.0021_links_project',
    description:
      'Liens d’un projet lus par index (audit du 2026-12-16, DATA-N11) : index `links_project` sur `links (project_id, created_at, id)`, l’ordre de la liste ; aucune ligne réécrite ; à sens unique (D-139)',
    up(db) {
      db.exec(`CREATE INDEX links_project ON links (project_id, created_at, id);`);
    },
  },
  {
    id: 'core.0022_event_chain',
    description:
      'Journal chaîné par empreinte et gardes JSON (audit du 2026-12-16, DATA-N12 et DATA-N11, D-397) : table `event_chain` (un maillon SHA-256 par ligne de `events`, en ajout seul), remplie pour toutes les lignes d’avant ; déclencheurs `<table>_json_guard_insert` et `<table>_json_guard_update` qui refusent toute valeur JSON illisible ou de forme invalide dans les colonnes du noyau, posés après une relecture complète ; aucune ligne réécrite ; à sens unique (D-139)',
    up(db) {
      db.exec(`
        CREATE TABLE event_chain (
          seq INTEGER PRIMARY KEY,
          payload_sha256 TEXT NOT NULL,
          chain_sha256 TEXT NOT NULL
        );
        CREATE TRIGGER event_chain_no_update BEFORE UPDATE ON event_chain
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: chaîne du journal en ajout seul'); END;
        CREATE TRIGGER event_chain_no_delete BEFORE DELETE ON event_chain
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: chaîne du journal en ajout seul'); END;
      `);
      extendEventChain(db);
      // Relecture complète avant de poser les gardes : une valeur déjà invalide n'est jamais couverte par elles (texte des
      // conditions figé avec celui des gardes).
      for (const [table, columns] of Object.entries(CORE_JSON_COLUMNS)) {
        for (const [column, shape] of Object.entries(columns)) {
          const row = db.get<{ rowid: number }>(`SELECT rowid FROM ${table} WHERE ${invalidJsonCondition(column, shape)} LIMIT 1`);
          if (row) throw new PosError('WORKSPACE_INVALID', 'Une donnée JSON enregistrée est illisible ou de forme invalide : l’espace n’a pas été mis à jour.', { integrity: 'json', table, column, rowid: row.rowid });
        }
      }
      for (const guard of allJsonGuards()) db.exec(guard.sql);
    },
  },
  {
    id: 'core.0023_stored_contents',
    description: 'Magasin chiffré (D-500) : clé des contenus gardés par l’application, et table qui dit à qui sert chacun',
    up(db) {
      db.exec(`
        -- Tenue par des déclencheurs des tables qui citent un contenu (workspace/stored-contents.ts).
        CREATE TABLE stored_contents (
          sha256 TEXT NOT NULL,
          use TEXT NOT NULL,
          owner_id TEXT NOT NULL,
          size INTEGER NOT NULL,
          PRIMARY KEY (sha256, use, owner_id)
        );
      `);
      drawContentsKey(db);
    },
  },
  {
    id: 'core.0024_stored_contents_owner',
    description: 'Magasin chiffré (D-500) : contenus retrouvés par ce qui les cite. La copie de sécurité d’avant précède le passage des fichiers existants',
    up(db) {
      db.exec('CREATE INDEX stored_contents_owner ON stored_contents (use, owner_id)');
    },
  },
  {
    id: 'core.0025_item_scheduling',
    description:
      'Contrainte de date et date limite des éléments (D-555, comme Microsoft Project) : colonnes facultatives `items.constraint_type`, `items.constraint_date` et `items.deadline` (AAAA-MM-JJ) ; nulles pour tout élément d’avant ; aucune ligne réécrite ; règles contrôlées par le service (`task-constraint.ts`)',
    up(db) {
      db.exec(`ALTER TABLE items ADD COLUMN constraint_type TEXT; ALTER TABLE items ADD COLUMN constraint_date TEXT; ALTER TABLE items ADD COLUMN deadline TEXT;`);
    },
  },
  {
    id: 'core.0026_read_indexes',
    description:
      'Lectures sans parcours complet (D-665) : index `items_states` (nombre d’éléments par projet, type et statut, hors corbeille) et `events_incoming_links` (liens d’autres projets qui visent un projet) ; aucune ligne réécrite ; à sens unique (D-139)',
    up(db) {
      db.exec(`CREATE INDEX items_states ON items (project_id, type_key, state) WHERE deleted_at IS NULL;`);
      db.exec(`CREATE INDEX events_incoming_links ON events (json_extract(data, '$.toProjectId'), seq) WHERE entity_kind = 'link';`);
    },
  },
  {
    id: 'core.0027_item_plan_rank',
    description: 'Ordre des lignes du planning (D-945) : colonne facultative `items.plan_rank`, à part du rang des cartes ; nulle : la place de la référence ; aucune ligne réécrite',
    up(db) {
      db.exec('ALTER TABLE items ADD COLUMN plan_rank TEXT;');
    },
  },
  {
    id: 'core.0028_item_halves',
    description:
      'Demi-journées du planning (D-1368) : colonnes facultatives `items.start_half` (1 : commence l’après-midi) et `items.end_half` (1 : finit à midi) ; nulles : journées entières ; aucune ligne réécrite',
    up(db) {
      db.exec('ALTER TABLE items ADD COLUMN start_half INTEGER; ALTER TABLE items ADD COLUMN end_half INTEGER;');
    },
  },
  {
    id: 'core.0029_item_pauses',
    description: 'Tâche interrompue puis reprise (D-1555) : colonne facultative `items.pauses`, liste des périodes sans travail ; nulle : aucune ; aucune ligne réécrite',
    up(db) {
      db.exec('ALTER TABLE items ADD COLUMN pauses TEXT;');
    },
  },
];

/** Clé de départ de `core.0012_item_rank` : entier en base 62 sur 8 signes (même résultat que `rankFromIndex`, copie voulue). */
export function encodeStartRank(index: number): string {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let out = '';
  let rest = index;
  for (let i = 0; i < 8; i++) {
    out = alphabet[rest % 62]! + out;
    rest = Math.floor(rest / 62);
  }
  return out;
}
