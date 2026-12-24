/** Valeur vide d'un champ : règle unique, lue par les champs et par les conditions. */
import type { FieldValue } from '../contracts/entities';

export function isEmpty(value: FieldValue | undefined): boolean {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}
