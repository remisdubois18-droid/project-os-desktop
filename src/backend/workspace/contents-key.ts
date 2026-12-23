/**
 * Clé du magasin des contenus (D-500) : tirée une fois par Espace de travail, avec la table des contenus, donc avant le premier fichier
 * chiffré. Elle vit dans la base chiffrée : changer le mot de passe, renouveler la clé de la base ou refaire la clé de secours ne touche à
 * aucun fichier. `isSecretRow` (`workspace/recovery-file.ts`) la tient hors des exports. Dans un Espace de travail sans mot de passe, la base
 * est en clair et cette clé s'y lit : ses fichiers ne sont alors protégés que par les droits du dossier.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PosError } from '../../core/contracts/errors';
import { UUID_PATTERN } from '../../core/domain/ids';
import type { Db } from '../db/sqlite';

export const CONTENTS_KEY_BYTES = 32;
/** Clé du magasin d'un Espace de travail. */
export interface ContentsKey {
  keyId: string;
  key: Uint8Array;
}

/** Ligne de `workspace_meta` qui porte la clé du magasin. */
export const CONTENTS_KEY_META = 'cle_du_magasin';

const schema = z.strictObject({ keyId: z.string().regex(UUID_PATTERN), key: z.string().regex(/^[A-Za-z0-9+/]{43}=$/) });

/** Tire la clé. Appelée par la seule migration qui crée la table des contenus. */
export function drawContentsKey(db: Db): void {
  db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?)', CONTENTS_KEY_META, JSON.stringify({ keyId: randomUUID(), key: randomBytes(CONTENTS_KEY_BYTES).toString('base64') }));
}

/** `null` : base d'avant D-500, encore sans table des contenus ; ses fichiers sont en clair. */
export function contentsKeyOf(db: Db): ContentsKey | null {
  const row = db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', CONTENTS_KEY_META);
  if (!row && !db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'stored_contents'")) return null;
  // Jamais une clé neuve à sa place : les contenus déjà rangés deviendraient illisibles sans que personne ne le sache.
  if (!row) throw new PosError('WORKSPACE_INVALID', 'La clé des fichiers gardés par l’application manque dans cet Espace de travail. Restaurez une sauvegarde.', { integrity: 'contents_key' });
  const { keyId, key } = schema.parse(JSON.parse(row.value));
  return { keyId, key: Buffer.from(key, 'base64') };
}
