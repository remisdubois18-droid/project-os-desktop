/**
 * Libellés de la vue Gantt (BAO-3) : SVAR n'a pas de traduction française du Gantt ; tout le texte montré par la vue vient d'ici.
 * Les dates s'écrivent par `formatDateFr` (`core/domain/dates.ts`).
 */
import { formatDateFr } from '../../../../core/domain/dates';

export const SWITCH_LABEL = 'Affichage du planning';
export const SWITCH_TIMELINE = 'Frise';
export const SWITCH_GANTT = 'Gantt';

export const GANTT_REGION = 'Diagramme de Gantt';
export const GANTT_CHART_HINT =
  'Glissez une barre pour la déplacer, tirez son bord droit pour l’allonger (la dépose tombe sur un jour de travail de la personne en charge) ; tirez d’un rond au bout d’une barre vers le début d’une autre pour créer un lien fin → début. Au clavier, utilisez la liste sous le diagramme.';
export const KEYBOARD_HINT =
  'Au clavier : placez-vous sur un élément de la liste, puis Alt + flèche droite ou gauche pour le déplacer d’un jour de travail de la personne en charge, Alt + Maj + flèche droite ou gauche pour l’allonger ou le raccourcir d’un jour de travail.';
export const KEYSHORTCUTS = 'Alt+ArrowRight Alt+ArrowLeft Alt+Shift+ArrowRight Alt+Shift+ArrowLeft';

export const READONLY_COPY = 'Copie partielle : le Gantt est en lecture seule.';
export const READONLY_PROJECT = 'Ce projet n’est pas modifiable : le Gantt est en lecture seule.';
export const READONLY_RIGHTS = 'Votre compte ne peut pas modifier les éléments de ce projet : le Gantt est en lecture seule.';
export const LINKS_READONLY = 'Votre compte ne peut pas créer ni retirer de dépendance dans ce projet.';
export const LINKS_UNREAD = 'Les dépendances ne sont pas lues pour votre compte : aucune flèche n’est dessinée et le calcul des marges les ignore.';

export const CALENDAR_UNREAD =
  'Les jours de travail de l’équipe ne sont pas lus : aucune marge ni chemin critique n’est affiché, et les flèches du clavier déplacent d’un jour du calendrier.';
export const CALENDAR_SENTENCE =
  'Marges et chemin critique comptés en jours de travail de la personne en charge de chaque élément (sinon de l’équipe), dits dans la colonne « Jours comptés » ; jours non travaillés de l’équipe hachurés.';
export const RULE_SENTENCE =
  'Le calcul ne déplace aucune date. Éléments annulés : hors du calcul. Éléments terminés : gardés avec leurs dates. Jalons d’étape : en lecture (ils se changent dans l’onglet « Étapes et jalons »).';
export const CRITICAL_LEGEND = 'Barre à bord épais et marquée « ! » : élément critique (marge nulle ou négative).';

export const TABLE_CAPTION = 'Éléments du Gantt';
export const COL_ITEM = 'Élément';
export const COL_START = 'Début';
export const COL_END = 'Fin';
export const COL_DURATION = 'Durée (jours de travail)';
export const COL_TOTAL = 'Marge totale';
export const COL_FREE = 'Marge libre';
export const COL_CRITICAL = 'Critique';
export const COL_PREDECESSORS = 'Prédécesseurs';
export const YES = 'oui';
export const NO = 'non';
export const NONE = 'aucun';
export const NOT_COMPUTED = 'non calculée';
export const MILESTONE = 'jalon';
export const PHASE_MILESTONE = 'jalon d’étape, en lecture';

export const UNPLANNED_TITLE = (n: number) => `Non planifiés (${n})`;
export const OTHER_PROJECT_TITLE = 'Dépendances vers un autre projet (montrées, hors du calcul)';
export const OTHER_PROJECT_END = 'élément d’un autre projet';
export const LATE_TITLE = 'Retards sur une dépendance';
export const EXCLUDED_TITLE = 'Hors du calcul des marges';

export const ADD_LINK_TITLE = 'Ajouter une dépendance fin → début';
export const ADD_LINK_SUCC = 'Élément';
export const ADD_LINK_PRED = 'Dépend de';
export const ADD_LINK_SUBMIT = 'Ajouter le lien';
export const REMOVE_LINK = (ref: string) => `Retirer le lien vers ${ref}`;
export const CHOOSE = '— choisir —';

export const UNDO = 'Annuler';
export const WORKING = 'Enregistrement…';

export const days = (n: number): string => `${n} ${Math.abs(n) > 1 ? 'jours' : 'jour'}`;
export const floatText = (n: number | null): string => (n === null ? NOT_COMPUTED : n < 0 ? `${days(n)} (retard)` : days(n));

export const announceMoved = (ref: string, start: string, end: string) => `${ref} déplacé : du ${formatDateFr(start)} au ${formatDateFr(end)}.`;
export const announceResized = (ref: string, start: string, end: string) => `${ref} : du ${formatDateFr(start)} au ${formatDateFr(end)}.`;
export const announceMilestone = (ref: string, date: string) => `${ref} déplacé au ${formatDateFr(date)}.`;
export const announceLinked = (succ: string, pred: string) => `Lien ajouté : ${succ} dépend de ${pred}.`;
export const announceUnlinked = (succ: string, pred: string) => `Lien retiré : ${succ} ne dépend plus de ${pred}.`;
export const announceUndone = 'Changement annulé.';
export const announceFailed = (why: string) => `Le changement n’a pas été enregistré : ${why}`;
export const undoRefused = (why: string) => `Impossible d’annuler : ${why}`;

export const NO_START_ROLE = 'Ce type d’élément n’a pas de date de début : sa barre ne s’allonge pas.';
export const NO_START_VALUE = 'Renseignez d’abord le début dans la fiche pour allonger cette barre.';
export const NO_DATE_ROLE = 'Ce type d’élément n’a pas de date modifiable.';
export const PHASE_READONLY = 'Les jalons d’étape se changent dans l’onglet « Étapes et jalons ».';
export const END_BEFORE_START = 'La fin ne peut pas précéder le début.';
export const LINK_TYPE_REFUSED = 'Seuls les liens fin → début sont pris en charge : tirez du bout droit d’une barre vers le début d’une autre.';
export const LINK_SAME = 'Un élément ne peut pas dépendre de lui-même.';
export const LINK_EXISTS = 'Ce lien existe déjà.';
export const CHANGED_SINCE = 'les dates ont été changées depuis';
export const LINK_GONE = 'le lien n’existe plus';

export const excludedReason = (reason: string): string =>
  reason === 'cycle' ? 'dépendances en boucle' : reason === 'out_of_range' ? 'date hors de 2000 à 2999' : reason === 'no_dates' ? 'sans dates' : reason;
export const lateLine = (succ: string, pred: string, n: number) => `${succ} commence ${days(n)} de travail avant la fin de ${pred}.`;

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const WEEKDAYS_SHORT = ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'];

/* Relance 1 : jours de la personne en charge de chaque ligne. */
export const COL_DAYS = 'Jours comptés';
/** Repli sur l'équipe faute de lire les jours de la personne. */
export const teamFallback = (team: string, name: string): string => `${team} : jours de ${name} non lus`;
export const externalPred = (ref: string, other: string | null) => `${ref} dépend de ${other ?? OTHER_PROJECT_END}, dans un autre projet.`;
export const externalSucc = (ref: string, other: string | null) => `${other ? `${other}, dans un autre projet,` : `Un ${OTHER_PROJECT_END}`} dépend de ${ref}.`;
