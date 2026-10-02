/**
 * CONTRAT PARTAGÉ — Structure d'un espace de travail sur disque (format « project-os/workspace » v1).
 *
 *   <dossier de l'espace>/
 *     project-os-workspace.json   manifeste (format, version, identifiant)
 *     workspace.sqlite            données structurées (SQLite)
 *     files/                      fichiers gérés (documents, pièces jointes) — modules
 *       .contents/                magasin des contenus de l'espace, adressés par empreinte (C5, K) — nom réservé
 *     .project-os.lock            verrou d'ouverture (présent tant que l'espace est ouvert)
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { PosError } from '../../core/contracts/errors';

export const WORKSPACE_FORMAT = 'project-os/workspace';
export const WORKSPACE_FORMAT_VERSION = 1;
export const MANIFEST_FILE = 'project-os-workspace.json';
export const DB_FILE = 'workspace.sqlite';
export const FILES_DIR = 'files';
export const LOCK_FILE = '.project-os.lock';

/**
 * Magasin des contenus de l'espace (C5, lot de contrat K-14 du 2026-10-02 ; `docs/CONTRACTS.md` §9), relatif au dossier
 * de l'espace : contenus des fichiers gérés, adressés par leur empreinte (`FileRef`), rangés et lus par K seulement
 * (organisation interne de K ; les modules passent par `ModuleContext.files`). **Nom réservé** : jamais déclaré dans
 * `ReplicationDeclaration.stationFileDirs` (le retrait des données propres au poste emporterait le magasin), jamais
 * désigné par un fichier géré (`managedFiles`) ni par `materialize`. Un contenu partagé hors du journal
 * (`sharedContent`, ADR-K8) n'y est **jamais** rangé : il vit dans la table propre au poste du module.
 */
export const CONTENTS_DIR = 'files/.contents';
/** Nom de premier niveau de `files/` réservé au magasin des contenus (`CONTENTS_DIR`). */
export const CONTENTS_DIR_NAME = '.contents';

/**
 * Vrai si `name` (nom de premier niveau de `files/`, tel que déclaré dans `stationFileDirs`) désigne le magasin des
 * contenus : comparaison **sans la casse**, comme le retrait des dossiers propres au poste (revue LK4-4).
 */
export function isReservedFilesEntry(name: string): boolean {
  return name.trim().toLowerCase() === CONTENTS_DIR_NAME;
}

/**
 * Vrai si `relativePath` (relatif au dossier de l'espace, séparateurs `/` ou `\\`) est le magasin des contenus ou se
 * trouve dessous, sans la casse.
 */
export function isUnderContentsDir(relativePath: string): boolean {
  const parts = relativePath.split(/[\\/]+/).filter((p) => p !== '' && p !== '.');
  return parts.length >= 2 && parts[0]!.toLowerCase() === FILES_DIR && isReservedFilesEntry(parts[1]!);
}

export const ManifestSchema = z.object({
  format: z.literal(WORKSPACE_FORMAT),
  formatVersion: z.number().int().positive(),
  id: z.string().min(1),
  createdAt: z.string(),
});
export type WorkspaceManifest = z.infer<typeof ManifestSchema>;

export function workspacePaths(directory: string) {
  return {
    directory,
    manifest: join(directory, MANIFEST_FILE),
    db: join(directory, DB_FILE),
    files: join(directory, FILES_DIR),
    contents: join(directory, FILES_DIR, CONTENTS_DIR_NAME),
    lock: join(directory, LOCK_FILE),
  };
}

export function readManifest(directory: string): WorkspaceManifest {
  const p = workspacePaths(directory);
  if (!existsSync(p.manifest)) {
    throw new PosError('WORKSPACE_INVALID', 'Ce dossier ne contient pas d’espace de travail Project OS.', { directory });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(p.manifest, 'utf8'));
  } catch {
    throw new PosError('WORKSPACE_INVALID', 'Le manifeste de l’espace est illisible.', { directory });
  }
  const parsed = ManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new PosError('WORKSPACE_INVALID', 'Le manifeste de l’espace n’est pas reconnu.', { directory });
  }
  if (parsed.data.formatVersion > WORKSPACE_FORMAT_VERSION) {
    throw new PosError(
      'WORKSPACE_TOO_NEW',
      'Cet espace utilise un format plus récent que ce logiciel. Mettez le logiciel à jour pour l’ouvrir.',
      { formatVersion: parsed.data.formatVersion },
    );
  }
  if (!existsSync(p.db)) {
    throw new PosError('WORKSPACE_INVALID', 'La base de données de l’espace est introuvable.', { directory });
  }
  return parsed.data;
}
