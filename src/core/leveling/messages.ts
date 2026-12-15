/**
 * Phrases du lissage de la charge (BAO-26, étape 4 ; UC-18). Une seule source pour l'écran et les essais ; le guide les reprend mot pour mot.
 */
import { formatAmount } from '../finance/format';

/** Règles écrites à l'écran (et au guide, chapitre 6, « Lisser la charge »). */
export const LEVEL_RULES: readonly string[] = [
  'Le lissage propose seulement de repousser des éléments ; il n’avance jamais une date et n’applique rien de lui-même.',
  'Il ne propose jamais un élément terminé ou annulé, un jalon, un élément d’un autre projet, un élément sans début ou sans fin, ni un élément qui a des sous-éléments.',
  'Un élément déjà commencé (début avant aujourd’hui, ou état de la catégorie « en cours ») n’est proposé que dans sa marge libre : aucune tâche qui suit ne bouge et la fin du projet non plus ; une tâche qui suit déjà commencée, ou un jalon, n’est jamais repoussée.',
  'Il cherche d’abord dans la marge libre de l’élément (aucune autre tâche ne bouge), puis dans sa marge totale (les tâches qui suivent sont repoussées juste assez, la fin du projet ne bouge pas).',
  'Au-delà, la proposition repousse la fin du projet : elle est montrée à part et décochée ; vous choisissez.',
  'La durée d’un élément repoussé est gardée en jours de travail de sa personne responsable, sinon de l’équipe ; la charge et la capacité sont comptées comme dans la rubrique « Charge ».',
];

/** Borne du nombre d'éléments déplacés atteinte. */
export const levelBounded = (max: number): string =>
  `Le lissage s’est arrêté à ${max} éléments déplacés (borne d’un lissage) : appliquez ces propositions, puis proposez un nouveau lissage.`;

export const LEVEL_NO_CALENDAR = 'Jours de travail de l’équipe non lus : aucun lissage ne peut être proposé.';
export const LEVEL_NOT_CONFIGURED = 'La méthode de ce projet ne configure pas la charge : aucun lissage.';
export const LEVEL_NO_OVERLOAD = 'Aucune surcharge par rapport à la capacité des personnes : rien à lisser.';

/** Ligne d'une proposition d'élément déjà commencé (réponse 7 du propriétaire, D-274). */
export const LEVEL_STARTED_NOTE = 'Déjà commencée : repoussée dans sa marge libre, sans toucher aux suivantes ni à la fin du projet.';
/** Mention d'une ligne calculée sur les jours de l'équipe faute de lire ceux de la personne (sur le modèle de `ShiftTask.mention`). */
export const LEVEL_TEAM_MENTION = 'Calculé sur les jours de l’équipe : ceux de la personne ne sont pas lisibles par votre compte.';
/** Phrase du guide sur les boucles de liens (m6). */
export const LEVEL_GUIDE_LOOPS =
  'Un élément pris dans une boucle de dépendances n’est pas proposé, et il est hors du calcul de la fin du projet : cette fin peut alors être sous-estimée, et une proposition qui la dépasserait est classée « repousse la fin du projet », donc décochée.';

export type LevelMargin = 'free' | 'total' | 'end';

/** Mot de la marge employée, montré à côté de chaque proposition. */
export const MARGIN_WORDS: Readonly<Record<LevelMargin, string>> = {
  free: 'dans sa marge libre',
  total: 'dans sa marge totale',
  end: 'repousse la fin du projet',
};

/** Raisons pour lesquelles un élément d'une période en surcharge n'est pas proposé. */
export type LevelExclusion = 'done' | 'cancelled' | 'milestone' | 'no_dates' | 'parent' | 'load_dates' | 'not_scheduled' | 'no_room';

export const EXCLUSION_WORDS: Readonly<Record<LevelExclusion, string>> = {
  done: 'terminé',
  cancelled: 'annulé',
  milestone: 'jalon',
  no_dates: 'sans début ou sans fin',
  parent: 'a des sous-éléments',
  load_dates: 'sa charge ne suit pas ses dates de début et de fin',
  not_scheduled: 'hors du calcul des marges (dépendances en boucle ou dates hors 2000 à 2999)',
  no_room: 'aucun jour où le repousser sans créer une autre surcharge',
};

/** Raison d'une proposition : la surcharge qu'elle réduit. */
export function overloadReason(resource: string, periodLabel: string, load: number, capacity: number, unit: string): string {
  return `Surcharge de ${resource} — ${periodLabel} : ${formatAmount(load)} ${unit} pour une capacité de ${formatAmount(capacity)} ${unit}`;
}

/** Surcharge qui reste après le lissage. */
export function remainingText(resource: string, periodLabel: string, load: number, capacity: number, unit: string): string {
  return `${resource} — ${periodLabel} : ${formatAmount(load)} ${unit} pour une capacité de ${formatAmount(capacity)} ${unit} (dépassement de ${formatAmount(load - capacity)} ${unit})`;
}
