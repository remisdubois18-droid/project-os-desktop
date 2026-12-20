/**
 * Centre de rappels (A4, UC-15) : libellés et itinéraires, purs. Les nombres viennent de `computeReminders` ; ici seuls
 * le texte et la route de chaque ligne sont décidés. Aucun « (s) » : accords par `plural`.
 */
import type { ReminderGroupKey, ReminderLine, Reminders } from '../../../core/reminders/compute';
import { plural } from '../../components/text';
import type { Route } from '../../shell/navigation';
import { lineDueLabel } from '../../../core/reminders/due-label';

export const REMINDERS_EMPTY = 'Rien à signaler aujourd’hui.';
export const SETTINGS_NOTE = 'Les rappels ne s’affichent que lorsque l’application est ouverte. Rien n’est envoyé hors de ce poste.';
/** Arrière-plan (EP-14) : libellé de la case et phrase qui la remplace sous les réglages quand elle est cochée. */
export const BACKGROUND_LABEL = 'Garder Project OS près de l’horloge de Windows (zone de notification) et le lancer à l’ouverture de session';
export const BACKGROUND_NOTE = 'Fermer la fenêtre la range près de l’horloge : les rappels arrivent même fenêtre fermée. Rien n’est envoyé hors de ce poste.';
export const STATION_NOTE = 'Ce réglage vaut pour ce poste.';
export const SETTINGS_UNAVAILABLE = 'Les réglages des notifications de bureau ne sont disponibles que dans l’application de bureau.';

/** Jours de travail non lus : le compte retombe en jours du calendrier, et l'écran le dit (D-162, CAL-e). */
export const WORKDAYS_UNREAD = 'Les jours de travail ne sont pas lus par ce compte : les nombres de jours restent comptés en jours du calendrier.';
/** Phrase de transition (D-162) : ce que comptent les rappels, et avec les jours de qui. Affichée par le centre (Demande 28). */
export const WORKDAYS_NOTE =
  'Les échéances et les retards sont comptés en jours de travail : ceux de la personne responsable si votre compte les lit, sinon ceux de l’équipe.';

export const GROUP_LABELS: Record<ReminderGroupKey, string> = {
  overdue: 'En retard',
  milestones: 'Jalons',
  meetings: 'Réunions',
  soon: 'Échéances proches',
  decisions: 'Décisions à prendre',
  modules: 'Échéances des modules',
};

/**
 * Échéance en toutes lettres (jours du calendrier, ou jours de travail d'une ligne) : une seule écriture, dans le noyau
 * (`src/core/reminders/due-label.ts`, mandat D-288, tranche suites-v2), réexportée ici pour le centre de rappels et ses essais.
 */
export { dueLabel, lineDueLabel } from '../../../core/reminders/due-label';

const UTC = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** « mercredi 28 octobre 2026 » (date civile, sans fuseau). */
export function todayInWords(iso: string): string {
  return UTC(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** « 25 octobre 2026 ». */
export function dateInWords(iso: string): string {
  return UTC(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Nom accessible du bouton : le nombre écrit, ou « aucun ». */
export function badgeName(total: number): string {
  return `Rappels du jour : ${total === 0 ? 'aucun' : total}`;
}

/** Ligne secondaire : projet, échéance en toutes lettres (en jours de travail) et date. */
export function lineMeta(line: ReminderLine): string {
  const label = lineDueLabel(line);
  return [line.projectName, line.date ? `${label} (${dateInWords(line.date)})` : label].join(' · ');
}

export interface CenterGroup {
  key: ReminderGroupKey;
  label: string;
  lines: ReminderLine[];
}

/** Groupes non vides, dans l'ordre des groupes du calcul. */
export function centerGroups(reminders: Reminders): CenterGroup[] {
  return reminders.groups.filter((g) => g.lines.length > 0).map((g) => ({ key: g.key, label: GROUP_LABELS[g.key], lines: g.lines }));
}

/** Mots d'un groupe dans la phrase du total (accords par `plural`). */
const BREAKDOWN_WORDS: Record<ReminderGroupKey, [string, string]> = {
  overdue: ['en retard', 'en retard'],
  milestones: ['jalon', 'jalons'],
  meetings: ['réunion', 'réunions'],
  soon: ['échéance proche', 'échéances proches'],
  decisions: ['décision à prendre', 'décisions à prendre'],
  modules: ['échéance des modules', 'échéances des modules'],
};

/**
 * Détail du nombre du bouton « Rappels » (constat UX-N11, D-422) : « Le nombre 23 du bouton additionne : 3 en retard, 8 jalons, 12
 * échéances proches, dans tous vos projets actifs. » ; `null` quand il est nul. Le nombre de « Mon travail » peut différer : il ne garde
 * que ce qui concerne la personne et sépare la semaine ; la phrase le dit.
 */
export function totalBreakdown(reminders: Reminders): string | null {
  if (reminders.total === 0) return null;
  const parts = reminders.groups
    .filter((g) => g.lines.length > 0)
    .map((g) => {
      const [one, many] = BREAKDOWN_WORDS[g.key];
      return g.key === 'overdue' ? `${g.lines.length} ${one}` : plural(g.lines.length, one, many);
    });
  return `Le nombre ${reminders.total} du bouton additionne : ${parts.join(', ')}, dans tous vos projets actifs (pas seulement ce qui vous concerne).`;
}

/** Itinéraire d'une ligne : la fiche de l'élément, ou l'onglet « Phases et jalons » pour la sortie d'une phase. */
export function lineRoute(line: ReminderLine): Route {
  if (line.itemId === null) return { kind: 'project', projectId: line.projectId, tab: 'phases' };
  return { kind: 'project', projectId: line.projectId, itemId: line.itemId };
}

export interface Skipped {
  /** Projets dont les éléments ne sont pas lus (droit manquant). */
  projects: number;
  /** Projets dont la lecture a échoué. */
  failed: number;
  /** Projets à phases dont la sortie de phase n'est pas lue. */
  phases: number;
  /** La liste des projets elle-même n'est pas lue. */
  list?: boolean;
  /** Projets dont la marque « Terminé » des cartes n'est pas lue (TL1B) : leurs cartes ne sont pas rappelées. Absent : aucun. */
  doneUnread?: number;
  /** Les jours de travail ne sont pas lus par ce compte : les nombres de jours restent en jours du calendrier (CAL-e). */
  workdaysUnread?: boolean;
  /** CAL-i : noms des projets tenus par un prêt, comptés avec les jours de travail portés par le prêt. */
  carried?: string[];
  /** CAL-i : noms des projets tenus par un prêt dont les jours portés ne se lisent pas : leurs rappels restent en jours du calendrier. */
  carriedUnread?: string[];
}

export const NO_SKIPPED: Skipped = { projects: 0, failed: 0, phases: 0 };

/** Lectures manquantes, dites (jamais une liste vide trompeuse). */
export function skippedMessages(s: Skipped): string[] {
  const own = (n: number) => (n === 1 ? 'ses' : 'leurs');
  return [
    ...(s.list ? ['Votre compte ne peut pas lister les projets : aucun rappel n’est calculé.'] : []),
    ...(s.projects > 0 ? [`Votre compte ne lit pas ${plural(s.projects, 'projet', 'projets')} : ${own(s.projects)} rappels ne sont pas comptés.`] : []),
    ...(s.failed > 0 ? [`La lecture de ${plural(s.failed, 'projet', 'projets')} a échoué : ${own(s.failed)} rappels ne sont pas comptés.`] : []),
    ...(s.phases > 0 ? [`Les sorties d’étape de ${plural(s.phases, 'projet', 'projets')} ne sont pas lues.`] : []),
    ...(s.workdaysUnread ? [WORKDAYS_UNREAD] : []),
    ...(s.carried ?? []).map((n) => `Projet « ${n} » : compté avec les jours de travail portés par le prêt.`),
    ...(s.carriedUnread ?? []).map((n) => `Projet « ${n} » : ses jours de travail portés ne se lisent pas ; ses rappels restent en jours du calendrier.`),
    ...((s.doneUnread ?? 0) > 0 ? [`Votre compte ne lit pas les cartes terminées de ${plural(s.doneUnread!, 'projet', 'projets')} : ${(s.doneUnread ?? 0) === 1 ? 'ses' : 'leurs'} cartes ne sont pas rappelées.`] : []),
  ];
}
