/**
 * Libellés de la vue Gantt (BAO-3) : SVAR n'a pas de traduction française du Gantt ; tout le texte montré par la vue vient d'ici.
 * Les dates s'écrivent par `formatDateFr` (`core/domain/dates.ts`).
 */
import { formatDateFr } from '../../../../core/domain/dates';
import { DEPENDENCY_TYPE_LABELS, isDefaultTiming, lagShort, timingLong, timingShort, type DependencyType } from '../../../../core/domain/link-timing';

export const SWITCH_LABEL = 'Affichage du planning';
export const SWITCH_TIMELINE = 'Frise';
export const SWITCH_GANTT = 'Gantt';

export const GANTT_REGION = 'Diagramme de Gantt';
export const GANTT_CHART_HINT =
  'Glissez une barre pour la déplacer ; tirez son bord droit pour l’allonger. La barre tombe sur un jour de travail de la personne en charge. Pour créer un lien, tirez d’un rond au bout d’une barre vers un bout d’une autre barre. Le genre de lien dépend des bouts choisis (fin → début, début → début, fin → fin ou début → fin). Un élément qui bouge repousse ses successeurs non terminés. Au clavier, utilisez la liste sous le diagramme.';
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
  'Le calcul des marges ne déplace aucune date ; « Recalculer le planning… » place les tâches d’après leurs dépendances, après votre accord. Un geste du Gantt qui bouge un élément, ou un lien tracé ou changé ici, repousse juste assez ses successeurs non terminés et non annulés (jamais avancés) ; un seul « Annuler » remet tout. Éléments annulés : hors du calcul. Éléments terminés : gardés avec leurs dates. Jalons d’étape : en lecture (ils se changent dans la rubrique « Étapes et jalons »).';
export const CRITICAL_LEGEND =
  'Barre rouge : élément en retard (échéance passée sans être terminé), comme partout ailleurs. Avec « Chemin critique seulement » coché, les éléments critiques (marge nulle ou négative) sont entourés d’un trait gris.';
/** C1 (audit du 18/12/2026, PIL-08) : colonne fixe à gauche du diagramme, référence et titre. */
export const NAME_COLUMN = 'Tâche';
/** C1 (PIL-08) : le tableau sous le diagramme s'ouvre sur ses colonnes de base. */
export const ALL_COLUMNS = 'Toutes les colonnes';
/** C1 (PIL-09) : un seul formulaire pour lier deux tâches, celui de la rubrique « Dépendances ». */
export const LINK_TASKS = 'Lier deux tâches';
export const LINK_TASKS_HINT = 'Ouvre le formulaire de la rubrique « Dépendances ». Vous pouvez aussi tirer un trait d’une barre à l’autre dans le diagramme.';
export const LATE_WORD = 'en retard';
/** Ancre du formulaire « Lier deux tâches » de la rubrique « Dépendances », passée par `showTab` (PIL-09). */
export const LINK_FORM_ANCHOR = 'lier-deux-taches';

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
export const lateLine = (succ: string, pred: string, n: number) => `${succ} commence ${days(n)} de travail avant la fin de ${pred}.`;

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const WEEKDAYS_SHORT = ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'];

/* Relance 1 : jours de la personne en charge de chaque ligne. */
export const COL_DAYS = 'Jours comptés';
/** Repli sur l'équipe faute de lire les jours de la personne. */
export const teamFallback = (team: string, name: string): string => `${team} : jours de ${name} non lus`;
export const externalPred = (ref: string, other: string | null) => `${ref} dépend de ${other ?? OTHER_PROJECT_END}, dans un autre projet.`;
export const externalSucc = (ref: string, other: string | null) => `${other ? `${other}, dans un autre projet,` : `Un ${OTHER_PROJECT_END}`} dépend de ${ref}.`;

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
export const LINK_NO_TIMING_RIGHT = 'Votre compte ne peut pas changer le type ni le décalage d’un lien dans ce projet.';
export const typeLabel = (t: DependencyType): string => DEPENDENCY_TYPE_LABELS[t];
/** Prédécesseur dans la liste : « R-12 » pour « fin → début, 0 jour » (comme avant), sinon « R-12 (début → début, + 2 j) ». */
export const predText = (ref: string, type: DependencyType, lag: number): string => (isDefaultTiming({ type, lag }) ? ref : `${ref} (${timingShort(type, lag)})`);
/** Info-bulle d'une flèche : SVAR ne dessine pas le décalage, le texte le dit. */
export const linkTitle = (succ: string, pred: string, type: DependencyType, lag: number): string => `${succ} dépend de ${pred} : ${timingLong(type, lag)}`;

export const announceLinkedTimed = (succ: string, pred: string, type: DependencyType, lag: number) =>
  isDefaultTiming({ type, lag }) ? announceLinked(succ, pred) : `Lien ajouté : ${succ} dépend de ${pred} (${timingLong(type, lag)}).`;
export const announceLinkChanged = (succ: string, pred: string, type: DependencyType, lag: number) => `Lien changé : ${succ} dépend de ${pred} (${timingLong(type, lag)}).`;

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
/** « 3 éléments repoussés : R-13 (+ 2 j), R-15 (+ 1 j), R-16 (+ 1 j). » */
export const shiftedSentence = (steps: readonly { ref: string; days: number }[]): string =>
  steps.length === 0 ? '' : `${plural(steps.length, 'élément repoussé', 'éléments repoussés')} : ${steps.map((x) => `${x.ref} (${lagShort(x.days)})`).join(', ')}.`;
export type KeptWhy = 'done' | 'cancelled' | 'no_dates' | 'outside_view' | 'other_project' | 'out_of_range';
const KEPT_WORDS: Record<KeptWhy, string> = {
  done: 'est terminé',
  cancelled: 'est annulé',
  no_dates: 'n’a pas de dates',
  outside_view: 'est hors de cette vue',
  other_project: 'est dans un autre projet',
  out_of_range: 'sortirait de 2000 à 2999',
};
/** « 1 élément non déplacé : R-14 est terminé. » ; une raison libre (refus du plan d'écriture) est écrite telle quelle. */
export const keptSentence = (kept: readonly { ref: string; why: KeptWhy | { text: string } }[]): string =>
  kept.length === 0
    ? ''
    : `${plural(kept.length, 'élément non déplacé', 'éléments non déplacés')} : ${kept.map((k) => `${k.ref} ${typeof k.why === 'string' ? KEPT_WORDS[k.why] : `(${k.why.text})`}`).join(', ')}.`;
export const SHIFT_CYCLE = 'Dépendances en boucle entre les successeurs : rien n’est écrit. Retirez un lien de la boucle, puis recommencez.';
export const SHIFT_TOO_MANY = (max: number) => `Trop d’éléments à repousser (plus de ${max}) : rien n’est écrit. Déplacez une tâche plus proche de la fin.`;
export const SHIFT_NO_CALENDAR = 'Jours de l’équipe non lus : aucun successeur n’est repoussé.';
export const SHIFT_NO_RIGHTS = 'Votre compte ne peut pas changer les dates : aucun successeur n’est repoussé.';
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

/* Suites de la relecture de BAO-3 (point 4). */
export const BUSY = 'Un changement est en cours : réessayez dans un instant.';
export const ITEM_GONE = 'Cet élément n’est plus dans la liste du projet : la vue va être relue.';
export const ACCOUNT_UNREAD = 'Le compte de cet écran n’a pas pu être lu : jours de l’équipe.';

/* -------------------------------------------------------------------------------------------------- Arbre (FINITIONS-D280 F2) */

export const TREE_SENTENCE =
  'Sous-éléments en retrait sous leur parent. La barre d’un parent va du début le plus tôt à la fin la plus tardive de ses sous-éléments (annulés exclus). Elle ne se déplace pas et ne s’allonge pas. Changez les dates des sous-éléments, ou les dates propres du parent dans sa fiche.';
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
export const RESCHEDULE_NOTHING = 'Le planning est déjà à jour : aucun élément à déplacer.';
export const RESCHEDULE_NO_CALENDAR = 'Jours de l’équipe non lus : le planning ne peut pas être recalculé.';
export const RESCHEDULE_NO_RIGHTS = 'Votre compte ne peut pas changer les dates de ce projet : le recalcul est seulement montré.';
export const rescheduleCycle = (refs: readonly string[]) => `Dépendances en boucle entre ${refs.join(', ')} : rien n’est calculé. Retirez un lien de la boucle, puis recommencez.`;
export const RESCHEDULE_COL_TASK = 'Tâche';
export const RESCHEDULE_COL_BEFORE = 'Avant';
export const RESCHEDULE_COL_AFTER = 'Après';
export const RESCHEDULE_COL_SHIFT = 'Écart';
export const rescheduleSpan = (s: { start: string; end: string }) => (s.start === s.end ? formatDateFr(s.start) : `${formatDateFr(s.start)} → ${formatDateFr(s.end)}`);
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
export const CRITICAL_ONLY = 'Chemin critique seulement';
export const CRITICAL_ONLY_EMPTY = 'Aucun élément critique : le chemin critique est vide.';
export const REF_LABEL = 'Comparer à la référence';
export const REF_NONE = 'aucune';
export const refOption = (number: number, label: string, at: string): string => `n° ${number} — ${label} (${formatDateFr(at.slice(0, 10))})`;
export const REF_UNREAD = 'La référence choisie ne se lit pas : aucune barre de référence.';
export const REF_LEGEND = 'Trait fin après une barre : marge totale. Barre grise sous la barre : dates de la référence.';
export const REF_CAPTURE = 'Enregistrer une référence…';
export const REF_CAPTURE_TITLE = 'Enregistrer le planning actuel comme référence';
export const REF_CAPTURE_NAME = 'Nom de la référence';
export const REF_CAPTURE_SUBMIT = 'Enregistrer';
export const REF_CAPTURE_CLOSE = 'Fermer';
export const REF_CAPTURE_HINT = 'La référence garde les dates de tous les éléments du projet ; elle ne sera jamais modifiée. Retrouvez-la aussi dans la rubrique « Références ».';
export const refDefaultName = (today: string): string => `Planning du ${formatDateFr(today)}`;
export const refCaptured = (number: number, label: string): string => `Référence n° ${number} « ${label} » enregistrée ; le Gantt la montre sous les barres.`;
export const refCaptureFailed = (why: string): string => `La référence n’a pas été enregistrée : ${why}`;
export const COL_REF_START = 'Début réf.';
export const COL_REF_END = 'Fin réf.';
export const COL_REF_GAP = 'Écart de fin';
export const REF_ADDED = 'ajouté depuis';
export const refGapText = (n: number | null): string => (n === null ? '—' : n === 0 ? 'à l’heure' : n > 0 ? `${days(n)} de retard` : `${days(-n)} d’avance`);
export const planFinishText = (finish: string | null, critical: number): string =>
  finish === null ? '' : `Fin du planning : ${formatDateFr(finish)} ; ${critical} élément${critical > 1 ? 's' : ''} critique${critical > 1 ? 's' : ''}.`;
export const refFinishText = (number: number, finish: string | null, gap: number | null): string =>
  finish === null ? `Référence n° ${number} : aucune date.` : `Référence n° ${number} : fin le ${formatDateFr(finish)}${gap === null ? '' : ` (${refGapText(gap)})`}.`;

/* D-333 : avancement réel (pourcentage achevé, début réel, fin réelle), comme le suivi de Microsoft Project. */
export const COL_PERCENT = '% achevé';
/** D6 (audit du 18/12/2026, PIL-01, D-479) : version simple du Planning. */
export const ADVANCED_PLANNING = 'Planification avancée';
export const COL_ASSIGNEE = 'Responsable';
export const planFinishSimple = (finish: string | null): string => (finish === null ? '' : `Fin prévue du planning : ${formatDateFr(finish)}.`);
/** Les jours comptés de l'équipe, dits une fois au-dessus du tableau ; chaque ligne qui les suit dit « ceux de l'équipe ». */
export const daysOnce = (team: string): string => `Jours comptés : ${team}, sauf quand une ligne nomme ceux d’une personne.`;
export const TEAM_DAYS_SHORT = 'ceux de l’équipe';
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
  'Comme Microsoft Project : au-dessus de 0 %, le début réel est proposé au début prévu ; à 100 %, la fin réelle à la fin prévue (jamais après aujourd’hui). Dates au format AAAA-MM-JJ. « Recalculer le planning… » aligne ensuite les dates prévues sur le réel et repousse les successeurs.';
export const PROGRESS_PARENT = 'Calculé depuis ses sous-éléments : saisissez l’avancement de chacun d’eux.';
export const progressSaved = (ref: string, p: { percentComplete: number; actualStart: string | null; actualEnd: string | null }): string =>
  `Avancement de ${ref} : ${p.percentComplete} %${p.actualStart ? `, commencé le ${formatDateFr(p.actualStart)}` : ''}${p.actualEnd ? `, fini le ${formatDateFr(p.actualEnd)}` : ''}.`;
export const ACTUAL_MOVE = 'aligné sur le réel';
export const REAL_GAP_NOTE = 'L’écart de fin compare la référence à la fin réelle quand elle est saisie, sinon à la fin prévue.';
export const PROGRESS_LEGEND = 'Trait sombre dans une barre : part achevée.';

/* D-337 : échange avec Microsoft Project et travail en retard. */
export const RESCHEDULE_LATE = 'Reporter après aujourd’hui le travail en retard (comme « Replanifier le travail inachevé » de Microsoft Project)';
export const RESCHEDULE_LATE_HINT =
  'Une tâche commencée garde son début réel ; le reste de sa durée (selon son pourcentage achevé) reprend le premier jour de travail après aujourd’hui. Une tâche non commencée ne commence pas avant ce jour-là.';
export const LATE_MOVE = 'travail en retard reporté';
export const EXPORT_MSP = 'Exporter vers MS Project…';
export const EXPORT_MSP_TITLE = 'Exporter le planning en XML de projet (Microsoft Project)';
export const EXPORT_MSP_HINT =
  'Fichier XML de projet que Microsoft Project ouvre (Fichier > Ouvrir, type « Format XML ») : tâches, sous-tâches, liens, avancement réel et, si une référence est montrée, ses dates.';
export function exportMspDone(r: { tasks: number; unplanned: number; links: number; withReference: number; replaced: boolean; path: string }, referenceNumber: number | null): string {
  const parts = [
    `${r.tasks} ${r.tasks > 1 ? 'tâches exportées' : 'tâche exportée'} vers Microsoft Project`,
    `${r.links} ${r.links > 1 ? 'liens' : 'lien'}`,
    referenceNumber !== null ? `référence n° ${referenceNumber} pour ${r.withReference} ${r.withReference > 1 ? 'tâches' : 'tâche'}` : 'sans référence',
    r.unplanned > 0 ? `${r.unplanned} sans date non ${r.unplanned > 1 ? 'exportées' : 'exportée'}` : null,
    r.replaced ? 'fichier existant remplacé' : null,
  ].filter((x): x is string => x !== null);
  return `${parts.join(', ')} — ${r.path}`;
}

/** F1 (UX-R01) : l'aide du planning (calcul des marges, gestes du Gantt, légendes) reste repliée derrière ce bouton. */
export const HELP_TOGGLE = 'Comment lire le planning ?';
/** D1 (VIS-09) : menu de la ligne d'outils qui range l'export vers MS Project, l'enregistrement d'une référence et le recalcul. */
export const MORE_COMMANDS = 'Autres commandes';
export const BUSY_REASON = 'Une opération est en cours.';
export const TODAY_BUTTON = 'Aujourd’hui';
/** D-440 : choix de l'échelle du diagramme (mêmes mots que la Frise). */
export const SCALE_LABEL = 'Échelle du diagramme';
/** Option trop fine pour la durée montrée : dite dans la liste, l'option reste visible mais ne se choisit pas. */
export const SCALE_TOO_FINE_SUFFIX = ' (trop fine pour cette durée)';
export const announceScale = (label: string): string => `Échelle du diagramme : ${label.toLowerCase()}.`;
