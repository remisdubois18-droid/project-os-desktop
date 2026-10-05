/**
 * Magasin des contenus du point (C5 partie protocole, ADR-K8 (b3), ADK9-8, ADK9-11) : octets adressés par leur
 * empreinte SHA-256, rattachés à un projet, rangés **hors de l'espace du point** (base à part dans le dossier du point,
 * effacement sécurisé actif) : jamais dans l'état initial (`/v1/snapshot`) ni dans une sauvegarde de l'espace du point.
 * Remises tracées (compte, heure), sans contenu.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { PosError } from '../../core/contracts/errors';
import { SqliteDb } from '../db/sqlite';

/** Version du schéma du magasin (`PRAGMA user_version`) ; augmentée à chaque changement de schéma. */
export const CONTENT_STORE_VERSION = 1;

export interface StoredContent {
  sha256: string;
  size: number;
  projectId: string;
}

/**
 * Magasin verrouillé ou illisible à l'ouverture (revue MC38-K36-4) : message exact au démarrage du point, jamais
 * « Espace du point illisible » (l'espace peut être sain). Cause technique entre parenthèses, sans contenu.
 */
function unreadableStore(file: string, e: unknown): PosError {
  const cause = e instanceof Error ? e.message : String(e);
  return new PosError('VALIDATION', `Magasin des contenus du point verrouillé ou illisible (${file} : ${cause}) : point arrêté, rien n’est modifié. Arrêtez tout autre processus qui l’ouvre (autre instance du point), puis redémarrez ; s’il reste illisible, restaurez le dossier du point d’une sauvegarde.`);
}

export class ContentStore {
  private readonly db: SqliteDb;

  constructor(dataDir: string) {
    const file = join(dataDir, 'contenus-du-point.sqlite');
    // Version du schéma du magasin (§9.1 point 3) lue **en lecture seule** avant toute ouverture en écriture (revue
    // MC36-KP-3 : l'ouverture en écriture change le mode du journal) ; un magasin plus récent n'est jamais ouvert.
    let version = 0;
    if (existsSync(file)) {
      try {
        const ro = new SqliteDb(file, { readOnly: true });
        try {
          version = ro.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
        } finally {
          ro.close();
        }
      } catch (e) {
        throw unreadableStore(file, e);
      }
    }
    if (version > CONTENT_STORE_VERSION) {
      // Message exact au démarrage du point (revue MC36-KP-2), jamais « espace illisible ».
      throw new PosError('VALIDATION', `Magasin des contenus du point d’une version plus récente (${version}, attendue ${CONTENT_STORE_VERSION} au plus) : point arrêté, rien n’est modifié. Démarrez la version du point qui l’a écrit.`);
    }
    let db: SqliteDb | null = null;
    try {
      db = new SqliteDb(file);
      db.exec(`
        CREATE TABLE IF NOT EXISTS contents (
          sha256 TEXT NOT NULL,
          project_id TEXT NOT NULL,
          size INTEGER NOT NULL,
          account_id TEXT NOT NULL,
          uploaded_at TEXT NOT NULL,
          data BLOB NOT NULL,
          PRIMARY KEY (sha256, project_id)
        );
        CREATE TABLE IF NOT EXISTS deliveries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sha256 TEXT NOT NULL,
          project_id TEXT NOT NULL,
          account_id TEXT NOT NULL,
          delivered_at TEXT NOT NULL
        );
      `);
      if (version < CONTENT_STORE_VERSION) db.exec(`PRAGMA user_version = ${CONTENT_STORE_VERSION}`);
    } catch (e) {
      db?.close();
      throw unreadableStore(file, e);
    }
    this.db = db;
  }

  static digest(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
  }

  put(sha256: string, projectId: string, accountId: string, bytes: Uint8Array): StoredContent {
    this.db.run(
      `INSERT INTO contents (sha256, project_id, size, account_id, uploaded_at, data) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (sha256, project_id) DO NOTHING`,
      sha256,
      projectId,
      bytes.length,
      accountId,
      new Date().toISOString(),
      bytes,
    );
    return { sha256, size: bytes.length, projectId };
  }

  /** Projets auxquels ce contenu est rattaché (un même contenu peut l'être à plusieurs projets). */
  projectsOf(sha256: string): string[] {
    return this.db.all<{ project_id: string }>('SELECT project_id FROM contents WHERE sha256 = ?', sha256).map((r) => r.project_id);
  }

  get(sha256: string, projectId: string): { size: number; data: Uint8Array } | null {
    return this.db.get<{ size: number; data: Uint8Array }>('SELECT size, data FROM contents WHERE sha256 = ? AND project_id = ?', sha256, projectId) ?? null;
  }

  recordDelivery(sha256: string, projectId: string, accountId: string): void {
    this.db.run('INSERT INTO deliveries (sha256, project_id, account_id, delivered_at) VALUES (?, ?, ?, ?)', sha256, projectId, accountId, new Date().toISOString());
  }

  deliveries(sha256: string, projectId?: string): number {
    return projectId === undefined
      ? (this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM deliveries WHERE sha256 = ?', sha256)?.n ?? 0)
      : (this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM deliveries WHERE sha256 = ? AND project_id = ?', sha256, projectId)?.n ?? 0);
  }

  /** Compte qui a déposé le contenu dans ce projet, ou `null`. */
  depositor(sha256: string, projectId: string): string | null {
    return this.db.get<{ account_id: string }>('SELECT account_id FROM contents WHERE sha256 = ? AND project_id = ?', sha256, projectId)?.account_id ?? null;
  }

  /** Couples (empreinte, projet) présents dans le magasin. */
  keys(): { sha256: string; projectId: string }[] {
    return this.db.all<{ sha256: string; project_id: string }>('SELECT sha256, project_id FROM contents').map((r) => ({ sha256: r.sha256, projectId: r.project_id }));
  }

  /** Retrait d'un contenu (arrêt ou purge d'un partage, fichier supprimé) ; sans effet s'il est refait. */
  remove(sha256: string, projectId: string): boolean {
    return this.db.run('DELETE FROM contents WHERE sha256 = ? AND project_id = ?', sha256, projectId).changes > 0;
  }

  close(): void {
    this.db.close();
  }
}
