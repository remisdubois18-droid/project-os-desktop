/**
 * Centre de rappels (A4, UC-15) : libellés et itinéraires, purs. Les nombres viennent de `computeReminders` ; ici seuls
 * le texte et la route de chaque ligne sont décidés. Aucun « (s) » : accords par `plural`.
 */
import type { ReminderGroupKey, ReminderLine, Reminders } from '../../../core/reminders/compute';
import { plural } from '../../components/text';
import type { Route } from '../../shell/navigation';
import { remindersNow } from '../../../core/reminders/personal';
import type { LateUnit } from '../../../core/domain/late-days';
import { lineDueLabel } from '../../../core/reminders/due-label';
import { formatDate } from '../../components/dates';

export const REMINDERS_EMPTY = 'Rien à signaler aujourd’hui.';
/** Rien pour la personne, mais des rappels ailleurs dans ses projets (UX-04, D-643). */
export const REMINDERS_EMPTY_MINE = 'Rien ne vous attend aujourd’hui.';
export const OTHERS_TITLE = 'Le reste de vos projets';
export const SETTINGS_NOTE = 'Les rappels ne s’affichent que lorsque l’application est ouverte. Rien n’est envoyé hors de ce poste.';
/** Arrière-plan (EP-14) : libellé de la case et phrase qui la remplace sous les réglages quand elle est cochée. */
export const BACKGROUND_LABEL = 'Garder Project OS dans la zone de notification et le lancer à l’ouverture de session Windows';
export const BACKGROUND_NOTE = 'Fermer la fenêtre la range dans la zone de notification : les rappels arrivent même fenêtre fermée. Rien n’est envoyé hors de ce poste.';
/** Heure d'une tâche du plan du jour (D-1566) : éteint au départ. */
export const TASK_HOURS_LABEL = 'Me prévenir à l’heure des tâches de mon plan du jour';
export const STATION_NOTE = 'Ce réglage vaut pour ce poste.';
export const SETTINGS_UNAVAILABLE = 'Les réglages des notifications de bureau ne sont disponibles que dans l’application de bureau.';

/** Jours de travail non lus : les nombres retombent en jours du calendrier, et l'écran le dit (D-162, CAL-e). */
export const WORKDAYS_UNREAD = 'Les jours de travail n’ont pas pu être lus : les nombres de jours restent comptés en jours du calendrier.';
/** Phrase de transition (D-162) : ce que comptent les rappels, et avec les jours de qui. Affichée par le centre (Demande 28). */
export const WORKDAYS_NOTE =
  'Les échéances et les retards sont comptés en jours de travail : ceux de la personne responsable s’ils sont renseignés, sinon ceux de l’équipe.';

export const GROUP_LABELS: Record<ReminderGroupKey, string> = {
  overdue: 'En retard',
  milestones: 'Jalons',
  meetings: 'Réunions',
  soon: 'Échéances proches',
  decisions: 'Décisions à prendre',
  modules: 'À revoir dans vos projets',
};

/**
 * Échéance en toutes lettres (jours du calendrier, ou jours de travail d'une ligne) : une seule écriture, dans le noyau
 * (`src/core/reminders/due-label.ts`, mandat D-288, tranche suites-v2), réexportée ici pour le centre de rappels et ses essais.
 */
export { dueLabel, lineDueLabel } from '../../../core/reminders/due-label';

/** Nom accessible du bouton : le nombre écrit, ou « aucun » ; `null` (pas encore connu) : aucun nombre. */
export function badgeName(total: number | null): string {
  return total === null ? 'Rappels du jour' : `Rappels du jour : ${total === 0 ? 'aucun' : total}`;
}

/** Ligne secondaire : projet, échéance en toutes lettres et date ; `late` : comment la personne compte un retard (D-620). */
export function lineMeta(line: ReminderLine, late?: LateUnit): string {
  const label = lineDueLabel(line, late);
  return [line.projectName, line.date ? `${label} (${formatDate(line.date)})` : label].join(' · ');
}

export interface CenterGroup {
  key: ReminderGroupKey;
  label: string;
  lines: ReminderLine[];
}

/** Groupes non vides, dans l'ordre des groupes du calcul ; dans chacun, les éléments bloqués d'abord (un blocage se voit avant un retard). */
export function centerGroups(reminders: Reminders): CenterGroup[] {
  return reminders.groups.filter((g) => g.lines.length > 0).map((g) => ({ key: g.key, label: GROUP_LABELS[g.key], lines: [...g.lines.filter((l) => l.blocked), ...g.lines.filter((l) => !l.blocked)] }));
}

/** Mots d'un groupe dans la phrase du total (accords par `plural`). */
const BREAKDOWN_WORDS: Record<ReminderGroupKey, [string, string]> = {
  overdue: ['en retard', 'en retard'],
  milestones: ['jalon', 'jalons'],
  meetings: ['réunion', 'réunions'],
  soon: ['échéance proche', 'échéances proches'],
  decisions: ['décision à prendre', 'décisions à prendre'],
  modules: ['élément à revoir', 'éléments à revoir'],
};

/** Visa que la personne peut donner maintenant, dans un projet partagé (D-535). */
export interface VisaToGive {
  projectId: string;
  projectName: string;
  projectCode?: string;
  itemId: string;
  ref: string;
  title: string;
  version: number;
  /** Date souhaitée (AAAA-MM-JJ), facultative. */
  dueOn: string | null;
}

/** Ligne secondaire d'un visa attendu : projet, version, date souhaitée. */
export const visaMeta = (v: VisaToGive, today: string): string =>
  [v.projectName, `version ${v.version}`, ...(v.dueOn === null ? [] : [`${v.dueOn < today ? 'en retard, ' : ''}souhaité pour le ${formatDate(v.dueOn)}`])].join(' · ');

/** Nombre du bouton « Rappels » : les lignes des projets, les visas attendus de la personne, ses étapes de déroulé (D-819), ses réservations en conflit (D-822), les agendas et outils surveillés qui ont changé (D-1023) et ses rappels dont l'heure est venue (D-602). */
export const buttonTotal = (reminders: Reminders, personalDue: number, visas = 0, steps = 0, clashes = 0, changes = 0, suppliers = 0, deposits = 0, days = 0): number => reminders.total + visas + steps + clashes + changes + suppliers + deposits + days + personalDue;

/** Le nombre se montre une fois les deux lectures finies (projets, rappels de la personne) ; une seule en échec ne cache pas l'autre. */
export const totalKnown = (reads: readonly { data: unknown; failed: boolean }[]): boolean => reads.every((r) => r.data !== undefined || r.failed) && reads.some((r) => r.data !== undefined);

/**
 * Détail du nombre du bouton « Rappels » (constat UX-N11, D-422) : « Le nombre 25 du bouton additionne : 3 en retard, 8 jalons, 12
 * échéances proches, 2 rappels pour maintenant. Il ne compte que ce qui vous concerne. » ; `null` quand il est nul. Rien ne porte le nom de la
 * personne (`everyone`, D-643) : tous ses projets comptent, et la phrase le dit. Les cartes du
 * tableau et « Pour vous » ont leur propre nombre sur le bouton : elles n'y sont pas.
 */
export function totalBreakdown(reminders: Reminders, personalDue: number, visas = 0, everyone = false, steps = 0, clashes = 0, changes = 0, suppliers = 0, deposits = 0, days = 0): string | null {
  const total = buttonTotal(reminders, personalDue, visas, steps, clashes, changes, suppliers, deposits, days);
  if (total === 0) return null;
  const parts = reminders.groups
    .filter((g) => g.lines.length > 0)
    .map((g) => {
      const [one, many] = BREAKDOWN_WORDS[g.key];
      return g.key === 'overdue' ? `${g.lines.length} ${one}` : plural(g.lines.length, one, many);
    });
  const terms = [
    ...parts,
    ...(visas > 0 ? [plural(visas, 'visa attendu de vous', 'visas attendus de vous')] : []),
    ...(steps > 0 ? [plural(steps, 'étape de déroulé', 'étapes de déroulé')] : []),
    ...(clashes > 0 ? [plural(clashes, 'réservation en conflit', 'réservations en conflit')] : []),
    ...(changes > 0 ? [plural(changes, 'connexion qui a changé', 'connexions qui ont changé')] : []),
    ...(suppliers > 0 ? [plural(suppliers, 'fiche de fournisseur changée', 'fiches de fournisseurs changées')] : []),
    ...(deposits > 0 ? [plural(deposits, 'rapport non déposé', 'rapports non déposés')] : []),
    ...(days > 0 ? [plural(days, 'avis sur vos jours de travail', 'avis sur vos jours de travail')] : []),
    ...(personalDue > 0 ? [remindersNow(personalDue)] : []),
  ];
  const sum = `Le nombre ${total} du bouton additionne : ${terms.join(', ')}.`;
  if (parts.length === 0) return sum;
  return `${sum} ${everyone ? 'Aucun élément n’est à votre nom : tous vos projets actifs comptent.' : 'Il ne compte que ce qui vous concerne.'}`;
}

/** Itinéraire d'une ligne : la fiche de l'élément, ou l'onglet « Phases et jalons » pour la sortie d'une phase. */
export function lineRoute(line: ReminderLine): Route {
  if (line.itemId === null) return { kind: 'project', projectId: line.projectId, tab: 'phases' };
  return { kind: 'project', projectId: line.projectId, itemId: line.itemId };
}

export interface Skipped {
  /** Projets dont la lecture a échoué. */
  failed: number;
  /** Projets à phases dont la sortie de phase n'est pas lue. */
  phases: number;
  /** Projets dont la marque « Terminé » des cartes n'est pas lue (TL1B) : leurs cartes ne sont pas rappelées. Absent : aucun. */
  doneUnread?: number;
  /** Projets partagés dont les visas attendus ne sont pas lus. Absent : aucun. */
  visas?: number;
  /** Les jours de travail n'ont pas pu être lus : les nombres de jours restent en jours du calendrier (CAL-e). */
  workdaysUnread?: boolean;
  /** CAL-i : noms des projets tenus par un prêt, comptés avec les jours de travail portés par le prêt. */
  carried?: string[];
  /** CAL-i : noms des projets tenus par un prêt dont les jours portés ne se lisent pas : leurs rappels restent en jours du calendrier. */
  carriedUnread?: string[];
}

export const NO_SKIPPED: Skipped = { failed: 0, phases: 0 };

/** Lectures manquantes, dites (jamais une liste vide trompeuse). */
export function skippedMessages(s: Skipped): string[] {
  const own = (n: number) => (n === 1 ? 'ses' : 'leurs');
  return [
    ...(s.failed > 0 ? [`La lecture de ${plural(s.failed, 'projet', 'projets')} a échoué : ${own(s.failed)} rappels ne sont pas comptés.`] : []),
    ...(s.phases > 0 ? [`Les sorties d’étape de ${plural(s.phases, 'projet', 'projets')} ne sont pas lues.`] : []),
    ...((s.visas ?? 0) > 0 ? [`Les visas attendus de vous dans ${plural(s.visas!, 'projet', 'projets')} n’ont pas pu être lus.`] : []),
    ...(s.workdaysUnread ? [WORKDAYS_UNREAD] : []),
    ...(s.carried ?? []).map((n) => `Projet « ${n} » : compté avec les jours de travail portés par le prêt.`),
    ...(s.carriedUnread ?? []).map((n) => `Projet « ${n} » : ses jours de travail ne se lisent pas ; ses rappels restent en jours du calendrier.`),
    ...((s.doneUnread ?? 0) > 0 ? [`Les cartes terminées de ${plural(s.doneUnread!, 'projet', 'projets')} n’ont pas pu être lues : ${own(s.doneUnread!)} cartes ne sont pas rappelées.`] : []),
  ];
}
