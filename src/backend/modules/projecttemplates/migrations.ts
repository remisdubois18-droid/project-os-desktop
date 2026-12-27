/** Schéma du module Modèles de projet (D-695). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const projectTemplatesMigrations: Migration[] = [
  {
    id: 'projecttemplates.0001_modeles_de_projet',
    description: 'Modèles de projet de l’espace (D-695)',
    up(db) {
      // content : tâches, jours, enchaînements et rôles, en JSON ; ni date ni nom de personne. team_id : équipe à qui il a été proposé ; vide, il
      // reste chez son auteur (D-660).
      db.exec(`
        CREATE TABLE project_templates (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          method_key TEXT NOT NULL,
          method_name TEXT NOT NULL,
          content TEXT NOT NULL,
          archived_at TEXT,
          team_id TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
      `);
    },
  },
];
