/** Image d'une fiche dans la galerie (D-734). Fonction pure. */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { fileLinkId, fileLinks } from './link-fields';
import { findType } from './method-model';

/**
 * Pièce jointe à montrer, ou `null`. La vue a choisi un champ « Fichier ou image » : sa première image, et rien d'autre. Sinon la première
 * image d'un champ de ce genre, puis la couverture ou la première image jointe. Une image trop lourde ou retirée est passée.
 */
export function galleryImage(def: MethodDefinition, view: Pick<ViewDef, 'imageField'>, item: Pick<Item, 'id' | 'typeKey' | 'fields'>, attached: { images: Readonly<Record<string, string>>; shown: ReadonlySet<string> }): string | null {
  const fields = (findType(def, item.typeKey)?.fields ?? []).filter((f) => f.type === 'file' && (view.imageField === undefined || f.key === view.imageField));
  const link = fields.flatMap((f) => fileLinks(item.fields[f.key])).map(fileLinkId).find((id) => attached.shown.has(id));
  if (link) return link;
  return view.imageField === undefined ? (attached.images[item.id] ?? null) : null;
}
