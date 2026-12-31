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
  other: 'Si vous retirez votre accord pendant la réunion, l’enregistrement s’arrête et rien n’en est gardé. Un enregistrement déjà terminé reste : demandez sa suppression à l’adresse ci-dessus.',
  legalBasis: '[à compléter : mission d’intérêt public, intérêt légitime ou accord des participants]',
  rights:
    'Vous pouvez demander à consulter ce qui vous concerne, à en recevoir une copie, à le corriger, à le faire effacer ou à en limiter l’usage, et vous y opposer. Vous pouvez aussi adresser une réclamation à la CNIL (cnil.fr).',
};

/**
 * D-1523 : l'organisation choisit sa base légale, Project OS n'en propose pas une d'office. Un accord donné à son employeur ou à son administration est
 * rarement libre. L'accord demandé avant chaque enregistrement reste, quelle que soit la base.
 */
export const LEGAL_BASES: readonly { label: string; text: string }[] = [
  { label: 'Mission d’intérêt public', text: 'La mission d’intérêt public de notre organisation. Vous pouvez vous opposer à l’enregistrement à tout moment.' },
  { label: 'Intérêt légitime', text: 'L’intérêt légitime de notre organisation à garder un compte rendu fidèle. Vous pouvez vous opposer à l’enregistrement à tout moment.' },
  { label: 'Accord des participants', text: 'Votre accord, que vous pouvez retirer à tout moment.' },
];

export const NOTICE_FIELD_LABELS: Record<keyof RecordingNotice, string> = {
  purpose: 'Finalité',
  controller: 'Responsable',
  recipients: 'Destinataires',
  contact: 'À qui s’adresser',
  other: 'Autres informations',
  legalBasis: 'Base légale',
  rights: 'Droits des participants',
};

/** Ordre de lecture d'une notice ; la durée de conservation, lue dans les règles, se place après les destinataires. */
export const NOTICE_ORDER = ['purpose', 'legalBasis', 'controller', 'recipients', 'contact', 'rights', 'other'] as const satisfies readonly (keyof RecordingNotice)[];

/** Ce que le règlement demande et qu'une notice enregistrée avant D-1247 ne dit pas encore. */
export function noticeMissing(notice: RecordingNotice): (keyof RecordingNotice)[] {
  return (['legalBasis', 'rights'] as const).filter((k) => !notice[k]?.trim());
}

/** Notice à relire : ce qui lui manque est proposé, le reste est gardé tel quel. */
export function noticeToReview(notice: RecordingNotice): RecordingNotice {
  return { ...notice, ...Object.fromEntries(noticeMissing(notice).map((k) => [k, DEFAULT_NOTICE[k]])) };
}

/** Champs de la notice qui gardent un passage « [à compléter : … ] ». */
export function noticePlaceholders(notice: RecordingNotice): (keyof RecordingNotice)[] {
  return NOTICE_ORDER.filter((k) => notice[k]?.toLowerCase().includes(NOTICE_PLACEHOLDER));
}

export function noticeHasPlaceholders(notice: RecordingNotice): boolean {
  return noticePlaceholders(notice).length > 0;
}
