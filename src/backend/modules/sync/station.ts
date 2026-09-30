/**
 * Données propres au poste (EC-52, REP-20260929-1545-K-12, revue LK3-7) : retrait générique, dans un espace restauré et
 * pas encore ouvert, des tables `stationTables` et des dossiers `stationFileDirs` (sous `files/`) **de tous les
 * modules** (déclarations `replication`, `src/backend/modules/types.ts`). Utilisé au chargement de l'état initial par le
 * point (premier démarrage) et par `sync.join` avant l'ouverture de l'espace rejoint : ces données ne quittent jamais le
 * poste d'origine par la synchronisation. Aucune liste codée en dur.
 */
import { existsSync, readdirSync, rmdirSync, rmSync } from 'node:fs';
import { rename } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { SqliteDb } from '../../db/sqlite';
import { workspacePaths } from '../../workspace/layout';
import type { BackendApp } from '../../app/backend-app';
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
  // Noms de premier niveau comparés sans la casse (revue LK4-4) : un dossier renommé sur un poste Windows ou macOS
  // (`Recordings`) est le même dossier. Reprises en cas de fichier verrouillé (antivirus, LK4-1).
  const wanted = new Set(fileDirs.map((d) => d.toLowerCase()));
  const present = existsSync(paths.files) ? readdirSync(paths.files) : [];
  for (const name of present) {
    if (!wanted.has(name.toLowerCase())) continue;
    rmSync(join(paths.files, name), { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
    out.fileDirs.push(name);
  }
  return out;
}

/** Dossier de préparation, voisin de la cible (même volume : renommage atomique), nom fixe (reprise après un arrêt). */
export function preparationDirOf(directory: string): string {
  const target = resolve(directory);
  return join(dirname(target), `.${basename(target)}.preparation-pos`);
}

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (attempt >= 8 || !(code === 'EBUSY' || code === 'EPERM' || code === 'EACCES')) throw e;
      await new Promise((r) => setTimeout(r, 100 * (attempt + 1)));
    }
  }
}

/**
 * Restauration **sans** les données propres au poste, atomique vis-à-vis de la cible (revue LK4-1) : l'archive est
 * restaurée dans un dossier de préparation, les données propres au poste y sont retirées, puis le dossier est renommé
 * en `directory`. Un échec ou un arrêt entre deux étapes ne laisse jamais la cible avec ces données : au plus un
 * dossier de préparation, retiré au prochain essai. `directory` doit être absent ou vide.
 */
export async function restoreWithoutStationData(app: BackendApp, archive: string, directory: string, modules: readonly BackendModule[]): Promise<StationRemoval> {
  const target = resolve(directory);
  const prep = preparationDirOf(target);
  if (existsSync(prep)) rmSync(prep, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
  try {
    await app.call('backup.restore', { path: archive, directory: prep });
    const removed = removeStationData(prep, modules);
    if (existsSync(target)) rmdirSync(target); // vide, vérifié par l'appelant ; échoue s'il ne l'est plus
    await renameWithRetry(prep, target);
    return removed;
  } catch (e) {
    rmSync(prep, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
    throw e;
  }
}
