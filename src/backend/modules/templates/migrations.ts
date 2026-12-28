/** Schéma du module des versions de modèles (D-738). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

/** États gardés par modèle : vingt au plus, et 40 millions de caractères en tout ; le dernier reste toujours. */
const KEPT = { count: 20, chars: 40_000_000 };

const TABLES = [
  { table: 'project_templates', family: 'project', columns: 'content', content: 'OLD.content', changed: 'OLD.content IS NOT NEW.content' },
  { table: 'work_templates', family: 'work', columns: 'content', content: 'OLD.content', changed: 'OLD.content IS NOT NEW.content' },
  { table: 'diagram_templates', family: 'diagram', columns: 'content', content: 'OLD.content', changed: 'OLD.content IS NOT NEW.content' },
  {
    table: 'message_templates',
    family: 'message',
    columns: 'subject, body',
    content: "json_object('subject', OLD.subject, 'body', OLD.body)",
    changed: 'OLD.subject IS NOT NEW.subject OR OLD.body IS NOT NEW.body',
  },
] as const;

export const templatesMigrations: Migration[] = [
  {
    id: 'templates.0001_versions',
    description: 'États précédents des modèles, gardés sur ce poste (D-738)',
    up(db) {
      // Un déclencheur par table : le contenu remplacé est gardé, qu'il le soit d'ici ou par un collègue. Rien ne part vers l'équipe.
      db.exec(`
        CREATE TABLE template_versions (
          seq INTEGER PRIMARY KEY,
          family TEXT NOT NULL CHECK (family IN ('project', 'work', 'diagram', 'message')),
          template_id TEXT NOT NULL,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          saved_at TEXT NOT NULL,
          saved_by TEXT NOT NULL
        );
        CREATE INDEX template_versions_of ON template_versions (family, template_id, seq);
      `);
      for (const t of TABLES) {
        db.exec(`
          CREATE TRIGGER ${t.table}_keep_version AFTER UPDATE OF ${t.columns} ON ${t.table} WHEN ${t.changed} BEGIN
            INSERT INTO template_versions (family, template_id, title, content, saved_at, saved_by) VALUES ('${t.family}', OLD.id, OLD.title, ${t.content}, OLD.updated_at, OLD.updated_by);
            DELETE FROM template_versions WHERE family = '${t.family}' AND template_id = OLD.id AND seq NOT IN (
              SELECT seq FROM (
                SELECT seq, row_number() OVER (ORDER BY seq DESC) AS n, sum(length(content)) OVER (ORDER BY seq DESC) AS chars
                FROM template_versions WHERE family = '${t.family}' AND template_id = OLD.id
              ) WHERE n = 1 OR (n <= ${KEPT.count} AND chars <= ${KEPT.chars})
            );
          END;
          CREATE TRIGGER ${t.table}_drop_versions AFTER DELETE ON ${t.table} BEGIN
            DELETE FROM template_versions WHERE family = '${t.family}' AND template_id = OLD.id;
          END;
        `);
      }
    },
  },
];
