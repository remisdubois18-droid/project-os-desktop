/** Textes du réseau des tâches (D-744 à D-746). */
export const NETWORK_REGION = 'Réseau des tâches';
export const NETWORK_HINT =
  'Chaque case est une tâche, chaque flèche va d’une tâche à celle qui l’attend. La place d’une case ne dit rien de ses dates. Cliquez sur une case pour ouvrir sa fiche.';
export const NETWORK_LINK_HINT = 'Tirez le point à droite d’une case jusqu’à une autre pour les enchaîner. Cliquez sur une flèche pour la retirer.';
export const NETWORK_CRITICAL = 'Case à bord épais et marquée « ! » : tâche critique, le moindre retard repousse la fin.';
export const NETWORK_KEYBOARD = 'Au clavier, tout se fait dans la liste sous le dessin.';
export const LIST_CAPTION = 'Éléments du planning';
export const looseTitle = (n: number): string => `Sans enchaînement (${n})`;
export const NO_LINK_YET = 'Aucune tâche n’est encore enchaînée.';
export const NO_LINK_HOW = 'Tirez le point à droite d’une case jusqu’à celle qui doit la suivre.';
export const EMPTY_TITLE = 'Aucune tâche à montrer';
export const EMPTY_TEXT = 'Ajoutez une première tâche avec la ligne ci-dessous, puis enchaînez-la à la suivante.';
export const FILTER_EMPTY_NETWORK = 'Le filtre cache toutes les tâches du réseau.';
export const VIEW_EMPTY_NETWORK = 'La condition de cette vue cache toutes les tâches du réseau.';
export const FILTER_LEAVES_NOTHING = 'Le filtre ne laisse aucune tâche à montrer dans le réseau.';
export const CRITICAL_LEAVES_NOTHING = 'Aucune tâche critique n’est montrée ici.';
export const EMPTY_READ_ONLY = 'Ce projet n’a pas encore de tâche.';
export const NO_DATE = 'Sans date';
export const inside = (parent: string): string => `Dans ${parent}`;
export const alsoAfter = (refs: readonly string[]): string => `Attend aussi ${refs.join(', ')}`;
/** Même chose, là où la place manque. */
export const alsoAfterShort = (n: number): string => `+ ${n} avant`;
export const LATE = 'En retard';
export const DONE = 'Terminé';
export const EARLY_START = 'Début tôt';
export const EARLY_FINISH = 'Fin tôt';
export const LATE_START = 'Début tard';
export const LATE_FINISH = 'Fin tard';
export const DURATION = 'Durée';
export const FLOAT = 'Marge';
export const MILESTONE = 'Jalon';
export const CRITICAL = 'critique';
export const removeArrow = 'Retirer cet enchaînement';
export const CLOSE_ARROW = 'Fermer';
/** « T-5 attend T-2 (début → début, + 2 j) ». */
export const arrowText = (after: string, before: string, label: string): string => `${after} attend ${before}${label ? ` (${label})` : ''}`;

export const KEEP = 'Garder comme schéma';
export const KEEP_HINT = 'Un schéma du projet, à arranger à la main, à imprimer ou à exporter. Il ne suit pas les enchaînements ajoutés ensuite.';
export const keptTitle = (day: string): string => `Réseau des tâches du ${day}`;
export const KEEP_NOTHING = 'Il n’y a aucune tâche à garder.';
export const keepTooMany = (max: number): string => `Un schéma porte ${max.toLocaleString('fr')} cases au plus : réduisez le réseau avec le filtre.`;
export const progress = (percent: number): string => `fait à ${percent} %`;
