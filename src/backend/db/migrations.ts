/**
 * Migrations de schéma par module. Chaque migration a un identifiant global stable
 * `<module>.<numéro>_<nom>` et n'est jamais modifiée une fois livrée : on en ajoute une nouvelle.
 * Un espace contenant une migration inconnue a été créé par une version plus récente du logiciel :
 * il est refusé (WORKSPACE_TOO_NEW) au lieu d'être altéré.
 */
import { PosError } from '../../core/contracts/errors';
import type { Db } from './sqlite';

export interface Migration {
  id: string;
  description: string;
  up(db: Db): void;
}

export interface ModuleMigrations {
  module: string;
  migrations: Migration[];
}

const BOOTSTRAP = `CREATE TABLE IF NOT EXISTS _migrations (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  description TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  app_version TEXT NOT NULL
)`;

export function appliedMigrations(db: Db): { id: string; module: string }[] {
  db.exec(BOOTSTRAP);
  return db.all<{ id: string; module: string }>('SELECT id, module FROM _migrations ORDER BY rowid');
}

/** Migrations connues non encore appliquées (vérifie d'abord la compatibilité). */
export function pendingMigrations(db: Db, modules: ModuleMigrations[]): string[] {
  const known = new Set(modules.flatMap((m) => m.migrations.map((x) => x.id)));
  const applied = appliedMigrations(db);
  const unknown = applied.filter((a) => !known.has(a.id));
  if (unknown.length > 0) {
    throw new PosError(
      'WORKSPACE_TOO_NEW',
      'Cet espace a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour pour l’ouvrir.',
      { unknownMigrations: unknown.map((u) => u.id) },
    );
  }
  const done = new Set(applied.map((a) => a.id));
  return modules.flatMap((m) => m.migrations.map((x) => x.id)).filter((id) => !done.has(id));
}

/** Vérifie la compatibilité puis applique les migrations manquantes dans une transaction. */
export function migrate(db: Db, modules: ModuleMigrations[], appVersion: string, now: string): string[] {
  const known = new Set(modules.flatMap((m) => m.migrations.map((x) => x.id)));
  const applied = appliedMigrations(db);
  const unknown = applied.filter((a) => !known.has(a.id));
  if (unknown.length > 0) {
    throw new PosError(
      'WORKSPACE_TOO_NEW',
      'Cet espace a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour pour l’ouvrir.',
      { unknownMigrations: unknown.map((u) => u.id) },
    );
  }
  const done = new Set(applied.map((a) => a.id));
  const newlyApplied: string[] = [];
  db.transaction(() => {
    for (const mod of modules) {
      for (const m of mod.migrations) {
        if (done.has(m.id)) continue;
        if (!m.id.startsWith(`${mod.module}.`)) throw new Error(`Migration ${m.id} hors de l’espace de noms ${mod.module}.`);
        m.up(db);
        db.run(
          'INSERT INTO _migrations (id, module, description, applied_at, app_version) VALUES (?, ?, ?, ?, ?)',
          m.id,
          mod.module,
          m.description,
          now,
          appVersion,
        );
        newlyApplied.push(m.id);
      }
    }
  });
  return newlyApplied;
}
