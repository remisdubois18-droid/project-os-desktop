/**
 * Brouillon de la notice aux participants (C2, UC-31 ; R-31, D-27).
 *
 * Brouillon à relire par le propriétaire avant tout usage réel ; ne vaut pas avis juridique. Modifiable ici sans
 * toucher au reste (ou, par espace, à l'écran, dans le panneau « Transcription » ou la rubrique « Enregistrements »).
 *
 * Les phrases sans crochets disent des **faits sur le produit** (le son et le texte restent sur le poste ; rien n'est
 * envoyé ailleurs sans un choix visible). Tout ce qui relève de l'organisation (finalité, responsable, contact) reste
 * en passage « [à compléter : … ] » : `recordings.setNotice` refuse une notice qui en garde un. Rien n'est enregistré
 * ni accordé tant qu'une personne n'a pas complété et enregistré la notice.
 */
import type { RecordingNotice } from '../contracts/api/recordings';

/** Début d'un passage à compléter. */
export const NOTICE_PLACEHOLDER = '[à compléter';

export const DEFAULT_NOTICE: RecordingNotice = {
  purpose: '[à compléter : à quoi servira l’enregistrement, par exemple rédiger le compte rendu de la réunion]',
  controller: '[à compléter : nom de l’organisation ou de la personne responsable]',
  recipients: 'Le son et le texte restent sur ce poste. Rien n’est envoyé ailleurs sans un choix visible à l’écran, pour chaque envoi.',
  contact: '[à compléter : adresse ou téléphone pour poser une question ou retirer son accord]',
  other: 'L’accord d’enregistrement peut être retiré à tout moment dans l’application : l’enregistrement s’arrête alors.',
};

export const NOTICE_FIELD_LABELS: Record<keyof RecordingNotice, string> = {
  purpose: 'Finalité',
  controller: 'Responsable',
  recipients: 'Destinataires',
  contact: 'À qui s’adresser',
  other: 'Autres informations',
};

/** Champs de la notice qui gardent un passage « [à compléter : … ] ». */
export function noticePlaceholders(notice: RecordingNotice): (keyof RecordingNotice)[] {
  return (Object.keys(NOTICE_FIELD_LABELS) as (keyof RecordingNotice)[]).filter((k) => notice[k].toLowerCase().includes(NOTICE_PLACEHOLDER));
}

export function noticeHasPlaceholders(notice: RecordingNotice): boolean {
  return noticePlaceholders(notice).length > 0;
}
