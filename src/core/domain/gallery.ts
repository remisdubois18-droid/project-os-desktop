/** Image d'une fiche dans la galerie (D-734). Fonction pure. */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { isCoverImage } from './board-look';
import { fileLinkId, fileLinkName, fileLinks } from './link-fields';
import { findType } from './method-model';

/**
 * Pièce jointe à montrer, ou `null`. La vue a choisi un champ « Fichier ou image » : sa première image, et rien d'autre. Sinon la première
 * image d'un champ de ce genre, puis `attached`, la couverture ou la première image jointe.
 */
export function galleryImage(def: MethodDefinition, view: Pick<ViewDef, 'imageField'>, item: Pick<Item, 'id' | 'typeKey' | 'fields'>, attached: Readonly<Record<string, string>>): string | null {
  const fields = (findType(def, item.typeKey)?.fields ?? []).filter((f) => f.type === 'file' && (view.imageField === undefined || f.key === view.imageField));
  const link = fields.flatMap((f) => fileLinks(item.fields[f.key])).find((l) => isCoverImage(fileLinkName(l)));
  if (link) return fileLinkId(link);
  return view.imageField === undefined ? (attached[item.id] ?? null) : null;
}
