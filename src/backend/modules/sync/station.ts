/**
 * Données propres au poste (EC-52, REP-20260929-1545-K-12, revue LK3-7) : retrait générique, dans un espace restauré et
 * pas encore ouvert, des tables `stationTables` et des dossiers `stationFileDirs` (sous `files/`) **de tous les
 * modules** (déclarations `replication`, `src/backend/modules/types.ts`). Utilisé au chargement de l'état initial par le
 * point (premier démarrage) et par `sync.join` avant l'ouverture de l'espace rejoint : ces données ne quittent jamais le
 * poste d'origine par la synchronisation. Aucune liste codée en dur.
 *
 * CAL-i, condition I1 (D-177) : les tables **non servies** (`unservedTables`, à portée projet déclarée, reprises par le
 * fichier du projet) sont vidées de même, après les tables propres au poste, dans toute copie de préparation ; le point
 * n'en a donc jamais une ligne. Le réalignement les reporte depuis l'ancienne copie (`realign.ts`).
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmdirSync } from 'node:fs';
import { rename } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { isStationEvent } from '../../../core/sync';
import { quoteIdent, SqliteDb } from '../../db/sqlite';
import { removeTreeSync } from '../../util/files';
import { isReservedFilesEntry, isShortNameAlias, workspacePaths } from '../../workspace/layout';
import type { BackendApp } from '../../app/backend-app';
import type { BackendModule } from '../types';
import { narrowDirName, objectFileDirsOf, type ObjectFileDir } from './scopes';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Tables, dossiers et genres d'historique propres au poste déclarés par les modules (dédoublonnés, dans l'ordre des
 * modules). Le magasin des contenus (`CONTENTS_DIR`) n'est jamais un dossier propre au poste (§9.1 point 9, K14L-7) :
 * sa déclaration est refusée, sans la casse et sous ses alias de Windows (`isReservedFilesEntry`).
 */
export function stationDataOf(modules: readonly BackendModule[]): { tables: string[]; unservedTables: string[]; fileDirs: string[]; eventKinds: string[] } {
  const tables = new Set<string>();
  const unservedTables = new Set<string>();
  const fileDirs = new Set<string>();
  const eventKinds = new Set<string>();
  for (const m of modules) {
    for (const t of m.replication?.stationTables ?? []) tables.add(t);
    for (const t of m.replication?.unservedTables ?? []) unservedTables.add(t);
    for (const d of m.replication?.stationFileDirs ?? []) {
      if (isShortNameAlias(d)) throw new PosError('INTERNAL', `Dossier propre au poste refusé : « ${d} » : nom court de Windows (forme 8.3, \`~N\`) refusé au premier niveau de files/ (module ${m.id}).`);
      if (isReservedFilesEntry(d)) throw new PosError('INTERNAL', `Dossier propre au poste refusé : « ${d} » désigne le magasin des contenus de l’espace (module ${m.id}).`);
      fileDirs.add(d);
    }
    for (const k of m.replication?.stationEventKinds ?? []) eventKinds.add(k);
  }
  return { tables: [...tables], unservedTables: [...unservedTables], fileDirs: [...fileDirs], eventKinds: [...eventKinds] };
}

/**
 * Vrai si une ligne d'historique est propre au poste (K14L-16) : action propre au poste (`isStationEvent`) **ou** genre
 * d'entité déclaré dans `stationEventKinds`. Employé partout où l'historique est comparé (concordance, dernier
 * événement de contenu du point).
 */
export function isStationHistory(e: { action: string; entity_kind: string }, eventKinds: ReadonlySet<string>): boolean {
  return isStationEvent(e.action) || eventKinds.has(e.entity_kind);
}

export interface StationRemoval {
  /** Tables vidées (présentes dans la base) et nombre de lignes retirées. */
  tables: Record<string, number>;
  /** Dossiers de `files/` retirés (présents). */
  fileDirs: string[];
  /** Lignes d'historique propres au poste retirées de la copie (genres `stationEventKinds`), par plages sans contenu. */
  events: { count: number; ranges: { first: number; last: number; count: number }[] };
  /** Contenus du magasin de la copie retirés car désignés par aucun fichier géré (K14L-13). */
  contents: number;
  /**
   * Entrées des dossiers de fichiers d'objets (`objectFileDirs`) retirées de l'espace rejoint faute de ligne présente
   * (contexte `join` seulement : défense en profondeur face à un point qui servirait des fichiers hors portée ; tranche
   * T1 de `sync-documents`). Toujours 0 pour `initial-state` : le dossier du point garde tous ses fichiers.
   */
  objectFiles: number;
}

/**
 * Remet à NULL les colonnes propres au poste déclarées (`replication.stationColumns`) de la copie `db` (REP-IMP-4, I) :
 * à appeler dans la transaction de la copie de préparation. Rend le nombre de lignes modifiées par « table.colonne ».
 */
export function nullStationColumns(db: SqliteDb, modules: readonly BackendModule[], present: ReadonlySet<string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of modules) {
    for (const { table, column } of m.replication?.stationColumns ?? []) {
      if (!IDENT.test(table) || !IDENT.test(column)) throw new PosError('INTERNAL', `Colonne propre au poste mal nommée : ${table}.${column} (module ${m.id}).`);
      if (!present.has(table)) continue;
      if (!db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(table)})`).some((c) => c.name === column)) continue;
      out[`${table}.${column}`] = db.run(`UPDATE ${quoteIdent(table)} SET ${quoteIdent(column)} = NULL WHERE ${quoteIdent(column)} IS NOT NULL`).changes;
    }
  }
  return out;
}

/** Plages de numéros retirés : suites de lignes retirées qu'aucune ligne gardée n'interrompt (ordre des numéros). */
export function removedRanges(rows: readonly { seq: number; removed: boolean }[]): { first: number; last: number; count: number }[] {
  const out: { first: number; last: number; count: number }[] = [];
  let cur: { first: number; last: number; count: number } | null = null;
  for (const r of rows) {
    if (!r.removed) {
      cur = null;
      continue;
    }
    if (cur) {
      cur.last = r.seq;
      cur.count += 1;
    } else out.push((cur = { first: r.seq, last: r.seq, count: 1 }));
  }
  return out;
}

const SHA256_NAME = /^[0-9a-f]{64}$/;

/**
 * Vide les tables propres au poste et retire leurs dossiers de fichiers dans l'espace restauré `directory` (fermé).
 * Les clés étrangères entre tables propres au poste sont suspendues le temps du retrait, puis contrôlées : une table
 * répliquée qui pointerait vers une ligne retirée annule tout le retrait (erreur de déclaration, message exact).
 *
 * Asynchrone (chantier retraits-async, point ouvert de CORR-WIN-RETRAITS) : la base est traitée d'un seul tenant, sans
 * rendre la main (transaction et ordre des écritures inchangés), puis les dossiers propres au poste et les contenus non
 * désignés sont retirés un à un, dans le même ordre qu'avant, par `rmWithRetryAsync` : un vrai verrou n'arrête plus le
 * fil du processus principal d'Electron (`sync.join`) ni le point (premier démarrage, état réduit) pendant ses
 * reprises. `directory` est une copie jamais ouverte ni servie avant la fin de cette fonction (préparation renommée
 * ensuite, dossier de travail privé du point) : rendre la main entre deux retraits n'expose rien. Un échec final lève
 * l'erreur d'origine, comme avant ; rien de ce qui reste n'est servi.
 *
 * Contexte `join` seulement (tranche T1 de `sync-documents`, R-48 b) : les entrées des dossiers de fichiers d'objets
 * (`objectFileDirs`) sans ligne présente dans l'espace rejoint sont retirées aussi (`objectFileStrays`) — un point à jour
 * ne les sert déjà plus (`reduceToScope`) ; ce retrait ferme la fuite face à un point plus ancien. Jamais au premier
 * démarrage du point (`initial-state`) : le dossier du point garde tous ses fichiers.
 */
export async function removeStationData(directory: string, modules: readonly BackendModule[], context: 'initial-state' | 'join' = 'initial-state'): Promise<StationRemoval> {
  const { tables, unservedTables, fileDirs, eventKinds } = stationDataOf(modules);
  const objectDirs = context === 'join' ? objectFileDirsOf(modules) : [];
  for (const k of eventKinds) if (!k || k.length > 120) throw new PosError('INTERNAL', `Genre d’historique propre au poste mal nommé : ${k}.`);
  for (const t of tables) if (!IDENT.test(t)) throw new PosError('INTERNAL', `Table propre au poste mal nommée : ${t}.`);
  for (const t of unservedTables) if (!IDENT.test(t)) throw new PosError('INTERNAL', `Table non servie mal nommée : ${t}.`);
  for (const d of fileDirs) {
    if (!d || d === '.' || d === '..' || d.includes('/') || d.includes('\\') || d.includes(sep)) {
      throw new PosError('INTERNAL', `Dossier propre au poste mal nommé : ${d} (nom de premier niveau de files/ attendu).`);
    }
  }
  const paths = workspacePaths(directory);
  const out: StationRemoval = { tables: {}, fileDirs: [], events: { count: 0, ranges: [] }, contents: 0, objectFiles: 0 };
  const db = new SqliteDb(paths.db);
  let designated = new Set<string>();
  let objectKeep: ObjectFileKeep[] = [];
  try {
    const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
    db.exec('PRAGMA foreign_keys = OFF');
    db.transaction(() => {
      // Tables propres au poste, puis tables non servies (CAL-i, I1) : même geste, même transaction.
      for (const t of [...tables, ...unservedTables]) {
        if (!present.has(t)) continue;
        try {
          // Déclencheurs BEFORE DELETE encore présents dans une archive d'avant leur retrait par migration
          // (MC88-N-2, MC88-M-1) : levés puis recréés avec leur texte exact dans la même transaction, comme
          // events_no_delete ci-dessous ; les autres déclencheurs restent en place et leur refus est nommé.
          const triggers = db
            .all<{ name: string; sql: string }>(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?`, t)
            .filter((r) => /\bBEFORE\s+DELETE\b/i.test(r.sql));
          for (const tr of triggers) db.exec(`DROP TRIGGER ${quoteIdent(tr.name)}`);
          out.tables[t] = db.run(`DELETE FROM ${quoteIdent(t)}`).changes;
          for (const tr of triggers) db.exec(tr.sql);
        } catch (e) {
          if (PosError.is(e)) throw e;
          const cause = e instanceof Error ? e.message : String(e);
          throw new PosError('VALIDATION', `Retrait des données propres au poste : table ${t} refusée (${cause}).`);
        }
      }
      // Historique propre au poste d'origine (§9.1 point 8, ADK9-5) : lignes des genres déclarés retirées de cette
      // **copie** seulement ; déclencheur d'ajout seul levé puis recréé à l'identique dans la même transaction ; nombre
      // et plages gardés sans contenu dans la table reproduite de K.
      if (eventKinds.length && present.has('events')) {
        const marks = db.all<{ seq: number; kind: string }>('SELECT seq, entity_kind AS kind FROM events ORDER BY seq').map((r) => ({ seq: r.seq, removed: eventKinds.includes(r.kind) }));
        const ranges = removedRanges(marks);
        if (ranges.length) {
          const trigger = db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'events_no_delete'`)?.sql ?? null;
          if (trigger) db.exec('DROP TRIGGER events_no_delete');
          const marksPlaceholders = eventKinds.map(() => '?').join(', ');
          out.events.count = db.run(`DELETE FROM events WHERE entity_kind IN (${marksPlaceholders})`, ...eventKinds).changes;
          if (trigger) db.exec(trigger);
          out.events.ranges = ranges;
          if (!present.has('sync_station_event_ranges')) throw new PosError('VALIDATION', 'Relevé des numéros d’historique retirés absent de l’état initial (espace non migré) : retrait impossible, état initial non chargé.');
          const at = new Date().toISOString();
          for (const r of ranges) db.run('INSERT INTO sync_station_event_ranges (first_seq, last_seq, count, context, removed_at) VALUES (?, ?, ?, ?, ?)', r.first, r.last, r.count, context, at);
        }
      }
      nullStationColumns(db, modules, present);
      designated = designatedContents(db, modules, present);
      const broken = db.all<{ table: string; parent: string }>('PRAGMA foreign_key_check');
      if (broken.length) {
        const shown = [...new Set(broken.map((b) => `${b.table} → ${b.parent}`))].slice(0, 5).join(', ');
        throw new PosError('VALIDATION', `Données propres au poste liées à des données de l’espace (${shown}) : retrait impossible, état initial non chargé. Déclaration de réplication à corriger.`);
      }
    });
    db.exec('PRAGMA foreign_keys = ON');
    if (objectDirs.length) objectKeep = objectFileOwners(db, objectDirs, present);
  } finally {
    db.close();
  }
  out.fileDirs = await removeStationFileDirs(directory, fileDirs);
  // Dossiers de fichiers d'objets (contexte `join`, T1) : entrées sans ligne présente retirées, une à une.
  if (objectKeep.length) out.objectFiles = await pruneObjectFileStrays(objectFileStrays(directory, objectKeep));
  // Magasin des contenus de la copie (K14L-13) : seuls les contenus désignés par une table `managedFiles` restent ;
  // tout autre élément (contenu non désigné, dossier, nom qui n'est pas une empreinte) est retiré de la copie.
  out.contents = await pruneUndesignatedContents(directory, designated);
  return out;
}

/**
 * Retire de `files/` de la copie `directory` les dossiers propres au poste déclarés (`fileDirs`, noms contrôlés par
 * l'appelant) ; rend les noms réellement retirés, dans l'ordre de lecture.
 *
 * Retrait **étroit** (revue MC50-C-1, choix R-42 de la coordination, qui remplace la comparaison large de MC49-C-1) :
 * NFC puis casse seulement (`Recordings`, `recordingſ`, `recordıngs`), sans NFKC ni retrait d'ignorables, de points ou
 * d'espaces : un dossier de l'utilisateur qu'aucun système de fichiers ne confond avec le dossier déclaré
 * (`ｒｅｃｏｒｄｉｎｇｓ`, `ℝecordings`, `recordings` + U+FE0F, ` recordings`) reste dans l'état initial. Le magasin, lui,
 * **refuse** largement (`resolvedFilesSegment`). Reprises en cas de fichier verrouillé (antivirus, LK4-1), attentes
 * asynchrones : un dossier après l'autre, jamais en parallèle (premier échec rendu comme avant).
 */
async function removeStationFileDirs(directory: string, fileDirs: readonly string[]): Promise<string[]> {
  const files = workspacePaths(directory).files;
  const wanted = new Set(fileDirs.map(narrowDirName));
  const removed: string[] = [];
  const present = existsSync(files) ? readdirSync(files) : [];
  for (const name of present) {
    if (!wanted.has(narrowDirName(name))) continue;
    await rmWithRetryAsync(join(files, name));
    removed.push(name);
  }
  return removed;
}

/* ---------------------------------------------------- Dossiers de fichiers des objets (T1 de `sync-documents`) */

/** Entrées gardées d'un dossier de fichiers d'objets : valeurs de `idColumn` des lignes présentes dans la copie. */
export interface ObjectFileKeep {
  dir: ObjectFileDir;
  ids: ReadonlySet<string>;
}

/**
 * Noms gardés de chaque dossier d'objets, lus dans la base de la copie (lignes **présentes**, donc remises au compte
 * dans une copie réduite ou servie). Table absente de la copie : aucun nom gardé (rien ne peut désigner ses
 * fichiers). Colonne déclarée absente : erreur interne, la copie n'est pas servie (refus par défaut).
 */
export function objectFileOwners(db: { all<T>(sql: string, ...params: unknown[]): T[] }, dirs: readonly ObjectFileDir[], present: ReadonlySet<string>): ObjectFileKeep[] {
  return dirs.map((dir) => {
    const ids = new Set<string>();
    if (present.has(dir.table)) {
      const cols = db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, dir.table).map((c) => c.name);
      if (!cols.includes(dir.idColumn)) {
        throw new PosError('INTERNAL', `Dossier de fichiers d’objets « ${dir.dir} » (module ${dir.module}) : colonne « ${dir.table}.${dir.idColumn} » absente de la copie : état non servi.`);
      }
      for (const r of db.all<{ v: unknown }>(`SELECT ${quoteIdent(dir.idColumn)} AS v FROM ${quoteIdent(dir.table)}`)) if (typeof r.v === 'string' && r.v !== '') ids.add(r.v);
    }
    return { dir, ids };
  });
}

/** Entrée d'un dossier d'objets à retirer de la copie (chemin absolu, et relatif à l'espace pour les messages). */
export interface ObjectFileStray {
  path: string;
  rel: string;
}

/**
 * Entrées des dossiers d'objets de la copie `directory` qu'aucune ligne gardée ne désigne (refus par défaut) : à
 * chaque niveau de `dir`, les dossiers dont le nom correspond par comparaison étroite (NFC puis casse : un système
 * insensible à la casse les confondrait) ; un élément de ce nom qui n'est pas un vrai dossier (fichier, lien) est
 * lui-même une entrée à retirer. Dans un dossier d'objets, une entrée est gardée si son nom est exactement une valeur
 * gardée, ou le premier segment d'un dossier déclaré plus profond (`nested`). Lecture seule.
 */
export function objectFileStrays(directory: string, keep: readonly ObjectFileKeep[]): ObjectFileStray[] {
  const files = workspacePaths(directory).files;
  const out: ObjectFileStray[] = [];
  const add = (path: string) => out.push({ path, rel: `files/${relativeSegments(files, path).join('/')}` });
  for (const { dir, ids } of keep) {
    let level = [files];
    for (const segment of dir.segments) {
      const next: string[] = [];
      for (const parent of level) {
        if (!existsSync(parent)) continue;
        for (const name of readdirSync(parent)) {
          if (narrowDirName(name) !== segment) continue;
          const p = join(parent, name);
          if (lstatSync(p).isDirectory()) next.push(p);
          else add(p);
        }
      }
      level = next;
    }
    for (const abs of level) {
      for (const name of readdirSync(abs)) {
        if (ids.has(name)) {
          // Sous-dossier servi (DOC-1a) : de `<id>/`, seul `servedSubdir` part ; le reste (copie de travail d'un poste,
          // éventuellement modifiée et non enregistrée) ne quitte jamais le poste.
          const only = dir.servedSubdir;
          const inner = join(abs, name);
          if (only && lstatSync(inner).isDirectory()) {
            for (const sub of readdirSync(inner)) if (narrowDirName(sub) !== only) add(join(inner, sub));
          }
          continue;
        }
        if (dir.nested.has(narrowDirName(name))) continue;
        add(join(abs, name));
      }
    }
  }
  return out;
}

/** Segments d'un chemin sous `root` (messages seulement). */
function relativeSegments(root: string, path: string): string[] {
  return resolve(path).slice(resolve(root).length).split(sep).filter((s) => s !== '');
}

/**
 * Retire les entrées données, une à une, dans l'ordre, par `rmWithRetryAsync` (fichiers en lecture seule compris :
 * versions en 0o444 ; reprises asynchrones d'un vrai verrou, chantier retraits-async) ; le premier retrait impossible
 * lève son erreur — la copie n'est alors ni servie ni échangée. Rend le nombre d'entrées retirées.
 */
export async function pruneObjectFileStrays(strays: readonly ObjectFileStray[]): Promise<number> {
  let removed = 0;
  for (const s of strays) {
    if (!lstatSync(s.path, { throwIfNoEntry: false })) continue;
    await rmWithRetryAsync(s.path);
    removed += 1;
  }
  return removed;
}

/**
 * Fichiers d'une copie **servie par le point**, fermée et jamais ouverte (copie préparée du réalignement), qu'aucun
 * point à jour ne sert : dossiers propres au poste déclarés (retirés entiers, comparaison étroite) et entrées des
 * dossiers d'objets sans ligne présente (`objectFileStrays`). Défense en profondeur face à un point plus ancien
 * (déclarations qu'il ignore) ; les tables ne sont pas touchées. Rend le nombre d'éléments retirés.
 */
export async function pruneServedCopyFiles(directory: string, modules: readonly BackendModule[]): Promise<number> {
  const dirs = objectFileDirsOf(modules);
  let keep: ObjectFileKeep[] = [];
  if (dirs.length) {
    const db = new SqliteDb(workspacePaths(directory).db, { readOnly: true });
    try {
      const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
      keep = objectFileOwners(db, dirs, present);
    } finally {
      db.close();
    }
  }
  const stationDirs = await removeStationFileDirs(directory, stationDataOf(modules).fileDirs);
  return stationDirs.length + (await pruneObjectFileStrays(objectFileStrays(directory, keep)));
}

/**
 * Contenus du magasin de la copie (`files/.contents`) : seuls les fichiers empreinte désignés par `designated`
 * restent ; tout autre élément (contenu non désigné, dossier, nom qui n'est pas une empreinte) est retiré.
 * Exportée pour la réduction par portée de l'état initial (R-48, lot L1 : les lignes `managedFiles` retirées
 * laissent leurs contenus non désignés). Retraits un à un, dans l'ordre de lecture du dossier, par `rmWithRetryAsync`
 * (chantier retraits-async) : N contenus verrouillés passagèrement coûtent toujours leurs reprises, mais le fil n'est
 * plus gelé pendant les attentes ; le premier retrait impossible lève son erreur, comme avant.
 */
export async function pruneUndesignatedContents(directory: string, designated: ReadonlySet<string>): Promise<number> {
  const contentsDir = workspacePaths(directory).contents;
  let removed = 0;
  if (!existsSync(contentsDir)) return removed;
  for (const name of readdirSync(contentsDir)) {
    const full = join(contentsDir, name);
    if (SHA256_NAME.test(name) && designated.has(name) && lstatSync(full).isFile()) continue;
    await rmWithRetryAsync(full);
    removed += 1;
  }
  return removed;
}

/** Empreintes désignées par les lignes des tables `managedFiles` (C5) de la copie. */
export function designatedContents(db: Pick<SqliteDb, 'all'>, modules: readonly BackendModule[], present: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const m of modules) {
    for (const f of m.replication?.managedFiles ?? []) {
      if (!IDENT.test(f.table) || !IDENT.test(f.sha256Column)) throw new PosError('INTERNAL', `Déclaration de fichiers gérés mal nommée (module ${m.id}).`);
      if (!present.has(f.table)) continue;
      for (const r of db.all<{ sha: string }>(`SELECT ${quoteIdent(f.sha256Column)} AS sha FROM ${quoteIdent(f.table)}`)) if (typeof r.sha === 'string') out.add(r.sha);
    }
  }
  return out;
}

/**
 * Empreintes désignées par les lignes des tables `managedFiles` (C5) de la copie dont le **projet** (`projectColumn`)
 * est retenu par `keep` — report du magasin au réalignement (tranche T1b de `sync-documents`, R-48 ; `realign.ts`,
 * règle (b) : ligne de la copie d'origine d'un projet gardé). Option prudente, notée : une ligne sans projet (valeur
 * nulle ou non textuelle) et toute ligne d'une table déclarée sans `projectColumn` ne sont jamais retenues ici — leur
 * portée n'est pas prouvée ; seule la copie servie (`designatedContents` sur elle) peut alors désigner leur contenu.
 * Noms contrôlés comme `designatedContents` (identifiants SQL simples, cités).
 */
export function designatedContentsOfProjects(db: Pick<SqliteDb, 'all'>, modules: readonly BackendModule[], present: ReadonlySet<string>, keep: (projectId: string) => boolean): Set<string> {
  const out = new Set<string>();
  for (const m of modules) {
    for (const f of m.replication?.managedFiles ?? []) {
      if (!IDENT.test(f.table) || !IDENT.test(f.sha256Column)) throw new PosError('INTERNAL', `Déclaration de fichiers gérés mal nommée (module ${m.id}).`);
      if (f.projectColumn === undefined || !present.has(f.table)) continue;
      if (!IDENT.test(f.projectColumn)) throw new PosError('INTERNAL', `Déclaration de fichiers gérés mal nommée (module ${m.id}).`);
      for (const r of db.all<{ sha: unknown; project: unknown }>(`SELECT ${quoteIdent(f.sha256Column)} AS sha, ${quoteIdent(f.projectColumn)} AS project FROM ${quoteIdent(f.table)}`)) {
        if (typeof r.sha === 'string' && typeof r.project === 'string' && keep(r.project)) out.add(r.sha);
      }
    }
  }
  return out;
}

/** Dossier de préparation, voisin de la cible (même volume : renommage atomique), nom fixe (reprise après un arrêt). */
export function preparationDirOf(directory: string): string {
  const target = resolve(directory);
  return join(dirname(target), `.${basename(target)}.preparation-pos`);
}

/** Dossier de retrait du réalignement (R-48, L2-c) : la copie courante y est mise de côté pendant l'échange, nom fixe. */
export function retiredDirOf(directory: string): string {
  const target = resolve(directory);
  return join(dirname(target), `.${basename(target)}.realign-ancien`);
}

/** Erreurs d'un fichier verrouillé par un autre programme (antivirus, indexation), passagères le plus souvent. */
const LOCKED = new Set(['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY']);
const codeOf = (e: unknown) => (e as { code?: string }).code ?? '';
const ATTEMPTS = 8;
const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Suppression (fichier, lien ou dossier entier) avec reprises en cas de verrou passager (revue LK5-3, Q6 : reprises
 * visibles et testées). Exportée pour la reprise des reliquats du réalignement (`recoverRealignResidues` : préparation,
 * copie mise de côté), seul appelant synchrone restant.
 *
 * Retrait par `removeTreeSync` (util/files) et non plus par `rmSync` (constat B2 de l'audit du 2026-10-16) :
 * - établi sur Windows réel (recette du 2026-10-15, export XLSB) : dans le processus principal d'Electron et dans le
 *   point (même binaire, `ELECTRON_RUN_AS_NODE=1`), `rmSync` refuse en EPERM un fichier à l'attribut lecture seule ; or
 *   les copies retirées ici en portent toujours (contenus du magasin en 0o400, versions en 0o444) ;
 * - vérifié sous Linux, ce `rmSync` imité (tests/unit/station-rm-lecture-seule.test.ts,
 *   tests/integration/sync-station-lecture-seule.test.ts) : l'ancien retrait prenait ce refus pour un verrou — 8 essais,
 *   1,4 s mesurées de thread bloqué, puis l'erreur : copie de l'espace laissée dans `.<espace>.realign-ancien` et
 *   réalignement suivant refusé (« Erreur interne… (EPERM…) »), préparation laissée et message « verrouillé par un autre
 *   programme » faux au premier démarrage du point, état réduit refusé par le point (HTTP 500) à la jonction ;
 * - lu dans les sources (`deps/uv/src/win/fs.c` de Node 24.21.0), non exécuté sous Windows : `unlinkSync`/`rmdirSync`
 *   passent par libuv, dont l'effacement ignore l'attribut lecture seule — un fichier en lecture seule n'est plus un
 *   refus, donc plus jamais pris pour un verrou. Liens retirés eux-mêmes, jamais suivis.
 * Les reprises restent pour les vrais verrous (`LOCKED`) : attente synchrone (`Atomics.wait`, 1,4 s au plus, fil
 * bloqué), réservée aux appelants synchrones — `recoverRealignResidues` seul (ouverture d'un espace, `onSessionOpen`, et
 * démarrage) ; tout autre appelant emploie `rmWithRetryAsync` (mêmes reprises, attentes par `setTimeout`), dont
 * `removeStationData`, `pruneUndesignatedContents` et `reduceToScope` depuis le chantier retraits-async.
 * L'échec final est écrit sur la sortie d'erreur du poste ou du point (`console.error` ; aucun fichier journal : le point ne
 * garde que les 4 derniers Ko de sa sortie d'erreur ; le chemin peut garder une copie des données de l'espace ; plusieurs
 * appelants l'avalent et le reprennent plus tard), puis l'erreur système d'origine est levée telle quelle.
 */
export function rmWithRetry(path: string): void {
  for (let attempt = 1; ; attempt++) {
    try {
      removeTreeSync(path);
      return;
    } catch (e) {
      if (attempt >= ATTEMPTS || !LOCKED.has(codeOf(e))) throw noteLeftover(e, path, attempt);
      sleepSync(50 * attempt);
    }
  }
}

/**
 * Même retrait, mêmes reprises (`ATTEMPTS`, `LOCKED`, 50 ms × n) et même trace finale que `rmWithRetry`, attentes
 * asynchrones (`setTimeout`) : pour les appelants asynchrones (`restoreWithoutStationData`, réalignement de
 * `realign.ts` — relecture ro-sync-station — ; `removeStationData`, `pruneUndesignatedContents`, `reduceToScope` —
 * chantier retraits-async), qui ne gèlent ainsi pas le fil du processus principal d'Electron ni du point pendant les
 * reprises d'un vrai verrou. Chaque essai reste un retrait synchrone (`removeTreeSync`) : seules les attentes rendent la
 * main.
 */
export async function rmWithRetryAsync(path: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      removeTreeSync(path);
      return;
    } catch (e) {
      if (attempt >= ATTEMPTS || !LOCKED.has(codeOf(e))) throw noteLeftover(e, path, attempt);
      await new Promise((r) => setTimeout(r, 50 * attempt));
    }
  }
}

/** Trace de l'échec final d'un retrait (sortie d'erreur du poste ou du point), puis l'erreur d'origine, inchangée. */
function noteLeftover(e: unknown, path: string, attempts: number): unknown {
  const code = codeOf(e) || 'erreur inconnue';
  console.error(`[sync] Retrait impossible après ${attempts} essai${attempts > 1 ? 's' : ''} (${code}) : ${path} reste sur le disque (copie possible de données de l’espace, jamais servie) ; nouvel essai au prochain passage, ou à retirer à la main.`);
  return e;
}

/**
 * Renommage avec reprises en cas de verrou passager ; exportée pour l'échange du réalignement (R-48, lot L2-c :
 * dossier courant mis de côté, copie préparée renommée à sa place, même volume → opération atomique par renommage).
 */
export async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (e) {
      if (attempt >= ATTEMPTS || !LOCKED.has(codeOf(e))) throw e;
      await new Promise((r) => setTimeout(r, 50 * attempt));
    }
  }
}

/** Même reprise, synchrone : reprise des reliquats de réalignement à l'ouverture de l'espace (L2-g). */
export function renameSyncWithRetry(from: string, to: string): void {
  for (let attempt = 1; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (e) {
      if (attempt >= ATTEMPTS || !LOCKED.has(codeOf(e))) throw e;
      sleepSync(50 * attempt);
    }
  }
}

/**
 * Message exact d'un échec (revues LK5-2, LK6-5) : étape nommée, fichier verrouillé, rien de créé **dans le dossier
 * choisi**, nouvel essai possible. Réservé aux codes `LOCKED` qui ont résisté aux reprises : un fichier en lecture
 * seule n'en produit plus (`rmWithRetry`), un dossier choisi qui n'est pas vide non plus (`occupiedTargetError`) ; le
 * message ne nomme donc plus un antivirus à leur place.
 */
function lockedError(e: unknown, what: string): PosError {
  const detail = (e as { path?: string }).path ? ` (${basename((e as { path: string }).path)})` : '';
  return new PosError(
    'UNSUPPORTED',
    `${what} impossible : un fichier est verrouillé par un autre programme (antivirus ou indexation ?)${detail}. Rien n’a été créé dans le dossier choisi ; réessayez dans un moment.`,
  );
}

/** Étape du renommage de la préparation en dossier choisi (retrait du dossier choisi vide, puis renommage). */
const RENAME_STEP = 'Renommage de l’espace préparé';
/** Refus d'un dossier qui n'est pas vide (`rmdir`, renommage vers un dossier occupé) : les deux codes de POSIX. */
const NOT_EMPTY = new Set(['ENOTEMPTY', 'EEXIST']);

/**
 * Dossier choisi qui n'est pas vide au renommage (relecture ro-sync-station) : un élément y a été ajouté pendant la
 * préparation (ou le dossier, retiré, a été recréé et rempli avant le renommage), et `rmdirSync(target)` ou le
 * renommage échoue — en ENOTEMPTY (ou EEXIST) sous POSIX comme sous Windows pour `rmdir`, en EPERM sous Windows pour un
 * renommage vers un dossier existant (hypothèse, non exécutée sous Windows). Ces codes, sauf EEXIST, sont aussi ceux de
 * `LOCKED` : hypothèse, non vérifiée (sémantique d'effacement classique de NTFS ; libuv emploie la sémantique POSIX, où le
 * nom disparaît aussitôt), un élément en effacement en attente tenu par un antivirus pourrait rendre « non vide » un
 * dossier qui paraît vide. Le cas n'est donc retenu que si le dossier choisi montre des éléments, après les reprises (inchangées) :
 * message exact, sans antivirus ; un dossier qui paraît vide garde le message du verrou (`lockedError`). `null` : pas
 * ce cas.
 */
function occupiedTargetError(e: unknown, target: string): PosError | null {
  const code = codeOf(e);
  if (!NOT_EMPTY.has(code) && !LOCKED.has(code)) return null;
  let entries: string[];
  try {
    entries = readdirSync(target);
  } catch {
    return null;
  }
  if (!entries.length) return null;
  const shown = `${entries
    .slice(0, 3)
    .map((name) => `« ${name} »`)
    .join(', ')}${entries.length > 3 ? '…' : ''}`;
  return new PosError(
    'WORKSPACE_EXISTS',
    `${RENAME_STEP} impossible : le dossier choisi n’est pas vide, il contient ${shown}. Rien n’a été créé dans le dossier choisi ; choisissez un dossier vide ou un nouveau dossier, puis réessayez.`,
    { directory: target },
  );
}

/**
 * Préparation restée sur le disque après un échec (copie de l'état, à côté du dossier choisi) : dite dans le message,
 * comme le contrat `withLeftoverNotice` de `util/files.ts` (`runInWorkDirectory`). L'erreur d'origine n'est jamais
 * masquée : une `PosError` garde son code et ses détails, son message suivi de l'avertissement ; toute autre erreur
 * (erreur système brute hors `LOCKED` : ENOSPC, EIO…) devient `INTERNAL` (« Erreur interne inattendue », avertissement,
 * code système seul en détail comme à la frontière de l'API, erreur d'origine en `cause` pour la sortie d'erreur).
 * Aucune préparation laissée sans avertissement dans le message (relecture ro-sync-station).
 */
function withPreparationLeftover(e: unknown, prep: string): PosError {
  const notice = `Une copie préparée de l’état reste dans ${prep} (retrait impossible) : elle sera retirée au prochain essai, ou supprimez-la.`;
  if (PosError.is(e)) return new PosError(e.code, `${e.message} ${notice}`, e.details);
  const code = (e as { code?: unknown } | null)?.code;
  const error = new PosError('INTERNAL', `Erreur interne inattendue. ${notice}`, typeof code === 'string' && code !== '' ? { systemCode: code } : undefined);
  return Object.assign(error, { cause: e });
}

/**
 * Restauration **sans** les données propres au poste, atomique vis-à-vis de la cible (revue LK4-1) : l'archive est
 * restaurée dans un dossier de préparation, les données propres au poste y sont retirées, puis le dossier est renommé
 * en `directory`. Un échec ou un arrêt entre deux étapes ne laisse jamais la cible avec ces données : au plus un
 * dossier de préparation, retiré au prochain essai. `directory` doit être absent ou vide.
 */
export async function restoreWithoutStationData(
  app: BackendApp,
  archive: string,
  directory: string,
  modules: readonly BackendModule[],
  context: 'initial-state' | 'join' = 'initial-state',
  documentsFolderPath?: string,
): Promise<StationRemoval> {
  const target = resolve(directory);
  const prep = preparationDirOf(target);
  try {
    // Préparation d'un essai interrompu (contenus restaurés en 0o400) : retirée sans bloquer le processus.
    if (existsSync(prep)) await rmWithRetryAsync(prep);
  } catch (e) {
    throw withPreparationLeftover(LOCKED.has(codeOf(e)) ? lockedError(e, 'Nettoyage d’une préparation interrompue') : e, prep);
  }
  let step = 'Restauration de l’état';
  const hadEmptyTarget = existsSync(target);
  try {
    await app.call('backup.restore', { path: archive, directory: prep, ...(documentsFolderPath !== undefined ? { documentsFolderPath } : {}) });
    step = 'Retrait des données propres au poste';
    const removed = await removeStationData(prep, modules, context);
    step = RENAME_STEP;
    if (existsSync(target)) rmdirSync(target); // vide, vérifié par l'appelant ; échoue s'il ne l'est plus
    await renameWithRetry(prep, target);
    return removed;
  } catch (e) {
    // Préparation jamais servie (LK5-5) : retirée sans bloquer le processus ; un reste est dit (message, journal) et
    // retiré au prochain essai. Son échec ne masque jamais l'erreur d'origine.
    const leftover = await rmWithRetryAsync(prep).then(
      () => false,
      () => true,
    );
    // Le dossier vide choisi par la personne est rendu tel quel (revue LK6-b4).
    if (hadEmptyTarget && !existsSync(target)) mkdirSync(target, { recursive: true });
    // Dossier choisi occupé (refus du retrait ou du renommage, éléments visibles) : message exact, jamais celui d'un verrou.
    const occupied = !PosError.is(e) && step === RENAME_STEP ? occupiedTargetError(e, target) : null;
    const err = occupied ?? (!PosError.is(e) && LOCKED.has(codeOf(e)) ? lockedError(e, step) : e);
    throw leftover ? withPreparationLeftover(err, prep) : err;
  }
}

/**
 * Plage de numéros d'historique retirée d'une copie (lot K-14, §9.1 point 8 ; R-48 lot L1 : contexte `scope`
 * ajouté par la migration `sync.0011_scope_ranges`).
 */
export interface RetiredStationEventRange {
  first: number;
  last: number;
  count: number;
  /**
   * `initial-state` : préparation de l'état initial par le point ; `join` : espace rejoint après `sync.join` ;
   * `scope` : lignes hors de la portée du compte, retirées de l'état initial réduit (R-48, lot L1) ;
   * `realign` : lignes propres au poste **ajoutées** à la copie préparée au réalignement (R-48, lot L2-c, §B.1/C-6 :
   * nouveaux numéros en fin d'historique, ordre préservé, plage relevée — `sync.0013_realign_ranges`).
   */
  context: 'initial-state' | 'join' | 'scope' | 'realign';
  /** Projet des lignes retirées : posé pour le contexte `scope` seulement ; absent sinon et avant `sync.0011`. */
  projectId?: string;
  removedAt: string;
}

/**
 * Relevé des numéros d'historique retirés (K14L-2), sans contenu, dans l'ordre : lu par le contrôle d'intégrité du
 * journal (`src/backend/modules/backup/audit.ts`, coordination), qui dit « lignes propres au poste d'origine retirées
 * (R-35, Q3) » au lieu d'une lacune. Vide si l'espace n'a pas encore la table (espace non migré) ; toute autre erreur
 * de lecture remonte (jamais des lacunes inventées). `project_id` n'existe qu'après `sync.0011` : lecture par
 * `SELECT *`, tolérante à l'ancienne forme.
 */
export function retiredStationEventRanges(db: { all<T>(sql: string, ...params: unknown[]): T[] }): RetiredStationEventRange[] {
  try {
    return db
      .all<{ first_seq: number; last_seq: number; count: number; context: RetiredStationEventRange['context']; project_id?: string | null; removed_at: string }>(
        'SELECT * FROM sync_station_event_ranges ORDER BY seq',
      )
      .map((r) => ({ first: r.first_seq, last: r.last_seq, count: r.count, context: r.context, ...(r.project_id != null ? { projectId: r.project_id } : {}), removedAt: r.removed_at }));
  } catch (e) {
    // Revue MC31-K14C-11 : `[]` seulement si la table manque (espace non migré) ; toute autre erreur remonte.
    if (e instanceof Error && /no such table/i.test(e.message)) return [];
    throw e;
  }
}

/**
 * Reconstruction de `sync_station_event_ranges` admettant le contexte `realign` (R-48, lot L2-c, migration
 * `sync.0013_realign_ranges`) : SQLite ne modifie pas un CHECK — même geste que `sync.0011_scope_ranges`. Idempotent
 * (rien si le contexte est déjà admis ou si la table est absente) : employée par la migration **et** par le report
 * du réalignement, dans la copie préparée jamais ouverte — une archive du point peut ne pas encore porter
 * `sync.0011` : `project_id` est alors ajouté par la même reconstruction (NULL pour les plages existantes).
 */
export function upgradeStationRangesForRealign(db: { get<T>(sql: string, ...params: unknown[]): T | undefined; all<T>(sql: string, ...params: unknown[]): T[]; exec(sql: string): void }): void {
  const ddl = db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sync_station_event_ranges'`)?.sql;
  if (ddl === undefined || ddl.includes("'realign'")) return;
  const hasProject = db.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_station_event_ranges')`).some((c) => c.name === 'project_id');
  db.exec(`
    CREATE TABLE sync_station_event_ranges_v3 (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      first_seq INTEGER NOT NULL,
      last_seq INTEGER NOT NULL,
      count INTEGER NOT NULL CHECK (count >= 1),
      context TEXT NOT NULL CHECK (context IN ('initial-state', 'join', 'scope', 'realign')),
      project_id TEXT,
      removed_at TEXT NOT NULL,
      CHECK (first_seq <= last_seq)
    );
    INSERT INTO sync_station_event_ranges_v3 (seq, first_seq, last_seq, count, context, project_id, removed_at)
      SELECT seq, first_seq, last_seq, count, context, ${hasProject ? 'project_id' : 'NULL'}, removed_at FROM sync_station_event_ranges;
    DROP TABLE sync_station_event_ranges;
    ALTER TABLE sync_station_event_ranges_v3 RENAME TO sync_station_event_ranges;
  `);
}
