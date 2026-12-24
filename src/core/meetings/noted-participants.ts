/**
 * Participants notés en texte libre dans la fiche d'une réunion (champ « Participants » des méthodes prêtes). La liste des participants
 * fait foi ; ce texte n'est montré que tant qu'elle est vide, pour que la fiche, l'écran et le compte rendu ne se contredisent pas.
 */
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';
import { displayValue } from '../domain/fields';

export function notedParticipants(type: Pick<ObjectTypeDef, 'fields'> | undefined, fields: FieldValues | undefined, participants: readonly unknown[]): string {
  if (participants.length > 0) return '';
  const def = type?.fields.find((f) => f.key === 'participants') ?? type?.fields.find((f) => f.label.trim().toLowerCase() === 'participants');
  // Un nom par ligne, avec ou sans tiret : une seule liste, comme les noms d'un compte rendu.
  const lines = def ? displayValue(def, fields?.[def.key]).split('\n') : [];
  return lines
    .map((l) => l.replace(/^[\s•*-]+|[\s,;]+$/gu, ''))
    .filter(Boolean)
    .join(', ');
}
