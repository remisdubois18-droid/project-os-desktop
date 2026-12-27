/**
 * Textes des écrans des sondages (chantier SONDAGES, D-258). Les limites de l'anonymat sont dites à l'écran, sans détour, à la
 * création d'un sondage anonyme et en tête de l'urne (« Limites à dire » de la fiche ; question 7 au propriétaire).
 */
import type { SurveyUrn } from '../../../core/contracts/api/surveys';
import type { SurveyMode } from '../../../core/surveys';

/** Ce que l'anonymat garantit. */
export const ANONYMITY_GUARANTEES: readonly string[] = [
  'Aucun nom, aucune heure et aucun ordre d’arrivée ne sont enregistrés avec une réponse.',
  'Les réponses d’une même personne ne sont pas reliées entre elles : un commentaire ne peut pas être rapproché d’une note.',
  'Les bulletins restent sur ce poste : ils ne partent ni dans le fichier du projet, ni dans l’historique.',
  'La synthèse n’apparaît qu’après la clôture, et seulement à partir du seuil de réponses ; les bulletins sont alors supprimés.',
  'Un sondage anonyme clos ne se rouvre pas.',
];

/** Ce que l'anonymat ne garantit pas. */
export const ANONYMITY_LIMITS: readonly string[] = [
  'L’organisateur présent à l’urne voit qui passe, et voit le compteur monter.',
  'L’organisateur peut ajouter des bulletins par la recopie.',
  'L’organisateur a pu lire les bulletins papier qu’il recopie.',
  'Si tout le monde répond la même chose, chacun sait ce que chacun a répondu.',
  'Un commentaire peut révéler son auteur (un nom, un style, un fait connu).',
  'Tant que le sondage est ouvert, une sauvegarde complète de l’Espace de travail contient les bulletins, sans nom ni date, et les garde après la clôture ; une personne qui lit directement le fichier de la base, ou qui compare deux sauvegardes faites entre deux bulletins, peut retrouver une réponse.',
  'Si ce poste est perdu avant la clôture, ses bulletins sont perdus ; restauré depuis une sauvegarde, il perd les bulletins déposés après elle.',
];

export const ANONYMITY_TITLE = 'Sondage anonyme : ce qui est garanti, et ce qui ne l’est pas';
export const ANONYMITY_GUARANTEES_TITLE = 'Ce que l’anonymat garantit';
export const ANONYMITY_LIMITS_TITLE = 'Ce que l’anonymat ne garantit pas';

/** Version courte, en tête de l'urne, pour la personne qui répond. */
export const URN_NOTICE =
  'Votre réponse est anonyme : ni votre nom, ni l’heure, ni l’ordre des réponses ne sont enregistrés, et vos réponses ne sont pas reliées entre elles. ' +
  'Attention : la personne qui tient l’urne voit qui répond ; un commentaire peut révéler son auteur ; si tout le monde répond la même chose, la réponse de chacun est connue.';

export const URN_RECORDED = 'Réponse enregistrée. Merci. La page est vide pour la personne suivante.';
/** Bulletin refusé parce que le sondage a été retiré pendant l'urne : phrase neutre, qui n'en dit pas la raison. */
export const URN_REFUSED = 'Votre réponse n’a pas pu être enregistrée, et rien n’en a été gardé. Prévenez la personne qui tient l’urne.';
export const URN_CODE_HINT = 'Ce code ferme l’urne. Il n’est gardé nulle part : notez-le. Sans lui, l’urne ne se ferme qu’en arrêtant l’application.';
export const URN_CODE_WRONG = 'Ce n’est pas le code de l’urne.';
/** Délai après un code faux : aucun code n'est accepté avant. */
export const urnRetryNotice = (seconds: number) => `Nouvel essai possible dans ${Math.max(1, seconds)} s.`;
export const URN_WINDOW_CLOSE = 'L’urne est ouverte : fermez-la avec son code avant de fermer l’application.';
export const URN_ELSEWHERE_NOTE =
  'Les bulletins de ce sondage sont tenus sur le poste qui l’a ouvert : l’urne, la recopie et la synthèse se font sur ce poste-là. S’il est perdu, le sondage peut être clos ici, sans résultat.';
/** Clôture là où l'urne n'est pas (G-reunions-6) : ce qui est perdu, et ce qu'il vaut mieux faire si l'autre poste marche. */
export const CLOSE_WITHOUT_RESULTS =
  'Aucune synthèse ne sera montrée. Les bulletins restés sur le poste qui a ouvert le sondage y seront supprimés sans être comptés. Si ce poste fonctionne encore, faites la clôture là-bas. Un sondage anonyme clos ne se rouvre pas.';
export const OTHER_STATION_NOTE = 'Répondre depuis un autre poste : par fichier de réponse (sondage nominatif).';

/* Projet partagé avec une équipe : chacun répond depuis son ordinateur, sauf aux sondages anonymes (D-258 : l'urne ne voyage pas). */
export const SHARED_ANONYMOUS_NOTE =
  'Ce projet est partagé : on ne vote que sur l’ordinateur qui ouvre le sondage. Vos collègues ne pourront pas voter depuis le leur. Pour que chacun réponde depuis son ordinateur, choisissez « Nominatif ».';
export const SHARED_NAMED_NOTE = 'Ce projet est partagé : toute personne qui y a accès lira les réponses, avec les noms.';
/** Ajoutée à la confirmation d'ouverture d'un sondage anonyme. */
export const SHARED_OPEN_ANONYMOUS = 'Ce projet est partagé : vos collègues devront voter sur cet ordinateur. Sa synthèse ne pourra se faire que d’ici.';
export const SHARED_URN_HERE_NOTE = 'Vos collègues voient ce sondage, mais ils ne peuvent voter que sur cet ordinateur.';
export const sharedUrnElsewhere = (openedBy: string): string =>
  `${openedBy} a ouvert ce sondage sur son ordinateur. C’est là que l’on vote, et là qu’il se clôt avec sa synthèse. Elle arrivera ici après la clôture.`;
export const SHARED_ANSWER_NOTE =
  'Vos collègues répondent ici depuis leur ordinateur, s’ils peuvent modifier quelque chose dans ce projet. Les autres répondent par un fichier de réponse. Toute personne qui a accès au projet lit les réponses, avec les noms.';
export const SHARED_READER_NOTE = 'Ce projet vous est ouvert en Lecture. Pour répondre, demandez le fichier du questionnaire, puis cliquez sur « Répondre à un questionnaire reçu ».';
/** Bloc « Réponse par fichier ». */
export const FILE_NOTE =
  'Pour une personne qui a Project OS sur un autre poste : remettez-lui le fichier de questionnaire (courriel, clé, dossier partagé) ; elle répond dans son application et vous renvoie un fichier de réponse, que vous importez ici. La réponse est nominative. Rien n’est envoyé par l’application.';
export const SHARED_FILE_NOTE =
  'Pour une personne qui a Project OS sans accès au projet, ou en Lecture : remettez-lui le fichier du questionnaire. Elle répond dans son application et vous renvoie un fichier de réponse, que vous importez ici. La réponse porte son nom. L’application n’envoie pas ces fichiers.';

export interface OpenSurveyView {
  mode: SurveyMode;
  urn: SurveyUrn;
  shared: boolean;
  /** La personne peut enregistrer une réponse ici. */
  mayAnswer: boolean;
  /** Projet en cours, ouvert à la personne en Lecture. Un projet clos n'accepte aucune réponse, même par fichier. */
  reader: boolean;
  openedBy: string;
}
/** Phrases d'un sondage ouvert : `top` près du compteur ou de l'urne, `bottom` en fin de bloc ; `null` : rien à dire. */
export function openNotes(v: OpenSurveyView): { top: string | null; bottom: string | null } {
  if (!v.shared) return { top: v.urn === 'elsewhere' ? URN_ELSEWHERE_NOTE : null, bottom: v.mode === 'named' ? OTHER_STATION_NOTE : null };
  if (v.mode === 'anonymous') return { top: v.urn === 'here' ? SHARED_URN_HERE_NOTE : sharedUrnElsewhere(v.openedBy), bottom: null };
  if (v.reader) return { top: SHARED_READER_NOTE, bottom: null };
  return { top: null, bottom: v.mayAnswer ? SHARED_ANSWER_NOTE : null };
}

export const VOTE_NOT_DECISION = 'Un résultat de sondage est une information. Une décision reste à saisir par une personne, dans le registre des décisions.';
export const COPY_BALLOT_NOTE = 'Recopiez un bulletin reçu sur papier ou à l’oral. Aucun nom n’est demandé ni enregistré.';
export const NAMED_ENTRY_NOTE = 'Saisissez la réponse d’une personne, sous son nom. Une réponse est posée en entier : elle remplace, elle ne complète pas.';
export const DUPLICATE_TITLE = 'Une réponse existe déjà sous ce nom';
export const DUPLICATE_MESSAGE = 'Une réponse est déjà enregistrée sous ce nom. Voulez-vous la remplacer par celle-ci, ou garder les deux (deux personnes portent ce nom) ? Fermer cette fenêtre annule l’envoi : rien n’est enregistré.';
export const THRESHOLD_HINT = 'Nombre de réponses à partir duquel la synthèse est montrée, pour le sondage et pour chaque question. Jamais moins de 5.';
export const SEND_CANCELLED = 'Envoi annulé : rien n’a été enregistré.';
/** Sondage anonyme ouvert, sur le poste de l'urne (réponse du propriétaire du 2026-11-19, D-260 : « Garder et prévenir »). */
export const BACKUP_OPEN_NOTE =
  'Tant que ce sondage est ouvert, une sauvegarde complète de l’Espace de travail faite sur ce poste contient ses bulletins, sans nom ni date ; elle les garde même après la clôture. L’export des données de l’Espace de travail ne les contient pas.';
/** Retrait d'un sondage anonyme ouvert (D-326) : ses bulletins le suivent en corbeille, effacés seulement par la suppression définitive. */
export const REMOVE_OPEN_ANONYMOUS = 'Les bulletins déjà déposés le suivent dans la corbeille ; ils ne sont effacés qu’à sa suppression définitive.';
/** Même geste, là où l'urne n'est pas. */
export const REMOVE_OPEN_ELSEWHERE = 'Les bulletins déjà déposés restent sur le poste qui a ouvert le sondage ; ils ne sont effacés qu’à sa suppression définitive.';
/** Réponses nominatives une à une : pour qui peut modifier le projet (même règle que leur export). */
export const READ_RESPONSE_NOTE = 'Lire une réponse demande de pouvoir modifier ce projet.';

/** Question posée avant l'ouverture : elle parle du mode qui est à l'écran. */
export const openSurveyMessage = (mode: SurveyMode, unsaved: boolean, shared = false): string =>
  `${unsaved ? 'Vos modifications seront enregistrées d’abord. ' : ''}${
    mode === 'anonymous'
      ? `Une fois ouvert, le questionnaire, le mode et le seuil ne changent plus. Ce poste devient le poste de l’urne : les bulletins y restent jusqu’à la clôture. Un sondage anonyme clos ne se rouvre pas.${shared ? ` ${SHARED_OPEN_ANONYMOUS}` : ''}`
      : 'Une fois ouvert, le questionnaire et le mode ne changent plus.'
  }`;

/** Brouillon enregistré par quelqu'un d'autre pendant la saisie (G-reunions-8) : rien n'est effacé, la personne choisit. */
export const DRAFT_KEEP_MINE = 'Garder ma saisie';
export const DRAFT_TAKE_SAVED = 'Prendre la version à jour';
export const DRAFT_CHOICE_HINT = 'Si vous gardez votre saisie, elle remplacera cette version à l’enregistrement. Si vous prenez la version à jour, votre saisie sera effacée.';
export const DRAFT_OPENED_NOTE = 'Ce sondage a été ouvert pendant votre saisie : son questionnaire ne se modifie plus.';
export const DRAFT_KEEP_AS_NEW = 'Garder ma saisie dans un nouveau brouillon';
