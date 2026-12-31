/**
 * « Dossier des documents » d'un poste neuf (P4C, D-33) : aides communes à la restauration d'une sauvegarde
 * (`backup.restore`) et à la jonction d'équipe (`sync.join`), qui règlent le dossier partagé de l'entreprise pour un espace
 * pas encore ouvert. Hors des modules (un module backend n'importe pas un autre module) ; le contrôle du dossier est celui de
 * `documents.checkFolder` (`probeFolder`).
 */
import { isAbsolute, resolve } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { AppSettingsStore } from '../app/settings';
import { SqliteDb } from '../db/sqlite';
import { probeFolder, realPlaceOf } from '../modules/documents/folder';
import { sharedFolders } from '../shared/folders';
import { kindOf } from '../shared/inspect';
import { locationOf } from '../shared/location';
import { relationOf } from '../util/folder-relation';
import { realPathOf } from '../util/paths';
import { refuseBroadFolder } from '../util/system-folders';
import { DOCUMENTS_FILES_PREFIX, EXCLUDED_DOCUMENTS_META } from './integrity';
import { workspacePaths } from './layout';
import type { AcceptedFolders } from './project-folders';

/**
 * Contrôle d'un dossier proposé pour un espace **pas encore ouvert** (restauration, jonction d'équipe) : mêmes règles que
 * `documents.checkFolder`/`setFolder` — chemin complet, hors du dossier de l'espace à créer, joignable et inscriptible
 * (`probeFolder`, délai borné). Rend le chemin résolu ; le refus dit que rien n'a été créé ni réglé.
 */
export async function checkNewStationFolder(folderPath: string, workspaceDir: string): Promise<string> {
  if (!isAbsolute(folderPath)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier des documents (par exemple Z:\\Documents Project OS). Rien n’a été créé.');
  const folder = resolve(folderPath);
  const real = await realPlaceOf(folder, 'Rien n’a été créé.');
  // D-461 : jamais un dossier du système ni un dossier qui contient le dossier personnel ; la racine d'un disque qui n'est pas le
  // disque système (disque USB dédié `E:\`, disque de données `D:\`) ou d'un partage reste acceptée, comme avant (même règle que
  // `documents.setFolder`).
  refuseBroadFolder(folder, 'le dossier des documents', 'Rien n’a été créé.', { allowRoot: true, real });
  if (relationOf(folder, workspaceDir) !== 'apart' || relationOf(real, realPathOf(workspaceDir)) !== 'apart') {
    throw new PosError('VALIDATION', 'Le dossier des documents doit être situé en dehors du dossier de l’Espace de travail (et ne pas le contenir). Choisissez un autre dossier. Rien n’a été créé.', { path: folder });
  }
  const reason = await probeFolder(folder);
  if (reason !== null) throw new PosError('VALIDATION', `${reason} Choisissez un autre dossier ou rétablissez l’accès. Rien n’a été créé.`, { folder });
  return folder;
}

/** Écrit le « Dossier des documents » de ce poste pour un espace (réglage hors espace, clé = identifiant d'espace). */
export function storeStationFolder(settings: AppSettingsStore, workspaceId: string, folder: string): void {
  settings.update((draft) => {
    draft.documentsFolders[workspaceId] = folder;
  });
}

/** Vrai si l'espace restauré dans `directory` porte la note « documents non inclus » (ses documents sont dans un dossier partagé). */
export function rangesDocumentsInSharedFolder(directory: string, key?: Uint8Array): boolean {
  const db = new SqliteDb(workspacePaths(directory).db, { readOnly: true, ...(key ? { key } : {}) });
  try {
    return db.get('SELECT 1 FROM workspace_meta WHERE key = ?', EXCLUDED_DOCUMENTS_META) !== undefined;
  } finally {
    db.close();
  }
}

/**
 * Vrai si `folder` contient le fichier de document `relativePath` (chemin relatif de l'espace, sous `files/documents/`, tel que
 * relevé dans `details.path` d'un `missing_file`) : fichier ordinaire, sans lien (P4D, garde-fou de l'accueil).
 */
export async function folderHoldsDocument(folder: string, relativePath: string): Promise<boolean> {
  if (!relativePath.startsWith(DOCUMENTS_FILES_PREFIX)) return false;
  const name = relativePath.slice(DOCUMENTS_FILES_PREFIX.length);
  // Le geste s'arrête au premier lien : le fichier n'est alors pas relevé.
  const found = (await sharedFolders.ask(locationOf(folder), folder, 'lookAtLevels', { root: folder, names: [name] }))[name];
  return found !== undefined && 'stat' in found && kindOf(found.stat) === 'file';
}

/** Dossiers de projet acceptés sur ce poste pour un espace (D-485), dans les réglages du poste. */
export function stationProjectFolders(settings: AppSettingsStore, workspaceId: string): AcceptedFolders {
  /** Acceptés depuis l'ouverture : un projet en cours de rangement n'est pas encore dans la base, un autre ne doit pas l'oublier. */
  const recent = new Set<string>();
  return {
    has: (f) => {
      const known = settings.get().projectFolders[workspaceId]?.[f.folder_id];
      return known !== undefined && known.folder === f.folder && known.real === f.real_folder;
    },
    accept: (f, inUse) => {
      settings.update((draft) => {
        const kept = Object.entries(draft.projectFolders[workspaceId] ?? {}).filter(([id]) => inUse.has(id) || recent.has(id));
        draft.projectFolders[workspaceId] = { ...Object.fromEntries(kept), [f.folder_id]: { folder: f.folder, real: f.real_folder } };
      });
      recent.add(f.folder_id);
    },
  };
}
