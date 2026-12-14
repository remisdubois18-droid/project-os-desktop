/**
 * Adaptateur SQLite (port `Db`). Implémentation : `better-sqlite3-multiple-ciphers` (SQLite 3 et SQLite3 Multiple Ciphers,
 * licence MIT), binaire N-API précompilé pour Windows, macOS et Linux, indépendant de la version d'Electron. Choisi pour
 * le chiffrement au repos de la base de l'espace (constat SEC-01 de l'audit du 2026-12-11, décision D-315) : schéma
 * compatible SQLCipher 4 (AES-256 par page, authentifiée par HMAC-SHA512), clé brute de 256 bits, jamais une phrase.
 * Une base ouverte sans clé, ou avec une autre clé, est illisible (« file is not a database »).
 *
 * Le module natif est chargé depuis le chemin réglé par `configureSqliteBinding` (processus principal : ressources de
 * l'installateur ou `node_modules` en développement) ; sans réglage (essais sous Node), depuis le paquet installé.
 * Les erreurs du moteur sont rendues sous la forme de celles de `node:sqlite` (`code: 'ERR_SQLITE_ERROR'`, `errcode`
 * numérique étendu, `errstr`), seule forme que connaît le reste du logiciel (`workspace/fs-failure.ts`).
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

/** Codes de résultat de SQLite (primaires et étendus), d'après `sqlite3.h` de la version embarquée (3.54.1). */
const SQLITE_RESULT_CODES: Readonly<Record<string, number>> = {
  SQLITE_OK: 0,
  SQLITE_ERROR: 1,
  SQLITE_INTERNAL: 2,
  SQLITE_PERM: 3,
  SQLITE_ABORT: 4,
  SQLITE_BUSY: 5,
  SQLITE_LOCKED: 6,
  SQLITE_NOMEM: 7,
  SQLITE_READONLY: 8,
  SQLITE_INTERRUPT: 9,
  SQLITE_IOERR: 10,
  SQLITE_CORRUPT: 11,
  SQLITE_NOTFOUND: 12,
  SQLITE_FULL: 13,
  SQLITE_CANTOPEN: 14,
  SQLITE_PROTOCOL: 15,
  SQLITE_EMPTY: 16,
  SQLITE_SCHEMA: 17,
  SQLITE_TOOBIG: 18,
  SQLITE_CONSTRAINT: 19,
  SQLITE_MISMATCH: 20,
  SQLITE_MISUSE: 21,
  SQLITE_NOLFS: 22,
  SQLITE_AUTH: 23,
  SQLITE_FORMAT: 24,
  SQLITE_RANGE: 25,
  SQLITE_NOTADB: 26,
  SQLITE_NOTICE: 27,
  SQLITE_WARNING: 28,
  SQLITE_ROW: 100,
  SQLITE_DONE: 101,
  SQLITE_OK_LOAD_PERMANENTLY: 256,
  SQLITE_ERROR_MISSING_COLLSEQ: 257,
  SQLITE_READONLY_RECOVERY: 264,
  SQLITE_IOERR_READ: 266,
  SQLITE_CORRUPT_VTAB: 267,
  SQLITE_CANTOPEN_NOTEMPDIR: 270,
  SQLITE_CONSTRAINT_CHECK: 275,
  SQLITE_AUTH_USER: 279,
  SQLITE_NOTICE_RECOVER_WAL: 283,
  SQLITE_WARNING_AUTOINDEX: 284,
  SQLITE_OK_SYMLINK: 512,
  SQLITE_ERROR_RETRY: 513,
  SQLITE_ABORT_ROLLBACK: 516,
  SQLITE_READONLY_CANTLOCK: 520,
  SQLITE_IOERR_SHORT_READ: 522,
  SQLITE_CORRUPT_SEQUENCE: 523,
  SQLITE_CANTOPEN_ISDIR: 526,
  SQLITE_CONSTRAINT_COMMITHOOK: 531,
  SQLITE_NOTICE_RECOVER_ROLLBACK: 539,
  SQLITE_ERROR_SNAPSHOT: 769,
  SQLITE_READONLY_ROLLBACK: 776,
  SQLITE_IOERR_WRITE: 778,
  SQLITE_CORRUPT_INDEX: 779,
  SQLITE_CANTOPEN_FULLPATH: 782,
  SQLITE_CONSTRAINT_FOREIGNKEY: 787,
  SQLITE_NOTICE_RBU: 795,
  SQLITE_ERROR_RESERVESIZE: 1025,
  SQLITE_READONLY_DBMOVED: 1032,
  SQLITE_IOERR_FSYNC: 1034,
  SQLITE_CANTOPEN_CONVPATH: 1038,
  SQLITE_CONSTRAINT_FUNCTION: 1043,
  SQLITE_ERROR_KEY: 1281,
  SQLITE_READONLY_CANTINIT: 1288,
  SQLITE_IOERR_DIR_FSYNC: 1290,
  SQLITE_CANTOPEN_DIRTYWAL: 1294,
  SQLITE_CONSTRAINT_NOTNULL: 1299,
  SQLITE_ERROR_UNABLE: 1537,
  SQLITE_READONLY_DIRECTORY: 1544,
  SQLITE_IOERR_TRUNCATE: 1546,
  SQLITE_CANTOPEN_SYMLINK: 1550,
  SQLITE_CONSTRAINT_PRIMARYKEY: 1555,
  SQLITE_IOERR_FSTAT: 1802,
  SQLITE_CONSTRAINT_TRIGGER: 1811,
  SQLITE_IOERR_UNLOCK: 2058,
  SQLITE_CONSTRAINT_UNIQUE: 2067,
  SQLITE_IOERR_RDLOCK: 2314,
  SQLITE_CONSTRAINT_VTAB: 2323,
  SQLITE_IOERR_DELETE: 2570,
  SQLITE_IOERR_BLOCKED: 2826,
  SQLITE_IOERR_NOMEM: 3082,
  SQLITE_IOERR_ACCESS: 3338,
  SQLITE_IOERR_CHECKRESERVEDLOCK: 3594,
  SQLITE_IOERR_LOCK: 3850,
  SQLITE_IOERR_CLOSE: 4106,
  SQLITE_IOERR_DIR_CLOSE: 4362,
  SQLITE_IOERR_SHMOPEN: 4618,
  SQLITE_IOERR_SHMSIZE: 4874,
  SQLITE_IOERR_SHMLOCK: 5130,
  SQLITE_IOERR_SHMMAP: 5386,
  SQLITE_IOERR_SEEK: 5642,
  SQLITE_IOERR_DELETE_NOENT: 5898,
  SQLITE_IOERR_MMAP: 6154,
  SQLITE_IOERR_GETTEMPPATH: 6410,
  SQLITE_IOERR_CONVPATH: 6666,
  SQLITE_IOERR_VNODE: 6922,
  SQLITE_IOERR_AUTH: 7178,
  SQLITE_IOERR_BEGIN_ATOMIC: 7434,
  SQLITE_IOERR_COMMIT_ATOMIC: 7690,
  SQLITE_IOERR_ROLLBACK_ATOMIC: 7946,
  SQLITE_IOERR_DATA: 8202,
  SQLITE_IOERR_CORRUPTFS: 8458,
  SQLITE_IOERR_IN_PAGE: 8714,
  SQLITE_IOERR_BADKEY: 8970,
  SQLITE_IOERR_CODEC: 9226
};

/**
 * Erreur du moteur rendue sous la forme de `node:sqlite` : `code` vaut `ERR_SQLITE_ERROR`, `errcode` le code étendu
 * numérique, `errstr` le nom du code ; le message natif est gardé. Toute autre erreur est rendue telle quelle.
 */
function normalized(e: unknown): unknown {
  if (!(e instanceof Error) || e.name !== 'SqliteError') return e;
  const name = (e as { code?: unknown }).code;
  const errcode = typeof name === 'string' ? (SQLITE_RESULT_CODES[name] ?? SQLITE_RESULT_CODES[name.replace(/^(SQLITE_[A-Z]+)_.*$/, '$1')] ?? 1) : 1;
  return Object.assign(new Error(e.message, { cause: e }), { code: 'ERR_SQLITE_ERROR', errcode, errstr: typeof name === 'string' ? name : 'SQLITE_ERROR' });
}

function guarded<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    throw normalized(e);
  }
}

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
  readonly inTransaction: boolean;
  readonly path: string;
  /**
   * Ouvre une autre base avec la clé de celle-ci (D-315) : instantané `VACUUM INTO` d'une base chiffrée, qui l'est avec
   * la même clé. Base en clair : ouverte sans clé.
   */
  openWithSameKey(path: string, options?: { readOnly?: boolean }): Db;
  close(): void;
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
 * Paramètres numérotés (`?1`, `?2`…) : `node:sqlite` les lie par position, le moteur chiffrant les traite comme des noms.
 * L'instruction est réécrite avec des noms (`@p1`, `@p2`…) hors des chaînes, identifiants entre guillemets et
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
 * `ERR_OUT_OF_RANGE`, comme `node:sqlite` : jamais d'arrondi silencieux.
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
  guarded(() => {
    const plain = new Database(path, options);
    try {
      // Lecture complète : rejoue un journal de reprise éventuel et vérifie que la base est saine avant de la copier.
      const check = plain.pragma('quick_check', { simple: true });
      if (check !== 'ok') throw Object.assign(new Error(`Base en clair endommagée : ${String(check)}`), { name: 'SqliteError', code: 'SQLITE_CORRUPT' });
    } finally {
      plain.close();
    }
  });
  copyFileSync(path, temp);
  try {
    guarded(() => {
      const db = new Database(temp, options);
      try {
        db.pragma("cipher = 'sqlcipher'");
        db.pragma('legacy = 4');
        db.pragma(`rekey = "x'${Buffer.from(key).toString('hex')}'"`);
      } finally {
        db.close();
      }
    });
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
  private readonly db: NativeDb;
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
  readonly #key: Buffer | undefined;

  constructor(path: string, options: SqliteOpenOptions = {}) {
    this.path = path;
    this.#key = options.key ? Buffer.from(options.key) : undefined;
    const readonly = options.readOnly ?? false;
    // Comme `node:sqlite` : une base absente est créée, sauf en lecture seule (refus « unable to open database file »).
    this.db = guarded(() => {
      try {
        return new Database(path, { readonly, fileMustExist: readonly, ...(bindingPath ? { nativeBinding: bindingPath } : {}) });
      } catch (e) {
        // Module natif absent ou refusé par le système : défaut de l'installation, jamais présenté comme une base endommagée.
        const code = (e as { code?: unknown }).code;
        if (code === 'MODULE_NOT_FOUND' || code === 'ERR_DLOPEN_FAILED') {
          throw new PosError('INTERNAL', 'Le moteur de base de données du logiciel est absent ou endommagé : réinstallez Project OS.', { message: e instanceof Error ? e.message : String(e) });
        }
        throw e;
      }
    });
    try {
      if (options.key) {
        applyKey(this.db, options.key);
        // Clé contrôlée dès l'ouverture : une clé fausse rend SQLITE_NOTADB ici, jamais à la première requête.
        guarded(() => this.db.prepare('SELECT count(*) FROM sqlite_master').get());
      }
      this.db.exec('PRAGMA foreign_keys = ON');
      this.db.exec('PRAGMA busy_timeout = 5000');
      if (!options.readOnly) {
        // Journal classique (fichier unique hors transaction) : robuste sur partages réseau et
        // simple à sauvegarder ; synchronous FULL privilégie la durabilité sur la vitesse.
        this.db.exec('PRAGMA journal_mode = DELETE');
        this.db.exec('PRAGMA synchronous = FULL');
        // Effacement sécurisé : le contenu supprimé ou remplacé est écrasé par des zéros dans le fichier, et non laissé
        // lisible dans les pages libérées (conservation appliquée, R-31 ; revue de la mission 2 de M, M2-M-1).
        this.db.exec('PRAGMA secure_delete = ON');
      }
    } catch (error) {
      // Le constructeur peut échouer sur une base endommagée : aucun appelant ne possède alors
      // cette connexion. La fermer ici libère immédiatement le fichier, notamment sous Windows.
      this.db.close();
      throw normalized(error);
    }
  }

  private stmt(sql: string): NativeStatement {
    let s = this.cache.get(sql);
    if (!s) {
      const numbered = numberedParameters(sql);
      s = guarded(() => this.db.prepare(numbered ? numbered.sql : sql));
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
    guarded(() => this.db.exec(sql));
  }

  run(sql: string, ...params: unknown[]): RunResult {
    const s = this.stmt(sql);
    const values = this.args(s, params);
    const r = guarded(() => s.run(...values));
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }

  /** Lecture d'une ligne ; une instruction qui ne rend rien (écriture, réglage) est exécutée et rend `undefined`, comme `node:sqlite`. */
  get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
    const s = this.stmt(sql);
    const values = this.args(s, params);
    return guarded(() => {
      if (!s.reader) {
        s.run(...values);
        return undefined;
      }
      return safeRow(s.get(...values) as T | undefined);
    });
  }

  /** Lecture de toutes les lignes ; une instruction qui ne rend rien est exécutée et rend `[]`, comme `node:sqlite`. */
  all<T = Row>(sql: string, ...params: unknown[]): T[] {
    const s = this.stmt(sql);
    const values = this.args(s, params);
    return guarded(() => {
      if (!s.reader) {
        s.run(...values);
        return [];
      }
      const rows = s.all(...values) as T[];
      for (const row of rows) safeRow(row);
      return rows;
    });
  }

  openWithSameKey(path: string, options: { readOnly?: boolean } = {}): SqliteDb {
    return new SqliteDb(path, { ...options, ...(this.#key ? { key: this.#key } : {}) });
  }

  /** Change la clé de la base ouverte (`null` : la base est remise en clair). Hors transaction seulement. */
  rekey(key: Uint8Array | null): void {
    if (this.depth > 0) throw new Error('Changement de clé impossible pendant une transaction.');
    if (key && key.length !== DB_KEY_BYTES) throw new TypeError('La clé d’une base doit faire 32 octets.');
    this.cache.clear();
    guarded(() => this.db.pragma(key ? `rekey = "x'${Buffer.from(key).toString('hex')}'"` : "rekey = ''"));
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
    if (this.db.open) this.db.close();
  }
}
