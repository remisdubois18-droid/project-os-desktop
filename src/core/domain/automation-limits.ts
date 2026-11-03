/**
 * Plafonds des boutons du Kanban (T11a, UC-16, UC-37). Constantes du noyau : modifiables ici, aucun autre fichier n'écrit un chiffre.
 * Aucun quota mensuel, aucun abonnement (D-112, P4). Ce fichier n'importe rien.
 */

/** Cartes touchées au plus par un appui (l'aperçu dit les cartes en trop, elles ne sont pas touchées). */
export const BUTTON_MAX_CARDS_TOUCHED = 20;
/** Cartes créées au plus par un appui de bouton. */
export const BUTTON_MAX_CARDS_CREATED = 20;
/** Boutons actifs au plus par tableau. */
export const BUTTONS_PER_BOARD_MAX = 30;
/** Gestes au plus par bouton. */
export const BUTTON_MAX_STEPS = 10;
/** Nom d'un bouton : refusé s'il est trop long, jamais coupé. */
export const BUTTON_NAME_MAX = 60;
/** Texte d'un commentaire fixe (même borne que les commentaires de carte). */
export const BUTTON_COMMENT_MAX = 2000;
/** Nom d'une étiquette, d'un responsable. */
export const BUTTON_LABEL_NAME_MAX = 40;
export const BUTTON_PERSON_NAME_MAX = 100;
/** « Aujourd'hui + N jours » : N de 0 à 365. */
export const BUTTON_DUE_DAYS_MAX = 365;
/** Taille du bilan d'une exécution (octets, JSON). */
export const RUN_EFFECTS_MAX_BYTES = 16 * 1024;
/** Exécutions rendues par `automation.list`. */
export const RUNS_LISTED_MAX = 50;
/** Exécutions gardées avec leur bilan ; les plus anciennes perdent le bilan, la ligne reste. */
export const RUNS_WITH_EFFECTS_MAX = 200;
/** Taille du texte des gestes d'un bouton (octets). */
export const BUTTON_SPEC_MAX_BYTES = 32 * 1024;
/** Écart toléré entre l'horloge d'un poste et le `today` qu'il envoie (jours). */
export const TODAY_SKEW_DAYS = 2;

/** Occurrences rangées rendues par `automation.list` (les plus récentes d'abord ; les autres restent archivées et restaurables). */
export const DUE_OCCURRENCES_LISTED_MAX = 200;

/** Cartes créées au plus à une ouverture du tableau, toutes répétitions confondues (T11c). Le reste attend l'ouverture suivante. */
export const OPEN_MAX_CARDS_CREATED = 10;
/** Dates manquées proposées au plus par répétition (« Créer aussi les cartes manquées ») ; les plus anciennes sont comptées, pas listées. */
export const MISSED_MAX = 10;
/** Cartes qui se répètent actives au plus par tableau. */
export const CARD_REPEATS_PER_BOARD_MAX = 30;
