/** Schéma du module « forms » (D-702). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const formsMigrations: Migration[] = [
  {
    id: 'forms.0001_init',
    description: 'Formulaires à remplir sans Project OS, et réponses déjà classées',
    up(db) {
      db.exec(`
        -- Un formulaire. project_id vide : il crée des demandes, hors de tout projet. definition : forme fermée (core/forms/model.ts).
        -- form_key : ce qui fait reconnaître une réponse, tiré au hasard. sent_at, sent : un fichier à envoyer existe ; sent garde la forme envoyée,
        -- la seule que lisent les réponses, même si un autre ordinateur de l'équipe change definition au même moment.
        CREATE TABLE form_defs (
          id TEXT PRIMARY KEY,
          project_id TEXT REFERENCES projects (id),
          title TEXT NOT NULL,
          definition TEXT NOT NULL,
          form_key TEXT NOT NULL UNIQUE,
          sent_at TEXT,
          sent TEXT,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          removed_at TEXT
        );
        CREATE INDEX form_defs_project ON form_defs (project_id);
        -- Une réponse classée : l'empreinte de son contenu. item, respondent_name : l'élément créé et le nom qu'il cite dans son texte, pour que la
        -- copie sans noms le retire aussi là. Vides pour une demande, qui porte déjà son demandeur.
        CREATE TABLE form_receipts (
          id TEXT PRIMARY KEY,
          project_id TEXT REFERENCES projects (id),
          form TEXT NOT NULL,
          digest TEXT NOT NULL,
          item TEXT,
          respondent_name TEXT,
          at TEXT NOT NULL
        );
        CREATE INDEX form_receipts_form ON form_receipts (form, digest);
        CREATE INDEX form_receipts_project ON form_receipts (project_id);
        CREATE INDEX form_receipts_item ON form_receipts (item);
      `);
    },
  },
];
