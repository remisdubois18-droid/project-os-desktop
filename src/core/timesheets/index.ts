/**
 * Temps passés (chantier BAO-4, UC-18) — noyau pur : bornes, semaine de la grille, phrases dites à l'écran. Sans base ni horloge.
 *
 * Données personnelles (fiche BAO-4) : un temps ne garde que l'élément, la personne de la liste (par son identifiant, jamais un nom), le
 * jour, la quantité, l'unité, et qui l'a saisi et quand ; depuis la relance D-264 (R-b), une **note facultative** d'une ligne (`note.ts` :
 * lue par la personne et par qui gère les temps du projet seulement). Aucune heure de début ni de fin, aucune localisation.
 * Les temps servent à suivre l'avancement et le reste à faire d'un **élément**, jamais à juger une personne : aucun classement, aucune
 * alerte « feuille non remplie », aucun total comparé entre personnes.
 */
import { dayLongName, weekOf } from '../domain/calendar-weeks';
import { MAX_DATE, MIN_DATE, workWeight, type WorkCalendar } from '../domain/workdays';
import { formatAmount } from '../finance/format';

export * from './summary';
export * from './workload';
export * from './valued';
export * from './replan';
export * from './note';
export * from './review';

/** Bornes de transport seulement (aucun plafond métier) : quantité d'un temps ou d'un reste à faire, nombre de cases d'un enregistrement. */
export const TIME_QUANTITY_MAX = 100_000;
export const TIME_ENTRIES_MAX = 500;
/** Jours admis : ceux du calendrier des jours de travail (2000 à 2999). */
export const TIME_DAY_MIN = MIN_DATE;
export const TIME_DAY_MAX = MAX_DATE;

/** Genres d'historique du module, **propres au poste** comme ses tables (`stationEventKinds`). */
export const TIMESHEET_EVENT_KIND = 'timesheet';
export const TIMESHEET_REMAINING_EVENT_KIND = 'timesheet_remaining';

/**
 * Port du module pour la liste des personnes (clé de `session.service`) : après une fusion confirmée, les temps de la personne absorbée
 * suivent la personne gardée. Le module `timesheets` l'inscrit à l'ouverture de l'espace ; `people.merge` l'appelle par cette clé, dans
 * sa transaction, sans importer le module (demande D4 de la fiche BAO-4, D-274). Dans un projet qui ne se modifie plus (clôturé, archivé,
 * à la corbeille), rien ne suit : ces temps restent comptés sous « personne retirée de la liste ».
 */
export const TIMESHEETS_PEOPLE_SERVICE = 'timesheets.people';
export interface TimesheetsPeoplePort {
  /** Rattache à `keepId` les temps saisis pour `absorbedId` ; rend le nombre de temps déplacés. Dans la transaction de l'appelant. */
  personMerged(absorbedId: string, keepId: string): number;
  /** Cette personne a-t-elle des heures notées ? */
  hasTimes(personId: string): boolean;
}
/** Repli de `people.merge` quand le module des temps n'est pas inscrit : rien à déplacer. Jamais donné à l'ouverture de l'espace. */
export const NO_TIMESHEETS_PEOPLE: TimesheetsPeoplePort = { personMerged: () => 0, hasTimes: () => false };

/** Port du module pour « À vérifier » (D-539) : un responsable ajoute au projet des heures que l'équipe n'a pas retenues, par la saisie ordinaire. */
export const TIMESHEETS_NOTE_SERVICE = 'timesheets.note';

/** Temps passés d'un projet, par élément, pour les rapports et les tableaux de bord (D-1388) : clé de service, sans import. Jamais par personne (D-553). */
export const TIMESHEETS_SPENT_SERVICE = 'timesheets.spent';
export interface SpentByItem {
  unit: string;
  /** Types d'éléments dont la méthode suit le temps. */
  typeKeys: ReadonlySet<string>;
  byItem: ReadonlyMap<string, number>;
  /** Temps d'une autre unité que celle de la méthode : ni comptés, ni convertis. */
  otherUnitEntries: number;
}
export interface TimesheetsSpentSource {
  /** `null` : la méthode ne suit pas le temps passé. */
  forProject(projectId: string): SpentByItem | null;
}
export const NO_TIMESHEETS_SPENT: TimesheetsSpentSource = { forProject: () => null };
export interface TimesheetsNotePort {
  /** Unité des temps du projet ; `null` : sa méthode ne suit pas les temps. */
  unitOf(projectId: string): string | null;
  /** Ce que chaque case montre aujourd'hui pour cette personne, fiches réunies comprises ; `null` : aucun temps ne s'y saisit. */
  look(projectId: string, personId: string, cells: readonly { itemId: string; day: string }[]): (TimeCellNow | null)[];
  /** Temps de cette personne, en valeurs absolues : les mêmes contrôles et le même Journal qu'à l'écran. Lève sans rien écrire. */
  note(projectId: string, personId: string, entries: readonly { itemId: string; day: string; quantity: number }[]): void;
}
export interface TimeCellNow {
  now: { quantity: number; unit: string } | null;
  /** Fiches dont les temps se lisent dans cette case. */
  people: readonly string[];
  /** Un visa posé la verrouille. */
  locked: boolean;
}
export const NO_TIMESHEETS_NOTE: TimesheetsNotePort = { unitOf: () => null, look: (_project, _person, cells) => cells.map(() => null), note: () => undefined };

/** Les sept jours (lundi à dimanche) de la semaine qui contient `iso` : même semaine que la charge (`periodOf`) et le Calendrier. */
export function weekDays(iso: string): string[] {
  return weekOf(iso).days;
}

/**
 * Un temps saisi un jour non travaillé de la personne est **permis et signalé** : la phrase, ou `null` si le jour est travaillé (même à
 * demi) ou si les jours de travail ne sont pas lus (`calendar` nul : rien n'est signalé, jamais un calendrier recalculé).
 */
export function nonWorkedText(calendar: WorkCalendar | null, day: string, person: string): string | null {
  if (calendar === null || day < MIN_DATE || day > MAX_DATE) return null;
  if (workWeight(calendar, day) !== 0) return null;
  return `Le ${dayLongName(day)} n’est pas un jour travaillé de ${person} (jours de travail) : le temps saisi est gardé tel quel.`;
}

/** Temps d'une autre unité que celle de la méthode (méthode migrée depuis la saisie) : phrase dite à l'écran, `null` s'il n'y en a pas. */
export function otherUnitText(count: number, unit: string): string | null {
  if (count <= 0) return null;
  return count === 1
    ? `1 temps a été saisi dans une autre unité que celle de la méthode (« ${unit} ») : il n’est ni compté ni converti.`
    : `${count} temps ont été saisis dans une autre unité que celle de la méthode (« ${unit} ») : ils ne sont ni comptés ni convertis.`;
}

/** Une case changée depuis sa lecture (D-562) : la même phrase dans la grille et dans le refus du service. `now` nul : temps retiré. */
export function cellChangedText(ref: string, day: string, now: number | null, unit: string): string {
  return `${ref}, ${dayLongName(day)} : le temps enregistré ${now === null ? 'a été retiré' : `est passé à ${formatAmount(now)} ${unit}`} depuis votre saisie.`;
}

/** Refus unique d'un élément inconnu, supprimé ou d'un autre projet. */
export const UNKNOWN_ITEM = 'Élément introuvable dans ce projet : aucun temps n’est enregistré.';
/** Refus unique d'un projet inconnu ou supprimé. */
export const UNKNOWN_PROJECT = 'Projet introuvable.';
