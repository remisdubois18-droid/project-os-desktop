/**
 * Participants notés en texte libre dans la fiche d'une réunion (champ « Participants » des méthodes prêtes). La liste des participants
 * fait foi ; ce texte n'est montré que tant qu'elle est vide, pour que la fiche, l'écran et le compte rendu ne se contredisent pas.
 */
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';
import { displayValue } from '../domain/fields';

type MeetingType = Pick<ObjectTypeDef, 'fields'> | undefined;

function notedText(type: MeetingType, fields: FieldValues | undefined, participants: readonly unknown[]): string {
  if (participants.length > 0) return '';
  const def = type?.fields.find((f) => f.key === 'participants') ?? type?.fields.find((f) => f.label.trim().toLowerCase() === 'participants');
  return def ? displayValue(def, fields?.[def.key]) : '';
}

/** Sans tiret ni puce devant, sans virgule ni point-virgule à la fin. */
const bare = (text: string): string => text.replace(/^[\s•*-]+|[\s,;]+$/gu, '');

export function notedParticipants(type: MeetingType, fields: FieldValues | undefined, participants: readonly unknown[]): string {
  // Un nom par ligne, avec ou sans tiret : une seule liste, comme les noms d'un compte rendu.
  return notedText(type, fields, participants).split('\n').map(bare).filter(Boolean).join(', ');
}

/**
 * Les mêmes noms, un par un, pour le geste « Reprendre ces noms » : coupés sur une virgule, un point-virgule ou un retour à la ligne, jamais
 * dans une parenthèse ni sur un autre signe (« et », barre, tiret), qui peut faire partie d'un nom.
 */
export function notedNames(type: MeetingType, fields: FieldValues | undefined, participants: readonly unknown[]): string[] {
  return notedText(type, fields, participants)
    .split(/\n|[,;](?![^()\n]*\))/u)
    .map(bare)
    .filter((name) => /\p{L}/u.test(name));
}
