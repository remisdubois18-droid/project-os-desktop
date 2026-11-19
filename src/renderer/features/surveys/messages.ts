/**
 * Textes des écrans des sondages (chantier SONDAGES, D-258). Les limites de l'anonymat sont dites à l'écran, sans détour, à la
 * création d'un sondage anonyme et en tête de l'urne (« Limites à dire » de la fiche ; question 7 au propriétaire).
 */

/** Ce que l'anonymat garantit. */
export const ANONYMITY_GUARANTEES: readonly string[] = [
  'Aucun nom, aucune heure et aucun ordre d’arrivée ne sont enregistrés avec une réponse.',
  'Les réponses d’une même personne ne sont pas reliées entre elles : un commentaire ne peut pas être rapproché d’une note.',
  'Les bulletins restent sur ce poste : ils ne partent ni vers l’équipe, ni dans le fichier du projet, ni dans l’historique.',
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
  'Tant que le sondage est ouvert, une personne qui lit directement le fichier de la base, ou qui compare deux sauvegardes faites entre deux bulletins, peut retrouver une réponse.',
  'En équipe : si ce poste est perdu, restauré ou réaligné avant la clôture, les bulletins sont perdus.',
];

export const ANONYMITY_TITLE = 'Sondage anonyme : ce qui est garanti, et ce qui ne l’est pas';
export const ANONYMITY_GUARANTEES_TITLE = 'Ce que l’anonymat garantit';
export const ANONYMITY_LIMITS_TITLE = 'Ce que l’anonymat ne garantit pas';

/** Version courte, en tête de l'urne, pour la personne qui répond. */
export const URN_NOTICE =
  'Votre réponse est anonyme : ni votre nom, ni l’heure, ni l’ordre des réponses ne sont enregistrés, et vos réponses ne sont pas reliées entre elles. ' +
  'Attention : la personne qui tient l’urne voit qui répond ; un commentaire peut révéler son auteur ; si tout le monde répond la même chose, la réponse de chacun est connue.';

export const URN_RECORDED = 'Réponse enregistrée. Merci. La page est vide pour la personne suivante.';
export const URN_CODE_HINT = 'Ce code ferme l’urne. Il n’est gardé nulle part : notez-le. Sans lui, l’urne ne se ferme qu’en arrêtant l’application.';
export const URN_CODE_WRONG = 'Ce n’est pas le code de l’urne.';
export const URN_WINDOW_CLOSE = 'L’urne est ouverte : fermez-la avec son code avant de fermer l’application.';
export const URN_ELSEWHERE_NOTE = 'Les bulletins de ce sondage sont tenus sur le poste qui l’a ouvert : l’urne, la recopie et la clôture se font sur ce poste-là.';
export const OTHER_STATION_NOTE = 'Répondre depuis un autre poste : par fichier de réponse (sondage nominatif).';
export const VOTE_NOT_DECISION = 'Un résultat de sondage est une information. Une décision reste à saisir par une personne, dans le registre des décisions.';
export const COPY_BALLOT_NOTE = 'Recopiez un bulletin reçu sur papier ou à l’oral. Aucun nom n’est demandé ni enregistré.';
export const NAMED_ENTRY_NOTE = 'Saisissez la réponse d’une personne, sous son nom. Une réponse est posée en entier : elle remplace, elle ne complète pas.';
export const DUPLICATE_TITLE = 'Une réponse existe déjà sous ce nom';
export const DUPLICATE_MESSAGE = 'Une réponse est déjà enregistrée sous ce nom. Voulez-vous la remplacer par celle-ci, ou garder les deux (deux personnes portent ce nom) ?';
export const THRESHOLD_HINT = 'Nombre de réponses à partir duquel la synthèse est montrée, pour le sondage et pour chaque question. Jamais moins de 5.';
export const NO_WRITE_NOTE = 'Vous pouvez lire les sondages et leur synthèse ; créer, ouvrir, saisir et clore demandent le droit de modifier le projet.';
