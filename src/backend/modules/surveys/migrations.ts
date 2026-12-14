/** Schéma du module « surveys » (chantier SONDAGES, D-258). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const surveysMigrations: Migration[] = [
  {
    id: 'surveys.0001_init',
    description: 'Sondages : définitions et réponses nominatives (portée projet), bulletins anonymes et compteur (propres au poste de l’urne)',
    up(db) {
      db.exec(`
        -- Sondage d'un projet (répliqué, portée projet). questions, layout et results sont du JSON. urn_station : poste de l'urne d'un
        -- sondage anonyme (identifiant du poste, jamais d'une personne). results : synthèse anonyme figée à la clôture.
        -- form_key : identifiant du questionnaire dans les fichiers de réponse (jamais l'identifiant interne).
        -- Auteurs : created_by et updated_by seulement (aucun autre nom de personne).
        CREATE TABLE survey_defs (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          title TEXT NOT NULL,
          intro TEXT NOT NULL,
          info TEXT NOT NULL,
          questions TEXT NOT NULL,
          layout TEXT,
          mode TEXT NOT NULL CHECK (mode IN ('named', 'anonymous')),
          threshold INTEGER NOT NULL CHECK (threshold >= 5),
          state TEXT NOT NULL CHECK (state IN ('draft', 'open', 'closed')),
          rev INTEGER NOT NULL,
          urn_station TEXT,
          results TEXT,
          form_key TEXT,
          opened_at TEXT,
          closed_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX survey_defs_project ON survey_defs (project_id);
        CREATE UNIQUE INDEX survey_defs_form_key ON survey_defs (form_key) WHERE form_key IS NOT NULL;

        -- Réponse NOMINATIVE (répliquée, portée projet) : posée en entier. nonce : valeur à usage unique d'un fichier de réponse importé.
        CREATE TABLE survey_responses (
          id TEXT PRIMARY KEY,
          survey_id TEXT NOT NULL REFERENCES survey_defs (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          respondent_name TEXT NOT NULL,
          respondent_account_id TEXT,
          answers TEXT NOT NULL,
          nonce TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX survey_responses_survey ON survey_responses (survey_id);
        CREATE INDEX survey_responses_project ON survey_responses (project_id);
        CREATE UNIQUE INDEX survey_responses_nonce ON survey_responses (survey_id, nonce) WHERE nonce IS NOT NULL;

        -- Bulletins ANONYMES, propres au poste de l'urne : UNE LIGNE PAR RÉPONSE À UNE QUESTION, jamais une ligne par personne.
        -- Colonnes : identifiant aléatoire, sondage, question, valeur. Rien d'autre : ni identifiant de bulletin, ni lot, ni date,
        -- ni auteur, ni compte, ni rang. L'identifiant est un ENTIER ALÉATOIRE toujours fourni par le service : il EST le numéro de
        -- ligne de SQLite (INTEGER PRIMARY KEY), donc aucun numéro caché ne garde l'ordre d'arrivée, et la lecture « par numéro de
        -- ligne » des outils communs (export de l'espace) rend un ordre sans rapport avec l'arrivée. Aucune clé étrangère.
        CREATE TABLE survey_ballot_answers (
          id INTEGER PRIMARY KEY,
          survey_id TEXT NOT NULL,
          question TEXT NOT NULL,
          value TEXT NOT NULL
        );
        CREATE INDEX survey_ballot_answers_survey ON survey_ballot_answers (survey_id);

        -- Nombre de bulletins déposés, propre au poste de l'urne : seule trace du nombre avant la clôture.
        CREATE TABLE survey_ballot_counts (
          survey_id TEXT PRIMARY KEY,
          count INTEGER NOT NULL
        );
      `);
    },
  },
  {
    id: 'surveys.0002_meeting',
    description: 'Sondages : réunion à laquelle un sondage est rattaché (chantier SONDAGES-REUNIONS) ; rien sur les bulletins',
    up(db) {
      db.exec(`
        ALTER TABLE survey_defs ADD COLUMN meeting_id TEXT;
        CREATE INDEX survey_defs_meeting ON survey_defs (meeting_id);
      `);
    },
  },
  {
    // Audit du 2026-12-11, DATA-03 (D-326) : un sondage retiré passe par la corbeille commune, restaurable avec ses réponses.
    id: 'surveys.0003_trash',
    description: 'Sondages retirés gardés en corbeille avec leurs réponses (date et auteur du retrait), restaurables',
    up(db) {
      db.exec(`
        ALTER TABLE survey_defs ADD COLUMN deleted_at TEXT;
        ALTER TABLE survey_defs ADD COLUMN deleted_by TEXT;
      `);
    },
  },
];
