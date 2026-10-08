/**
 * Reprise des reliquats d'un réalignement interrompu (R-48, lot L2-g, arbitrage 2) : les dossiers voisins à nom
 * fixe `.<nom>.preparation-pos` et `.<nom>.realign-ancien` sont le marqueur de progression — `recoverRealignResidues`
 * les traite avant l'ouverture : la copie cohérente est toujours celle servie, jamais un espace à moitié échangé.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { DB_FILE, MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { REALIGN_PREPARED_KEY, realignDirsInProgress, recoverRealignResidues } from '../../src/backend/modules/sync/realign';
import { preparationDirOf, retiredDirOf } from '../../src/backend/modules/sync/station';

let root = '';
afterEach(() => {
  realignDirsInProgress.clear();
  if (root) rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  root = '';
});

function fresh(): string {
  root = mkdtempSync(join(tmpdir(), 'pos-realign-reprise-'));
  return root;
}

/** Dossier d'espace minimal : manifeste (la reprise ne lit que sa présence) + une marque de contenu. */
function espace(dir: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, MANIFEST_FILE), JSON.stringify({ format: 'project-os/workspace', formatVersion: 1, id: 'w', createdAt: 't' }));
}

/** Copie de préparation façonnée : base `sync_state`/`sync_ops`, `marquee` pose la marque de complétude. */
function preparation(prep: string, marquee: boolean): void {
  mkdirSync(prep, { recursive: true });
  writeFileSync(join(prep, MANIFEST_FILE), '{}');
  const db = new SqliteDb(join(prep, DB_FILE));
  db.exec(`CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE sync_ops (local_seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT, state TEXT, reason TEXT, updated_at TEXT);`);
  db.run(`INSERT INTO sync_ops (id, state, reason, updated_at) VALUES ('op-1', 'pending', NULL, 't'), ('op-2', 'applied', NULL, 't')`);
  if (marquee) db.run(`INSERT INTO sync_state (key, value) VALUES (?, '7')`, REALIGN_PREPARED_KEY);
  db.close();
}

describe('L2-g : reprise des reliquats de réalignement', () => {
  it('espace présent : préparation et copie mise de côté retirées, espace intact', () => {
    const r = fresh();
    const dir = join(r, 'Espace');
    espace(dir);
    const prep = preparationDirOf(dir);
    const retired = retiredDirOf(dir);
    mkdirSync(prep, { recursive: true });
    mkdirSync(retired, { recursive: true });
    expect(recoverRealignResidues(dir)).toBe('cleaned');
    expect(existsSync(prep)).toBe(false);
    expect(existsSync(retired)).toBe(false);
    expect(existsSync(join(dir, MANIFEST_FILE))).toBe(true);
  });

  it('rien à faire : aucun reliquat', () => {
    const r = fresh();
    const dir = join(r, 'Espace');
    espace(dir);
    expect(recoverRealignResidues(dir)).toBe('none');
  });

  it('échange interrompu entre les renommages : la copie mise de côté est remise en place', () => {
    const r = fresh();
    const dir = join(r, 'Espace');
    const prep = preparationDirOf(dir);
    const retired = retiredDirOf(dir);
    // Fenêtre entre « espace → .realign-ancien » et « .preparation-pos → espace » : l'espace absent, l'ancienne
    // copie (cohérente, signal de portée encore ouvert) est dans le dossier retiré.
    espace(retired);
    writeFileSync(join(retired, 'marque.txt'), 'ancienne copie');
    preparation(prep, true);
    expect(recoverRealignResidues(dir)).toBe('restored');
    expect(existsSync(join(dir, 'marque.txt'))).toBe(true);
    expect(existsSync(join(dir, MANIFEST_FILE))).toBe(true);
    expect(existsSync(prep)).toBe(false);
    expect(existsSync(retired)).toBe(false);
  });

  it('espace absent, copie mise de côté seule : remise en place', () => {
    const r = fresh();
    const dir = join(r, 'Espace');
    const retired = retiredDirOf(dir);
    espace(retired);
    expect(recoverRealignResidues(dir)).toBe('restored');
    expect(existsSync(join(dir, MANIFEST_FILE))).toBe(true);
    expect(existsSync(retired)).toBe(false);
  });

  it('espace absent, préparation complète seule : promue, « à envoyer » passées « à appliquer au retour »', () => {
    const r = fresh();
    const dir = join(r, 'Espace');
    const prep = preparationDirOf(dir);
    preparation(prep, true);
    expect(recoverRealignResidues(dir)).toBe('restored');
    expect(existsSync(dir)).toBe(true);
    expect(existsSync(prep)).toBe(false);
    const db = new SqliteDb(join(dir, DB_FILE));
    try {
      // Réapplication jamais faite : la règle « connue » les sauterait à leur retour du point — la marque
      // « à appliquer au retour » les fait rejouer à la remise ; la marque de préparation est consommée.
      expect(db.get<{ reason: string | null }>(`SELECT reason FROM sync_ops WHERE id = 'op-1'`)?.reason).toBe('at-return');
      expect(db.get<{ reason: string | null }>(`SELECT reason FROM sync_ops WHERE id = 'op-2'`)?.reason).toBeNull();
      expect(db.get(`SELECT 1 AS x FROM sync_state WHERE key = ?`, REALIGN_PREPARED_KEY)).toBeUndefined();
    } finally {
      db.close();
    }
  });

  it('espace absent, préparation incomplète (pas de marque) : retirée, jamais servie', () => {
    const r = fresh();
    const dir = join(r, 'Espace');
    const prep = preparationDirOf(dir);
    preparation(prep, false);
    expect(recoverRealignResidues(dir)).toBe('cleaned');
    expect(existsSync(prep)).toBe(false);
    expect(existsSync(dir)).toBe(false);
  });

  it('un dossier qui n’est pas un espace (pas de manifeste) : rien n’est touché', () => {
    const r = fresh();
    const dir = join(r, 'pas-un-espace');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'fichier.txt'), 'x');
    const retired = retiredDirOf(dir);
    espace(retired);
    expect(recoverRealignResidues(dir)).toBe('none');
    expect(existsSync(retired)).toBe(true);
    expect(existsSync(join(dir, 'fichier.txt'))).toBe(true);
  });

  it('échange en cours dans ce processus : la reprise ne touche à rien', () => {
    const r = fresh();
    const dir = join(r, 'Espace');
    const retired = retiredDirOf(dir);
    espace(retired);
    realignDirsInProgress.add(dir);
    try {
      expect(recoverRealignResidues(dir)).toBe('none');
      expect(existsSync(retired)).toBe(true);
      expect(existsSync(dir)).toBe(false);
    } finally {
      realignDirsInProgress.delete(dir);
    }
  });
});
