/**
 * Contrat du module « timesheets » (BAO-4, UC-18) : temps passés, prévu contre réalisé, reste à faire, validation des temps au choix.
 * Un temps garde l'unité de la méthode au moment de la saisie ; d'une autre unité, il n'est ni compté ni converti. Aucune surveillance.
 * La note d'une case ne sort que par `timesheets.week` : jamais au tableau, au Journal ni dans un envoi à l'assistant.
 */
import { z } from 'zod';
import { isIsoDate } from '../../domain/dates';
import {
  isOneLine,
  NOTE_ONE_LINE,
  NOTE_TOO_LONG,
  REVIEW_MODES,
  REVIEW_PERIODS,
  type ReviewMode,
  type ReviewPeriod,
  type ReviewState,
  TIME_DAY_MAX, TIME_DAY_MIN, TIME_ENTRIES_MAX, TIME_NOTE_MAX, TIME_QUANTITY_MAX, type RemainingSource, type SummaryStatus, type TimesheetTotals } from '../../timesheets';
import { idSchema, type ModuleApi } from './common';

/** Une personne de la liste, telle que la feuille de temps la nomme. */
export interface TimesheetPerson {
  id: string;
  name: string;
}

/** Une case saisie de la grille : un jour, une quantité (unité de la méthode). */
export interface TimesheetCell {
  day: string;
  quantity: number;
  /** R-b (D-264) : note facultative de la case ; absente : aucune. */
  note?: string;
}

/** Ligne de la grille : un élément qui porte une charge, et les temps de la personne affichée pour la semaine. */
export interface TimesheetWeekRow {
  itemId: string;
  ref: string;
  title: string;
  typeKey: string;
  status: SummaryStatus;
  cells: TimesheetCell[];
  /**
   * Étape 3 (D-274) : la personne affichée est en charge de l'élément (champ de ressource du bloc `workload`, résolu par la liste des
   * personnes : même règle que la réestimation). Absent sinon. Sert à l'ordre et au dépliage de la grille ; aucun droit n'en dépend.
   */
  inCharge?: true;
}

/** Grille de la semaine d'**une** personne dans un projet. */
export interface TimesheetWeek {
  projectId: string;
  /** Faux : la méthode du projet ne configure pas la charge ; rien ne se saisit. */
  configured: boolean;
  /** Unité de charge de la méthode ; `null` si non configurée. */
  unit: string | null;
  /** Les sept jours affichés, du lundi au dimanche. */
  days: string[];
  /** La fiche « moi », sinon celle qui porte le nom du profil du poste ; `null` : aucune. */
  self: TimesheetPerson | null;
  /** Toute la liste des personnes, triée par nom. */
  people: TimesheetPerson[];
  /** Personne affichée ; `null` : aucune (ni fiche « moi » ni fiche au nom du profil, ou liste vide). */
  person: TimesheetPerson | null;
  /** Autres écritures du nom de la personne affichée (liste des personnes) : ses jours de travail peuvent être notés sous l'une d'elles. */
  personAliases: string[];
  /** Éléments qui portent une charge, terminés et annulés compris (R-a : un temps s'y saisit encore ; `status` le dit). */
  rows: TimesheetWeekRow[];
  /** Temps de la semaine, de cette personne, saisis dans une autre unité : ni affichés ni comptés. */
  otherUnitEntries: number;
  /**
   * R-c (D-264, visa) : présent seulement si le projet est en mode visa. `locks` : jours couverts par un visa posé, où la saisie est refusée.
   * `refusals` : périodes refusées de la personne qui touchent la semaine, avec le motif.
   */
  review?: {
    mode: 'visa';
    period: ReviewPeriod;
    locks: { day: string; approvedAt: string; approvedBy: string }[];
    refusals: { start: string; end: string; reason: string; refusedAt: string }[];
  };
}

/** R-c : une (personne, période) telle que le viseur la lit. */
export interface TimesheetReviewPeriodRow {
  personId: string;
  /** `null` : personne retirée de la liste (ses temps restent, sans nom). */
  name: string | null;
  start: string;
  end: string;
  state: ReviewState;
  /** Total des temps de la période dans l'unité de la méthode (un temps d'une autre unité n'est pas compté), et nombre de cases. */
  quantity: number;
  entries: number;
  /** Trace du visa ou du refus : quand, par qui (ligne du visa ; jamais au Journal, B2). */
  decidedAt?: string;
  decidedBy?: string;
  /** Des temps de la période ont changé depuis la décision (équipe, D-539) : le visa ne vaut plus et ne verrouille plus. */
  changed?: true;
  /** Motif d'un refus. */
  reason?: string;
}

/** R-c : réglage de la validation des temps d'un projet et, en mode visa, les états par personne et période. */
export interface TimesheetReviewSettings {
  projectId: string;
  /** Jour de référence du serveur (jour local du poste) : une période est finie si sa fin est avant ce jour. */
  asOf: string;
  mode: ReviewMode;
  period: ReviewPeriod;
  /**
   * En mode visa seulement : chaque (personne, période) qui porte un temps ou un visa posé, triées par période puis par nom.
   * Un jour couvert par un visa posé d'une autre période garde la période de ce visa.
   */
  periods?: TimesheetReviewPeriodRow[];
}

/** Ligne du tableau « prévu, réalisé, reste à faire, écart ». */
export interface TimesheetSummaryRow {
  itemId: string;
  ref: string;
  title: string;
  typeKey: string;
  status: SummaryStatus;
  planned: number | null;
  /**
   * R-a (D-264, question 8) : le prévu entre-t-il dans le total du prévu (`totals.planned`) ? Faux pour un élément annulé — sa ligne garde
   * son prévu, affiché « retiré du prévu » ; ses temps restent dans le réalisé — et pour un élément sans prévu. Absent : vrai si `planned`
   * n'est pas nul et l'élément n'est pas annulé.
   */
  plannedCounted?: boolean;
  /** Réalisé de l'élément, toutes personnes confondues, **cumulé** (jamais par jour ni par semaine). */
  actual: number;
  remaining: number | null;
  remainingSource: RemainingSource;
  /** D-1365 : pourcentage achevé et travail qu'il laisse, quand il en laisse moins que `remaining` : la charge et « À replanifier » comptent `left`. */
  progress?: { percent: number; left: number };
  estimate: { remaining: number; estimatedAt: string; estimatedBy: string } | null;
  variance: number | null;
  /** Part du réalisé de la personne du poste (`TimesheetWeek.self`). */
  mine: number;
  /**
   * Étape 2 : prévu de la personne du poste sur cet élément, d'après les affectations (sans affectation, tout le prévu à la personne
   * en charge). Absent : aucun prévu pour elle.
   */
  minePlanned?: number;
  /** Élément ouvert : son reste à faire se réestime. */
  canReestimate: boolean;
  /**
   * Réalisé et prévu (affectations) par personne, triés par nom : aucun classement. `name` nul : personne retirée de la liste, à la fin.
   * `planned` absent : aucun prévu pour elle.
   */
  byPerson?: { personId: string; name: string | null; actual: number; planned?: number }[];
  otherUnitEntries: number;
}

export interface TimesheetSummary {
  projectId: string;
  /**
   * R-d : jour de référence du serveur (jour **local** du poste, AAAA-MM-JJ), le même que la charge (`remainingForWorkload`) : l'alerte
   * « À replanifier » et les propositions de date le prennent, **jamais l'horloge de l'écran**.
   */
  asOf: string;
  configured: boolean;
  unit: string | null;
  rows: TimesheetSummaryRow[];
  totals: TimesheetTotals;
  otherUnitEntries: number;
  otherUnitEstimates: number;
  /** R-c (D-265, question 20) : en mode visa seulement, la part du réalisé qu'aucun visa posé ne couvre, refusée comprise. */
  notReviewed?: number;
  /** Personnes retirées de la liste qui gardent des temps dans le projet, et le nombre de ces temps (ils peuvent être effacés). */
  removedPeople?: { personId: string; entries: number }[];
}

/** Ce qu'une saisie a écrit. */
export interface TimesheetWriteResult {
  /** Temps créés ou corrigés. */
  written: number;
  /** Temps retirés (quantité nulle ou absente). */
  removed: number;
}

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.')
  .refine((d) => isIsoDate(d) && d >= TIME_DAY_MIN && d <= TIME_DAY_MAX, 'Date impossible, ou hors de 2000 à 2999.');
/** Bornes de transport seulement : nombre fini, positif ou nul. */
const quantity = z.number().finite().min(0, 'Le temps saisi est un nombre positif ou nul.').max(TIME_QUANTITY_MAX, 'Nombre trop grand.');
/**
 * R-b (m10) : note facultative — absente : inchangée ; `null` : retirée ; texte rogné par le service, vide après rognage : retirée. Une
 * ligne de texte simple (aucun saut de ligne ni caractère de contrôle), `TIME_NOTE_MAX` caractères au plus. Une note qui n'est pas vide
 * avec une quantité nulle ou absente est refusée par le service (« une note accompagne un temps »).
 */
const note = z.string().max(TIME_NOTE_MAX, NOTE_TOO_LONG).refine(isOneLine, NOTE_ONE_LINE);
/**
 * D-562 : `expected` est le temps que la case montrait quand la personne a commencé sa saisie (`null` ou 0 : aucun). S'il a changé depuis,
 * `CONFLICT` et rien n'est écrit. Un appelant qui envoie une valeur lue avant le donne toujours ; absent, la valeur remplace l'ancienne.
 */
const cells = z
  .array(z.strictObject({ itemId: idSchema, day, quantity: quantity.nullable(), expected: quantity.nullable().optional(), note: note.nullable().optional() }))
  .min(1, 'Aucun temps à enregistrer.')
  .max(TIME_ENTRIES_MAX, `Un enregistrement porte ${TIME_ENTRIES_MAX} cases au plus.`);

/** R-c : une (personne, période) visée, refusée ou dont on retire le visa ou le refus. */
const periodTarget = { projectId: idSchema, personId: idSchema, start: day, end: day };

export const timesheetsParams = {
  /** Grille de la semaine qui contient `weekOf`, pour la personne du poste ou, avec `personId`, une autre personne de la liste. */
  'timesheets.week': z.strictObject({ projectId: idSchema, weekOf: day, personId: idSchema.optional() }),
  /**
   * Enregistre **ses propres** temps (valeurs absolues par case ; `null` ou 0 retire le temps). Tout est refusé si une case l'est. Une
   * seule ligne au Journal par enregistrement : qui a saisi, pour qui — ni jour ni quantité. R-a (D-264, question 9 : « Autorisé ») : un
   * temps nouveau se saisit aussi sur un élément terminé ou annulé (saisie tardive).
   */
  'timesheets.set': z.strictObject({
    projectId: idSchema,
    entries: cells,
    /**
     * Garde facultative : la personne dont l'écran affichait la feuille. Si la personne du poste a changé entre-temps, `CONFLICT`,
     * rien n'est écrit.
     */
    expectedPersonId: idSchema.optional(),
  }),
  /** Enregistre les temps d'une **autre** personne de la liste. Mêmes règles que `timesheets.set`. */
  'timesheets.setFor': z.strictObject({ projectId: idSchema, personId: idSchema, entries: cells }),
  /** Tableau « prévu, réalisé, reste à faire, écart » des éléments du projet. */
  'timesheets.summary': z.strictObject({ projectId: idSchema }),
  /** Réestime le reste à faire d'un élément (unité de la méthode) ; `null` retire la réestimation et rend le calcul. */
  'timesheets.setRemaining': z.strictObject({ projectId: idSchema, itemId: idSchema, remaining: quantity.nullable() }),
  /** Efface les temps du projet saisis pour une personne **retirée de la liste** (refusé pour une personne encore dans la liste). */
  'timesheets.erasePerson': z.strictObject({ projectId: idSchema, personId: idSchema }),
  /** R-c : réglage de la validation des temps du projet et, en mode visa, les états par personne et période. */
  'timesheets.reviewSettings': z.strictObject({ projectId: idSchema }),
  /**
   * R-c : règle la validation des temps du projet. Une ligne au Journal, sans nom de personne.
   * Repasser en « Pas de validation » garde les visas comme trace et lève le verrou.
   */
  'timesheets.setReviewSettings': z.strictObject({ projectId: idSchema, mode: z.enum(REVIEW_MODES), period: z.enum(REVIEW_PERIODS) }),
  /**
   * R-c : vise les temps d'une personne sur une période **finie** du réglage courant, qui porte au moins un temps ; une période refusée
   * peut être visée. Chevauchement d'un autre visa de la personne : refusé (m5). Aucune ligne au Journal (B2) ; la trace (qui, quand) est
   * dans la ligne du visa.
   */
  'timesheets.approve': z.strictObject(periodTarget),
  /** R-c : retire le visa **ou le refus** posé sur cette période exacte : elle redevient « à viser ». Aucune ligne au Journal. */
  'timesheets.unapprove': z.strictObject(periodTarget),
  /**
   * R-c (D-265, question 19) : refuse une période « à viser », motif obligatoire, jamais au Journal. La période n'est pas verrouillée ;
   * dès qu'un temps y change, le refus est levé.
   */
  'timesheets.refuse': z.strictObject({ ...periodTarget, reason: z.string().min(1, 'Le motif du refus est obligatoire.').max(TIME_NOTE_MAX, 'Le motif fait 500 caractères au plus.').refine(isOneLine, 'Le motif tient sur une ligne de texte simple.') }),
};

export interface TimesheetsResults {
  'timesheets.week': TimesheetWeek;
  'timesheets.set': TimesheetWriteResult;
  'timesheets.setFor': TimesheetWriteResult;
  'timesheets.summary': TimesheetSummary;
  'timesheets.setRemaining': TimesheetSummary;
  'timesheets.erasePerson': TimesheetSummary;
  'timesheets.reviewSettings': TimesheetReviewSettings;
  'timesheets.setReviewSettings': TimesheetReviewSettings;
  'timesheets.approve': TimesheetReviewSettings;
  'timesheets.unapprove': TimesheetReviewSettings;
  'timesheets.refuse': TimesheetReviewSettings;
}

export type TimesheetsApi = ModuleApi<typeof timesheetsParams, TimesheetsResults>;
