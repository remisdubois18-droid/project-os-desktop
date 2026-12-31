/**
 * Libellés de la vue Gantt (BAO-3) : SVAR n'a pas de traduction française du Gantt ; tout le texte montré par la vue vient d'ici.
 * Les dates s'écrivent par `formatDateFr` (`core/domain/dates.ts`).
 */
import { formatDateFr, localDay } from '../../../../core/domain/dates';
import { DEPENDENCY_TYPE_LABELS, effectiveTiming, isDefaultTiming, lagShort, timingLong, timingShort, type DependencyType } from '../../../../core/domain/link-timing';
import { halvesAfterDates, type DayHalves } from '../../../../core/domain/day-halves';
import { decimalText, plural } from '../../../../core/domain/text';
import { REPLACEMENT_END_LABEL } from '../../../../core/portfolio/dependencies';

export const SWITCH_LABEL = 'Affichage du planning';
export const SWITCH_TIMELINE = 'Frise';
export const SWITCH_GANTT = 'Gantt';
export const SWITCH_NETWORK = 'Réseau';
export const SWITCH_TEAM = 'Équipe';

/* D-1290 : les contrôles du planning, sous « Analyser » dans tous les affichages. */
export const ANALYSE = 'Analyser';
export const ANALYSE_CHECK = 'Vérifier le planning…';
export const ANALYSE_LOAD = 'Montrer la charge';
export const ANALYSE_LOAD_HIDE = 'Masquer la charge';
export const ANALYSE_LOAD_NONE = 'La méthode de ce projet ne suit pas la charge. Ajoutez une charge à ses tâches dans le Studio.';
export const ANALYSE_CHANCE = 'Chance de tenir la date…';
export const ANALYSE_TREND = 'Jalons qui glissent…';

export const GANTT_REGION = 'Diagramme de Gantt';
export const GANTT_SCROLL_AREA = 'Dates du diagramme, à faire défiler avec les flèches';
export const SKIP_TO_LIST = 'Aller à la liste des éléments du planning';
export const GANTT_CHART_HINT =
  'Glissez une barre pour la déplacer, tirez son bord droit pour l’allonger (la dépose tombe sur un jour de travail de la personne en charge) ; tirez d’un rond au bout d’une barre vers un bout d’une autre pour créer un lien (fin → début, début → début, fin → fin ou début → fin, selon les bouts choisis). Un élément qui bouge repousse ses successeurs non terminés. Au clavier, utilisez la liste sous le diagramme.';
export const KEYBOARD_HINT =
  'Au clavier : placez-vous sur un élément de la liste, puis Alt + flèche droite ou gauche pour le déplacer d’un jour de travail de la personne en charge, Alt + Maj + flèche droite ou gauche pour l’allonger ou le raccourcir d’un jour de travail, Alt + flèche haut ou bas pour monter ou descendre sa ligne.';
export const KEYSHORTCUTS = 'Alt+ArrowRight Alt+ArrowLeft Alt+Shift+ArrowRight Alt+Shift+ArrowLeft Alt+ArrowUp Alt+ArrowDown';

export const READONLY_COPY = 'Copie partielle : le Gantt est en lecture seule.';
export const READONLY_PROJECT = 'Ce projet n’est pas modifiable : le Gantt est en lecture seule.';
/** Phrase de la lecture seule : copie, sinon projet non modifiable. */
export const readOnlySentence = (copy: boolean): string => (copy ? READONLY_COPY : READONLY_PROJECT);
export const LINKS_UNREAD = 'Aucune flèche n’est dessinée, les marges ignorent les dépendances et déplacer un élément ne repousse pas les suivants.';

export const CALENDAR_UNREAD =
  'Les jours de travail de l’équipe ne sont pas lus : aucune marge ni chemin critique n’est affiché, et les flèches du clavier déplacent d’un jour du calendrier.';
export const CALENDAR_SENTENCE =
  'Marges et chemin critique comptés en jours de travail de la personne en charge de chaque élément (sinon de l’équipe), dits dans la colonne « Jours comptés » ; jours non travaillés de l’équipe hachurés.';
export const RULE_SENTENCE =
  'Le calcul des marges ne déplace aucune date ; « Recalculer le planning… » place les tâches d’après leurs dépendances, après votre accord. Un geste du Gantt ou un lien changé ici repousse juste assez les éléments qui suivent, jamais plus tôt. Ceux qui sont commencés, terminés ou annulés ne bougent pas. Un seul « Annuler » remet tout.';
/** Seulement si la méthode a des étapes : sans elles, ni jalon d'étape ni rubrique (G-planning-13). */
export const PHASE_RULE = 'Jalons d’étape : en lecture (ils se changent dans la rubrique « Étapes et jalons »).';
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
export const OTHER_PROJECT_TITLE = 'Dépendances vers un autre projet ou un élément supprimé (montrées, hors du calcul)';
export const OTHER_PROJECT_END = 'élément d’un autre projet';
const ABSENT = `supprimé ou ${REPLACEMENT_END_LABEL}`;
/** Élément du projet qui n'est plus dans la liste lue : supprimé, ou hors de la copie tenue sur ce poste. */
export const ABSENT_END = `élément ${ABSENT}`;
export const LATE_TITLE = 'Retards sur une dépendance';
export const EXCLUDED_TITLE = 'Hors du calcul des marges';

export const ADD_LINK_TITLE = 'Ajouter une dépendance';
export const ADD_LINK_SUCC = 'Élément';
export const ADD_LINK_PRED = 'Dépend de';
export const ADD_LINK_SUBMIT = 'Ajouter le lien';
export const REMOVE_LINK = (ref: string) => `Retirer le lien vers ${ref}`;
export const CHOOSE = '— choisir —';

export const UNDO = 'Annuler';
export const WORKING = 'Enregistrement…';

export const days = (n: number): string => `${decimalText(n)} ${Math.abs(n) >= 2 ? 'jours' : 'jour'}`;
export const floatText = (n: number | null): string => (n === null ? NOT_COMPUTED : n < 0 ? `${days(n)} (retard)` : days(n));

export const STARTS_AFTERNOON = 'Commence l’après-midi';
export const ENDS_NOON = 'Finit à midi';
/** « du 04/01/2027 (après-midi) au 05/01/2027 (midi) » : les demi-journées (D-1368) se disent avec la date qu'elles coupent. */
export const halvedDates = (start: string, end: string, halves?: DayHalves): string => `du ${formatDateFr(start)}${halves?.start ? ' (après-midi)' : ''} au ${formatDateFr(end)}${halves?.end ? ' (midi)' : ''}`;
export const announceMoved = (ref: string, start: string, end: string, halves?: DayHalves) => `${ref} déplacé : ${halvedDates(start, end, halves)}.`;
export const announceResized = (ref: string, start: string, end: string, halves?: DayHalves) => `${ref} : ${halvedDates(start, end, halves)}.`;
export const announceMilestone = (ref: string, date: string) => `${ref} déplacé au ${formatDateFr(date)}.`;
export const announceLinked = (succ: string, pred: string) => `Lien ajouté : ${succ} dépend de ${pred}.`;
export const announceUnlinked = (succ: string, pred: string) => `Lien retiré : ${succ} ne dépend plus de ${pred}.`;
export const announceUndone = 'Changement annulé.';
/** `what` : phrase du geste défait. */
export const undoneWhat = (what: string) => `Changement annulé. C’était : ${what}`;
export const announceFailed = (why: string) => `Le changement n’a pas été enregistré : ${why}`;
export const undoRefused = (why: string) => `Impossible d’annuler : ${why}`;

export const NO_START_ROLE = 'Ce type d’élément n’a pas de date de début : sa barre ne s’allonge pas.';
export const NO_START_VALUE = 'Renseignez d’abord le début dans la fiche pour allonger cette barre.';
export const NO_DATE_ROLE = 'Ce type d’élément n’a pas de date modifiable.';
export const PHASE_READONLY = 'Les jalons d’étape se changent dans la rubrique « Étapes et jalons ».';
export const END_BEFORE_START = 'La fin ne peut pas précéder le début.';
export const LINK_TYPE_REFUSED = 'Type de lien inconnu : tirez d’un rond au bout d’une barre vers un bout d’une autre.';
export const LINK_SAME = 'Un élément ne peut pas dépendre de lui-même.';
export const LINK_EXISTS = 'Ce lien existe déjà.';
export const CHANGED_SINCE = 'les dates ont été changées depuis';
export const LINK_GONE = 'le lien n’existe plus';
/** Relance 2 : le lien ajouté ici a été remplacé par le même lien posé sur un autre poste (règle du rejeu, plus petit identifiant). */
export const LINK_REPLACED_UNDONE = 'Le lien ajouté ici avait été remplacé par un lien identique (avec son propre type et son propre décalage) : c’est ce lien qui est retiré.';

export const excludedReason = (reason: string): string =>
  reason === 'cycle' ? 'dépendances en boucle' : reason === 'out_of_range' ? 'date hors de 2000 à 2999' : reason === 'no_dates' ? 'sans dates' : reason;
/** Bouts que chaque type de lien relie : ce que fait l'élément, et avant quoi (G-planning-12). */
const LATE_ENDS: Record<DependencyType, [string, string]> = { fs: ['commence', 'la fin'], ss: ['commence', 'le début'], ff: ['finit', 'la fin'], sf: ['finit', 'le début'] };
/** Avec un décalage, les jours manquants ne se comptent plus depuis un bout de l'autre élément : la phrase cite le lien. */
export const lateLine = (succ: string, pred: string, l: { days: number; type?: DependencyType; lag?: number }): string => {
  const { type, lag } = effectiveTiming(l);
  const [does, end] = LATE_ENDS[type];
  return `${succ} ${does} ${days(l.days)} de travail ${lag === 0 ? `avant ${end} de ${pred}` : `trop tôt pour son lien avec ${pred} (${timingLong(type, lag)})`}.`;
};

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const WEEKDAYS_SHORT = ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'];

/* Relance 1 : jours de la personne en charge de chaque ligne. */
export const COL_DAYS = 'Jours comptés';
/** Repli sur l'équipe faute de lire les jours de la personne. */
export const teamFallback = (team: string, name: string): string => `${team} : jours de ${name} non lus`;
/** Bout d'un lien absent du projet, dans les mots de l'onglet « Dépendances » : `unreadable`, hors de la copie tenue sur ce poste ; `null` : pas encore lu. */
export type ExternalWhy = 'deleted' | 'other_project' | 'unreadable';
interface ExternalEnd {
  otherRef: string | null;
  why: ExternalWhy | null;
}
const EXTERNAL_WORDS: Record<ExternalWhy, string> = { deleted: 'supprimé', other_project: 'dans un autre projet', unreadable: REPLACEMENT_END_LABEL };
const externalUnnamed = (x: ExternalEnd): string => `élément ${x.why === null ? 'supprimé ou d’un autre projet' : EXTERNAL_WORDS[x.why]}`;
export const externalText = (x: ExternalEnd): string => (x.otherRef && x.why ? `${x.otherRef} (${EXTERNAL_WORDS[x.why]})` : externalUnnamed(x));
export const externalPred = (ref: string, x: ExternalEnd): string => (x.otherRef && x.why ? `${ref} dépend de ${x.otherRef}, ${EXTERNAL_WORDS[x.why]}.` : `${ref} dépend d’un ${externalUnnamed(x)}.`);
export const externalSucc = (ref: string, x: ExternalEnd): string => (x.otherRef && x.why ? `${x.otherRef}, ${EXTERNAL_WORDS[x.why]}, dépend de ${ref}.` : `Un ${externalUnnamed(x)} dépend de ${ref}.`);
/** Prédécesseur du projet qui n'a pas de ligne dans ce diagramme, et pourquoi (`hidden` : le filtre, ou son parent est plié). */
export type UnseenWhy = 'archived' | 'outside_view' | 'no_dates' | 'hidden';
const UNSEEN_WORDS: Record<UnseenWhy, string> = { archived: 'archivé', outside_view: 'hors de cette vue', no_dates: 'sans dates', hidden: 'masqué' };

/* GANTT-LIENS (D-258) : types de lien, décalage, repoussement des successeurs, une seule annulation. */
export const ADD_LINK_TYPE = 'Type';
export const ADD_LINK_LAG = 'Décalage (jours de travail)';
export const LAG_HINT = 'Positif : attente ; négatif : chevauchement ; de −365 à 365.';
export const LAG_INVALID = 'Décalage : un nombre entier de jours de travail, de −365 à 365.';
export const CHANGE_LINK_TEXT = 'Changer…';
export const CHANGE_LINK = (ref: string) => `Changer le type ou le décalage du lien vers ${ref}`;
export const CHANGE_LINK_TITLE = (succ: string, pred: string) => `Lien : ${succ} dépend de ${pred}`;
export const CHANGE_SUBMIT = 'Enregistrer le lien';
export const CHANGE_CLOSE = 'Fermer';
export const typeLabel = (t: DependencyType): string => DEPENDENCY_TYPE_LABELS[t];
/** Prédécesseur dans la liste : « R-12 » pour « fin → début, 0 jour » (comme avant), sinon « R-12 (début → début, + 2 j) ». */
export const predText = (ref: string, type: DependencyType, lag: number): string => (isDefaultTiming({ type, lag }) ? ref : `${ref} (${timingShort(type, lag)})`);
export const unseenPred = (ref: string, l: { type?: DependencyType; lag?: number; why: UnseenWhy }): string => `${predText(ref, l.type ?? 'fs', l.lag ?? 0)} (${UNSEEN_WORDS[l.why]})`;
/** Info-bulle d'une flèche : SVAR ne dessine pas le décalage, le texte le dit. */
export const linkTitle = (succ: string, pred: string, type: DependencyType, lag: number): string => `${succ} dépend de ${pred} : ${timingLong(type, lag)}`;

export const announceLinkedTimed = (succ: string, pred: string, type: DependencyType, lag: number) =>
  isDefaultTiming({ type, lag }) ? announceLinked(succ, pred) : `Lien ajouté : ${succ} dépend de ${pred} (${timingLong(type, lag)}).`;
export const announceLinkChanged = (succ: string, pred: string, type: DependencyType, lag: number) => `Lien changé : ${succ} dépend de ${pred} (${timingLong(type, lag)}).`;

/** « 3 éléments repoussés : R-13 (+ 2 j), R-15 (+ 1 j), R-16 (+ 1 j). » */
export const shiftedSentence = (steps: readonly { ref: string; days: number }[]): string =>
  steps.length === 0 ? '' : `${plural(steps.length, 'élément repoussé', 'éléments repoussés')} : ${firstNamed(steps.map((x) => `${x.ref} (${lagShort(x.days)})`))}.`;
/** Au-delà, une phrase ne se lit plus : les premiers sont nommés, les autres comptés (D-1366). */
const NAMED_MAX = 20;
export const firstNamed = (names: readonly string[]): string => names.slice(0, NAMED_MAX).join(', ') + (names.length > NAMED_MAX ? ` et ${plural(names.length - NAMED_MAX, 'autre', 'autres')}` : '');
export type KeptWhy = 'moved' | 'parent' | 'started' | 'done' | 'cancelled' | 'no_dates' | 'outside_view' | 'other_project' | 'absent' | 'below_done' | 'out_of_range' | 'constraint';
const KEPT_WORDS: Record<KeptWhy, string> = {
  moved: 'a bougé avec les autres (un de ses liens n’est plus tenu)',
  parent: 'suit ses sous-éléments (lien non tenu)',
  started: 'est déjà commencé',
  done: 'est terminé',
  cancelled: 'est annulé',
  no_dates: 'n’a pas de dates',
  outside_view: 'est hors de cette vue',
  other_project: 'est dans un autre projet',
  absent: `est ${ABSENT}`,
  below_done: 'n’a plus de sous-élément à repousser',
  out_of_range: 'sortirait de 2000 à 2999',
  constraint: 'est tenu par sa contrainte de date',
};
/** « 1 élément non déplacé : R-14 est terminé. » ; une raison libre (refus du plan d'écriture) est écrite telle quelle. */
export const keptSentence = (kept: readonly { ref: string; why: KeptWhy | { text: string } }[]): string =>
  kept.length === 0
    ? ''
    : `${plural(kept.length, 'élément non déplacé', 'éléments non déplacés')} : ${kept.map((k) => `${k.ref} ${typeof k.why === 'string' ? KEPT_WORDS[k.why] : `(${k.why.text})`}`).join(', ')}.`;
export const SHIFT_CYCLE = 'Dépendances en boucle entre les successeurs : rien n’est écrit. Retirez un lien de la boucle, puis recommencez.';
/** D-1366 : un geste qui déplace plus de `SHIFT_MAX` tâches se confirme, il n'est plus refusé. */
export const bigMoveQuestion = (n: number): { title: string; message: string; confirmLabel: string; cancelLabel: string; danger: false } => ({
  title: `Déplacer ${n.toLocaleString('fr-FR')} tâches ?`,
  message: `Ce geste change les dates de ${n.toLocaleString('fr-FR')} tâches, avec celles que leurs liens repoussent. Tout est enregistré ensemble, et « Annuler » remet toutes les dates.`,
  confirmLabel: `Déplacer les ${n.toLocaleString('fr-FR')} tâches`,
  cancelLabel: 'Ne rien changer',
  danger: false,
});
export const BIG_MOVE_LEFT = 'Rien n’a changé.';
export const SHIFT_NO_CALENDAR = 'Jours de l’équipe non lus : aucun successeur n’est repoussé.';
/** Arrêt en cours d'écriture : ce qui est écrit, ce qui ne l'est pas, et pourquoi ; « Annuler » reste offert pour la partie écrite. */
export const shiftStopped = (failed: string, why: string, notWritten: readonly string[]) =>
  `Arrêt : ${failed} n’a pas été repoussé (${why}). Non écrits : ${notWritten.join(', ')}. « Annuler » remet ce qui a été écrit.`;
/** Arrêt d'un geste écrit en une seule fois (DATA-01, D-314) : rien n'est écrit, rien à annuler. */
export const shiftRefused = (failed: string, why: string, before = false) =>
  before
    ? `Arrêt : ${failed} n’a pas pu être repoussé (${why}). Aucun successeur n’a été repoussé ; « Annuler » remet ce qui a été fait avant.`
    : `Arrêt : ${failed} n’a pas pu être repoussé (${why}). Rien n’a été écrit.`;
/** Annulation d'un geste composé : « 3 remis, 1 gardé : R-15 changé à la main depuis. » */
export const undoReport = (restored: number, kept: readonly { ref: string; why: string }[], linkWhy?: string, linkNote?: string): string => {
  const link = (linkWhy ? ` Le lien n’a pas été remis : ${linkWhy}.` : '') + (linkNote ? ` ${linkNote}` : '');
  if (kept.length === 0) return linkWhy ? `${restored} remis.${link}` : `${announceUndone}${link}`;
  return `${restored} remis, ${kept.length} gardé${kept.length > 1 ? 's' : ''} : ${kept.map((k) => `${k.ref} ${k.why}`).join(', ')}.${link}`;
};
export const CHANGED_BY_HAND = 'changé à la main depuis';
export const LINK_CHANGED_SINCE = 'le lien a été changé depuis';
export const LINKS_CHANGED_SINCE = 'les prédécesseurs ont été changés depuis';

/* Suites de la relecture de BAO-3 (point 4). */
export const BUSY = 'Un changement est en cours : réessayez dans un instant.';
export const ITEM_GONE = 'Cet élément n’est plus dans la liste du projet : la vue va être relue.';

/* -------------------------------------------------------------------------------------------------- Arbre (FINITIONS-D280 F2) */

export const TREE_SENTENCE =
  'Sous-éléments en retrait sous leur parent. La barre d’un parent est calculée à partir de ses sous-éléments (début le plus tôt, fin la plus tardive, annulés exclus) : elle ne se déplace pas et ne s’allonge pas ; changez les dates des sous-éléments, ou les dates propres du parent dans sa fiche.';
export const PARENT_FIXED = 'Barre d’un parent : elle ne se déplace pas ici. Changez les dates des sous-éléments, ou les dates propres du parent dans sa fiche.';
export const PARENT_COMPUTED = 'dates calculées des sous-éléments';
export const OWN_OUTSIDE = 'dates propres plus courtes';
export const ownDates = (own: { start: string; end: string } | null): string => (own ? `dates propres : ${formatDateFr(own.start)} → ${formatDateFr(own.end)}` : 'sans dates propres');
export const OUT_OF_FILTER = 'hors filtre';
export const foldLabel = (expanded: boolean, ref: string): string => (expanded ? `Replier ${ref}` : `Déplier ${ref}`);

/* -------------------------------------------------------------------------------------------------- Recalcul du planning (D-323) */

export const RESCHEDULE_BUTTON = 'Recalculer le planning…';
export const RESCHEDULE_TITLE = 'Recalculer le planning';
export const RESCHEDULE_INTRO =
  'Place chaque tâche d’après ses dépendances (type et décalage de chaque lien), en gardant sa durée en jours de travail de la personne en charge, selon les règles de calcul de Microsoft Project. Rien n’est écrit avant « Appliquer ».';
export const RESCHEDULE_MODE_LEGEND = 'Tâches qui pourraient commencer plus tôt';
export const RESCHEDULE_MODE_PUSH = 'Les laisser à leur date (seulement repousser les tâches en retard sur leurs dépendances)';
export const RESCHEDULE_MODE_ASAP = 'Les avancer aussi, dès que leurs liens le permettent (« dès que possible »), jamais avant la première date du planning';
export const RESCHEDULE_FIXED_RULE =
  'Jamais déplacées : tâches terminées ou commencées, tâches qui ont des sous-éléments, jalons d’étape. Tâches annulées : hors du calcul. Une tâche sans prédécesseur reste à sa date.';
export const RESCHEDULE_CHANGED = 'Le planning a changé depuis l’ouverture de cette fenêtre : voici la proposition à jour. Rien n’a été écrit ; vérifiez puis appliquez.';
export const RESCHEDULE_APPLY = 'Appliquer';
export const RESCHEDULE_CLOSE = 'Fermer';
export const RESCHEDULE_NOTHING = 'Le planning est déjà à jour : aucune tâche à déplacer.';
export const RESCHEDULE_NO_CALENDAR = 'Jours de l’équipe non lus : le planning ne peut pas être recalculé.';
export const rescheduleCycle = (refs: readonly string[]) => `Dépendances en boucle entre ${refs.join(', ')} : rien n’est calculé. Retirez un lien de la boucle, puis recommencez.`;
export const RESCHEDULE_COL_TASK = 'Tâche';
export const RESCHEDULE_COL_BEFORE = 'Avant';
export const RESCHEDULE_COL_AFTER = 'Après';
export const RESCHEDULE_COL_SHIFT = 'Écart';
export const rescheduleSpan = (s: { start: string; end: string }, halves?: DayHalves) => {
  const [first, last] = halvesAfterDates(s, halves);
  return s.start === s.end ? `${formatDateFr(s.start)}${first}` : `${formatDateFr(s.start)}${first} → ${formatDateFr(s.end)}${last}`;
};
export const rescheduleShift = (n: number) => (n > 0 ? `+ ${days(n)} de travail` : n < 0 ? `− ${days(-n)} de travail` : 'durée recalée');
export const rescheduleCount = (n: number) => `${n} ${n > 1 ? 'tâches à déplacer' : 'tâche à déplacer'}.`;
export const rescheduleFinish = (before: string | null, after: string | null) =>
  before === null || after === null ? '' : before === after ? `Fin du planning inchangée : ${formatDateFr(after)}.` : `Fin du planning : ${formatDateFr(before)} → ${formatDateFr(after)}.`;
const FIXED_WORDS: Record<string, string> = {
  done: 'est terminé',
  started: 'est commencé',
  parent: 'a des sous-éléments',
  locked: 'n’a pas de dates modifiables ici',
  out_of_range: 'sortirait de 2000 à 2999',
  actual: 'suit ses dates réelles',
  constraint: 'est tenu par sa contrainte de date',
};
/** « R-14 est terminé, ses dépendances demandent 2 jours de travail plus tard : ses dates ne changent pas. » */
export const rescheduleKept = (k: { ref: string; why: string | { text: string }; days: number }) =>
  typeof k.why === 'string'
    ? `${k.ref} ${FIXED_WORDS[k.why] ?? k.why}${k.days > 0 ? `, ses dépendances demandent ${days(k.days)} de travail plus tard` : ''} : ses dates ne changent pas.`
    : `${k.ref} : ses dates ne changent pas (${k.why.text}).`;
export const rescheduleIgnored = (n: number) =>
  n === 0 ? '' : `${n} ${n > 1 ? 'liens ignorés' : 'lien ignoré'} (autre projet, élément hors de cette vue ou sans dates).`;
export const rescheduleDone = (n: number, finish: string) => `Planning recalculé : ${n} ${n > 1 ? 'tâches déplacées' : 'tâche déplacée'}. ${finish}`.trim();

/* D-329 : marge dessinée, chemin critique seul, planning de référence. */
export const floatTitle = (n: number): string => `Marge totale : ${days(n)}`;
export const CRITICAL_ONLY = 'Chemin critique';
export const CRITICAL_ONLY_EMPTY = 'Aucun élément critique : le chemin critique est vide.';
export const CRITICAL_ONLY_HIDDEN = 'Les éléments critiques sont archivés ou masqués : aucun n’est montré ici.';
export const REF_LABEL = 'Comparer à la référence';
export const REF_NONE = 'aucune';
export const refOption = (number: number, label: string, at: string): string => `n° ${number} — ${label} (${formatDateFr(localDay(at))})`;
export const REF_UNREAD = 'La référence choisie ne se lit pas : aucune barre de référence.';
export const REF_LEGEND = 'Trait fin après une barre : marge totale. Barre grise sous la barre : dates de la référence.';
export const MORE_ACTIONS = 'Autres gestes sur le planning';
export const REF_CAPTURE = 'Enregistrer une référence…';
export const REF_CAPTURE_TITLE = 'Enregistrer le planning actuel comme référence';
export const REF_CAPTURE_NAME = 'Nom de la référence';
export const REF_CAPTURE_SUBMIT = 'Enregistrer';
export const REF_CAPTURE_CLOSE = 'Fermer';
export const REF_CAPTURE_HINT = 'La référence garde les dates de tous les éléments du projet ; elle ne sera jamais modifiée.';
/** Seulement si la méthode affiche cette rubrique (G-planning-13). */
export const REF_CAPTURE_WHERE = 'Retrouvez-la aussi dans la rubrique « Références du planning ».';
export const refDefaultName = (today: string): string => `Planning du ${formatDateFr(today)}`;
export const refCaptured = (number: number, label: string): string => `Référence n° ${number} « ${label} » enregistrée ; le Gantt la montre sous les barres.`;
export const refCaptureFailed = (why: string): string => `La référence n’a pas été enregistrée : ${why}`;
export const COL_REF_START = 'Début réf.';
export const COL_REF_END = 'Fin réf.';
export const COL_REF_GAP = 'Écart de fin';
export const REF_ADDED = 'ajouté depuis';
export const refGapText = (n: number | null): string => (n === null ? '—' : n === 0 ? 'à l’heure' : n > 0 ? `${days(n)} de retard` : `${days(-n)} d’avance`);
/** `archived` : éléments critiques archivés, comptés mais absents du diagramme ; `parents` : parents marqués « oui » dans la liste, jamais comptés (plannv-4). */
export const planFinishText = (finish: string | null, critical: number, archived = 0, parents = 0): string => {
  const gone = archived === 0 ? '' : `, ${critical > 1 ? `dont ${archived} ` : ''}archivé${archived > 1 ? 's' : ''}`;
  return finish === null ? '' : `Fin du planning : ${formatDateFr(finish)} ; ${critical} élément${critical > 1 ? 's' : ''} critique${critical > 1 ? 's' : ''}${gone}${parents === 0 ? '' : `, sans compter ${plural(parents, 'élément parent', 'éléments parents')}`}.`;
};
export const refFinishText = (number: number, finish: string | null, gap: number | null): string =>
  finish === null ? `Référence n° ${number} : aucune date.` : `Référence n° ${number} : fin le ${formatDateFr(finish)}${gap === null ? '' : ` (${refGapText(gap)})`}.`;

/* D-333 : avancement réel (pourcentage achevé, début réel, fin réelle), comme le suivi de Microsoft Project. */
export const COL_PERCENT = '% achevé';
export const COL_ACTUAL_START = 'Début réel';
export const COL_ACTUAL_END = 'Fin réelle';
export const percentText = (p: number | null): string => (p === null ? '—' : `${p} %`);
export const PERCENT_COMPUTED = 'calculé';
export const PROGRESS_EDIT = 'Avancement';
export const progressEditLabel = (ref: string): string => `Saisir l’avancement réel de ${ref}`;
export const progressTitle = (ref: string): string => `Avancement réel de ${ref}`;
export const PROGRESS_PERCENT = '% achevé';
export const PROGRESS_START = 'Début réel';
export const PROGRESS_END = 'Fin réelle';
export const PROGRESS_SUBMIT = 'Enregistrer';
export const PROGRESS_CLOSE = 'Fermer';
export const PROGRESS_HINT =
  'Comme Microsoft Project : au-dessus de 0 %, le début réel est proposé au début prévu ; à 100 %, la fin réelle à la fin prévue (jamais après aujourd’hui). « Recalculer le planning… » aligne ensuite les dates prévues sur le réel et repousse les successeurs.';
export const PROGRESS_PARENT = 'Calculé depuis ses sous-éléments : saisissez l’avancement de chacun d’eux.';
export const progressSaved = (ref: string, p: { percentComplete: number; actualStart: string | null; actualEnd: string | null }): string =>
  `Avancement de ${ref} : ${p.percentComplete} %${p.actualStart ? `, commencé le ${formatDateFr(p.actualStart)}` : ''}${p.actualEnd ? `, fini le ${formatDateFr(p.actualEnd)}` : ''}.`;
export const ACTUAL_MOVE = 'aligné sur le réel';
export const REAL_GAP_NOTE = 'L’écart de fin compare la référence à la fin réelle quand elle est saisie, sinon à la fin prévue.';
export const PROGRESS_LEGEND = 'Trait sombre dans une barre : part achevée.';

/* D-337 : échange avec Microsoft Project et travail en retard. */
export const RESCHEDULE_LATE = 'Reporter après aujourd’hui le travail en retard (comme « Replanifier le travail inachevé » de Microsoft Project)';
export const RESCHEDULE_LATE_HINT =
  'Une tâche commencée garde son début réel. Si sa fin prévue est aujourd’hui ou passée, le reste de sa durée reprend le premier jour de travail après aujourd’hui. Une tâche non commencée ne commence pas avant ce jour-là.';
export const LATE_MOVE = 'travail en retard reporté';
export const CONSTRAINED_MOVE = 'placé par sa contrainte de date';
/** D-814 : mène à la rubrique « Imports » du projet, où le fichier se choisit. */
export const IMPORT_MSP = 'Importer depuis MS Project…';
/** Jours de travail propres au projet (D-1367) : l'entrée du menu, puis le rappel quand il en a. */
export const PROJECT_DAYS_OPEN = 'Jours de travail du projet…';
export const PROJECT_DAYS = 'Jours propres au projet';
export const EXPORT_MSP = 'Exporter vers MS Project…';
export const EXPORT_MSP_TITLE = 'Exporter le planning en XML de projet (Microsoft Project)';
export const EXPORT_MSP_HINT =
  'Fichier XML de projet que Microsoft Project ouvre (Fichier > Ouvrir, type « Format XML ») : tâches, sous-tâches, liens, avancement réel et, si une référence est montrée, ses dates.';
export function exportMspDone(r: { tasks: number; unplanned: number; links: number; withReference: number; replaced: boolean; path: string; withoutWorkdays?: true }, referenceNumber: number | null): string {
  const parts = [
    `${r.tasks} ${r.tasks > 1 ? 'tâches exportées' : 'tâche exportée'} vers Microsoft Project`,
    `${r.links} ${r.links > 1 ? 'liens' : 'lien'}`,
    referenceNumber !== null ? `référence n° ${referenceNumber} pour ${r.withReference} ${r.withReference > 1 ? 'tâches' : 'tâche'}` : 'sans référence',
    r.unplanned > 0 ? `${r.unplanned} sans date non ${r.unplanned > 1 ? 'exportées' : 'exportée'}` : null,
    r.replaced ? 'fichier existant remplacé' : null,
  ].filter((x): x is string => x !== null);
  return `${parts.join(', ')} — ${r.path}${r.withoutWorkdays ? '. Les jours de travail ne se lisent pas : les durées ne sont pas dans le fichier.' : ''}`;
}

/** F1 (UX-R01) : l'aide du planning (calcul des marges, gestes du Gantt, légendes) reste repliée derrière ce bouton. */
export const HELP_TOGGLE = 'Comment lire le planning ?';
export const TODAY_BUTTON = 'Aujourd’hui';
/** D-440 : choix de l'échelle du diagramme (mêmes mots que la Frise). */
export const SCALE_LABEL = 'Échelle du diagramme';
/** Option trop fine pour la durée montrée : dite dans la liste, l'option reste visible mais ne se choisit pas. */
export const SCALE_TOO_FINE_SUFFIX = ' (trop fine pour cette durée)';
export const announceScale = (label: string): string => `Échelle du diagramme : ${label.toLowerCase()}.`;

/* D-555 : tableau à côté des barres, ajout rapide, contrainte de date et date limite. */
export const announceAdded = (ref: string, title: string): string => `${ref} « ${title} » ajouté au planning.`;
export const announcePlanned = (ref: string, date: string): string => `${ref} planifié au ${formatDateFr(date)}.`;
export const announcePerson = (ref: string, name: string | null): string => (name ? `${ref} est maintenant à ${name}.` : `${ref} n’a plus de responsable.`);
export const PLAN_IT = 'Planifier';
export const planItLabel = (ref: string): string => `Planifier ${ref} à partir d’aujourd’hui`;
export const limitTitle = (day: string, missed: boolean): string => `Date limite : ${formatDateFr(day)}${missed ? ', dépassée' : ''}`;
export const LIMIT_LEGEND = 'Flèche vers le bas : date limite, rouge quand elle est dépassée.';
export const brokenBy = (ref: string, what: string): string => `Attention : ${ref} ne tient plus sa contrainte (${what}).`;
export const pastDeadline = (ref: string, day: string): string => `Attention : ${ref} dépasse sa date limite (${formatDateFr(day)}).`;

/* D-940 : annuler et rétablir plusieurs gestes. */
export const REDO = 'Rétablir';
export const announceRedone = 'Changement rétabli.';
export const redoRefused = (why: string) => `Impossible de rétablir : ${why}`;
export const NOTHING_TO_UNDO = 'Aucun changement du planning à annuler.';
export const NOTHING_TO_REDO = 'Aucun changement du planning à rétablir.';
export const undoTitle = (text: string): string => `Annuler (Ctrl + Z) : ${text}`;
export const redoTitle = (text: string): string => `Rétablir (Ctrl + Y) : ${text}`;

/* D-942 : plusieurs barres. */
export const GROUP_HINT = 'Ctrl + clic sur une barre, ou la case devant son nom, pour en choisir plusieurs ; Maj + clic pour toute une plage. Glisser l’une d’elles les déplace toutes. Pour ranger les lignes, glissez un nom dans le tableau : entre deux lignes, ou sur une ligne pour en faire un sous-élément.';
export const GROUP_REGION = 'Tâches choisies';
export const GROUP_NOTHING = 'Aucune des tâches choisies ne peut être déplacée.';
export const GROUP_ZERO = 'Décalage : un nombre entier de jours de travail, sans zéro, de −365 à 365.';
export const groupCount = (n: number): string => plural(n, 'tâche choisie', 'tâches choisies');
/** « 5 tâches déplacées de 3 jours de travail, plus tard. » */
export const announceGroup = (count: number, n: number, worked: boolean): string =>
  `${plural(count, 'tâche déplacée', 'tâches déplacées')} de ${days(Math.abs(n))}${worked ? ' de travail' : ' du calendrier'}, plus ${n > 0 ? 'tard' : 'tôt'}.`;
export const GROUP_SHIFT_BY = 'Décaler de';
export const GROUP_SHIFT_UNIT = 'jours de travail (négatif : plus tôt)';
export const GROUP_SHIFT = 'Décaler';
export const GROUP_CLEAR = 'Tout décocher';
/** Ranger les lignes (D-945) : geste, signe, nom du bouton. */
export const ROWS_REGION = 'Ranger les lignes choisies';
export const ROW_BUTTONS = [
  ['up', 'up', 'Monter'],
  ['down', 'down', 'Descendre'],
  ['in', 'indent', 'Mettre sous la ligne du dessus'],
  ['out', 'outdent', 'Remonter d’un niveau'],
] as const;
export const pickLabel = (ref: string): string => `Choisir ${ref} pour la déplacer ou la ranger`;
