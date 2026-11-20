/**
 * CONTRAT DE MODULE « timesheets » — responsable : chantier BAO-4 (temps passés : feuille de temps, prévu contre réalisé, reste à faire ;
 * UC-18). Les méthodes de ce module sont préfixées par `timesheets.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un **temps** : un projet, un élément qui porte une charge (types du bloc `modules.finance.workload` de la méthode du projet), une
 *   **personne de la liste** (`people`), un jour, une quantité dans l'unité de charge de la méthode **au moment de la saisie** (gardée
 *   avec le temps : un temps d'une autre unité n'est ni compté ni converti). Quantité nulle ou absente : le temps est retiré ;
 * - **minimisation** : rien d'autre n'est gardé que qui a saisi et quand, et (relance D-264, R-b) une **note facultative** d'une ligne
 *   — aucune heure de début ni de fin. La note n'est rendue qu'à la personne et à qui tient `timesheets.setFor` sur le projet (D-265,
 *   question 16) ; jamais dans le tableau, au Journal, dans le journal local des opérations ni dans un envoi à l'assistant ;
 * - **droits** (réponses du propriétaire : D-260, l'Observateur lit seulement ; D-261, le Valideur saisit ses propres temps) : chacun saisit et lit **ses** temps
 *   (`timesheets.set`, sans paramètre de personne : la personne est celle du compte) ; qui tient « Saisir les temps d'une autre personne »
 *   sur le projet (`timesheets.setFor` : Responsable de projet, Administrateur) saisit pour une personne de la liste et lit le détail de
 *   toutes ; tout autre compte ne reçoit des autres que le **total cumulé par élément**, jamais par jour ni par semaine ;
 * - chaque lecture et chaque écriture est décidée **par élément** (décision de lecture d'`items.get`, à blanc et sans trace) : un temps
 *   ou un total d'un élément que le compte ne lit pas n'est ni rendu ni compté ; un élément ou un projet inconnu, supprimé ou non lu
 *   reçoit **le même refus** (`NOT_FOUND`, même message) ;
 * - **aucune surveillance** : aucun classement, aucune alerte de feuille non remplie, aucun total comparé entre personnes ;
 * - tant que le partage en équipe est en pause, les temps sont **propres au poste** : ni répliqués, ni captés, ni rejoués.
 */
import { z } from 'zod';
import { isIsoDate } from '../../domain/dates';
import { isOneLine, NOTE_ONE_LINE, NOTE_TOO_LONG, TIME_DAY_MAX, TIME_DAY_MIN, TIME_ENTRIES_MAX, TIME_NOTE_MAX, TIME_QUANTITY_MAX, type RemainingSource, type SummaryStatus, type TimesheetTotals } from '../../timesheets';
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
  /**
   * R-b (D-264) : note facultative de la case ; absente : aucune. Rendue seulement à la personne elle-même et à qui tient
   * `timesheets.setFor` sur le projet (D-265, question 16) — la grille d'une autre personne ne se lit d'ailleurs qu'avec ce droit.
   */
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
  /** Espace d'équipe ? (sinon, la seule personne du poste saisit pour toute personne de la liste). */
  team: boolean;
  /** La personne de la liste rattachée au compte de l'appel ; `null` : aucune (demander le rattachement dans la liste des personnes). */
  self: TimesheetPerson | null;
  /** Ce compte saisit pour une autre personne et lit le détail de toutes (droit `timesheets.setFor` sur le projet). */
  canManage: boolean;
  /** Personnes que ce compte peut afficher : soi ; toute la liste avec `canManage`. Triées par nom. */
  people: TimesheetPerson[];
  /** Personne affichée ; `null` : aucune (compte sans personne rattachée, ou liste vide). */
  person: TimesheetPerson | null;
  /** Autres écritures du nom de la personne affichée (liste des personnes) : ses jours de travail peuvent être notés sous l'une d'elles. */
  personAliases: string[];
  /** Éléments lus par le compte qui portent une charge, terminés et annulés compris (R-a : un temps s'y saisit encore ; `status` le dit). */
  rows: TimesheetWeekRow[];
  /** Temps de la semaine, de cette personne, saisis dans une autre unité : ni affichés ni comptés. */
  otherUnitEntries: number;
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
  estimate: { remaining: number; estimatedAt: string; estimatedBy: string } | null;
  variance: number | null;
  /** Part du réalisé saisie pour la personne du compte de l'appel. */
  mine: number;
  /**
   * Étape 2 : prévu de la personne du compte de l'appel sur cet élément, d'après les affectations (part × charge ; sans affectation,
   * tout le prévu à la personne en charge). Absent : aucun prévu pour elle.
   */
  minePlanned?: number;
  /** Ce compte peut réestimer le reste à faire de l'élément (personne en charge, ou droit `timesheets.setFor`). */
  canReestimate: boolean;
  /**
   * Réalisé par personne : rendu seulement avec `canManage`. `name` nul : personne retirée de la liste (ses temps restent comptés, sans
   * nom). Triées par nom, les personnes retirées à la fin. Aucun mot d'évaluation, aucun classement.
   * Étape 2 : `planned`, le prévu de la personne d'après les affectations (part × charge) ; absent : aucun prévu pour elle. Une personne
   * qui a un prévu sans aucun temps figure aussi, avec un réalisé nul. Le prévu des autres vient des affectations : il n'est rendu
   * qu'à un compte qui lit aussi les affectations du projet (`resources.project`) ; sinon ni `planned`, ni personne citée pour sa seule part.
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
  canManage: boolean;
  rows: TimesheetSummaryRow[];
  totals: TimesheetTotals;
  otherUnitEntries: number;
  otherUnitEstimates: number;
  /**
   * Personnes retirées de la liste qui gardent des temps dans le projet, et le nombre de ces temps (ils peuvent être effacés). Rendu
   * avec `canManage`, et seulement à qui lit sans condition tout élément du projet.
   */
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
const cells = z
  .array(z.strictObject({ itemId: idSchema, day, quantity: quantity.nullable(), note: note.nullable().optional() }))
  .min(1, 'Aucun temps à enregistrer.')
  .max(TIME_ENTRIES_MAX, `Un enregistrement porte ${TIME_ENTRIES_MAX} cases au plus.`);

export const timesheetsParams = {
  /**
   * Grille de la semaine qui contient `weekOf`, pour la personne du compte ; `personId` : une autre personne de la liste, avec le droit
   * `timesheets.setFor` sur le projet seulement (sinon `FORBIDDEN`, sans rien dire de cette personne).
   */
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
     * Garde facultative, jamais un choix de personne : la personne dont l'écran affichait la feuille. Si le compte n'est plus rattaché
     * à elle (lien changé dans la liste des personnes entre la lecture et l'enregistrement), `CONFLICT`, rien n'est écrit.
     */
    expectedPersonId: idSchema.optional(),
  }),
  /** Enregistre les temps d'une **autre** personne de la liste (y compris sans compte). Mêmes règles que `timesheets.set`. */
  'timesheets.setFor': z.strictObject({ projectId: idSchema, personId: idSchema, entries: cells }),
  /** Tableau « prévu, réalisé, reste à faire, écart » des éléments que le compte lit. */
  'timesheets.summary': z.strictObject({ projectId: idSchema }),
  /**
   * Réestime le reste à faire d'un élément (unité de la méthode) ; `null` retire la réestimation et rend le calcul. Par la personne en
   * charge de l'élément ou avec le droit `timesheets.setFor` sur le projet.
   */
  'timesheets.setRemaining': z.strictObject({ projectId: idSchema, itemId: idSchema, remaining: quantity.nullable() }),
  /** Efface les temps du projet saisis pour une personne **retirée de la liste** (refusé pour une personne encore dans la liste). */
  'timesheets.erasePerson': z.strictObject({ projectId: idSchema, personId: idSchema }),
};

export interface TimesheetsResults {
  'timesheets.week': TimesheetWeek;
  'timesheets.set': TimesheetWriteResult;
  'timesheets.setFor': TimesheetWriteResult;
  'timesheets.summary': TimesheetSummary;
  'timesheets.setRemaining': TimesheetSummary;
  'timesheets.erasePerson': TimesheetSummary;
}

export type TimesheetsApi = ModuleApi<typeof timesheetsParams, TimesheetsResults>;
