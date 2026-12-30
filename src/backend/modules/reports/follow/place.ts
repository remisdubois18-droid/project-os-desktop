/**
 * Fichier de la page de suivi (D-1082). Il est souvent dans un dossier synchronisé ou partagé : tout accès passe par le programme à part.
 * Un fichier n'est remplacé que s'il est resté tel que Project OS l'a écrit, ou si la personne vient de confirmer son remplacement.
 */
import { rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { PosError } from '../../../../core/contracts/errors';
import { awayFromQueue } from '../../../shared/call-place';
import { sharedFolders, silence, wentSilent } from '../../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../../shared/gestures';
import { locationOf } from '../../../shared/location';
import { SHARED_FOLDER_RULES } from '../../../shared/rules';
import { LINK_REFUSAL } from '../../../util/bounded-file';
import { EXPORT_DIRECTORY_REFUSAL } from '../../../util/export-target';
import { relationOf } from '../../../util/folder-relation';
import { sha256 } from '../../../util/hash';
import { realPathOf } from '../../../util/paths';
import { temporaryFolder } from '../../../util/private-dir';
import { writeRefusal } from '../../../util/temp-files';

/** Bien au-delà d'une page de suivi : un fichier plus gros n'en est pas une. */
const PAGE_MAX_BYTES = 4 * 1024 * 1024;

export type Replacing = { kind: 'never' } | { kind: 'confirmed' } | { kind: 'ours'; sha256: string };

const inWorkspace = (): PosError => new PosError('VALIDATION', 'Cette page est faite pour une autre personne : enregistrez-la hors du dossier de l’Espace de travail.');

/** Pose la page ; rend vrai si elle en remplace une. */
export function placeFollowPage(path: string, html: string, workspaceDir: string, replacing: Replacing): Promise<boolean> {
  if (relationOf(path, workspaceDir) === 'inside') throw inWorkspace();
  const workspaceReal = realPathOf(workspaceDir);
  return awayFromQueue(async () => {
    const own = temporaryFolder('project-os-suivi-');
    let present = false;
    try {
      const seen = await ask(path, 'lookAtTarget', { path });
      if (seen.folder !== 'there') throw new PosError('NOT_FOUND', `Le dossier de la page est introuvable : ${dirname(path)}. Rebranchez-le, ou choisissez un autre emplacement.`, { path });
      if (relationOf(join(seen.real, basename(path)), workspaceReal) === 'inside') throw inWorkspace();
      const before = seen.occupants.find((o) => o.name === basename(path));
      present = before !== undefined;
      if (before?.kind === 'link') throw new PosError('VALIDATION', LINK_REFUSAL(path), { path, link: true });
      if (before?.kind === 'dir') throw new PosError('VALIDATION', EXPORT_DIRECTORY_REFUSAL, { path });
      if (before && replacing.kind === 'never') throw new PosError('CONFLICT', `Le fichier « ${basename(path)} » existe déjà : rien n’a été remplacé. Choisissez un autre nom.`, { path });
      if (before && replacing.kind === 'ours') {
        const content = await ask(path, 'readSmallFile', { path, max: PAGE_MAX_BYTES });
        if (!(content instanceof Uint8Array) || sha256(Buffer.from(content)) !== replacing.sha256) throw changed(path);
      }
      const source = join(own, 'page.html');
      writeFileSync(source, html, { mode: 0o600 });
      const done = before
        ? await ask(path, 'putBack', { source, target: path, stamp: before.stamp, mode: before.mode })
        : await ask(path, 'depositNew', { source, dir: dirname(path), name: basename(path), create: false });
      if (done === 'edited' || done === 'taken') throw changed(path);
      if (done === 'notAFolder') throw new PosError('NOT_FOUND', `Le dossier de la page est introuvable : ${dirname(path)}.`, { path });
      return present;
    } catch (e) {
      throw writeRefusal(e, path, 'La page n’a pas pu être écrite à cet emplacement. Vérifiez que ce dossier accepte des fichiers et qu’il reste de la place, puis réessayez.', present);
    } finally {
      rmSync(own, { recursive: true, force: true });
    }
  });
}

const changed = (path: string): PosError =>
  new PosError('CONFLICT', `Le fichier « ${basename(path)} » a été modifié depuis la dernière page écrite par cet ordinateur : rien n’a été remplacé. Choisissez de nouveau l’emplacement pour l’écrire quand même.`, { path, reason: 'followPageChanged' });

async function ask<N extends GestureName>(path: string, name: N, args: GestureArgs<N>): Promise<GestureResult<N>> {
  try {
    return await sharedFolders.ask(locationOf(path), dirname(path), name, args, { silenceMs: SHARED_FOLDER_RULES.gestureMs });
  } catch (e) {
    throw PosError.is(e) || !wentSilent(e) ? e : silence('location');
  }
}
