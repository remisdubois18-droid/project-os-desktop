/** Schéma du module du circuit de visa d'un document (BAO-21, étape 3). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const docReviewsMigrations: Migration[] = [
  {
    id: 'docreviews.0001_init',
    description: 'Circuit de visa d’un document : circuits et relecteurs',
    up(db) {
      db.exec(`
        -- Circuit de visa ouvert sur UNE version numérotée d'un document. project_id est dénormalisé (portée de réplication projet).
        -- state : open, closed, withdrawn. Les acteurs sont gardés par leur identifiant (compte en équipe, profil du poste sinon).
        CREATE TABLE doc_review_circuits (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          document_id TEXT NOT NULL REFERENCES items (id),
          version_id TEXT NOT NULL,
          version INTEGER NOT NULL,
          due_on TEXT,
          state TEXT NOT NULL CHECK (state IN ('open', 'closed', 'withdrawn')),
          created_by_actor_id TEXT NOT NULL,
          ended_by_actor_id TEXT,
          created_at TEXT NOT NULL,
          ended_at TEXT,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE INDEX doc_review_circuits_document ON doc_review_circuits (document_id, id);
        CREATE INDEX doc_review_circuits_project ON doc_review_circuits (project_id);

        -- Relecteur nommé d'un circuit et son visa. reviewer_account_id : compte du relecteur (NULL : personne sans compte) ; la garde
        -- d'un visa compare cet identifiant à l'acteur, jamais reviewer_name (simple libellé). verdict NULL : pas encore de visa.
        -- inscribed = 1 : visa reçu, inscrit par un autre que le relecteur, avec sa source. change_cause : cause du dernier changement.
        CREATE TABLE doc_review_reviewers (
          id TEXT PRIMARY KEY,
          circuit_id TEXT NOT NULL REFERENCES doc_review_circuits (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          position INTEGER NOT NULL,
          reviewer_account_id TEXT,
          reviewer_name TEXT NOT NULL,
          verdict TEXT CHECK (verdict IS NULL OR verdict IN ('favorable', 'favorable_with_reserves', 'unfavorable')),
          reason TEXT,
          change_cause TEXT,
          source TEXT,
          inscribed INTEGER NOT NULL DEFAULT 0 CHECK (inscribed IN (0, 1)),
          given_by_actor_id TEXT,
          given_at TEXT
        );
        CREATE INDEX doc_review_reviewers_circuit ON doc_review_reviewers (circuit_id, position);
        CREATE INDEX doc_review_reviewers_project ON doc_review_reviewers (project_id);
      `);
    },
  },
  {
    id: 'docreviews.0002_visa_releve',
    description: 'Rôle au moment du visa et date déclarée d’un visa reçu (mandat D-288, j4b)',
    up(db) {
      db.exec(`
        -- Mandat D-288, j4b (D-298) : given_as, relevé JSON de ce que tenait le relecteur au moment du visa en place (rôles du projet,
        -- délégation avec titulaire et période), calculé au poste d'origine et porté par l'opération. NULL : visa d'avant ce relevé.
        -- (D-301) received_on : date déclarée d'un visa reçu (AAAA-MM-JJ) ; given_at reste la date d'inscription. Ajout seul.
        ALTER TABLE doc_review_reviewers ADD COLUMN given_as TEXT;
        ALTER TABLE doc_review_reviewers ADD COLUMN received_on TEXT;
      `);
    },
  },
  {
    id: 'docreviews.0003_un_par_un',
    description: 'Relecteurs consultés l’un après l’autre (D-610)',
    up(db) {
      db.exec(`
        -- in_turn = 1 : les visas se demandent dans l'ordre des relecteurs (position), chacun après le visa du précédent.
        ALTER TABLE doc_review_circuits ADD COLUMN in_turn INTEGER NOT NULL DEFAULT 0 CHECK (in_turn IN (0, 1));
      `);
    },
  },
];
