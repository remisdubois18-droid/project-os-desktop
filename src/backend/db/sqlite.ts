/**
 * Adaptateur SQLite (port `Db`). Implémentation : `better-sqlite3-multiple-ciphers` (SQLite 3 et SQLite3 Multiple Ciphers,
 * licence MIT), binaire N-API précompilé pour Windows, macOS et Linux, indépendant de la version d'Electron. Choisi pour
 * le chiffrement au repos de la base de l'espace (constat SEC-01 de l'audit du 2026-12-11, décision D-315) : schéma
 * compatible SQLCipher 4 (AES-256 par page, authentifiée par HMAC-SHA512), clé brute de 256 bits, jamais une phrase.
 * Une base ouverte sans clé, ou avec une autre clé, est illisible (« file is not a database »).
 *
 * Seul moteur de base du logiciel depuis D-342 (US-014, constat ARCH-02 de l'audit) : le module `node:sqlite` de Node, encore
 * expérimental, n'est plus employé nulle part, et son import est refusé par `npm run lint:boundaries`.
 *
 * Le module natif est chargé depuis le chemin réglé par `configureSqliteBinding` (processus principal : ressources de
 * l'installateur ou `node_modules` en développement) ; sans réglage (essais sous Node), depuis le paquet installé.
 * Les erreurs du moteur sont rendues telles quelles (`SqliteError`) : `code` porte le nom du code de résultat étendu de
 * SQLite (`SQLITE_CANTOPEN`, `SQLITE_IOERR_WRITE`, `SQLITE_NOTADB`…), lu par `workspace/fs-failure.ts`.
 */
import { closeSync, copyFileSync, fsyncSync, openSync, renameSync, rmSync } from 'node:fs';
import Database from 'better-sqlite3-multiple-ciphers';
import { PosError } from '../../core/contracts/errors';

type NativeDb = Database.Database;
type NativeStatement = Database.Statement<unknown[], unknown>;

/** Clé de chiffrement d'une base : exactement 32 octets aléatoires (AES-256). */
export const DB_KEY_BYTES = 32;

let bindingPath: string | null = null;

/** Chemin du module natif de SQLite (`*.node`), réglé une fois par le processus principal avant toute ouverture. */
export function configureSqliteBinding(path: string | null): void {
  bindingPath = path;
}

/** Chemin réglé, à redonner à un programme à part (`apart.ts`). */
export const sqliteBinding = (): string | null => bindingPath;

export type SqlValue = string | number | bigint | null | Uint8Array;
export type Row = Record<string, SqlValue>;

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface Db {
  exec(sql: string): void;
  run(sql: string, ...params: unknown[]): RunResult;
  get<T = Row>(sql: string, ...params: unknown[]): T | undefined;
  all<T = Row>(sql: string, ...params: unknown[]): T[];
  /**
   * Exécute `fn` dans une transaction ; un appel imbriqué ouvre un SAVEPOINT (CH-80, constat D-10) : son
   * échec annule ses seules écritures quand l'appelant rattrape l'erreur, au lieu d'être un passage à
   * vide qui laisserait croire qu'une annulation partielle n'a pas eu lieu.
   */
  transaction<T>(fn: () => T): T;
  /**
   * Transaction de premier niveau tenue **ouverte entre plusieurs appels** (lot atomique, audit du 2026-12-11, DATA-01) :
   * `begin` ouvre (refus si une transaction est déjà ouverte), chaque `transaction` faite ensuite devient un SAVEPOINT,
   * `commit` valide le tout, `rollback` annule le tout. Un arrêt du processus avant `commit` laisse la base telle
   * qu'avant `begin` (annulation par SQLite à la réouverture).
   */
  begin(): void;
  commit(): void;
  rollback(): void;
  /**
   * Génération de la connexion (PERF-N03) : augmente à chaque annulation (ROLLBACK, ROLLBACK TO, transaction ou lot
   * annulés) et doit augmenter à chaque réouverture de la connexion native. Ni l'une ni l'autre n'est vue par
   * `total_changes()` ou `PRAGMA data_version` (remis à zéro par une réouverture) : un résultat gardé la compte dans sa marque.
   */
  readonly generation: number;
  /** Écritures de la seule base temporaire (index de recherche) : aucune donnée ne change, elles ne comptent pas dans `dbStamp`. */
  temporary(fn: () => void): void;
  /** Lignes écrites par `temporary`. */
  readonly temporaryChanges: number;
  readonly inTransaction: boolean;
  readonly path: string;
  /**
   * Ouvre une autre base avec la clé de celle-ci (D-315) : instantané `VACUUM INTO` d'une base chiffrée, qui l'est avec
   * la même clé. Base en clair : ouverte sans clé.
   */
  openWithSameKey(path: string, options?: { readOnly?: boolean }): Db;
  /** Clé du moment, retenue pour une copie de cette base : un changement de clé survenu depuis n'empêche pas d'ouvrir la copie. */
  holdKey(): HeldKey;
  close(): void;
}

/** Clé d'une base, à employer sans la garder ni l'écrire. */
export interface HeldKey {
  open(path: string, options?: { readOnly?: boolean }): Db;
  /** Remet la clé à un programme à part (`apart.ts`) ; `null` : base en clair. */
  give<T>(use: (key: Uint8Array | null) => T): T;
}

/** Contrôle complet du fichier de la base ; refuse une base endommagée. */
export function requireSoundDatabase(db: Db): void {
  const r = db.get<{ quick_check: string }>('PRAGMA quick_check');
  if (r?.quick_check !== 'ok') throw new Error(r?.quick_check ?? 'contrôle impossible');
}

/**
 * Marque de l'état d'une base : `total_changes()` compte toute ligne écrite par cette connexion (même dans une transaction annulée :
 * l'invalidation est alors seulement superflue) ; `PRAGMA data_version` change dès qu'une autre connexion a validé une écriture ; la
 * génération, à chaque annulation ou réouverture. Les écritures de la base temporaire (`temporary`) sont décomptées. Marque
 * identique = aucune donnée changée.
 */
export function dbStamp(db: Db): string {
  const changes = db.get<{ n: number }>('SELECT total_changes() AS n')?.n ?? -1;
  const version = db.get<{ data_version: number }>('PRAGMA data_version')?.data_version ?? -1;
  return `${changes - db.temporaryChanges}:${version}:${db.generation}`;
}

/**
 * Identifiant SQL cité (CH-80, constat D-1) : encadré de guillemets, tout guillemet interne doublé —
 * forme qui ne peut jamais rompre la chaîne ni s'interpréter comme mot-clé. À employer pour tout nom
 * interpolé dans le SQL dynamique (tables ou colonnes venant d'une introspection ou d'une déclaration
 * de module : un nom hostile comme `x" WHERE 1=1;--` devient un identifiant ordinaire, jamais du SQL).
 */
export function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/**
 * Paramètres numérotés (`?1`, `?2`…), employés par des requêtes qui citent deux fois une même valeur : le moteur les
 * traite comme des noms et refuserait des valeurs passées par position. L'instruction est réécrite avec des noms (`@p1`, `@p2`…) hors des chaînes, identifiants entre guillemets et
 * commentaires ; `numbered` liste les numéros employés. Le mélange `?` et `?N` est refusé (aucune requête n'en fait).
 */
function numberedParameters(sql: string): { sql: string; numbered: number[] } | null {
  let out = '';
  let i = 0;
  const used = new Set<number>();
  let anonymous = false;
  while (i < sql.length) {
    const c = sql[i]!;
    if (c === "'" || c === '"' || c === '`' || c === '[') {
      const close = c === '[' ? ']' : c;
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === close) {
          if (close !== ']' && sql[j + 1] === close) j += 2;
          else break;
        } else j++;
      }
      out += sql.slice(i, j + 1);
      i = j + 1;
    } else if (c === '-' && sql[i + 1] === '-') {
      const j = sql.indexOf('\n', i);
      const end = j < 0 ? sql.length : j;
      out += sql.slice(i, end);
      i = end;
    } else if (c === '/' && sql[i + 1] === '*') {
      const j = sql.indexOf('*/', i + 2);
      const end = j < 0 ? sql.length : j + 2;
      out += sql.slice(i, end);
      i = end;
    } else if (c === '?') {
      const m = /^\?(\d+)/.exec(sql.slice(i));
      if (m) {
        used.add(Number(m[1]));
        out += `@p${Number(m[1])}`;
        i += m[0].length;
      } else {
        anonymous = true;
        out += c;
        i++;
      }
    } else {
      out += c;
      i++;
    }
  }
  if (used.size === 0) return null;
  if (anonymous) throw new TypeError('Paramètres « ? » et « ?N » mêlés dans une même instruction : non pris en charge.');
  return { sql: out, numbered: [...used] };
}

/**
 * Entiers lus : le moteur les rend en `bigint` (`safeIntegers`), convertis ici en nombres. Au-delà de ±2^53, refus
 * `ERR_OUT_OF_RANGE` (lu par `projectfile/select.ts`) : jamais d'arrondi silencieux.
 */
function safeRow<T>(row: T): T {
  if (row === null || typeof row !== 'object') return row;
  const r = row as Record<string, unknown>;
  for (const k in r) {
    const v = r[k];
    if (typeof v === 'bigint') {
      if (v > BigInt(Number.MAX_SAFE_INTEGER) || v < BigInt(Number.MIN_SAFE_INTEGER)) {
        throw Object.assign(new RangeError(`Valeur entière hors de ±2^53 dans la colonne « ${k} » : ${v}`), { code: 'ERR_OUT_OF_RANGE' });
      }
      r[k] = Number(v);
    }
  }
  return row;
}

function bind(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'string' || typeof p === 'number' || typeof p === 'bigint' || p instanceof Uint8Array) return p;
    throw new TypeError(`Valeur SQL non prise en charge : ${typeof p}`);
  });
}

export interface SqliteOpenOptions {
  readOnly?: boolean;
  /**
   * Clé de la base (32 octets) : la base est chiffrée (schéma SQLCipher 4, D-315). Absente : base en clair (bases en
   * mémoire, bases de travail des essais). Une clé fausse, ou une base chiffrée ouverte sans clé, rend une erreur
   * `SQLITE_NOTADB` à l'ouverture, jamais plus tard.
   */
  key?: Uint8Array;
}

/** Applique la clé `key` à une connexion tout juste ouverte, avant toute lecture (schéma SQLCipher 4, clé brute). */
function applyKey(db: NativeDb, key: Uint8Array): void {
  if (key.length !== DB_KEY_BYTES) throw new TypeError('La clé d’une base doit faire 32 octets.');
  db.pragma("cipher = 'sqlcipher'");
  db.pragma('legacy = 4');
  db.pragma(`key = "x'${Buffer.from(key).toString('hex')}'"`);
  // Tables et index temporaires (tris volumineux) gardés en mémoire : SQLite3MC ne chiffre pas les fichiers temporaires.
  db.pragma('temp_store = MEMORY');
}

/**
 * Chiffre une base en clair avec `key` (D-315), pour la conversion d'un espace créé avant le chiffrement. La base ne doit
 * être ouverte par aucune autre connexion ; elle doit être en journal classique (jamais WAL).
 *
 * Jamais en place (revue indépendante, B1) : un arrêt pendant `PRAGMA rekey` laissait un en-tête déjà chiffré et un
 * journal de reprise en clair, base alors illisible par le logiciel. Ici : la base est d'abord ouverte en clair (un journal
 * de reprise laissé par un arrêt est rejoué par SQLite), copiée à côté, la copie est chiffrée, contrôlée, mise sur disque,
 * puis remplace la base par un renommage. Un arrêt avant le renommage laisse la base en clair intacte (conversion refaite
 * à la prochaine ouverture, copie abandonnée retirée) ; après, la base est chiffrée.
 */
export function encryptPlainDatabase(path: string, key: Uint8Array): void {
  if (key.length !== DB_KEY_BYTES) throw new TypeError('La clé d’une base doit faire 32 octets.');
  const options = bindingPath ? { nativeBinding: bindingPath, fileMustExist: true } : { fileMustExist: true };
  const temp = `${path}.chiffrement`;
  for (const f of [temp, `${temp}-journal`]) rmSync(f, { force: true });
  const plain = new Database(path, options);
  try {
    // Lecture complète : rejoue un journal de reprise éventuel et vérifie que la base est saine avant de la copier.
    const check = plain.pragma('quick_check', { simple: true });
    if (check !== 'ok') throw Object.assign(new Error(`Base en clair endommagée : ${String(check)}`), { name: 'SqliteError', code: 'SQLITE_CORRUPT' });
  } finally {
    plain.close();
  }
  copyFileSync(path, temp);
  try {
    const db = new Database(temp, options);
    try {
      db.pragma("cipher = 'sqlcipher'");
      db.pragma('legacy = 4');
      db.pragma(`rekey = "x'${Buffer.from(key).toString('hex')}'"`);
    } finally {
      db.close();
    }
    // La copie chiffrée s'ouvre avec la clé et est saine, avant de remplacer quoi que ce soit.
    const check = new SqliteDb(temp, { key });
    try {
      if (check.get<{ quick_check: string }>('PRAGMA quick_check')?.quick_check !== 'ok') throw new Error('Copie chiffrée invalide.');
    } finally {
      check.close();
    }
    const fd = openSync(temp, 'r+');
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    rmSync(`${path}-journal`, { force: true });
    renameSync(temp, path);
  } catch (e) {
    for (const f of [temp, `${temp}-journal`]) rmSync(f, { force: true });
    throw e;
  }
}

/**
 * Vrai si le fichier `path` est une base SQLite **en clair** (en-tête « SQLite format 3 ») ; faux pour une base
 * chiffrée, dont les 16 premiers octets sont un sel aléatoire.
 */
export function isPlainDatabaseHeader(header: Uint8Array): boolean {
  return Buffer.from(header.subarray(0, 16)).toString('latin1') === 'SQLite format 3\0';
}

export class SqliteDb implements Db {
  private db: NativeDb;
  private readonly cache = new Map<string, NativeStatement>();
  private readonly numbered = new WeakMap<NativeStatement, number[]>();
  private depth = 0;
  private spCounter = 0;
  /**
   * Transaction de premier niveau annulée par SQLite lui-même (disque plein, erreur d'E/S…) pendant qu'elle était tenue ouverte
   * (`begin`) : toute écriture suivante est refusée jusqu'à `rollback`, au lieu de s'enregistrer seule hors du lot (D-314).
   */
  private broken = false;
  readonly path: string;
  /** Clé de la base (copie), gardée pour ouvrir ses instantanés ; jamais exposée. */
  #key: Buffer | undefined;

  constructor(path: string, options: SqliteOpenOptions = {}) {
    this.path = path;
    this.#key = options.key ? Buffer.from(options.key) : undefined;
    this.db = SqliteDb.openNative(path, options);
  }

  /** Connexion native ouverte sur `path`, clé appliquée et contrôlée, réglages posés ; fermée si l'ouverture échoue. */
  private static openNative(path: string, options: SqliteOpenOptions): NativeDb {
    const readonly = options.readOnly ?? false;
    let db: NativeDb;
    // Une base absente est créée, sauf en lecture seule (refus `SQLITE_CANTOPEN`, « unable to open database file »).
    try {
      db = new Database(path, { readonly, fileMustExist: readonly, ...(bindingPath ? { nativeBinding: bindingPath } : {}) });
    } catch (e) {
      // Module natif absent ou refusé par le système : défaut de l'installation, jamais présenté comme une base endommagée.
      const code = (e as { code?: unknown }).code;
      if (code === 'MODULE_NOT_FOUND' || code === 'ERR_DLOPEN_FAILED') {
        throw new PosError('INTERNAL', 'Le moteur de base de données du logiciel est absent ou endommagé : réinstallez Project OS.', { message: e instanceof Error ? e.message : String(e) });
      }
      throw e;
    }
    try {
      if (options.key) {
        applyKey(db, options.key);
        // Clé contrôlée dès l'ouverture : une clé fausse rend SQLITE_NOTADB ici, jamais à la première requête.
        db.prepare('SELECT count(*) FROM sqlite_master').get();
      }
      db.exec('PRAGMA foreign_keys = ON');
      // D-843 : le texte d'une base n'est pas cru sur parole. (Le mode défensif, lui, est toujours posé par better-sqlite3.)
      db.exec('PRAGMA trusted_schema = OFF');
      db.exec('PRAGMA busy_timeout = 5000');
      // Pages gardées en mémoire (D-665) : 64 Mio au lieu de 16. Une page relue sur le disque est aussi déchiffrée. La mémoire n'est
      // prise qu'à mesure des lectures : une petite base n'en consomme pas plus.
      db.exec('PRAGMA cache_size = -65536');
      if (!readonly) {
        // Journal classique : robuste sur partages réseau et simple à sauvegarder ; synchronous FULL privilégie la durabilité sur la
        // vitesse. Fin d'un geste : le journal est vidé puis attendu sur le disque (D-842). Le retirer, comme avant, n'attendait rien : après une
        // coupure de courant, il pouvait revenir et faire annuler les derniers gestes, pourtant confirmés à l'écran.
        db.exec('PRAGMA journal_mode = TRUNCATE');
        db.exec('PRAGMA synchronous = FULL');
        // Effacement sécurisé : le contenu supprimé ou remplacé est écrasé par des zéros dans le fichier, et non laissé
        // lisible dans les pages libérées (conservation appliquée, R-31 ; revue de la mission 2 de M, M2-M-1).
        db.exec('PRAGMA secure_delete = ON');
      }
    } catch (error) {
      // Le constructeur peut échouer sur une base endommagée : aucun appelant ne possède alors
      // cette connexion. La fermer ici libère immédiatement le fichier, notamment sous Windows.
      db.close();
      throw error;
    }
    return db;
  }

  /** Ferme la connexion et retire son journal vide (D-842) : fermé, un Espace de travail garde les mêmes fichiers qu'avant. */
  private static closeNative(db: NativeDb): void {
    if (!db.readonly && !db.memory) {
      try {
        db.pragma('busy_timeout = 0');
        db.pragma('journal_mode = DELETE');
      } catch {
        /* base tenue ou injoignable : un journal vide reste, sans effet */
      }
    }
    db.close();
  }

  /**
   * Remplace le fichier de la base ouverte par `source` — la même base, chiffrée par la clé neuve `key` — puis rouvre la
   * connexion avec cette clé (D-396, renouvellement de la clé de l'espace, constat SEC-N09). Hors transaction seulement.
   * Le renommage est le point de bascule : s'il est refusé (fichier retenu sous Windows), la connexion est rouverte sur la
   * base d'avant, avec sa clé, et l'erreur est rendue. Ceux qui tiennent cet objet (session, modules) n'ont rien à refaire.
   */
  replaceFile(source: string, key: Uint8Array): void {
    if (this.depth > 0) throw new Error('Remplacement de la base impossible pendant une transaction.');
    if (key.length !== DB_KEY_BYTES) throw new TypeError('La clé d’une base doit faire 32 octets.');
    if (this.db.readonly) throw new Error('Remplacement impossible d’une base ouverte en lecture seule.');
    this.cache.clear();
    SqliteDb.closeNative(this.db);
    try {
      renameSync(source, this.path);
    } catch (e) {
      this.db = SqliteDb.openNative(this.path, this.#key ? { key: this.#key } : {});
      this.undone++; // connexion rouverte : total_changes() et data_version repartent de zéro (PERF-N03)
      throw e;
    }
    this.#key = Buffer.from(key);
    this.db = SqliteDb.openNative(this.path, { key });
    this.undone++; // connexion rouverte : total_changes() et data_version repartent de zéro (PERF-N03)
  }

  private stmt(sql: string): NativeStatement {
    let s = this.cache.get(sql);
    if (!s) {
      const numbered = numberedParameters(sql);
      s = this.db.prepare(numbered ? numbered.sql : sql);
      if (s.reader) s.safeIntegers(true);
      if (numbered) this.numbered.set(s, numbered.numbered);
      this.cache.set(sql, s);
    }
    return s;
  }

  /** Valeurs à lier : par position, ou par nom pour une instruction à paramètres numérotés (`numberedParameters`). */
  private args(s: NativeStatement, params: unknown[]): unknown[] {
    const values = bind(params);
    const numbered = this.numbered.get(s);
    if (!numbered) return values;
    if (values.length > Math.max(...numbered)) throw new RangeError('Too many parameter values were provided');
    return [Object.fromEntries(numbered.map((n) => [`p${n}`, n <= values.length ? values[n - 1] : null]))];
  }

  exec(sql: string): void {
    try {
      this.db.exec(sql);
    } finally {
      if (/^\s*ROLLBACK\b/i.test(sql)) this.undone++;
    }
  }

  private undone = 0;
  get generation(): number {
    return this.undone;
  }

  private apart = 0;
  get temporaryChanges(): number {
    return this.apart;
  }
  temporary(fn: () => void): void {
    const total = () => this.get<{ n: number }>('SELECT total_changes() AS n')?.n ?? 0;
    const kept = total() - this.apart; // juste aussi quand un appel en contient un autre
    try {
      fn();
    } finally {
      this.apart = total() - kept;
    }
  }

  run(sql: string, ...params: unknown[]): RunResult {
    const s = this.stmt(sql);
    const values = this.args(s, params);
    const r = s.run(...values);
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }

  /** Lecture d'une ligne ; une instruction qui ne rend rien (écriture, réglage) est exécutée et rend `undefined`. */
  get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
    const s = this.stmt(sql);
    const values = this.args(s, params);
    if (!s.reader) {
      s.run(...values);
      return undefined;
    }
    return safeRow(s.get(...values) as T | undefined);
  }

  /** Lecture de toutes les lignes ; une instruction qui ne rend rien est exécutée et rend `[]`. */
  all<T = Row>(sql: string, ...params: unknown[]): T[] {
    const s = this.stmt(sql);
    const values = this.args(s, params);
    if (!s.reader) {
      s.run(...values);
      return [];
    }
    const rows = s.all(...values) as T[];
    for (const row of rows) safeRow(row);
    return rows;
  }

  openWithSameKey(path: string, options: { readOnly?: boolean } = {}): SqliteDb {
    return new SqliteDb(path, { ...options, ...(this.#key ? { key: this.#key } : {}) });
  }

  holdKey(): HeldKey {
    const key = this.#key;
    return { open: (path, options = {}) => new SqliteDb(path, { ...options, ...(key ? { key } : {}) }), give: (use) => use(key ?? null) };
  }

  /** Change la clé de la base ouverte (`null` : la base est remise en clair). Hors transaction seulement. */
  rekey(key: Uint8Array | null): void {
    if (this.depth > 0) throw new Error('Changement de clé impossible pendant une transaction.');
    if (key && key.length !== DB_KEY_BYTES) throw new TypeError('La clé d’une base doit faire 32 octets.');
    this.cache.clear();
    this.db.pragma(key ? `rekey = "x'${Buffer.from(key).toString('hex')}'"` : "rekey = ''");
  }

  get inTransaction(): boolean {
    return this.depth > 0;
  }

  transaction<T>(fn: () => T): T {
    if (this.depth > 0 && this.broken) throw new Error('La transaction en cours a été annulée par la base : rien de plus n’est écrit.');
    if (this.depth > 0) {
      // Savepoint unique par appel imbriqué (D-10) : `fn` qui lève annule ses seules écritures — le
      // point de sauvegarde est toujours relâché, et le `depth` rendu quoi qu'il arrive.
      const name = `pos_sp_${++this.spCounter}`;
      this.depth++;
      this.db.exec(`SAVEPOINT ${quoteIdent(name)}`);
      try {
        const result = fn();
        if (result instanceof Promise) throw new Error('Une transaction SQLite doit être synchrone.');
        this.db.exec(`RELEASE SAVEPOINT ${quoteIdent(name)}`);
        return result;
      } catch (e) {
        this.undone++;
        try {
          this.db.exec(`ROLLBACK TO SAVEPOINT ${quoteIdent(name)}`);
          this.db.exec(`RELEASE SAVEPOINT ${quoteIdent(name)}`);
        } catch {
          // Transaction extérieure déjà annulée par SQLite : rien à relâcher ; le lot tenu ouvert est marqué perdu.
          this.broken = true;
        }
        throw e;
      } finally {
        this.depth--;
      }
    }
    this.db.exec('BEGIN IMMEDIATE');
    this.depth = 1;
    try {
      const result = fn();
      if (result instanceof Promise) throw new Error('Une transaction SQLite doit être synchrone.');
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.undone++;
      try {
        this.db.exec('ROLLBACK');
      } catch {
        /* transaction déjà annulée par SQLite */
      }
      throw e;
    } finally {
      this.depth = 0;
      this.broken = false;
    }
  }

  begin(): void {
    if (this.depth > 0) throw new Error('Une transaction est déjà ouverte : le lot ne peut pas commencer.');
    this.db.exec('BEGIN IMMEDIATE');
    this.depth = 1;
  }

  commit(): void {
    if (this.depth !== 1) throw new Error(this.depth === 0 ? 'Aucun lot ouvert à valider.' : 'Une transaction imbriquée est encore ouverte : le lot ne peut pas être validé.');
    if (this.broken) {
      this.rollback();
      throw new Error('La transaction a été annulée par la base en cours de route : rien n’a été enregistré.');
    }
    try {
      this.db.exec('COMMIT');
    } catch (e) {
      this.rollback();
      throw e;
    }
    this.depth = 0;
  }

  rollback(): void {
    this.undone++;
    try {
      this.db.exec('ROLLBACK');
    } catch {
      /* transaction déjà annulée par SQLite (ou jamais ouverte) */
    } finally {
      this.depth = 0;
      this.broken = false;
    }
  }

  close(): void {
    this.cache.clear();
    if (this.db.open) SqliteDb.closeNative(this.db);
  }
}
