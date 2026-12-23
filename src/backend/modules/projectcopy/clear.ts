/**
 * Retrait de la clé, des copies et de la marque de passage d'un dossier de projet, juste avant que sa fiche n'en parte (`clearFolder`).
 *
 * Projet effacé pour de bon : tout ce qui est à lui part, d'après le nom exact et l'identifiant écrit dans le fichier, même posé par un
 * autre poste ou un ancien rattachement. Projet ramené dans l'Espace de travail : seulement ce que cette base a posé. S'il reste une copie
 * qu'elle ne connaît pas, le fichier de clé reste avec : sans lui, plus personne ne l'ouvrirait.
 */
import { folderIdOfKeyFile, isSetAsideKey, parseProjectCopyName, parseProjectHolder, PROJECT_HOLDER_FILE, PROJECT_HOLDER_MAX_BYTES, PROJECT_KEY_MAX_BYTES, projectKeyFileName } from '../../../core/contracts/project-copy';
import { PROJECT_FOLDER_DIRS } from '../../../core/contracts/project-folder';
import { TEMP_SUFFIX } from '../../util/temp-files';
import type { WorkspaceSession } from '../../workspace/session';
import type { FolderAccess } from '../projectfolder/access';
import { sha256Hex } from './crypto';
import { parseKeyFile } from './key-file';
import type { ProjectKeys } from './keys';
import { isUnbelievable, sealedHeaderOf } from './reread';
import { ProjectStore, type AppDir, type StoreTarget } from './store';
import { withdrawFormerVersions, withdrawVersions } from './versions';

export interface Withdrawn {
  /** À reprendre plus tard : fichier tenu par un autre logiciel, dossier coupé au milieu. */
  left: string[];
  /** Laissés pour de bon : ils ne sont pas à l'application, ou elle ne les connaît pas. */
  others: number;
}

/** Identifiant de projet écrit en clair dans une copie ; `null` : illisible. */
async function projectOfCopy(dir: AppDir, name: string): Promise<string | null> {
  try {
    return (await sealedHeaderOf(dir, name))?.projectId ?? null;
  } catch (e) {
    if (!isUnbelievable(e)) throw e;
    return null;
  }
}

/** Fichiers du projet `projectId`, quel que soit le poste qui les a posés. Une copie illisible au nom exact est la sienne : la fiche du dossier le dit. */
export async function ownedBy(dir: AppDir, name: string, { project_id: projectId, folder_id: folderId }: StoreTarget): Promise<boolean> {
  if (name === PROJECT_HOLDER_FILE || isSetAsideKey(name, folderId)) return true;
  if (parseProjectCopyName(name)) {
    const of = await projectOfCopy(dir, name);
    return of === null || of === projectId;
  }
  const keyOf = folderIdOfKeyFile(name);
  if (keyOf === null) return false;
  if (keyOf === folderId) return true;
  const bytes = await dir.small(name, PROJECT_KEY_MAX_BYTES);
  return bytes instanceof Buffer && parseKeyFile(bytes, { folderId: keyOf, projectId }).kind === 'ok';
}

export async function withdraw(s: WorkspaceSession, access: FolderAccess, keys: ProjectKeys, target: StoreTarget): Promise<Withdrawn> {
  const erased = s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', target.project_id) === undefined;
  const left: string[] = [];
  let others = 0;
  const drop = async (dir: AppDir, name: string, sha256: string | null): Promise<void> => {
    try {
      await dir.remove(name, sha256);
    } catch (e) {
      if (s.isClosed || s.lockLost) throw e;
      left.push(name);
    }
  };
  const looked = await new ProjectStore(access).enter(target, false, async (dir) => {
    if (erased) {
      const found = await dir.list();
      others = found.others;
      for (const name of found.names) {
        if (await ownedBy(dir, name, target)) await drop(dir, name, null);
        else if (!name.endsWith(TEMP_SUFFIX)) others += 1;
      }
      // Trop rempli pour être vu en entier : le reste est repris plus tard.
      if (found.more) left.push(PROJECT_FOLDER_DIRS.app);
      const versions = await withdrawVersions(s, access, dir, target, { erased: true });
      left.push(...versions.left);
      others += versions.others;
      return;
    }
    // Ce dossier a pu être rattaché plusieurs fois à ce projet : toutes ses lignes comptent.
    const rows = s.db.all<{ id: string; own_tag: string }>('SELECT folder_id AS id, own_tag FROM project_copy_folders WHERE of_project = ? AND (folder_id = ? OR folder = ?)', target.project_id, target.folder_id, target.folder);
    const ids = rows.map((r) => r.id);
    for (const id of ids) {
      for (const c of s.db.all<{ file_id: string; file_name: string; sha256: string | null }>('SELECT file_id, file_name, sha256 FROM project_copies WHERE folder_id = ?', id)) {
        const before = left.length;
        await drop(dir, c.file_name, c.sha256);
        if (left.length === before) await access.write(() => s.db.run('DELETE FROM project_copies WHERE file_id = ?', c.file_id));
      }
    }
    const versions = await withdrawVersions(s, access, dir, target, { erased: false, ids, ringOf: (id) => keys.knownRing(id) });
    left.push(...versions.left);
    const present = await dir.list();
    if (present.more) {
      // Trop rempli pour être vu en entier : une copie inconnue peut y être, la clé reste.
      left.push(PROJECT_FOLDER_DIRS.app);
      return;
    }
    // Une version laissée là ne s'ouvrirait plus sans la clé.
    const kept = new Set<string>(versions.others > 0 ? ids : []);
    for (const name of present.names) if (parseProjectCopyName(name) && !left.includes(name)) kept.add((await sealedHeaderOf(dir, name).catch(() => null))?.folderId ?? target.folder_id);
    for (const id of ids) {
      if (left.length > 0 || kept.has(id)) continue;
      if (await keys.withdraw(dir, { folderId: id, projectId: target.project_id })) {
        await access.write(() => s.db.run('DELETE FROM project_copy_keys WHERE folder_id = ?', id));
      }
    }
    const bytes = await dir.small(PROJECT_HOLDER_FILE, PROJECT_HOLDER_MAX_BYTES);
    const holder = bytes instanceof Buffer ? parseProjectHolder(bytes) : null;
    if (holder !== null && rows.some((r) => r.id === holder.folderId && r.own_tag === holder.stationTag)) await drop(dir, PROJECT_HOLDER_FILE, sha256Hex(bytes as Buffer));
    if (left.length > 0) return;
    const now = await dir.list();
    others = versions.others + now.others + now.names.filter((name) => !name.endsWith(TEMP_SUFFIX)).length;
    // Des fichiers de ce projet y restent : le dossier reste connu. Sans sa fiche, un effacement définitif n'y passera pas et le dira ; avec un
    // nouveau rattachement, si.
    if (kept.size === 0) await access.write(() => ids.forEach((id) => s.db.run('DELETE FROM project_copy_folders WHERE folder_id = ?', id)));
  });
  if ('waiting' in looked) left.push(PROJECT_FOLDER_DIRS.app);
  return { left, others };
}

/**
 * « Retirer les anciennes copies » : fichiers laissés par d'anciens rattachements de ce dossier à ce projet, une fois la copie d'aujourd'hui
 * relue. La personne l'a demandé : ils partent, posés ici ou non. `false` : des versions de documents y restent, avec leur clé, faute d'être
 * sûres dans l'Espace de travail.
 */
export async function withdrawFormer(s: WorkspaceSession, access: FolderAccess, keys: ProjectKeys, dir: AppDir, target: StoreTarget): Promise<boolean> {
  const kept = await withdrawFormerVersions(s, access, dir, target, (id) => keys.otherRings(target.project_id, target.folder_id).find((ring) => ring.folderId === id) ?? null);
  for (const name of (await dir.list()).names) {
    if (name === projectKeyFileName(target.folder_id) || !(folderIdOfKeyFile(name) !== null || parseProjectCopyName(name))) continue;
    if (parseProjectCopyName(name)) {
      const header = await sealedHeaderOf(dir, name).catch((e: unknown) => (isUnbelievable(e) ? null : Promise.reject(e as Error)));
      if (header === null || header.projectId !== target.project_id || header.folderId === target.folder_id) continue;
    } else if (kept === null || kept.has(folderIdOfKeyFile(name)!) || !(await ownedBy(dir, name, target))) continue;
    if (s.isClosed) return true;
    await dir.remove(name, null);
  }
  return kept?.size === 0;
}
