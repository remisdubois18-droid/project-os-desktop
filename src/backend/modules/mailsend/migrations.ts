/** Schéma du module « mailsend » (BAO-9, relance D-264/D-265, R-2). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const mailsendMigrations: Migration[] = [
  {
    id: 'mailsend.0001_init',
    description: 'Phrase d’envoi du compte rendu : une ligne pour l’espace (`project_id` nul) et une par projet réglé ; `body` nul = rien de réglé',
    up(db) {
      db.exec(`
        CREATE TABLE mailsend_phrases (
          id TEXT PRIMARY KEY,
          project_id TEXT REFERENCES projects (id),
          body TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE UNIQUE INDEX mailsend_phrases_project ON mailsend_phrases (project_id);
      `);
    },
  },
];
