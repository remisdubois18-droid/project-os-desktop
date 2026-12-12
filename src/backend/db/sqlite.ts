/**
 * Adaptateur SQLite (port `Db`). Implémentation : module intégré `node:sqlite` de Node/Electron,
 * sans dépendance native à compiler. Remplaçable par better-sqlite3 derrière la même interface
 * (voir docs/ARCHITECTURE_DECISIONS.md, ADR-0002).
 */
import { DatabaseSync, type StatementSync } from 'node:sqlite';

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

function bind(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'string' || typeof p === 'number' || typeof p === 'bigint' || p instanceof Uint8Array) return p;
    throw new TypeError(`Valeur SQL non prise en charge : ${typeof p}`);
  });
}

export class SqliteDb implements Db {
  private readonly db: DatabaseSync;
  private readonly cache = new Map<string, StatementSync>();
  private depth = 0;
  private spCounter = 0;
  /**
   * Transaction de premier niveau annulée par SQLite lui-même (disque plein, erreur d'E/S…) pendant qu'elle était tenue ouverte
   * (`begin`) : toute écriture suivante est refusée jusqu'à `rollback`, au lieu de s'enregistrer seule hors du lot (D-314).
   */
  private broken = false;
  readonly path: string;

  constructor(path: string, options: { readOnly?: boolean } = {}) {
    this.path = path;
    this.db = new DatabaseSync(path, { readOnly: options.readOnly ?? false });
    try {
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
      throw error;
    }
  }

  private stmt(sql: string): StatementSync {
    let s = this.cache.get(sql);
    if (!s) {
      s = this.db.prepare(sql);
      this.cache.set(sql, s);
    }
    return s;
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  run(sql: string, ...params: unknown[]): RunResult {
    const r = this.stmt(sql).run(...bind(params));
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }

  get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
    return this.stmt(sql).get(...bind(params)) as T | undefined;
  }

  all<T = Row>(sql: string, ...params: unknown[]): T[] {
    return this.stmt(sql).all(...bind(params)) as T[];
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
    if (this.db.isOpen) this.db.close();
  }
}
