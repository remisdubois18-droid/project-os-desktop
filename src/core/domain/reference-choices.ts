/**
 * Éléments proposés par un champ « lien vers un élément » (D-708) : la même liste dans la fiche, dans une case de la liste, sur plusieurs
 * lignes et au changement de statut. Écrits comme le lien se lit ensuite (`linkedText`).
 */
import type { Item } from '../contracts/entities';

export interface ReferenceChoice {
  id: string;
  label: string;
}

type Named = Pick<Item, 'id' | 'typeKey' | 'ref' | 'title'> & { deletedAt?: string | null };

/** `exceptId` : l'élément qui porte le champ ; il ne se désigne pas lui-même. */
export const referenceChoices = (items: readonly Named[], refType: string | undefined, exceptId?: string): ReferenceChoice[] =>
  items.filter((i) => i.typeKey === refType && i.id !== exceptId && !i.deletedAt).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));

/** Les mêmes, dans l'ordre des références (« S-2 » avant « S-10 ») : groupes d'un tableau ou d'une liste (D-733). */
export const linkChoices = (items: readonly Named[], refType: string | undefined): ReferenceChoice[] =>
  referenceChoices([...items].sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true })), refType);
