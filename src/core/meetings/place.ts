/** Lieu d'une réunion : un champ de sa fiche, reconnu à sa clé ou à son libellé. Même règle partout (écran, invitation, agenda). */
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';

/** Champ « Lieu » d'un type de réunion : une clé `lieu` ou `location`, sinon le libellé « Lieu ». Aucun : `null`. */
export function meetingPlaceField(type: Pick<ObjectTypeDef, 'fields'> | undefined): string | null {
  const texts = (type?.fields ?? []).filter((f) => f.type === 'text');
  return (texts.find((f) => f.key === 'lieu' || f.key === 'location') ?? texts.find((f) => f.label.trim().toLowerCase() === 'lieu'))?.key ?? null;
}

/** Lieu saisi dans la fiche, sans espaces autour ; vide si le type n'a pas ce champ ou s'il n'est pas rempli. */
export function meetingPlace(type: Pick<ObjectTypeDef, 'fields'> | undefined, fields: FieldValues | undefined): string {
  const key = meetingPlaceField(type);
  const value = key ? fields?.[key] : undefined;
  return typeof value === 'string' ? value.trim() : '';
}
