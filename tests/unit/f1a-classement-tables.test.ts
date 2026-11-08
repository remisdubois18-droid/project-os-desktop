/**
 * F1A étape 2 — garde de complétude : toute table du schéma migré est classée pour le fichier du projet. Le chantier qui
 * ajoute une table la classe, en une ligne de la carte des exclusions ; sans quoi cet essai rougit.
 */
import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { classifyTables, PRINCIPLE_EXCLUSIONS, linkedToProject } from '../../src/backend/modules/projectfile/select';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import type { BackendModule } from '../../src/backend/modules/types';

function migrated(): SqliteDb {
  const db = new SqliteDb(':memory:');
  for (const m of BACKEND_MODULES) for (const migration of m.migrations) migration.up(db);
  return db;
}

describe('F1A — classement des tables', () => {
  it('toute table du schéma migré est classée', () => {
    const db = migrated();
    try {
      const { unclassified, classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      expect(unclassified, `Tables non classées : ${unclassified.join(', ')}. Classez-les dans la carte des exclusions de projectfile/select.ts.`).toEqual([]);
      expect(classes.size).toBeGreaterThan(90);
    } finally {
      db.close();
    }
  });
  it('les tables du contenu d’un projet sont reprises', () => {
    const db = migrated();
    try {
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      for (const t of ['projects', 'items', 'events', 'proposals', 'links', 'document_versions', 'card_files', 'board_columns', 'finance_capacities', 'meeting_minutes_drafts', 'import_rows', 'project_migrations', 'checklist_items', 'workcal_project_copies'])
        expect(classes.get(t)?.kind, t).toBe('carried');
    } finally {
      db.close();
    }
  });
  it('les exclusions de principe sont nommées avec leur raison', () => {
    const db = migrated();
    try {
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      for (const t of ['link_ends', 'recording_shares', 'recording_share_grants', 'connector_mail_accounts', 'connector_mail_proposals', 'connector_mail_sends']) {
        expect(classes.get(t)?.kind, t).toBe('excluded');
        expect(PRINCIPLE_EXCLUSIONS[t]?.length, t).toBeGreaterThan(15);
      }
      for (const t of ['ui_preferences', 'ui_team_templates']) expect(classes.get(t)?.kind, t).toBe('excluded');
    } finally {
      db.close();
    }
  });
  it('les tables propres au poste, de portée espace et internes ne sont jamais reprises', () => {
    const db = migrated();
    try {
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      for (const t of ['actors', 'recordings', 'provider_configs', 'connector_connections', 'document_working_copies', 'meeting_minutes_choice', 'sync_ops', 'ui_station_preferences']) expect(classes.get(t)?.kind, t).toBe('station');
      for (const t of ['workspace_meta', 'method_versions', 'document_templates', 'access_accounts', 'access_assignments', 'extensions', 'portfolio_capacities', 'packs_versions']) expect(classes.get(t)?.kind, t).toBe('workspace');
    } finally {
      db.close();
    }
  });
  it('une table ajoutée avec un lien vers un projet et sans classement est signalée', () => {
    const db = migrated();
    try {
      db.exec('CREATE TABLE ajout_projet (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), note TEXT)');
      db.exec('CREATE TABLE ajout_libre (id TEXT PRIMARY KEY, note TEXT)');
      db.exec('CREATE TABLE ajout_item (id TEXT PRIMARY KEY, item_id TEXT REFERENCES items(id))');
      const schema = readSchema(db);
      const { unclassified, classes } = classifyTables(BACKEND_MODULES, schema);
      expect(unclassified.sort()).toEqual(['ajout_item', 'ajout_libre', 'ajout_projet']);
      expect(linkedToProject('ajout_projet', schema, classes)).toBe(true);
      expect(linkedToProject('ajout_item', schema, classes)).toBe(true);
      expect(linkedToProject('ajout_libre', schema, classes)).toBe(false);
    } finally {
      db.close();
    }
  });
  it('les colonnes sont lues du schéma, sans liste codée en dur', () => {
    const db = migrated();
    try {
      db.exec('ALTER TABLE items ADD COLUMN done_at TEXT');
      const items = readSchema(db).get('items')!;
      expect(items.columns.map((c) => c.name)).toContain('done_at');
      expect(items.columns.find((c) => c.name === 'id')?.pk).toBe(1);
    } finally {
      db.close();
    }
  });

  // Demande 6 (CAL-i, étape 1a) : une table de portée compte, absente des exclusions de principe, était classée reprise
  // alors qu'aucune requête de projet n'existe pour elle (`scopeQuery` rend `null`, `select.ts:307-308`). La fabrication
  // l'ignorait en silence ; `verify.ts:110` rendrait ensuite `schema_differs` chez le receveur.
  function withAccountTable(): { db: SqliteDb; modules: BackendModule[] } {
    const db = migrated();
    db.exec('CREATE TABLE essai_compte (id TEXT PRIMARY KEY, account_key TEXT NOT NULL)');
    const essai: BackendModule = { id: 'essai', migrations: [], tableScopes: { essai_compte: { kind: 'account', column: 'account_key' } } };
    return { db, modules: [...BACKEND_MODULES, essai] };
  }
  it('Une table de portée compte absente des exclusions de principe n’est jamais classée reprise.', () => {
    const { db, modules } = withAccountTable();
    try {
      const { classes, unclassified } = classifyTables(modules, readSchema(db));
      expect(unclassified).not.toContain('essai_compte');
      expect(classes.get('essai_compte')?.kind).toBe('workspace');
      // Les exclusions de principe passent d'abord : la seule table de portée compte du registre reste exclue.
      expect(classes.get('ui_preferences')?.kind).toBe('excluded');
    } finally {
      db.close();
    }
  });
  it('Toute table classée reprise a une requête de projet (portée projet ou lien) : aucune reprise sans requête.', () => {
    const { db, modules } = withAccountTable();
    try {
      const { classes } = classifyTables(modules, readSchema(db));
      for (const [name, cls] of classes) {
        if (cls.kind !== 'carried') continue;
        expect(['project', 'link'], `${name} est reprise mais n'a aucune requête de projet`).toContain(cls.scope.kind);
      }
    } finally {
      db.close();
    }
  });
});
