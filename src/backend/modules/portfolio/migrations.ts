/** Schéma du module Portefeuille. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const portfolioMigrations: Migration[] = [
  {
    id: 'portfolio.0001_capacities',
    description: 'Portefeuille : capacité partagée d’une ressource (valeur d’un champ personne), par unité de charge et par période',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_capacities (
          resource TEXT NOT NULL,
          unit TEXT NOT NULL,
          period TEXT NOT NULL CHECK (period IN ('week', 'month')),
          capacity REAL NOT NULL CHECK (capacity >= 0),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (resource, unit, period)
        );
      `);
    },
  },
  {
    // Chantier BAO-17 (D-259) : priorités du portefeuille — critères communs à l'espace (aucun créé d'office, R-06) et
    // notes par projet et par critère. Le score n'est jamais stocké : il est recalculé à la lecture (aide, jamais une décision).
    id: 'portfolio.0002_priorites',
    description: 'Portefeuille : critères de priorité de l’espace et notes de chaque projet par critère',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_criteria (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          weight INTEGER NOT NULL CHECK (weight BETWEEN 1 AND 10),
          direction TEXT NOT NULL CHECK (direction IN ('higher_better', 'higher_worse')),
          position INTEGER NOT NULL,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE TABLE portfolio_scores (
          project_id TEXT NOT NULL REFERENCES projects (id),
          criterion_id TEXT NOT NULL REFERENCES portfolio_criteria (id),
          score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, criterion_id)
        );
        CREATE INDEX portfolio_criteria_position ON portfolio_criteria (position, id);
        CREATE INDEX portfolio_scores_criterion ON portfolio_scores (criterion_id);
      `);
    },
  },
  {
    // Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : demandes reçues et leur qualification, programmes et classement des
    // projets (programme, direction), arbitrages de portefeuille enregistrés une fois pour toutes avec leurs données d'entrée.
    id: 'portfolio.0003_demandes_programmes_arbitrages',
    description: 'Portefeuille : demandes et leurs décisions, programmes et classement des projets, arbitrages enregistrés',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_programs (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE TABLE portfolio_project_class (
          project_id TEXT PRIMARY KEY REFERENCES projects (id),
          program_id TEXT REFERENCES portfolio_programs (id),
          direction TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          CHECK (program_id IS NOT NULL OR direction IS NOT NULL)
        );
        CREATE INDEX portfolio_project_class_program ON portfolio_project_class (program_id);

        CREATE TABLE portfolio_requests (
          id TEXT PRIMARY KEY,
          ref TEXT NOT NULL UNIQUE,
          seq INTEGER NOT NULL UNIQUE,
          title TEXT NOT NULL,
          requester TEXT NOT NULL DEFAULT '',
          direction TEXT NOT NULL DEFAULT '',
          sponsor TEXT NOT NULL DEFAULT '',
          need TEXT NOT NULL DEFAULT '',
          expected_result TEXT NOT NULL DEFAULT '',
          constraints TEXT NOT NULL DEFAULT '',
          desired_date TEXT,
          urgency TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('low', 'normal', 'high')),
          estimate TEXT NOT NULL DEFAULT '',
          program_id TEXT REFERENCES portfolio_programs (id),
          status TEXT NOT NULL CHECK (status IN ('new', 'qualifying', 'accepted', 'simple', 'rejected', 'postponed', 'converted')),
          project_id TEXT REFERENCES projects (id),
          converted_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          CHECK ((status = 'converted') = (project_id IS NOT NULL))
        );
        CREATE UNIQUE INDEX portfolio_requests_project ON portfolio_requests (project_id) WHERE project_id IS NOT NULL;
        CREATE TABLE portfolio_request_scores (
          request_id TEXT NOT NULL REFERENCES portfolio_requests (id),
          criterion_id TEXT NOT NULL REFERENCES portfolio_criteria (id),
          score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (request_id, criterion_id)
        );
        -- Décisions sur une demande : gardées telles quelles (jamais modifiées ni supprimées).
        CREATE TABLE portfolio_request_decisions (
          id TEXT PRIMARY KEY,
          request_id TEXT NOT NULL REFERENCES portfolio_requests (id),
          outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'simple', 'rejected', 'postponed')),
          note TEXT NOT NULL,
          decided_at TEXT NOT NULL,
          decided_by TEXT NOT NULL
        );
        CREATE INDEX portfolio_request_decisions_request ON portfolio_request_decisions (request_id, decided_at);
        CREATE TRIGGER portfolio_request_decisions_immutable BEFORE UPDATE ON portfolio_request_decisions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décision sur une demande'); END;
        CREATE TRIGGER portfolio_request_decisions_no_delete BEFORE DELETE ON portfolio_request_decisions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décision sur une demande'); END;

        -- Arbitrages : enregistrés une fois pour toutes, avec leurs données d'entrée figées.
        CREATE TABLE portfolio_arbitrations (
          id TEXT PRIMARY KEY,
          ref TEXT NOT NULL UNIQUE,
          seq INTEGER NOT NULL UNIQUE,
          title TEXT NOT NULL,
          decided_on TEXT NOT NULL,
          decision TEXT NOT NULL,
          rationale TEXT NOT NULL DEFAULT '',
          inputs TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL
        );
        CREATE TABLE portfolio_arbitration_projects (
          arbitration_id TEXT NOT NULL REFERENCES portfolio_arbitrations (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          position INTEGER NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          PRIMARY KEY (arbitration_id, project_id)
        );
        CREATE INDEX portfolio_arbitration_projects_project ON portfolio_arbitration_projects (project_id);
        CREATE TRIGGER portfolio_arbitrations_immutable BEFORE UPDATE ON portfolio_arbitrations
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: arbitrage enregistré'); END;
        CREATE TRIGGER portfolio_arbitrations_no_delete BEFORE DELETE ON portfolio_arbitrations
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: arbitrage enregistré'); END;
        CREATE TRIGGER portfolio_arbitration_projects_immutable BEFORE UPDATE ON portfolio_arbitration_projects
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: arbitrage enregistré'); END;
        CREATE TRIGGER portfolio_arbitration_projects_no_delete BEFORE DELETE ON portfolio_arbitration_projects
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: arbitrage enregistré'); END;
      `);
    },
  },
  {
    id: 'portfolio.0004_drop_capacities',
    description: 'Audit US-012 (D-328) : la capacité partagée est retirée ; la capacité unique de chaque personne est sur sa fiche (module resources)',
    up(db) {
      db.exec('DROP TABLE IF EXISTS portfolio_capacities;');
    },
  },
  {
    id: 'portfolio.0005_demandes_chiffrees',
    description: 'D-575 : coût, charge, personne chargée de la réponse et date promise d’une demande',
    up(db) {
      db.exec(`
        ALTER TABLE portfolio_requests ADD COLUMN cost REAL CHECK (cost IS NULL OR cost >= 0);
        ALTER TABLE portfolio_requests ADD COLUMN currency TEXT NOT NULL DEFAULT '€';
        ALTER TABLE portfolio_requests ADD COLUMN load_days REAL CHECK (load_days IS NULL OR load_days >= 0);
        ALTER TABLE portfolio_requests ADD COLUMN owner TEXT NOT NULL DEFAULT '';
        ALTER TABLE portfolio_requests ADD COLUMN answer_due TEXT;
      `);
    },
  },
  {
    id: 'portfolio.0006_choix_budget',
    description: 'D-576 : essais de choix des projets selon un budget et des jours disponibles',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_selections (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          budget REAL CHECK (budget IS NULL OR budget >= 0),
          currency TEXT NOT NULL,
          load_days REAL CHECK (load_days IS NULL OR load_days >= 0),
          note TEXT NOT NULL DEFAULT '',
          entries TEXT NOT NULL DEFAULT '[]',
          archived_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
      `);
    },
  },
  {
    id: 'portfolio.0007_rapports',
    description: 'D-577 : rapports composés sur tous les projets',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_reports (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          definition TEXT NOT NULL,
          archived_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
      `);
    },
  },
  {
    id: 'portfolio.0008_programmes_objectifs',
    description: 'D-578 : fiche d’un programme (commanditaire, dates, enveloppe) et objectifs mesurés',
    up(db) {
      db.exec(`
        ALTER TABLE portfolio_programs ADD COLUMN sponsor TEXT NOT NULL DEFAULT '';
        ALTER TABLE portfolio_programs ADD COLUMN owner TEXT NOT NULL DEFAULT '';
        ALTER TABLE portfolio_programs ADD COLUMN starts_on TEXT;
        ALTER TABLE portfolio_programs ADD COLUMN ends_on TEXT;
        ALTER TABLE portfolio_programs ADD COLUMN envelope REAL CHECK (envelope IS NULL OR envelope >= 0);
        ALTER TABLE portfolio_programs ADD COLUMN currency TEXT NOT NULL DEFAULT '€';
        ALTER TABLE portfolio_programs ADD COLUMN rev INTEGER NOT NULL DEFAULT 1;
        CREATE TABLE portfolio_goals (
          id TEXT PRIMARY KEY,
          program_id TEXT REFERENCES portfolio_programs (id),
          title TEXT NOT NULL,
          owner TEXT NOT NULL DEFAULT '',
          kind TEXT NOT NULL CHECK (kind IN ('number', 'fact')),
          unit TEXT NOT NULL DEFAULT '',
          start_value REAL NOT NULL,
          target_value REAL NOT NULL CHECK (target_value <> start_value),
          starts_on TEXT,
          due_on TEXT,
          archived_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE portfolio_goal_projects (
          goal_id TEXT NOT NULL REFERENCES portfolio_goals (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          PRIMARY KEY (goal_id, project_id)
        );
        CREATE INDEX portfolio_goal_projects_project ON portfolio_goal_projects (project_id);
        CREATE TABLE portfolio_goal_measures (
          goal_id TEXT NOT NULL REFERENCES portfolio_goals (id),
          measured_on TEXT NOT NULL,
          value REAL NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          PRIMARY KEY (goal_id, measured_on)
        );
      `);
    },
  },
  {
    id: 'portfolio.0009_projets_absents',
    description: 'D-543 : une demande ou un arbitrage reçu d’un autre administrateur peut citer un projet absent de cet ordinateur',
    up(db) {
      // Tables refaites sans clé étrangère vers `projects`. Les tables filles d'abord : retirer leur parente laisserait des références en défaut.
      const requestColumns =
        'id, ref, seq, title, requester, direction, sponsor, need, expected_result, constraints, desired_date, urgency, estimate, program_id, status, project_id, converted_at, created_at, created_by, updated_at, updated_by, rev, cost, currency, load_days, owner, answer_due';
      db.exec(`
        CREATE TABLE portfolio_requests_new (
          id TEXT PRIMARY KEY,
          ref TEXT NOT NULL UNIQUE,
          seq INTEGER NOT NULL UNIQUE,
          title TEXT NOT NULL,
          requester TEXT NOT NULL DEFAULT '',
          direction TEXT NOT NULL DEFAULT '',
          sponsor TEXT NOT NULL DEFAULT '',
          need TEXT NOT NULL DEFAULT '',
          expected_result TEXT NOT NULL DEFAULT '',
          constraints TEXT NOT NULL DEFAULT '',
          desired_date TEXT,
          urgency TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('low', 'normal', 'high')),
          estimate TEXT NOT NULL DEFAULT '',
          program_id TEXT REFERENCES portfolio_programs (id),
          status TEXT NOT NULL CHECK (status IN ('new', 'qualifying', 'accepted', 'simple', 'rejected', 'postponed', 'converted')),
          project_id TEXT,
          converted_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          cost REAL CHECK (cost IS NULL OR cost >= 0),
          currency TEXT NOT NULL DEFAULT '€',
          load_days REAL CHECK (load_days IS NULL OR load_days >= 0),
          owner TEXT NOT NULL DEFAULT '',
          answer_due TEXT,
          CHECK ((status = 'converted') = (project_id IS NOT NULL))
        );
        INSERT INTO portfolio_requests_new (${requestColumns}) SELECT ${requestColumns} FROM portfolio_requests ORDER BY rowid;
        CREATE TABLE portfolio_request_scores_new (
          request_id TEXT NOT NULL REFERENCES portfolio_requests_new (id),
          criterion_id TEXT NOT NULL REFERENCES portfolio_criteria (id),
          score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (request_id, criterion_id)
        );
        INSERT INTO portfolio_request_scores_new SELECT request_id, criterion_id, score, updated_at, updated_by FROM portfolio_request_scores ORDER BY rowid;
        CREATE TABLE portfolio_request_decisions_new (
          id TEXT PRIMARY KEY,
          request_id TEXT NOT NULL REFERENCES portfolio_requests_new (id),
          outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'simple', 'rejected', 'postponed')),
          note TEXT NOT NULL,
          decided_at TEXT NOT NULL,
          decided_by TEXT NOT NULL
        );
        INSERT INTO portfolio_request_decisions_new SELECT id, request_id, outcome, note, decided_at, decided_by FROM portfolio_request_decisions ORDER BY rowid;
        CREATE TABLE portfolio_arbitration_projects_new (
          arbitration_id TEXT NOT NULL REFERENCES portfolio_arbitrations (id),
          project_id TEXT NOT NULL,
          position INTEGER NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          PRIMARY KEY (arbitration_id, project_id)
        );
        INSERT INTO portfolio_arbitration_projects_new SELECT arbitration_id, project_id, position, note FROM portfolio_arbitration_projects ORDER BY rowid;

        DROP TABLE portfolio_request_scores;
        DROP TABLE portfolio_request_decisions;
        DROP TABLE portfolio_requests;
        DROP TABLE portfolio_arbitration_projects;
        ALTER TABLE portfolio_requests_new RENAME TO portfolio_requests;
        ALTER TABLE portfolio_request_scores_new RENAME TO portfolio_request_scores;
        ALTER TABLE portfolio_request_decisions_new RENAME TO portfolio_request_decisions;
        ALTER TABLE portfolio_arbitration_projects_new RENAME TO portfolio_arbitration_projects;

        CREATE UNIQUE INDEX portfolio_requests_project ON portfolio_requests (project_id) WHERE project_id IS NOT NULL;
        CREATE INDEX portfolio_request_decisions_request ON portfolio_request_decisions (request_id, decided_at);
        CREATE INDEX portfolio_arbitration_projects_project ON portfolio_arbitration_projects (project_id);
        CREATE TRIGGER portfolio_request_decisions_immutable BEFORE UPDATE ON portfolio_request_decisions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décision sur une demande'); END;
        CREATE TRIGGER portfolio_request_decisions_no_delete BEFORE DELETE ON portfolio_request_decisions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: décision sur une demande'); END;
        CREATE TRIGGER portfolio_arbitration_projects_immutable BEFORE UPDATE ON portfolio_arbitration_projects
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: arbitrage enregistré'); END;
        CREATE TRIGGER portfolio_arbitration_projects_no_delete BEFORE DELETE ON portfolio_arbitration_projects
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: arbitrage enregistré'); END;
      `);
    },
  },
  {
    id: 'portfolio.0010_gains_periodes',
    description: 'D-1060 à D-1062 : objectif qui avance avec ses projets, gain prévu et obtenu, périodes sans mise en production',
    up(db) {
      db.exec(`
        ALTER TABLE portfolio_goals ADD COLUMN source TEXT NOT NULL DEFAULT 'measures' CHECK (source IN ('measures', 'projects'));
        ALTER TABLE portfolio_goals ADD COLUMN gain_planned REAL;
        ALTER TABLE portfolio_goals ADD COLUMN gain_unit TEXT NOT NULL DEFAULT '€';
        CREATE TABLE portfolio_goal_gains (
          goal_id TEXT NOT NULL REFERENCES portfolio_goals (id),
          gained_on TEXT NOT NULL,
          amount REAL NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          PRIMARY KEY (goal_id, gained_on)
        );
        CREATE TABLE portfolio_freezes (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          reason TEXT NOT NULL DEFAULT '',
          starts_on TEXT NOT NULL,
          ends_on TEXT NOT NULL CHECK (ends_on >= starts_on),
          scope TEXT NOT NULL CHECK (scope IN ('all', 'some')),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE portfolio_freeze_projects (
          freeze_id TEXT NOT NULL REFERENCES portfolio_freezes (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          PRIMARY KEY (freeze_id, project_id)
        );
        CREATE INDEX portfolio_freeze_projects_project ON portfolio_freeze_projects (project_id);
        CREATE TABLE portfolio_release_types (
          type_key TEXT PRIMARY KEY,
          counted INTEGER NOT NULL CHECK (counted IN (0, 1))
        );
      `);
    },
  },
  {
    id: 'portfolio.0011_objectifs_partages',
    description: 'D-1170 : un objectif ou une période peut citer un projet absent de cet ordinateur ; une période supprimée garde sa ligne',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_goal_projects_new (
          goal_id TEXT NOT NULL REFERENCES portfolio_goals (id),
          project_id TEXT NOT NULL,
          PRIMARY KEY (goal_id, project_id)
        );
        INSERT INTO portfolio_goal_projects_new SELECT goal_id, project_id FROM portfolio_goal_projects ORDER BY rowid;
        CREATE TABLE portfolio_freeze_projects_new (
          freeze_id TEXT NOT NULL REFERENCES portfolio_freezes (id),
          project_id TEXT NOT NULL,
          PRIMARY KEY (freeze_id, project_id)
        );
        INSERT INTO portfolio_freeze_projects_new SELECT freeze_id, project_id FROM portfolio_freeze_projects ORDER BY rowid;

        DROP TABLE portfolio_goal_projects;
        DROP TABLE portfolio_freeze_projects;
        ALTER TABLE portfolio_goal_projects_new RENAME TO portfolio_goal_projects;
        ALTER TABLE portfolio_freeze_projects_new RENAME TO portfolio_freeze_projects;
        CREATE INDEX portfolio_goal_projects_project ON portfolio_goal_projects (project_id);
        CREATE INDEX portfolio_freeze_projects_project ON portfolio_freeze_projects (project_id);
        ALTER TABLE portfolio_freezes ADD COLUMN archived_at TEXT;
      `);
    },
  },
];
