/**
 * Fichiers qu'une équipe apporte (D-538) : comment dire qu'un fichier est en chemin, n'est jamais arrivé, ou ne se pose pas ici ; et la règle
 * des pièces jointes, la même quand on les ajoute et quand elles arrivent. Lu par le moteur et par les écrans : une seule façon de le dire.
 */
import type { AwaitedState } from '../contracts/api/documents-versions';
import { portableFileName } from './archive-paths';
import { cardFileName, hasDirectionControl, isAttachable, isRefusedCardFileType } from './card-notes';

export const AWAITED_LABELS: Readonly<Record<AwaitedState, string>> = { coming: 'Fichier en chemin', stopped: 'Fichier jamais arrivé' };
/** `what` : « Le fichier de la version 3 ». */
export const awaitedSentence = (what: string, state: AwaitedState): string =>
  state === 'coming' ? `${what} n’est pas encore arrivé sur cet ordinateur. Il viendra de l’équipe lors d’un prochain échange.` : `${what} n’est jamais arrivé sur cet ordinateur : le partage du projet s’est arrêté avant. Demandez-le à un collègue.`;

/* ------------------------------------------------------------------------------------------------ Pièces jointes */

export type AttachmentKind = 'cards' | 'meetings';
/** Pourquoi le fichier d'une pièce reçue ne se pose pas ici : son type peut lancer un programme, ou son nom n'est pas de ceux que l'application écrit. */
export type AttachmentRefusal = 'type' | 'name';

/** Nom sous lequel une pièce est rangée à l'ajout. Rendu tel quel quand il est déjà rangé : c'est ce que contrôle l'arrivée. */
export const ATTACHMENT_FILE_NAME: Readonly<Record<AttachmentKind, (name: string) => string>> = {
  cards: cardFileName,
  meetings: (name) => portableFileName(name, 'fichier', 120),
};

const ATTACHMENT_PATH = /^files\/(cards|meetings)\/([0-9a-f-]{36})\/([0-9a-f-]{36})-([^/\\:\0]+)$/i;
/** Forme des chemins que l'application écrit pour une pièce jointe. */
export const isAttachmentPath = (rel: string): boolean => ATTACHMENT_PATH.test(rel);

/** `null` : le fichier de cette ligne se pose à sa place. `owner` : la carte ou la réunion. */
export function attachmentRefusal(kind: AttachmentKind, { id, owner, name, rel }: { id: string; owner: string; name: string; rel: string }): AttachmentRefusal | null {
  // Un type se cache aussi derrière l'extension du chemin.
  if ([name, rel].some((x) => !isAttachable(x) || isRefusedCardFileType(x))) return 'type';
  const path = ATTACHMENT_PATH.exec(rel);
  const isOurs = path !== null && path[1] === kind && path[2] === owner && path[3] === id;
  return isOurs && ATTACHMENT_FILE_NAME[kind](name) === name && !hasDirectionControl(name) ? null : 'name';
}

export const REFUSED_LABEL = 'Fichier non posé ici';
export const REFUSED_SENTENCES: Readonly<Record<AttachmentRefusal, string>> = {
  type: 'Ce type de fichier peut lancer un programme : il n’est pas posé sur cet ordinateur. Demandez-le à la personne qui l’a joint.',
  name: 'Le nom de ce fichier n’est pas accepté sur cet ordinateur. Demandez à la personne qui l’a joint de le renommer et de le joindre de nouveau.',
};
