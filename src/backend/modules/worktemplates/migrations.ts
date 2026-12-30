/** Schéma du module Modèles de page, de rapport, de sondage et de tâche (D-714). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const workTemplatesMigrations: Migration[] = [
  {
    id: 'worktemplates.0001_autres_modeles',
    description: 'Modèles de page, de rapport, de sondage et de tâche (D-714)',
    up(db) {
      // content : en JSON, selon `kind` ; ni projet, ni personne, ni date. team_id : équipe à qui il a été proposé ; vide, il reste chez son
      // auteur (D-660).
      db.exec(`
        CREATE TABLE work_templates (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('page', 'report', 'survey', 'task')),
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
  {
    id: 'worktemplates.0002_abaques',
    description: 'Abaques, une sorte de modèle de plus (D-1345)',
    up(db) {
      // SQLite ne change pas une contrainte : la table est refaite, et les déclencheurs que d'autres modules y ont posés (versions précédentes,
      // D-738) sont remis tels quels. Dans un espace neuf, ils n'existent pas encore.
      const triggers = db.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'work_templates' ORDER BY rowid");
      for (const t of triggers) db.exec(`DROP TRIGGER "${t.name}"`);
      db.exec(`
        CREATE TABLE work_templates_new (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('page', 'report', 'survey', 'task', 'abacus')),
          content TEXT NOT NULL,
          archived_at TEXT,
          team_id TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        INSERT INTO work_templates_new (id, title, kind, content, archived_at, team_id, created_at, created_by, updated_at, updated_by, rev)
          SELECT id, title, kind, content, archived_at, team_id, created_at, created_by, updated_at, updated_by, rev FROM work_templates ORDER BY rowid;
        DROP TABLE work_templates;
        ALTER TABLE work_templates_new RENAME TO work_templates;
      `);
      for (const t of triggers) db.exec(t.sql);
    },
  },
];
