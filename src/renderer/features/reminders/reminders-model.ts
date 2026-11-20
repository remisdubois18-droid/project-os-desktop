/**
 * Centre de rappels (A4, UC-15) : libellés et itinéraires, purs. Les nombres viennent de `computeReminders` ; ici seuls
 * le texte et la route de chaque ligne sont décidés. Aucun « (s) » : accords par `plural`.
 */
import type { ReminderGroupKey, ReminderLine, Reminders } from '../../../core/reminders/compute';
import { plural } from '../../components/text';
import type { Route } from '../../shell/navigation';

export const REMINDERS_EMPTY = 'Rien à signaler aujourd’hui.';
export const SETTINGS_NOTE = 'Les rappels ne s’affichent que lorsque l’application est ouverte. Rien n’est envoyé hors de ce poste.';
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

/** Échéance en toutes lettres, en jours du calendrier : « en retard de 3 jours », « aujourd’hui », « demain », « dans 2 jours ». */
export function dueLabel(days: number | null): string {
  if (days === null) return 'sans date';
  if (days < 0) return `en retard de ${plural(-days, 'jour', 'jours')}`;
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  return `dans ${days} jours`;
}

/**
 * Échéance en toutes lettres **en jours de travail** (CAL-e, D-132 (1), Q4 (a)) : « en retard » (aucun jour travaillé depuis l'échéance : aucun
 * nombre), « en retard de 3 jours de travail », « aujourd’hui », « demain » (le lendemain civil, s'il est travaillé), « au prochain jour de travail »,
 * « tombe un jour non travaillé », « dans 3 jours de travail » (jours de travail d'aujourd'hui à l'échéance, les deux compris). Une ligne sans compte
 * (jours de travail non lus) garde les jours du calendrier. La date n'est jamais déplacée : elle est dite à côté (`lineMeta`).
 */
export function lineDueLabel(line: Pick<ReminderLine, 'days' | 'work'>): string {
  const w = line.work;
  if (!w || line.days === null) return dueLabel(line.days);
  if (w.late) return w.count > 0 ? `en retard de ${plural(w.count, 'jour de travail', 'jours de travail')}` : 'en retard';
  if (line.days === 0) return 'aujourd’hui';
  if (w.off) return 'tombe un jour non travaillé';
  if (w.next) return w.tomorrow ? 'demain' : 'au prochain jour de travail';
  return `dans ${plural(w.count, 'jour de travail', 'jours de travail')}`;
}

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
