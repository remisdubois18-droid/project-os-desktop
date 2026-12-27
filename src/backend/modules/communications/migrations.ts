/** Schéma du module Communications. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const communicationsMigrations: Migration[] = [
  {
    id: 'communications.0001_init',
    description: 'Communications : textes prêts à copier d’un projet (objet et corps à variables), `project_id` nullable pour des modèles communs plus tard',
    up(db) {
      db.exec(`
        CREATE TABLE communications (
          id TEXT PRIMARY KEY,
          project_id TEXT REFERENCES projects (id),
          title TEXT NOT NULL,
          subject TEXT NOT NULL,
          body TEXT NOT NULL,
          standard_key TEXT,
          archived_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE INDEX communications_project ON communications (project_id, archived_at);
      `);
    },
  },
  {
    id: 'communications.0002_message_templates',
    description: 'Modèles de messages de l’espace, communs à tous les projets (D-624)',
    up(db) {
      db.exec(`
        CREATE TABLE message_templates (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          subject TEXT NOT NULL,
          body TEXT NOT NULL,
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
    id: 'communications.0003_message_template_shared',
    description: 'Modèle de message proposé à l’équipe, par un geste (D-660) ; vide : il reste chez son auteur',
    up(db) {
      db.exec('ALTER TABLE message_templates ADD COLUMN shared_at TEXT;');
    },
  },
];
