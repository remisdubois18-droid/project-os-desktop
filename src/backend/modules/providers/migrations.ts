/** Schéma du module Fournisseurs (UC-40, UC-41). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const providersMigrations: Migration[] = [
  {
    id: 'providers.0001_init',
    description: 'Fournisseurs : connexions (sans aucun secret), tests de connexion, envois des assistants',
    up(db) {
      db.exec(`
        -- Réglage d'un fournisseur dans l'espace. Jamais de clé ici : elle est dans le coffre du poste.
        CREATE TABLE provider_configs (
          id TEXT PRIMARY KEY,
          provider_id TEXT NOT NULL,
          label TEXT NOT NULL,
          base_url TEXT,
          model TEXT,
          -- JSON : jetons maximum, délai, version d'API, liaison non chiffrée acceptée, coûts saisis, modèles et capacités
          options TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 0,
          -- JSON : accord sur les données envoyées (auteur, date, destination, genres de données), NULL sans accord
          consent TEXT,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT,
          archived_by TEXT
        );
        CREATE TABLE provider_tests (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL REFERENCES provider_configs(id),
          rev INTEGER NOT NULL,
          -- Réglage testé (adresse, modèle, version d'API, liaison) : l'activation exige un test réussi du réglage courant
          scope TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          ok INTEGER NOT NULL,
          steps TEXT NOT NULL,
          error TEXT,
          error_kind TEXT,
          models TEXT NOT NULL,
          duration_ms INTEGER NOT NULL
        );
        CREATE INDEX provider_tests_config ON provider_tests (config_id, at);
        -- Envoi d'un assistant : ce qui a été envoyé (taille, empreinte), où, et les propositions créées.
        CREATE TABLE provider_runs (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL REFERENCES provider_configs(id),
          project_id TEXT NOT NULL REFERENCES projects(id),
          assistant TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          destination TEXT NOT NULL,
          model TEXT NOT NULL,
          sent_chars INTEGER NOT NULL,
          sent_sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('proposed', 'failed')),
          error TEXT,
          error_kind TEXT,
          proposal_ids TEXT NOT NULL,
          warnings TEXT NOT NULL,
          usage TEXT
        );
        CREATE INDEX provider_runs_project ON provider_runs (project_id, at);
      `);
    },
  },
  {
    id: 'providers.0002_run_drafted',
    description: 'EC-54 : issue « drafted » des envois d’assistant (brouillons présentés, propositions publiées à part — table propre au poste reconstruite)',
    up(db) {
      // Table **propre au poste** : reconstruction sans perte (aucune réplication à coordonner).
      db.exec(`
        CREATE TABLE provider_runs_new (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL REFERENCES provider_configs(id),
          project_id TEXT NOT NULL REFERENCES projects(id),
          assistant TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          destination TEXT NOT NULL,
          model TEXT NOT NULL,
          sent_chars INTEGER NOT NULL,
          sent_sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('proposed', 'drafted', 'failed')),
          error TEXT,
          error_kind TEXT,
          proposal_ids TEXT NOT NULL,
          warnings TEXT NOT NULL,
          usage TEXT
        );
        INSERT INTO provider_runs_new SELECT * FROM provider_runs;
        DROP TABLE provider_runs;
        ALTER TABLE provider_runs_new RENAME TO provider_runs;
        CREATE INDEX provider_runs_project ON provider_runs (project_id, at);
      `);
    },
  },
  {
    id: 'providers.0003_runs_scope',
    description:
      'UC-41 (assistants Projet et Administration, tranche T0) : traces des demandes — projet facultatif (espace pour l’Administration), tâche, compte auteur, issue « answered » (table propre au poste reconstruite, colonnes copiées par leur nom)',
    up(db) {
      // Table **propre au poste** : reconstruction sans perte, colonnes copiées par leur nom (jamais `SELECT *`). Les
      // envois d'avant cette migration gardent tout, empreinte `sent_sha256` comprise ; `task` et `account_id` restent
      // nuls pour eux. Une trace sans tâche (envoi de `providers.run`) garde un projet (contrainte ci-dessous). La colonne
      // s'appelle toujours `project_id` (étape 6 du réalignement : traces d'un projet perdu retirées ; projet nul gardé).
      db.exec(`
        CREATE TABLE provider_runs_new (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL REFERENCES provider_configs(id),
          project_id TEXT REFERENCES projects(id),
          assistant TEXT NOT NULL,
          task TEXT,
          account_id TEXT,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          destination TEXT NOT NULL,
          model TEXT NOT NULL,
          sent_chars INTEGER NOT NULL,
          sent_sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('proposed', 'drafted', 'answered', 'failed')),
          error TEXT,
          error_kind TEXT,
          proposal_ids TEXT NOT NULL,
          warnings TEXT NOT NULL,
          usage TEXT,
          CHECK (task IS NOT NULL OR project_id IS NOT NULL)
        );
        INSERT INTO provider_runs_new (id, config_id, project_id, assistant, task, account_id, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage)
          SELECT id, config_id, project_id, assistant, NULL, NULL, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage FROM provider_runs;
        DROP TABLE provider_runs;
        ALTER TABLE provider_runs_new RENAME TO provider_runs;
        CREATE INDEX provider_runs_project ON provider_runs (project_id, at);
      `);
    },
  },
  {
    id: 'providers.0004_answers',
    description:
      'UC-41 (assistants Projet et Administration, tranche T6) : réponses gardées pour leur seul auteur — table propre au poste, sans clé étrangère ni colonne project_id (portée dans scope_project_id, nulle pour l’Administration)',
    up(db) {
      // Table **propre au poste** (règle R-REC) : aucune clé étrangère et aucune colonne `project_id`. Le réalignement ne
      // retire donc pas la ligne d'un projet perdu : elle est reportée entière, quel que soit le compte, masquée à la
      // lecture tant que le projet est absent du poste (D-AP-1 = C). `account_id` nul : réponse d'avant le passage en équipe.
      // `deleted_at` : effacement du contenu (vidé), la ligne reste comme trace.
      db.exec(`
        CREATE TABLE provider_answers (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          scope_project_id TEXT,
          account_id TEXT,
          by_name TEXT NOT NULL,
          assistant TEXT NOT NULL,
          task TEXT NOT NULL,
          question TEXT NOT NULL,
          answer TEXT NOT NULL,
          sources TEXT NOT NULL,
          warnings TEXT NOT NULL,
          context_reads TEXT NOT NULL,
          at TEXT NOT NULL,
          deleted_at TEXT
        );
        CREATE INDEX provider_answers_account ON provider_answers (account_id, at);
      `);
    },
  },
  {
    id: 'providers.0005_data_settings',
    description:
      'UC-41 (tranche T15) : réglage des données envoyées à l’IA (classes cochées par l’administrateur, une ligne) et accords par classe des connexions — tables propres au poste tant que le réglage n’est pas répliqué, sans clé étrangère',
    up(db) {
      // `provider_data_settings` : une seule ligne (`id = 'space'`) ; absente : aucune classe (le plus strict). `classes` :
      // JSON d'une liste de clés stables. `provider_data_consents` : accord par classe d'une connexion, lié à sa destination
      // et à la date de son accord général (`config_consent_at`) ; aucune clé étrangère (retrait générique des tables du poste).
      db.exec(`
        CREATE TABLE provider_data_settings (
          id TEXT PRIMARY KEY CHECK (id = 'space'),
          classes TEXT NOT NULL,
          set_at TEXT NOT NULL,
          set_by TEXT NOT NULL,
          set_by_account_id TEXT
        );
        CREATE TABLE provider_data_consents (
          config_id TEXT PRIMARY KEY,
          classes TEXT NOT NULL,
          destination TEXT NOT NULL,
          config_consent_at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          account_id TEXT,
          at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'providers.0006_fills',
    description:
      'UC-41 (chantier IA-ANON, étape 3) : marques « rempli par l’assistant » et trace de leur envoi — table propre au poste, sans aucune valeur de champ (les valeurs sont dans l’historique de l’élément), sans clé étrangère',
    up(db) {
      // Une ligne par envoi de remplissage : `filled` (marque : élément, champ, événement d'historique de l'écriture) ou
      // `failed` (trace seule). Ni question, ni réponse, ni valeur d'avant ou d'après : seulement tailles et empreinte de l'envoi.
      db.exec(`
        CREATE TABLE provider_fills (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          item_id TEXT NOT NULL,
          field_key TEXT NOT NULL,
          field_label TEXT NOT NULL,
          config_id TEXT NOT NULL,
          config_label TEXT NOT NULL,
          destination TEXT NOT NULL,
          model TEXT NOT NULL,
          sent_chars INTEGER NOT NULL,
          sent_sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('filled', 'failed')),
          error_kind TEXT,
          event_id TEXT,
          at TEXT NOT NULL,
          account_id TEXT,
          by_name TEXT NOT NULL,
          undone_at TEXT
        );
        CREATE INDEX provider_fills_item ON provider_fills (item_id, at);
        CREATE INDEX provider_fills_project ON provider_fills (project_id, at);
      `);
    },
  },
  {
    id: 'providers.0007_formula_runs',
    description:
      'UC-41 (chantier IA-ANON, étape 5, relance 1) : trace des demandes de formule envoyées à un assistant — table propre au poste, sans aucun contenu (ni consigne, ni structure, ni réponse), sans clé étrangère',
    up(db) {
      // Une ligne par envoi : `proposed` (expression lisible rendue), `unreadable` (réponse refusée par le schéma des
      // expressions) ou `failed` (échec de l'envoi). Seulement la connexion, la destination, les tailles et l'empreinte.
      db.exec(`
        CREATE TABLE provider_formula_runs (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL,
          config_label TEXT NOT NULL,
          destination TEXT NOT NULL,
          model TEXT NOT NULL,
          sent_chars INTEGER NOT NULL,
          sent_sha256 TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('proposed', 'unreadable', 'failed')),
          error_kind TEXT,
          at TEXT NOT NULL,
          account_id TEXT,
          by_name TEXT NOT NULL
        );
        CREATE INDEX provider_formula_runs_at ON provider_formula_runs (at);
      `);
    },
  },
  {
    id: 'providers.0008_runs_classes',
    description:
      'UC-41 (chantier AP-FINALISATION, tranche B2 ; D10 d’AP-T15, D-255) : la trace d’un envoi réussi de l’assistant Projet nomme les classes de données parties — colonne qui peut être vide, clés de classe seulement (jamais une valeur) ; vide pour les traces d’avant',
    up(db) {
      // Liste JSON de clés de classe (`project.amounts`…) ; NULL : sans objet (autre assistant, échec, trace d'avant).
      db.exec(`ALTER TABLE provider_runs ADD COLUMN classes TEXT`);
    },
  },
  {
    id: 'providers.0009_verifications',
    description:
      'US-043 (D-346) : vérifications complètes d’une connexion d’assistant sur le service réel — table propre au poste, ajout seul, sans aucun texte du fournisseur (contrôles en textes fixes), preuve datée de l’état « vérifié sur un compte réel »',
    up(db) {
      // `scope` : réglage vérifié (adresse, modèle, version d'API, liaison), comme `provider_tests.scope`.
      db.exec(`
        CREATE TABLE provider_verifications (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL REFERENCES provider_configs (id),
          provider_id TEXT NOT NULL,
          scope TEXT NOT NULL,
          model TEXT NOT NULL,
          destination TEXT NOT NULL,
          -- 1 : adresse de ce poste (IA locale ou serveur d'essai) — jamais « vérifié sur un compte réel » au catalogue.
          on_station INTEGER NOT NULL CHECK (on_station IN (0, 1)),
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          ok INTEGER NOT NULL CHECK (ok IN (0, 1)),
          checks TEXT NOT NULL,
          duration_ms INTEGER NOT NULL
        );
        CREATE INDEX provider_verifications_config ON provider_verifications (config_id, at);
        CREATE INDEX provider_verifications_provider ON provider_verifications (provider_id, on_station, at);
      `);
    },
  },
  {
    id: 'providers.0010_drop_author_account',
    description:
      'Restes du mode équipe (D-460, suite de D-428) : la V1 est individuelle ; le compte de l’auteur des traces d’envoi, des réglages et des accords de données, jamais lu, est retiré',
    up(db) {
      // Colonnes écrites sans jamais être lues depuis D-313 : `by_name` / `set_by` gardent le nom de l'auteur. Aucun index, déclencheur
      // ni contrainte ne les cite. `provider_answers.account_id` est retiré à part (`0011`).
      db.exec(`
        ALTER TABLE provider_runs DROP COLUMN account_id;
        ALTER TABLE provider_fills DROP COLUMN account_id;
        ALTER TABLE provider_formula_runs DROP COLUMN account_id;
        ALTER TABLE provider_data_consents DROP COLUMN account_id;
        ALTER TABLE provider_data_settings DROP COLUMN set_by_account_id;
      `);
    },
  },
  {
    id: 'providers.0011_drop_answer_account',
    description:
      'Réponses gardées de l’assistant (D-460, choix du propriétaire du 18/12/2026) : les réponses de l’ancien mode équipe, cachées depuis D-313, sont effacées ; la colonne du compte est retirée',
    up(db) {
      // Depuis D-313, la liste ne montre que les réponses sans compte (`account_id` nul) : les autres, écrites en équipe, ne
      // sont visibles de personne. Le propriétaire a choisi de les effacer (pas de les montrer). `secure_delete` est actif
      // (db/sqlite.ts) : le contenu effacé ne reste pas dans les pages libérées.
      db.exec(`
        DELETE FROM provider_answers WHERE account_id IS NOT NULL;
        DROP INDEX provider_answers_account;
        ALTER TABLE provider_answers DROP COLUMN account_id;
        CREATE INDEX provider_answers_at ON provider_answers (at);
      `);
    },
  },
  {
    id: 'providers.0012_accord_montants_precise',
    description:
      'Données envoyées à l’IA : les textes de la classe « Montants » et de l’assistant « Tous les projets » sont précisés ; l’accord de chaque connexion pour eux est à redonner, le reste de l’accord est gardé',
    up(db) {
      // Une donnée annoncée autrement demande un nouvel accord (D6). Le réglage garde la case cochée : l'envoi est refusé, avec le
      // moyen de redonner l'accord, jusqu'à ce que la personne l'accepte. Une liste illisible ne couvrait déjà rien : laissée telle quelle.
      for (const row of db.all<{ config_id: string; classes: string }>('SELECT config_id, classes FROM provider_data_consents')) {
        let classes: unknown;
        try {
          classes = JSON.parse(row.classes);
        } catch {
          continue;
        }
        if (!Array.isArray(classes) || !classes.includes('project.amounts')) continue;
        const kept = classes.filter((k) => k !== 'project.amounts');
        if (kept.length) db.run('UPDATE provider_data_consents SET classes = ? WHERE config_id = ?', JSON.stringify(kept), row.config_id);
        else db.run('DELETE FROM provider_data_consents WHERE config_id = ?', row.config_id);
      }
      // « Tous les projets » : la rubrique « Assistant IA » propose alors d'étendre l'accord. La date de l'accord général ne bouge pas :
      // les accords par classe en dépendent.
      for (const row of db.all<{ id: string; consent: string }>('SELECT id, consent FROM provider_configs WHERE consent IS NOT NULL')) {
        let consent: { assistants?: unknown; kinds?: unknown } | null;
        try {
          consent = JSON.parse(row.consent);
        } catch {
          continue;
        }
        if (!consent || !Array.isArray(consent.assistants) || !consent.assistants.includes('portfolio')) continue;
        const kinds = Array.isArray(consent.kinds) ? { kinds: consent.kinds.filter((k) => k !== 'portfolio.projects' && k !== 'portfolio.found') } : {};
        db.run('UPDATE provider_configs SET consent = ? WHERE id = ?', JSON.stringify({ ...consent, assistants: consent.assistants.filter((a) => a !== 'portfolio'), ...kinds }), row.id);
      }
    },
  },
  {
    id: 'providers.0013_trace_des_propositions',
    description: 'Trace des envois sans contenu (D-719) : elle dit ce qui était demandé (formule, plan de projet, schéma ou méthode)',
    up(db) {
      db.exec("ALTER TABLE provider_formula_runs ADD COLUMN kind TEXT NOT NULL DEFAULT 'formula'");
    },
  },
  {
    id: 'providers.0014_lecture_par_une_application',
    description: 'Lecture par Claude ou ChatGPT (D-740, D-743) : projets et données ouverts à chaque application, et trace des lectures sans aucun contenu',
    up(db) {
      // `projects` : liste d'identifiants (JSON), vidée du projet effacé par `purgeProjectData`.
      db.exec(`
        CREATE TABLE provider_reading_access (
          app TEXT PRIMARY KEY CHECK (app IN ('claude', 'chatgpt')),
          projects TEXT NOT NULL,
          classes TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL
        );
        CREATE TABLE provider_reading_log (
          id TEXT PRIMARY KEY,
          at TEXT NOT NULL,
          app TEXT NOT NULL CHECK (app IN ('claude', 'chatgpt')),
          tool TEXT NOT NULL,
          projects TEXT NOT NULL,
          items INTEGER NOT NULL,
          chars INTEGER NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('read', 'refused'))
        );
      `);
    },
  },
  {
    id: 'providers.0015_regles_ia_du_projet',
    description: 'Règles de l’IA d’un projet (D-1010 à D-1012) : interdit aux IA en ligne, aperçu à chaque question, mots toujours masqués',
    up(db) {
      // Une ligne par projet, créée au premier réglage ; elle voyage avec le projet. `words` : liste de mots (JSON).
      db.exec(`
        CREATE TABLE provider_project_rules (
          project_id TEXT PRIMARY KEY REFERENCES projects (id),
          online_forbidden INTEGER NOT NULL DEFAULT 0,
          always_preview INTEGER NOT NULL DEFAULT 0,
          words TEXT NOT NULL DEFAULT '[]',
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'providers.0016_propositions_d_une_application',
    description: 'Claude et ChatGPT peuvent proposer des changements (D-1140, D-1141) : permission de chaque accès, et propositions gardées sur ce poste jusqu’à la décision',
    up(db) {
      // Table propre au poste. `proposal` : la proposition entière (JSON) ; elle n'entre dans le projet que si la personne l'accepte.
      db.exec(`
        ALTER TABLE provider_reading_access ADD COLUMN propose INTEGER NOT NULL DEFAULT 0;
        CREATE TABLE provider_reading_proposals (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          item_id TEXT,
          app TEXT NOT NULL CHECK (app IN ('claude', 'chatgpt')),
          at TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'rejected')),
          proposal TEXT NOT NULL
        );
        CREATE INDEX provider_reading_proposals_project ON provider_reading_proposals (project_id, status);
      `);
    },
  },
];
