/** Photos rapportées d'un téléphone (D-1131, D-1561) : jointes une à une à leur fiche, puis mises dans son champ. Celle qui échoue est nommée. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { fileLink, fileLinks, FILES_IN_FIELD_MAX } from '../../../core/domain/link-fields';
import { FIELD_NOTES_MAX_BYTES, fieldPhotoName, type NotePhoto } from '../../../core/domain/phone-notes';
import type { WorkspaceSession } from '../../workspace/session';
import { readBoundedFile } from '../bounded-file';
import { removeWhatCan, temporaryFolder } from '../private-dir';

export type CardFileCall = <M extends 'cardfile.list' | 'cardfile.add'>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;
/** Où vont les photos d'un élément. */
export interface Album {
  itemId: string;
  ref: string;
  field: string;
  photos: NotePhoto[];
}

export const messageOf = (e: unknown): string => (PosError.is(e) ? e.message : 'elle n’a pas pu être enregistrée.');

/** Contenu d'un fichier de notes, dans ses bornes. */
export function readNotesBytes(filePath: string): Buffer {
  try {
    return readBoundedFile(filePath, FIELD_NOTES_MAX_BYTES, 'Le fichier de notes');
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Ce fichier n’a pas pu être lu.');
  }
}

/** Joint les photos qui manquent. `entered` écrit, dans la même opération que la fiche, le repère de celles qui sont entrées. */
export async function attachPhonePhotos(s: WorkspaceSession, call: CardFileCall, { itemId, ref, field, photos }: Album, entered: (projectId: string, ids: string[]) => void): Promise<{ added: number; failed: string[] }> {
  const failed: string[] = [];
  const links: string[] = [];
  const ids: string[] = [];
  const dir = temporaryFolder('pos-visite-');
  try {
    const before = (await call('cardfile.list', { itemId })).files;
    const shown = new Set(fileLinks(s.items.get(itemId).fields[field]));
    const here = new Map(before.map((f) => [f.fileName, fileLink(f.id, f.fileName)]));
    for (const [n, photo] of photos.entries()) {
      const name = fieldPhotoName(photo.id);
      // Jointe par un import interrompu : il ne reste qu'à la montrer.
      const link = here.get(name);
      if (link && shown.has(link)) continue;
      const what = `${ref}, photo ${n + 1}`;
      if (shown.size + links.length >= FILES_IN_FIELD_MAX) {
        failed.push(`${what} : ${FILES_IN_FIELD_MAX} photos au plus par fiche.`);
        continue;
      }
      if (link) {
        links.push(link);
        ids.push(photo.id);
        continue;
      }
      const bytes = Buffer.from(photo.data, 'base64');
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
        failed.push(`${what} : ce n’est pas une photo.`);
        continue;
      }
      try {
        const sourcePath = join(dir, name);
        writeFileSync(sourcePath, bytes, { flag: 'wx', mode: 0o600 });
        const old = new Set(before.map((f) => f.id));
        const file = (await call('cardfile.add', { itemId, sourcePath })).files.find((f) => f.fileName === name && !old.has(f.id));
        if (!file) throw new Error('pièce jointe absente de la réponse');
        links.push(fileLink(file.id, name));
        ids.push(photo.id);
      } catch (e) {
        failed.push(`${what} : ${messageOf(e)}`);
      }
    }
    if (links.length > 0) {
      s.tx(() => {
        const item = s.items.get(itemId);
        s.items.update({ id: itemId, rev: item.rev, fields: { [field]: [...fileLinks(item.fields[field]), ...links] } });
        entered(item.projectId, ids);
      });
    }
    return { added: links.length, failed };
  } catch (e) {
    // Le reste des notes est déjà écrit : l'échec se dit, il ne les cache pas.
    return { added: 0, failed: [...failed, `Photos de ${ref} : ${messageOf(e)}`] };
  } finally {
    removeWhatCan(dir);
  }
}
