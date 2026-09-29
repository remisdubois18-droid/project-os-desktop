/**
 * Données propres au poste (EC-52, REP-20260929-1545-K-12, revue LK3-7) : retrait générique, dans un espace restauré et
 * pas encore ouvert, des tables `stationTables` et des dossiers `stationFileDirs` (sous `files/`) **de tous les
 * modules** (déclarations `replication`, `src/backend/modules/types.ts`). Utilisé au chargement de l'état initial par le
 * point (premier démarrage) et par `sync.join` avant l'ouverture de l'espace rejoint : ces données ne quittent jamais le
 * poste d'origine par la synchronisation. Aucune liste codée en dur.
 */
import { existsSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { SqliteDb } from '../../db/sqlite';
import { workspacePaths } from '../../workspace/layout';
import type { BackendModule } from '../types';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Tables et dossiers propres au poste déclarés par les modules (dédoublonnés, dans l'ordre des modules). */
export function stationDataOf(modules: readonly BackendModule[]): { tables: string[]; fileDirs: string[] } {
  const tables = new Set<string>();
  const fileDirs = new Set<string>();
  for (const m of modules) {
    for (const t of m.replication?.stationTables ?? []) tables.add(t);
    for (const d of m.replication?.stationFileDirs ?? []) fileDirs.add(d);
  }
  return { tables: [...tables], fileDirs: [...fileDirs] };
}

export interface StationRemoval {
  /** Tables vidées (présentes dans la base) et nombre de lignes retirées. */
  tables: Record<string, number>;
  /** Dossiers de `files/` retirés (présents). */
  fileDirs: string[];
}

/**
 * Vide les tables propres au poste et retire leurs dossiers de fichiers dans l'espace restauré `directory` (fermé).
 * Les clés étrangères entre tables propres au poste sont suspendues le temps du retrait, puis contrôlées : une table
 * répliquée qui pointerait vers une ligne retirée annule tout le retrait (erreur de déclaration, message exact).
 */
export function removeStationData(directory: string, modules: readonly BackendModule[]): StationRemoval {
  const { tables, fileDirs } = stationDataOf(modules);
  for (const t of tables) if (!IDENT.test(t)) throw new PosError('INTERNAL', `Table propre au poste mal nommée : ${t}.`);
  for (const d of fileDirs) {
    if (!d || d === '.' || d === '..' || d.includes('/') || d.includes('\\') || d.includes(sep)) {
      throw new PosError('INTERNAL', `Dossier propre au poste mal nommé : ${d} (nom de premier niveau de files/ attendu).`);
    }
  }
  const paths = workspacePaths(directory);
  const out: StationRemoval = { tables: {}, fileDirs: [] };
  const db = new SqliteDb(paths.db);
  try {
    const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
    db.exec('PRAGMA foreign_keys = OFF');
    db.transaction(() => {
      for (const t of tables) {
        if (!present.has(t)) continue;
        out.tables[t] = db.run(`DELETE FROM ${t}`).changes;
      }
      const broken = db.all<{ table: string; parent: string }>('PRAGMA foreign_key_check');
      if (broken.length) {
        const shown = [...new Set(broken.map((b) => `${b.table} → ${b.parent}`))].slice(0, 5).join(', ');
        throw new PosError('VALIDATION', `Données propres au poste liées à des données de l'espace (${shown}) : retrait impossible, état initial non chargé. Déclaration de réplication à corriger.`);
      }
    });
    db.exec('PRAGMA foreign_keys = ON');
  } finally {
    db.close();
  }
  for (const d of fileDirs) {
    const p = join(paths.files, d);
    if (existsSync(p)) {
      rmSync(p, { recursive: true, force: true });
      out.fileDirs.push(d);
    }
  }
  return out;
}
