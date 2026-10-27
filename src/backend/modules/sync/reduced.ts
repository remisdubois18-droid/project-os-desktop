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
 *   désignés (K14L-13) ; les fichiers désignés par `pathColumn` des lignes retirées sont retirés de `files/` ;
 * - tranche T1 de la fiche `sync-documents` (R-48 b, constat Q2 : les fichiers des documents d'un projet non lu
 *   partaient dans l'état réduit) : les dossiers de fichiers d'objets (`BackendModule.objectFileDirs`, par exemple
 *   `files/documents/<document_id>/`, `files/imports/<lot>/`) ne gardent que les entrées désignées par une ligne
 *   **gardée** ; toute autre entrée (ligne retirée par portée, « origine seule », ligne absente) est retirée — refus
 *   par défaut ;
 * - lot L5-2 (gel L5-0 §D1/D2) : un lien `links` dont la cible vit dans un projet hors de la vue est gardé **avec**
 *   son extrémité de remplacement — ligne `link_ends` posée ici par écriture directe, charge D8 calculée par le
 *   fournisseur `linkEnd` (le point) ; un lien gardé dont la cible est absente d'`items` **sans** cette ligne
 *   refuse l'état (complétude D1, « jamais servi sans extrémité ») — `rowVerdict` reste inchangé : le « remis avec
 *   extrémité » est un post-traitement borné à `links`, avant le contrôle des clés étrangères.
 */
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import type { LinkEnd } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { quoteIdent, SqliteDb } from '../../db/sqlite';
import { isUnderContentsDir, workspacePaths } from '../../workspace/layout';
import { checkTableScopes, linkServedWithEnd, objectFileDirsOf, rowVerdict, scopedTables, type ScopeView, type ViaCache } from './scopes';
import { designatedContents, nullStationColumns, objectFileOwners, objectFileStrays, pruneObjectFileStrays, pruneUndesignatedContents, rmWithRetryAsync, withServedSubdirs, type ObjectFileKeep } from './station';
import { linkEndFingerprint } from './link-ends';
import type { BackendModule, ManagedFilesDeclaration } from '../types';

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
  /**
   * Entrées des dossiers de fichiers d'objets (`objectFileDirs`) retirées de la copie : aucune ligne gardée ne les
   * désigne (T1 de `sync-documents`). Fichier ou dossier entier, compté une fois.
   */
  objectFiles: number;
  /**
   * Liens gardés **avec** extrémité de remplacement posée (lot L5-2) : `link_id` → empreinte du document
   * `link-end` tel que servi (hors `computedAt`) — semence de la mémoire de remise du point
   * (`link_ends_served:<nœud>`), pour qu'un état réduit ne re-serve pas ces documents au premier tirage et qu'un
   * retrait ultérieur soit connu.
   */
  linkEnds: { linkId: string; fingerprint: string }[];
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
 *
 * `linkEnd` (lot L5-2) : fournisseur de la charge D8 d'un objet cible **au point** (session de l'espace complet,
 * `link_ends` vide) — appelé seulement pour les liens gardés sans leur cible ; `null` : charge impossible
 * (anomalie) — le lien reste gardé, la complétude D1 refuse alors l'état plutôt que de le servir sans extrémité.
 *
 * Asynchrone (chantier retraits-async) : la résolution et la transaction se font d'un seul tenant, sans rendre la main ;
 * seuls les retraits de fichiers qui suivent (fichiers gérés, entrées des dossiers d'objets, puis contenus non
 * désignés, dans cet ordre, un à un)
 * attendent leurs reprises par `rmWithRetryAsync` — pendant celles d'un vrai verrou, le point continue de servir les
 * demandes hors `exclusive` (santé, identité, tirage, historique ; les envois et les autres états attendent). La
 * copie n'est jamais servie avant la fin : un retrait impossible lève son erreur, l'état n'est pas servi.
 */
export async function reduceToScope(directory: string, modules: readonly BackendModule[], view: ScopeView, linkEnd: (itemId: string) => LinkEnd | null): Promise<ScopeRemoval> {
  const scoped = scopedTables(modules);
  const managed = managedFilesByTable(modules);
  // Déclarations des dossiers d'objets contrôlées avant tout retrait : incohérentes, l'état n'est pas servi.
  const objectDirs = withServedSubdirs(objectFileDirsOf(modules), modules);
  const out: ScopeRemoval = { tables: {}, eventRanges: [], originOnly: [], noAccount: 0, contents: 0, files: 0, objectFiles: 0, linkEnds: [] };
  const paths = workspacePaths(directory);
  const db = new SqliteDb(paths.db);
  let designated = new Set<string>();
  let objectKeep: ObjectFileKeep[] = [];
  const filePaths: string[] = [];
  try {
    const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
    // Déclarations contrôlées contre le schéma réel de la copie (lot L0) : une déclaration incohérente refuse l'état.
    const report = checkTableScopes(modules, (t) => (present.has(t) ? db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(t)})`).map((c) => c.name) : null));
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
    // Liens gardés « avec extrémité » (lot L5-2) : `rowVerdict` les refuse (cible hors vue) mais leur première
    // extrémité est en vue et la seconde désigne un objet calculable — l'extrémité est posée à la passe 2.
    const pendingEnds: { linkId: string; itemId: string; row: Record<string, unknown> }[] = [];
    for (const [table, { scope }] of scoped) {
      if (!present.has(table)) continue;
      const rows = db.all<Record<string, unknown>>(`SELECT rowid AS __rid, * FROM ${quoteIdent(table)}`);
      const drop = { rids: [] as number[], eventSeqs: [] as { seq: number; projectId: string }[] };
      for (const row of rows) {
        const v = rowVerdict(db, scope, row, view, cache);
        if (v === 'delivered') continue;
        if (v === 'out-of-scope' && table === 'links' && linkServedWithEnd(db, scope, row, view, cache)) {
          pendingEnds.push({ linkId: String(row.id), itemId: String(row.to_id), row });
          continue;
        }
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
          for (const tr of triggers) db.exec(`DROP TRIGGER ${quoteIdent(tr.name)}`);
          for (let i = 0; i < drop.rids.length; i += 500) {
            const part = drop.rids.slice(i, i + 500);
            db.run(`DELETE FROM ${quoteIdent(table)} WHERE rowid IN (${part.map(() => '?').join(',')})`, ...part);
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
      // Extrémités de remplacement (lot L5-2, gel §D1) : les clés suspendues n'ayant pas fait jouer la CASCADE,
      // toute ligne `link_ends` dont le lien a été retiré (ou absent) est d'abord enlevée ; puis les extrémités
      // des liens gardés « avec extrémité » sont posées par écriture directe — charge D8 du fournisseur `linkEnd`
      // — et la complétude est contrôlée : aucun lien gardé sans sa cible ni son extrémité.
      if (present.has('link_ends')) db.run('DELETE FROM link_ends WHERE link_id NOT IN (SELECT id FROM links)');
      if (pendingEnds.length) {
        if (!present.has('link_ends')) {
          throw new PosError('INTERNAL', 'Liens gardés avec extrémité de remplacement sans table « link_ends » dans la copie (espace non migré, core.0010) : état réduit non servi.');
        }
        for (const end of pendingEnds) {
          const charge = linkEnd(end.itemId);
          // Charge incalculable (anomalie du point) : la ligne n'est pas posée et la complétude refuse l'état.
          if (!charge) continue;
          db.run(
            `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (link_id) DO UPDATE SET item_id = excluded.item_id, project_id = excluded.project_id, ref = excluded.ref,
               title = excluded.title, state_label = excluded.state_label, category = excluded.category, deleted = excluded.deleted,
               computed_at = excluded.computed_at`,
            end.linkId,
            charge.itemId,
            charge.projectId,
            charge.ref,
            charge.title,
            charge.stateLabel,
            charge.category,
            charge.deleted ? 1 : 0,
            charge.computedAt,
          );
          out.linkEnds.push({
            linkId: end.linkId,
            fingerprint: linkEndFingerprint({
              link: {
                id: end.linkId,
                projectId: String(end.row.project_id),
                fromId: String(end.row.from_id),
                toId: String(end.row.to_id),
                kind: String(end.row.kind),
                createdAt: String(end.row.created_at),
                createdBy: String(end.row.created_by),
              },
              end: charge,
            }),
          });
        }
      }
      {
        const incomplete = present.has('link_ends')
          ? db.all<{ id: string }>(
              `SELECT l.id FROM links l WHERE NOT EXISTS (SELECT 1 FROM items i WHERE i.id = l.to_id)
               AND NOT EXISTS (SELECT 1 FROM link_ends e WHERE e.link_id = l.id) LIMIT 5`,
            )
          : db.all<{ id: string }>(`SELECT l.id FROM links l WHERE NOT EXISTS (SELECT 1 FROM items i WHERE i.id = l.to_id) LIMIT 5`);
        if (incomplete.length) {
          throw new PosError(
            'VALIDATION',
            `État réduit incohérent : lien(s) gardé(s) dont la cible est absente sans extrémité de remplacement (${incomplete
              .map((r) => r.id)
              .join(', ')}) : état non servi (complétude D1).`,
          );
        }
      }
      nullStationColumns(db, modules, present);
      designated = designatedContents(db, modules, present);
      const broken = db.all<{ table: string; parent: string }>('PRAGMA foreign_key_check');
      if (broken.length) {
        const shown = [...new Set(broken.map((b) => `${b.table} → ${b.parent}`))].slice(0, 5).join(', ');
        throw new PosError('VALIDATION', `État réduit incohérent : clés étrangères rompues (${shown}) : état non servi. Portées déclarées ou données à revoir.`);
      }
    });
    db.exec('PRAGMA foreign_keys = ON');
    // Noms gardés des dossiers d'objets : lignes restées dans la copie après le retrait (remises au compte).
    objectKeep = objectFileOwners(db, objectDirs, present);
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
    await rmWithRetryAsync(abs);
    out.files += 1;
  }
  // Dossiers de fichiers d'objets (T1 de `sync-documents`) : entrées qu'aucune ligne gardée ne désigne retirées de la
  // copie, une à une (fichiers en lecture seule compris, reprises asynchrones) ; un retrait impossible refuse l'état.
  out.objectFiles = await pruneObjectFileStrays(objectFileStrays(directory, objectKeep));
  // Magasin des contenus de la copie : les contenus que plus aucune ligne `managedFiles` gardée ne désigne sont retirés.
  out.contents = await pruneUndesignatedContents(directory, designated);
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
