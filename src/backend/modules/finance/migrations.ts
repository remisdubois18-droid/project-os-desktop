/** Schéma du module Finance. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const financeMigrations: Migration[] = [
  {
    id: 'finance.0001_capacities',
    description: 'Finance : capacité par période des ressources d’un projet (ressource = valeur d’un champ personne)',
    up(db) {
      db.exec(`
        CREATE TABLE finance_capacities (
          project_id TEXT NOT NULL REFERENCES projects (id),
          resource TEXT NOT NULL,
          capacity REAL NOT NULL CHECK (capacity >= 0),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, resource)
        );
      `);
    },
  },
  {
    id: 'finance.0002_capacity_unit',
    description: 'Finance : unité et période mémorisées avec chaque capacité (écart EC-26), reprises de la méthode du projet pour les capacités existantes',
    up(db) {
      db.exec(`
        ALTER TABLE finance_capacities ADD COLUMN unit TEXT;
        ALTER TABLE finance_capacities ADD COLUMN period TEXT CHECK (period IS NULL OR period IN ('week', 'month'));
      `);
      // Capacités existantes : unité et période de la configuration de charge de la méthode du projet à cette date.
      const rows = db.all<{ project_id: string; definition: string }>(
        `SELECT DISTINCT c.project_id, mv.definition FROM finance_capacities c
         JOIN projects p ON p.id = c.project_id
         JOIN method_versions mv ON mv.method_key = p.method_key AND mv.version = p.method_version`,
      );
      for (const r of rows) {
        let workload: { unit?: unknown; period?: unknown } | undefined;
        try {
          workload = (JSON.parse(r.definition) as { modules?: { finance?: { workload?: { unit?: unknown; period?: unknown } } } }).modules?.finance?.workload;
        } catch {
          workload = undefined;
        }
        if (workload && typeof workload.unit === 'string' && (workload.period === 'week' || workload.period === 'month')) {
          db.run('UPDATE finance_capacities SET unit = ?, period = ? WHERE project_id = ?', workload.unit, workload.period, r.project_id);
        }
      }
    },
  },
  {
    id: 'finance.0003_drop_capacities',
    description: 'Audit US-012 (D-328) : la capacité par projet est retirée ; la capacité unique de chaque personne est sur sa fiche (module resources)',
    up(db) {
      db.exec('DROP TABLE IF EXISTS finance_capacities;');
    },
  },
];
