/**
 * CAL-b (D-60 (1), D-136 Q2 et Q8, D-142) — portées déclarées : tables de portée **espace** déclarées (rien ne refuse un oubli),
 * classées « espace » par F1A (aucune `carried` par erreur), `id` d'une seule colonne ; copie des jours portés par un prêt (CAL-i).
 * Les essais entre postes et point ont été retirés avec le travail en équipe (D-313).
 */
import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';

const TABLES = ['workcal_team', 'workcal_team_days', 'workcal_team_rhythms', 'workcal_people', 'workcal_person_days', 'workcal_person_rhythms'];

describe('CAL-b : déclarations de portée', () => {
  it('chaque table est répliquée, de portée espace, avec un `id` d’une seule colonne ; aucune classée « carried » par F1A', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'workcal')!;
    expect(mod).toBeDefined();
    expect([...(mod.replication?.replicatedTables ?? [])].sort()).toEqual([...TABLES, 'workcal_project_days'].sort());
    // CAL-i : la copie des jours portée par un prêt est de portée projet directe ; elle n'est pas dans la liste des six tables d'espace.
    expect(mod.tableScopes).toEqual({
      ...Object.fromEntries(TABLES.map((t) => [t, { kind: 'workspace' }])),
      workcal_project_copies: { kind: 'project', project: { column: 'project_id' } },
      // D-1367 : les jours propres à un projet voyagent avec lui.
      workcal_project_days: { kind: 'project', project: { column: 'project_id' } },
    });
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
      for (const t of TABLES) {
        const pk = db.all<{ name: string; pk: number }>(`PRAGMA table_info(${t})`).filter((c) => c.pk > 0);
        expect(pk.map((c) => c.name), t).toEqual(['id']);
      }
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      for (const t of TABLES) expect(classes.get(t)?.kind, t).toBe('workspace');
    } finally {
      db.close();
    }
  });

  it('CAL-i : la table de copie des jours portés est de portée projet, reprise par le fichier du projet, jamais répliquée ni propre au poste', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'workcal')!;
    expect(mod.tableScopes?.workcal_project_copies).toEqual({ kind: 'project', project: { column: 'project_id' } });
    expect(mod.replication?.replicatedTables).not.toContain('workcal_project_copies');
    expect(mod.replication?.stationTables ?? []).not.toContain('workcal_project_copies');
    expect(mod.replication?.reproducedTables ?? []).not.toContain('workcal_project_copies');
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      expect(classes.get('workcal_project_copies')).toMatchObject({ kind: 'carried', scope: { kind: 'project' }, module: 'workcal' });
    } finally {
      db.close();
    }
  });
});
