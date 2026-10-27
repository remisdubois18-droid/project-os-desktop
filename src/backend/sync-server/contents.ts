/**
 * Magasin des contenus du point (C5 partie protocole, ADR-K8 (b3), ADK9-8, ADK9-11) : octets adressés par leur
 * empreinte SHA-256, rattachés à un projet, rangés **hors de l'espace du point** (base à part dans le dossier du point,
 * effacement sécurisé actif) : jamais dans l'état initial (`/v1/snapshot`) ni dans une sauvegarde de l'espace du point.
 * Remises tracées (compte, heure), sans contenu.
 *
 * **Version 2** (lot transport-flux, REP-20261009-2100-K-TRANSPORT-FLUX) : les métadonnées restent en SQLite
 * (table `contents` sans colonne `data`) ; les octets sont des **fichiers nommés par l'empreinte** dans
 * `<dossier du point>/contenus-du-point/` — dédoublonnés entre projets, jamais lus ni écrits entiers en mémoire.
 * Rangement par fichier temporaire puis renommage atomique dans ce dossier (jamais de lien suivi) ; le chemin est
 * dérivé d'une empreinte validée seulement (`^[0-9a-f]{64}$`, aucun segment traversant). Retrait d'un couple :
 * ligne supprimée ; le fichier est réécrit de zéros puis supprimé quand plus aucune ligne ne l'utilise
 * (effacement soigné, au mieux — non garanti sur SSD ni système de fichiers journalisé, comme `secure_delete`).
 *
 * **Contenu d'espace** (DOC-2, additif) : un fichier de portée espace (version de modèle de document) n'a pas de projet. Forme :
 * table à part `space_contents` (clé = empreinte seule) dans la même base, octets dans un dossier à part
 * `contenus-d-espace/` — aucun projet fictif dans les données, aucune ligne ni aucun fichier de `contents` /
 * `contenus-du-point/` touché, `PRAGMA user_version` inchangé (un point d'avant l'ignore : jamais un contenu partagé avec
 * un contenu de projet, donc jamais un effacement d'un octet qu'un autre usage tient). Toutes les méthodes prennent
 * `projectId: string | null` ; `null` désigne l'espace.
 */
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { chmodSync, closeSync, constants, copyFileSync, createReadStream, existsSync, mkdirSync, openSync, readdirSync, renameSync, statSync, unlinkSync, writeSync, writeFileSync } from 'node:fs';
import { PosError } from '../../core/contracts/errors';
import { SqliteDb } from '../db/sqlite';

/** Version du schéma du magasin (`PRAGMA user_version`) ; augmentée à chaque changement de schéma. */
export const CONTENT_STORE_VERSION = 2;

export interface StoredContent {
  sha256: string;
  size: number;
  /** Projet du contenu ; `null` : contenu d'espace (DOC-2). */
  projectId: string | null;
}

/**
 * Magasin verrouillé ou illisible à l'ouverture (revue MC38-K36-4) : message exact au démarrage du point, jamais
 * « Espace du point illisible » (l'espace peut être sain). Cause technique entre parenthèses, sans contenu.
 */
function unreadableStore(file: string, e: unknown): PosError {
  const cause = e instanceof Error ? e.message : String(e);
  return new PosError('VALIDATION', `Magasin des contenus du point verrouillé ou illisible (${file} : ${cause}) : point arrêté, rien n’est modifié. Arrêtez tout autre processus qui l’ouvre (autre instance du point), puis redémarrez ; s’il reste illisible, restaurez le dossier du point d’une sauvegarde.`);
}

/** Chemin du fichier des octets d'une empreinte : hexadécimal strict seulement, jamais un segment traversant. */
function contentFile(dir: string, sha256: string): string {
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new PosError('VALIDATION', 'Empreinte de contenu illisible.');
  return join(dir, sha256);
}

/** POSIX seulement : les modes `0700`/`0600` n'ont pas d'effet utile sous Windows (ACL du profil). */
const POSIX = process.platform !== 'win32';

/**
 * Dossier privé du point (SEC-F-5) : créé `0700`, resserré `0700` s'il existait déjà plus large — le magasin
 * n'appartient qu'au compte qui fait tourner le point (comme le fichier des jetons, écrit `0600`). Au mieux :
 * un `chmod` refusé n'arrête jamais le démarrage.
 */
function privateDir(path: string): void {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  if (!POSIX) return;
  try {
    chmodSync(path, 0o700);
  } catch {
    /* droits au mieux : dossier monté sans chmod */
  }
}

/** Fichier privé du point (SEC-F-5) : `0600` — lu et écrit seulement par le compte du point. */
function privateFile(path: string): void {
  if (!POSIX) return;
  try {
    chmodSync(path, 0o600);
  } catch {
    /* droits au mieux : fichier monté sans chmod */
  }
}

export class ContentStore {
  private readonly db: SqliteDb;
  /** Dossier des octets (`<dossier du point>/contenus-du-point/`), hors de l'espace du point. */
  readonly dir: string;
  /** Dossier des octets des contenus d'espace (`<dossier du point>/contenus-d-espace/`), à part (DOC-2). */
  readonly spaceDir: string;

  constructor(dataDir: string) {
    const file = join(dataDir, 'contenus-du-point.sqlite');
    this.dir = join(dataDir, 'contenus-du-point');
    this.spaceDir = join(dataDir, 'contenus-d-espace');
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
      // Migration 1 → 2 à l'ouverture (REP-20261009-2100 point 5) : chaque BLOB écrit dans son fichier (un à la
      // fois, temporaire puis renommage atomique), puis la table est reconstruite sans `data` dans une
      // transaction et la place est rendue (`VACUUM`). Reprise sûre après interruption : les fichiers déjà
      // écrits sont sautés (complets — un renommage atomique ne laisse jamais un fichier partiel sous son nom
      // final) et une table déjà basculée n'est pas reconstruite ; seule la bosse de version est refaite.
      if (version === 1) this.migrateV1(db);
      db.exec(`
        CREATE TABLE IF NOT EXISTS contents (
          sha256 TEXT NOT NULL,
          project_id TEXT NOT NULL,
          size INTEGER NOT NULL,
          account_id TEXT NOT NULL,
          uploaded_at TEXT NOT NULL,
          PRIMARY KEY (sha256, project_id)
        );
        CREATE TABLE IF NOT EXISTS deliveries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sha256 TEXT NOT NULL,
          project_id TEXT NOT NULL,
          account_id TEXT NOT NULL,
          delivered_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS space_contents (
          sha256 TEXT NOT NULL PRIMARY KEY,
          size INTEGER NOT NULL,
          account_id TEXT NOT NULL,
          uploaded_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS space_deliveries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sha256 TEXT NOT NULL,
          account_id TEXT NOT NULL,
          delivered_at TEXT NOT NULL
        );
      `);
      if (version < CONTENT_STORE_VERSION) db.exec(`PRAGMA user_version = ${CONTENT_STORE_VERSION}`);
      privateDir(this.dir);
      // La base du magasin est privée comme le fichier des jetons (SEC-F-5) — métadonnées des contenus comprises.
      privateFile(file);
      privateDir(this.spaceDir);
      // Temporaires d'un rangement ou d'un envoi interrompu : retirés à l'ouverture (au mieux).
      for (const dir of [this.dir, this.spaceDir]) {
        for (const name of readdirSync(dir)) {
          if (!name.startsWith('.tmp-')) continue;
          try {
            unlinkSync(join(dir, name));
          } catch {
            /* fichier parti ou verrouillé : oubli */
          }
        }
      }
    } catch (e) {
      db?.close();
      throw unreadableStore(file, e);
    }
    this.db = db;
  }

  /** Migration v1 → v2 : octets des `BLOB` vers leurs fichiers, table reconstruite sans `data`, place rendue. */
  private migrateV1(db: SqliteDb): void {
    privateDir(this.dir);
    const hasData = db.all<{ name: string }>('PRAGMA table_info(contents)').some((c) => c.name === 'data');
    // Table déjà basculée (interruption entre la reconstruction et la bosse de version) : rien à réécrire.
    if (!hasData) {
      db.exec(`PRAGMA user_version = ${CONTENT_STORE_VERSION}`);
      db.exec('VACUUM');
      return;
    }
    for (const r of db.all<{ sha256: string; size: number; data: Uint8Array }>('SELECT sha256, size, data FROM contents ORDER BY sha256')) {
      const target = contentFile(this.dir, r.sha256);
      if (existsSync(target) && statSync(target).size === r.size) continue; // déjà écrit avant l'interruption
      const tmp = `${target}.tmp-${randomUUID()}`;
      try {
        writeFileSync(tmp, r.data, { flag: 'wx', mode: 0o600 });
        renameSync(tmp, target);
      } finally {
        try {
          unlinkSync(tmp);
        } catch {
          /* déjà renommé ou retiré */
        }
      }
    }
    db.transaction(() => {
      db.exec(`
        CREATE TABLE contents_v2 (
          sha256 TEXT NOT NULL,
          project_id TEXT NOT NULL,
          size INTEGER NOT NULL,
          account_id TEXT NOT NULL,
          uploaded_at TEXT NOT NULL,
          PRIMARY KEY (sha256, project_id)
        );
        INSERT INTO contents_v2 (sha256, project_id, size, account_id, uploaded_at)
          SELECT sha256, project_id, size, account_id, uploaded_at FROM contents;
        DROP TABLE contents;
        ALTER TABLE contents_v2 RENAME TO contents;
      `);
    });
    db.exec(`PRAGMA user_version = ${CONTENT_STORE_VERSION}`);
    db.exec('VACUUM');
  }

  static digest(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
  }

  /** Empreinte et taille d'un fichier, calculées en flux (jamais lu entier en mémoire). */
  static async fileDigest(file: string): Promise<{ sha256: string; size: number }> {
    const hash = createHash('sha256');
    let size = 0;
    for await (const chunk of createReadStream(file)) {
      const b = chunk as Uint8Array;
      hash.update(b);
      size += b.byteLength;
    }
    return { sha256: hash.digest('hex'), size };
  }

  /**
   * Chemin neuf d'un fichier temporaire du dossier des contenus (même volume : renommage atomique au rangement) ; `space` :
   * dossier des contenus d'espace (DOC-2) — le temporaire est rangé par renommage dans le dossier où il est écrit.
   */
  tempPath(space = false): string {
    const dir = space ? this.spaceDir : this.dir;
    privateDir(dir);
    return join(dir, `.tmp-${randomUUID()}`);
  }

  /** Octets écrits dans un temporaire du dossier des contenus ; le chemin rendu est consommé par `putFile`. */
  stageBytes(bytes: Uint8Array, space = false): string {
    const tmp = this.tempPath(space);
    writeFileSync(tmp, bytes, { flag: 'wx', mode: 0o600 });
    return tmp;
  }

  put(sha256: string, projectId: string | null, accountId: string, bytes: Uint8Array): StoredContent {
    return this.putFile(sha256, projectId, accountId, this.stageBytes(bytes, projectId === null));
  }

  /** Dossier des octets d'un contenu : celui des projets, ou celui de l'espace (`projectId` `null`). */
  private dirFor(projectId: string | null): string {
    return projectId === null ? this.spaceDir : this.dir;
  }

  /**
   * Range un fichier déjà écrit comme contenu (empreinte, projet) : renommage atomique dans le dossier des
   * contenus quand le fichier vient d'un temporaire de ce dossier ; copie exclusive puis retrait sinon.
   * Dédoublonné entre projets : l'empreinte déjà présente n'est pas réécrite, le fichier source est retiré.
   * Le fichier source est **consommé** (déplacé ou supprimé) dans tous les cas.
   */
  putFile(sha256: string, projectId: string | null, accountId: string, file: string): StoredContent {
    const size = statSync(file).size;
    const target = contentFile(this.dirFor(projectId), sha256);
    if (existsSync(target)) {
      if (file !== target) unlinkSync(file);
    } else {
      try {
        renameSync(file, target);
      } catch {
        // Autre volume (temporaire hors du dossier du point) : copie exclusive puis retrait, jamais d'écrasement.
        try {
          copyFileSync(file, target, constants.COPYFILE_EXCL);
        } catch (e2) {
          if ((e2 as NodeJS.ErrnoException).code !== 'EEXIST') throw e2;
        }
        if (file !== target) {
          try {
            unlinkSync(file);
          } catch {
            /* source déjà partie */
          }
        }
      }
      // Le contenu rangé est privé (SEC-F-5) même quand sa source venait d'ailleurs (copie d'un autre volume).
      privateFile(target);
    }
    try {
      if (projectId === null) {
        this.db.run(`INSERT INTO space_contents (sha256, size, account_id, uploaded_at) VALUES (?, ?, ?, ?) ON CONFLICT (sha256) DO NOTHING`, sha256, size, accountId, new Date().toISOString());
      } else {
        this.db.run(
          `INSERT INTO contents (sha256, project_id, size, account_id, uploaded_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (sha256, project_id) DO NOTHING`,
          sha256,
          projectId,
          size,
          accountId,
          new Date().toISOString(),
        );
      }
    } catch (e) {
      // La ligne a échoué alors que le fichier vient d'entrer dans le dossier : jamais un orphelin sans ligne.
      if (!this.hasRow(sha256, projectId)) {
        try {
          unlinkSync(target);
        } catch {
          /* déjà retiré */
        }
      }
      throw e;
    }
    return { sha256, size, projectId };
  }

  /** Vrai si une ligne du magasin désigne cette empreinte pour l'espace, ou pour un projet quelconque (`projectId` `null` : espace). */
  private hasRow(sha256: string, projectId: string | null): boolean {
    return projectId === null
      ? !!this.db.get<{ x: number }>('SELECT 1 AS x FROM space_contents WHERE sha256 = ? LIMIT 1', sha256)
      : !!this.db.get<{ x: number }>('SELECT 1 AS x FROM contents WHERE sha256 = ? LIMIT 1', sha256);
  }

  /** Projets auxquels ce contenu est rattaché (un même contenu peut l'être à plusieurs projets). */
  projectsOf(sha256: string): string[] {
    return this.db.all<{ project_id: string }>('SELECT project_id FROM contents WHERE sha256 = ?', sha256).map((r) => r.project_id);
  }

  /** Contenu (empreinte, projet) ou, avec `projectId` `null`, contenu d'espace (clé = empreinte seule). */
  get(sha256: string, projectId: string | null): { size: number; file: string } | null {
    const r =
      projectId === null
        ? this.db.get<{ size: number }>('SELECT size FROM space_contents WHERE sha256 = ?', sha256)
        : this.db.get<{ size: number }>('SELECT size FROM contents WHERE sha256 = ? AND project_id = ?', sha256, projectId);
    if (!r) return null;
    // Fichier absent (retrait partiel, dossier restauré sans lui) : le contenu est comme absent.
    const file = contentFile(this.dirFor(projectId), sha256);
    return existsSync(file) ? { size: r.size, file } : null;
  }

  recordDelivery(sha256: string, projectId: string | null, accountId: string): void {
    if (projectId === null) this.db.run('INSERT INTO space_deliveries (sha256, account_id, delivered_at) VALUES (?, ?, ?)', sha256, accountId, new Date().toISOString());
    else this.db.run('INSERT INTO deliveries (sha256, project_id, account_id, delivered_at) VALUES (?, ?, ?, ?)', sha256, projectId, accountId, new Date().toISOString());
  }

  deliveries(sha256: string, projectId?: string | null): number {
    if (projectId === null) return this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM space_deliveries WHERE sha256 = ?', sha256)?.n ?? 0;
    return projectId === undefined
      ? (this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM deliveries WHERE sha256 = ?', sha256)?.n ?? 0)
      : (this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM deliveries WHERE sha256 = ? AND project_id = ?', sha256, projectId)?.n ?? 0);
  }

  /** Compte qui a déposé le contenu dans ce projet (ou dans l'espace, `projectId` `null`), ou `null`. */
  depositor(sha256: string, projectId: string | null): string | null {
    return projectId === null
      ? (this.db.get<{ account_id: string }>('SELECT account_id FROM space_contents WHERE sha256 = ?', sha256)?.account_id ?? null)
      : (this.db.get<{ account_id: string }>('SELECT account_id FROM contents WHERE sha256 = ? AND project_id = ?', sha256, projectId)?.account_id ?? null);
  }

  /** Couples (empreinte, projet) présents dans le magasin ; les contenus d'espace y figurent avec `projectId` `null`. */
  keys(): { sha256: string; projectId: string | null }[] {
    return [
      ...this.db.all<{ sha256: string; project_id: string }>('SELECT sha256, project_id FROM contents').map((r) => ({ sha256: r.sha256, projectId: r.project_id as string | null })),
      ...this.db.all<{ sha256: string }>('SELECT sha256 FROM space_contents').map((r) => ({ sha256: r.sha256, projectId: null as string | null })),
    ];
  }

  /**
   * Retrait d'un contenu (arrêt ou purge d'un partage, fichier supprimé) ; sans effet s'il est refait. La ligne
   * est supprimée ; le fichier des octets, réécrit de zéros puis supprimé quand plus aucune ligne ne l'utilise
   * (effacement soigné, au mieux — comme `secure_delete`, jamais garanti sur SSD ni journalisé).
   */
  remove(sha256: string, projectId: string | null): boolean {
    const gone =
      projectId === null
        ? this.db.run('DELETE FROM space_contents WHERE sha256 = ?', sha256).changes > 0
        : this.db.run('DELETE FROM contents WHERE sha256 = ? AND project_id = ?', sha256, projectId).changes > 0;
    if (!gone) return false;
    if (this.hasRow(sha256, projectId)) return true;
    try {
      const file = contentFile(this.dirFor(projectId), sha256);
      const size = statSync(file).size;
      const fd = openSync(file, 'r+');
      try {
        const block = Buffer.alloc(Math.min(size, 1024 * 1024));
        let at = 0;
        while (at < size) at += writeSync(fd, block, 0, Math.min(block.length, size - at), at);
      } finally {
        closeSync(fd);
      }
      unlinkSync(file);
    } catch {
      /* effacement au mieux : fichier déjà parti ou illisible */
    }
    return true;
  }

  close(): void {
    this.db.close();
  }
}
