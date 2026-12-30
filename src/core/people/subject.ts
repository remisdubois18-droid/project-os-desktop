/**
 * Fiches qui **décrivent** une personne (D-1245) : invité, inscription à une formation, partie prenante, ou élément dont le titre est son nom.
 * « Tout ce qui la concerne » les montre en entier ; ailleurs, un élément qui la cite n'est montré que par le passage. Noyau pur.
 */
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { guestNameKey } from '../guests/config';
import { STAKEHOLDERS_MODULE_ID } from '../stakeholders/config';
import { TRAINING_MODULE_ID } from '../training/config';
import type { NameMatcher } from './everything';

type Block = Record<string, unknown>;
const block = (v: unknown): Block | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Block) : null);

/**
 * Champs qui nomment la personne décrite par un élément de ce type ; `null` : ce type ne décrit pas une personne. Liste vide : son titre la
 * nomme. Un bloc mal réglé est ignoré, comme partout.
 */
export function personFieldsOf(def: MethodDefinition | null, typeKey: string): string[] | null {
  if (!def) return null;
  const guest = guestNameKey(def, typeKey);
  if (guest !== null) return [guest];
  const registrations = block(block(def.modules?.[TRAINING_MODULE_ID])?.registrations);
  if (registrations?.typeKey === typeKey && typeof registrations.personField === 'string') return [registrations.personField];
  const types = block(def.modules?.[STAKEHOLDERS_MODULE_ID])?.types;
  const stakeholder = Array.isArray(types) ? types.map(block).find((t) => t?.typeKey === typeKey) : undefined;
  if (stakeholder) return typeof stakeholder.personField === 'string' ? [stakeholder.personField] : [];
  return null;
}

/** Vrai si l'élément décrit la personne cherchée. */
export function describesPerson(def: MethodDefinition | null, item: { typeKey: string; title: string; fields: FieldValues }, names: NameMatcher): boolean {
  if (names.whole(item.title)) return true;
  const keys = personFieldsOf(def, item.typeKey);
  if (keys === null) return false;
  if (keys.some((k) => typeof item.fields[k] === 'string' && names.designates(item.fields[k]))) return true;
  // Partie prenante nommée par son seul titre (« Quetzal Dupont, direction »).
  return keys.every((k) => !item.fields[k]) && names.designates(item.title);
}
