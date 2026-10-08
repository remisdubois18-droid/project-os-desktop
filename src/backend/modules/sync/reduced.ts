/**
 * État initial **réduit** à la portée du compte qui synchronise le poste (R-48, ADR-K11 v4 §B.1, v5 ; lot L1 de K) :
 * sur une **copie restaurée jamais ouverte** (données propres au poste déjà retirées par `removeStationData`), les
 * lignes des tables à portée `project`, `link` ou `account` déclarée (`BackendModule.tableScopes`, contrôlées au lot
 * L0 par `checkTableScopes`) qui sortent de la vue du compte sont retirées de la copie ; les lignes « origine seule »
 * (jonction absente ou nulle, règle MC86-K-1) ne sont jamais remises. Le point garde toujours toutes les lignes :
 * la copie réduite n'existe que pour l'état servi.
 *
 * - Les numéros d'historique retirés sont relevés par plages (projet, premier et dernier numéro, nombre) dans la
 *   table reproduite `sync_station_event_ranges`, contexte `scope` (extension C-6, migration `sync.0011_scope_ranges`)
 *   — jamais de contenu ;
 * - les clés étrangères sont contrôlées après le retrait (`PRAGMA foreign_key_check`, comme le retrait propre au
 *   poste) : une incohérence refuse l'état plutôt que de le servir rompu (T1 seul couvre aujourd'hui le seul lien
 *   inter-projets réel, `links` ; une référence croisée non prévue est une anomalie, pas un résidu silencieux) ;
 * - le magasin des contenus de la copie est repruné : les lignes `managedFiles` retirées laissent leurs contenus non
 *   désignés (K14L-13) ; les fichiers désignés par `pathColumn` des lignes retirées sont retirés de `files/`.
 */
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { SqliteDb } from '../../db/sqlite';
import { isUnderContentsDir, workspacePaths } from '../../workspace/layout';
import { checkTableScopes, rowVerdict, type ScopeView, type ViaCache } from './scopes';
import { designatedContents, pruneUndesignatedContents, rmWithRetry } from './station';
import type { BackendModule, ManagedFilesDeclaration, TableScope } from '../types';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Résultat du retrait par portée, pour le journal du point et les essais. */
export interface ScopeRemoval {
  /** Lignes retirées, par table (tables présentes dans la copie seulement). */
  tables: Record<string, number>;
  /** Plages de numéros d'historique retirées, par projet (contexte `scope`, sans contenu). */
  eventRanges: { projectId: string; first: number; last: number; count: number }[];
  /**
   * Lignes « origine seule » rencontrées (jonction absente ou valeur nulle à une étape `via`) : gardées au point,
   * jamais remises ; relevées ici pour le journal du point (anomalie : table, identifiant de la ligne ou rowid).
   */
  originOnly: { table: string; rowId: unknown }[];
  /** Lignes de portée `account` dont la valeur ne désigne aucun compte servable (gardées au point). */
  noAccount: number;
  /** Contenus du magasin de la copie retirés car plus désignés par une ligne gardée. */
  contents: number;
  /** Fichiers gérés (`pathColumn` des lignes retirées) retirés de `files/` dans la copie. */
  files: number;
}

/** Tables à portée réductible (`project`, `link`, `account`), par nom ; portée espace : remise entière, jamais lue. */
function scopedTables(modules: readonly BackendModule[]): Map<string, { scope: TableScope; module: string }> {
  const out = new Map<string, { scope: TableScope; module: string }>();
  for (const m of modules) {
    for (const [table, scope] of Object.entries(m.tableScopes ?? {})) {
      if (scope.kind === 'workspace') continue;
      const other = out.get(table);
      if (other) throw new PosError('INTERNAL', `Portée de « ${table} » déclarée par « ${other.module} » et « ${m.id} ».`);
      out.set(table, { scope, module: m.id });
    }
  }
  return out;
}

/** Déclarations `managedFiles` des modules, par table (C5 ; `pathColumn` lue pour le retrait des fichiers). */
function managedFilesByTable(modules: readonly BackendModule[]): Map<string, ManagedFilesDeclaration> {
  const out = new Map<string, ManagedFilesDeclaration>();
  for (const m of modules) for (const f of m.replication?.managedFiles ?? []) out.set(f.table, f);
  return out;
}

/**
 * Réduit la copie d'espace `directory` (fermée, données propres au poste déjà retirées) à la vue `view` (compte et
 * projets qu'il lit au moment de la demande). Un seul passage de résolution, fait **avant** tout retrait : la portée
 * d'une ligne se juge sur les données du point, pas sur la copie en cours de retrait (une jonction vers une ligne
 * hors portée donne le projet de la cible, pas « origine seule »). Tout est retiré dans une seule transaction, clés
 * étrangères contrôlées ; un échec laisse la copie inchangée.
 */
export function reduceToScope(directory: string, modules: readonly BackendModule[], view: ScopeView): ScopeRemoval {
  const scoped = scopedTables(modules);
  const managed = managedFilesByTable(modules);
  const out: ScopeRemoval = { tables: {}, eventRanges: [], originOnly: [], noAccount: 0, contents: 0, files: 0 };
  const paths = workspacePaths(directory);
  const db = new SqliteDb(paths.db);
  let designated = new Set<string>();
  const filePaths: string[] = [];
  try {
    const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
    // Déclarations contrôlées contre le schéma réel de la copie (lot L0) : une déclaration incohérente refuse l'état.
    const report = checkTableScopes(modules, (t) => (present.has(t) ? db.all<{ name: string }>(`PRAGMA table_info("${t.replaceAll('"', '""')}")`).map((c) => c.name) : null));
    if (report.problems.length) {
      throw new PosError('INTERNAL', `Portées de tables incohérentes avec la copie : ${report.problems.map((p) => `${p.module}.${p.table} : ${p.message}`).join(' ; ')}`);
    }
    for (const t of scoped.keys()) {
      const ddl = db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`, t)?.sql ?? '';
      if (/WITHOUT\s+ROWID/i.test(ddl)) throw new PosError('INTERNAL', `Table « ${t} » sans rowid : retrait par portée indisponible pour une copie.`);
    }
    // Passe 1 : verdicts sur les données intactes de la copie (jonctions vues avant tout retrait).
    const cache: ViaCache = new Map();
    const drops = new Map<string, { rids: number[]; eventSeqs: { seq: number; projectId: string }[] }>();
    for (const [table, { scope }] of scoped) {
      if (!present.has(table)) continue;
      const rows = db.all<Record<string, unknown>>(`SELECT rowid AS __rid, * FROM ${table}`);
      const drop = { rids: [] as number[], eventSeqs: [] as { seq: number; projectId: string }[] };
      for (const row of rows) {
        const v = rowVerdict(db, scope, row, view, cache);
        if (v === 'delivered') continue;
        drop.rids.push(row.__rid as number);
        if (v === 'origin-only') out.originOnly.push({ table, rowId: row.id ?? row.__rid });
        if (v === 'no-account') out.noAccount += 1;
        if (table === 'events') drop.eventSeqs.push({ seq: row.seq as number, projectId: String(row.project_id) });
        const mf = managed.get(table);
        if (mf) {
          const rel = row[mf.pathColumn];
          if (typeof rel === 'string' && rel) filePaths.push(rel);
        }
      }
      if (drop.rids.length) drops.set(table, drop);
    }
    // Passe 2 : retraits dans une seule transaction ; les déclencheurs `BEFORE DELETE` (garde-fous « ajout seul »
    // des tables à portée) levés puis recréés à l'identique — même geste que le retrait propre au poste : la copie
    // reste protégée après réduction.
    db.exec('PRAGMA foreign_keys = OFF');
    db.transaction(() => {
      for (const [table, drop] of drops) {
        const triggers = db
          .all<{ name: string; sql: string }>(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?`, table)
          .filter((r) => /\bBEFORE\s+DELETE\b/i.test(r.sql));
        try {
          for (const tr of triggers) db.exec(`DROP TRIGGER "${tr.name.replaceAll('"', '""')}"`);
          for (let i = 0; i < drop.rids.length; i += 500) {
            const part = drop.rids.slice(i, i + 500);
            db.run(`DELETE FROM ${table} WHERE rowid IN (${part.map(() => '?').join(',')})`, ...part);
          }
          for (const tr of triggers) db.exec(tr.sql);
        } catch (e) {
          if (PosError.is(e)) throw e;
          const cause = e instanceof Error ? e.message : String(e);
          throw new PosError('VALIDATION', `Réduction par portée : table ${table} refusée (${cause}).`);
        }
        out.tables[table] = drop.rids.length;
      }
      // Plages de numéros d'historique retirés (contexte `scope`, un projet par plage ; C-6). Contigües sur les
      // numéros : une ligne gardée ou retirée pour un autre projet rompt la plage.
      const removedSeqs = drops.get('events')?.eventSeqs ?? [];
      if (removedSeqs.length) {
        if (!present.has('sync_station_event_ranges')) {
          throw new PosError('VALIDATION', 'Relevé des numéros d’historique retirés absent de l’état réduit (espace non migré) : retrait impossible, état non servi.');
        }
        const rangeColumns = db.all<{ name: string }>(`PRAGMA table_info("sync_station_event_ranges")`).map((c) => c.name);
        if (!rangeColumns.includes('project_id')) {
          throw new PosError('VALIDATION', 'Relevé des numéros d’historique retirés sans projet (espace non migré, sync.0011) : retrait par portée impossible, état non servi.');
        }
        const at = new Date().toISOString();
        for (const r of scopeRanges(removedSeqs)) {
          db.run(`INSERT INTO sync_station_event_ranges (first_seq, last_seq, count, context, project_id, removed_at) VALUES (?, ?, ?, 'scope', ?, ?)`, r.first, r.last, r.count, r.projectId, at);
          out.eventRanges.push(r);
        }
      }
      designated = designatedContents(db, modules, present);
      const broken = db.all<{ table: string; parent: string }>('PRAGMA foreign_key_check');
      if (broken.length) {
        const shown = [...new Set(broken.map((b) => `${b.table} → ${b.parent}`))].slice(0, 5).join(', ');
        throw new PosError('VALIDATION', `État réduit incohérent : clés étrangères rompues (${shown}) : état non servi. Portées déclarées ou données à revoir.`);
      }
    });
    db.exec('PRAGMA foreign_keys = ON');
  } finally {
    db.close();
  }
  // Fichiers gérés désignés par les lignes retirées (C5) : hors transaction, après validation, jamais sous le magasin
  // des contenus ni hors de `files/` (chemin déclaré relatif au dossier de l'espace, séparateurs `/`).
  const filesRoot = resolve(paths.files);
  for (const rel of filePaths) {
    if (rel.includes('\\') || isUnderContentsDir(rel)) throw new PosError('INTERNAL', `Fichier géré hors du magasin déclaré : « ${rel} ».`);
    const abs = resolve(directory, rel);
    if (!abs.startsWith(filesRoot + sep)) throw new PosError('INTERNAL', `Fichier géré hors de « files/ » : « ${rel} ».`);
    if (!existsSync(abs)) continue;
    rmWithRetry(abs);
    out.files += 1;
  }
  // Magasin des contenus de la copie : les contenus que plus aucune ligne `managedFiles` gardée ne désigne sont retirés.
  out.contents = pruneUndesignatedContents(directory, designated);
  return out;
}

/** Plages contigües de numéros retirés, par projet (une plage éclate dès que le numéro n'est pas consécutif). */
function scopeRanges(removed: readonly { seq: number; projectId: string }[]): { projectId: string; first: number; last: number; count: number }[] {
  const byProject = new Map<string, number[]>();
  for (const r of removed) {
    const list = byProject.get(r.projectId) ?? [];
    list.push(r.seq);
    byProject.set(r.projectId, list);
  }
  const out: { projectId: string; first: number; last: number; count: number }[] = [];
  for (const [projectId, seqs] of byProject) {
    seqs.sort((a, b) => a - b);
    let first = seqs[0]!;
    for (let i = 1; i < seqs.length; i++) {
      if (seqs[i] === seqs[i - 1]! + 1) continue;
      out.push({ projectId, first, last: seqs[i - 1]!, count: seqs[i - 1]! - first + 1 });
      first = seqs[i]!;
    }
    out.push({ projectId, first, last: seqs[seqs.length - 1]!, count: seqs[seqs.length - 1]! - first + 1 });
  }
  return out;
}
