/** Photos d'une visite en une fois (D-1078) : jointes une à une, puis, au choix, reprises chacune par une réserve. Sans React. */
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { fileLink, fileLinkId, fileLinks, FILES_IN_FIELD_MAX } from '../../../core/domain/link-fields';
import type { call } from '../../api/client';

type Call = typeof call;
export const PHOTO_FILTER = [{ name: 'Photos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }];
const messageOf = (e: unknown): string => (e as { message?: string }).message ?? 'erreur inconnue';
export const baseName = (path: string): string => path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);

/** Joint ces fichiers à l'élément et les met dans son champ ; ce qui ne passe pas est nommé, le reste est gardé. `unshown` : jointes, mais le champ n'a pas pu les montrer. */
export async function attachPhotos(call: Call, itemId: string, field: string, paths: readonly string[], onStep: (done: number) => void = () => undefined): Promise<{ links: string[]; failed: string[]; unshown: string | null; /** Photos dont le lieu a été retiré (D-1430). */ placesRemoved: number }> {
  const links: string[] = [];
  const failed: string[] = [];
  let placesRemoved = 0;
  const known = new Set((await call('cardfile.list', { itemId })).files.map((f) => f.id));
  const room = FILES_IN_FIELD_MAX - fileLinks((await call('items.get', { id: itemId })).fields[field]).length;
  for (const [n, sourcePath] of paths.entries()) {
    onStep(n);
    if (links.length >= room) {
      failed.push(`${baseName(sourcePath)} : ${FILES_IN_FIELD_MAX} photos au plus par visite.`);
      continue;
    }
    try {
      const added = await call('cardfile.add', { itemId, sourcePath });
      if (added.placeRemoved) placesRemoved += 1;
      for (const f of added.files) {
        if (known.has(f.id)) continue;
        known.add(f.id);
        links.push(fileLink(f.id, f.fileName));
      }
    } catch (e) {
      failed.push(`${baseName(sourcePath)} : ${messageOf(e)}`);
    }
  }
  if (links.length === 0) return { links, failed, unshown: null, placesRemoved };
  const show = () => setLinks(call, itemId, field, (now) => [...now, ...links.filter((l) => !now.includes(l))]);
  try {
    // La fiche a pu changer entre la lecture et l'écriture : une seconde lecture suffit alors.
    await show().catch(show);
    return { links, failed, unshown: null, placesRemoved };
  } catch (e) {
    return { links, failed, unshown: messageOf(e), placesRemoved };
  }
}

async function setLinks(call: Call, itemId: string, field: string, next: (links: string[]) => string[]): Promise<Item> {
  const item = await call('items.get', { id: itemId });
  const links = next(fileLinks(item.fields[field]));
  return call('items.update', { id: itemId, rev: item.rev, fields: { [field]: links.length > 0 ? links : null } });
}

export interface PhotoReserves {
  projectId: string;
  visitId: string;
  visitField: string;
  typeKey: string;
  photosField: string;
  fields: FieldValues;
}

/**
 * Une réserve par photo nommée. La photo est recopiée sur la réserve, puis seulement retirée de la visite : une panne au milieu la laisse au
 * pire aux deux endroits. Rend les réserves créées ; la première erreur arrête et se dit.
 */
export async function reservesFromPhotos(call: Call, p: PhotoReserves, photos: readonly { link: string; title: string }[], onDone: (link: string) => void): Promise<void> {
  for (const { link, title } of photos) {
    const made = await call('items.create', { projectId: p.projectId, typeKey: p.typeKey, title, fields: p.fields });
    // Dès cet instant la réserve existe : reprendre après une erreur ne doit pas la créer deux fois.
    onDone(link);
    const copy = (await call('cardfile.add', { itemId: made.id, copyOf: fileLinkId(link) })).files.at(-1)!;
    await call('items.update', { id: made.id, rev: made.rev, fields: { [p.photosField]: [fileLink(copy.id, copy.fileName)] } });
    await setLinks(call, p.visitId, p.visitField, (now) => now.filter((l) => fileLinkId(l) !== fileLinkId(link)));
    await call('cardfile.remove', { id: fileLinkId(link), unchanged: true });
  }
}
