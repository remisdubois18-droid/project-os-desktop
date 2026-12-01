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
 * - tant que le partage en équipe est en pause, les temps sont **propres au poste** : ni répliqués, ni captés, ni rejoués ;
 * - **validation des temps** (relance D-264, R-c) : au choix par projet, « Pas de validation » (défaut) ou « Visa du chef de projet » avec une
 *   période ; le réglage se lit par tout lecteur du projet ; le même droit lit les états et vise (m6) ; un temps non visé est compté tout de
 *   suite ; **aucune ligne au Journal** pour un visa, un refus, leur retrait ou leur levée (B2) ; réglage et visas propres au poste.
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
  /**
   * R-c (D-264, visa) : présent seulement si le projet est en mode visa. `locks` : jours de la semaine affichée couverts par un visa posé
   * de la personne (`set` et `setFor` y sont refusés ; m13 : selon les bornes du visa, quel que soit le réglage courant). `refusals` :
   * périodes **refusées** de la personne qui touchent la semaine, avec le **motif** — rendues seulement à la personne elle-même et au
   * viseur (droits « Saisir les temps d'une autre personne » et « Viser les temps ») ; sinon une liste vide.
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
  /** Motif d'un refus (lu par la personne et le viseur seulement). */
  reason?: string;
  /**
   * Relance 8 (m3) : en équipe, les temps de la personne rattachée au compte de l'appel — aucun geste (ils sont visés par un autre
   * responsable du projet). Absent sinon, et toujours absent dans un espace individuel (le compte y est seul : il vise ses propres temps).
   */
  own?: true;
  /**
   * Relance 9 (C1) : en équipe, un visa ou un refus de cette personne sur cette période a été posé **par le compte lié à elle** (compte
   * délié, visa, compte relié) : il ne compte pas — la période reste « à viser », sans verrou, sans `decidedAt`, `decidedBy` ni `reason` ;
   * un autre viseur la vise (la ligne sans effet est alors remplacée). Absent sinon, et toujours absent dans un espace individuel.
   */
  voided?: true;
  /**
   * EQUIPE-DROITS 5 (D-274) : avec `ownPersonMissing` seulement — cette personne, **sans compte lié**, porte le nom du compte de l'appel
   * (son nom ou une autre écriture). Avertissement seul : les gestes restent offerts. Absent sinon.
   */
  namedLikeCaller?: true;
}

/**
 * Relance 8 (m4) : gestes de la validation que ce compte peut faire sur le projet (décisions à blanc, sans trace) ; l'écran n'offre que
 * ceux-là, et n'inscrit donc aucun refus au Journal.
 */
export interface TimesheetReviewGestures {
  /** Changer le réglage : `timesheets.setFor` **et** `timesheets.setReviewSettings`. */
  settings: boolean;
  /** Viser : le viseur (`canReview`, qui comprend `timesheets.approve`). */
  approve: boolean;
  /** Refuser avec un motif : le viseur **et** `timesheets.refuse`. */
  refuse: boolean;
  /** Retirer un visa ou un refus : le viseur **et** `timesheets.unapprove`. */
  unapprove: boolean;
}

/**
 * R-c : réglage de la validation des temps d'un projet, rendu à **tout lecteur du projet** (mode et période) ; un compte qui ne lit pas le
 * projet reçoit le refus d'un projet inconnu (m6). Les états par personne (`periods`) ne sont rendus qu'au **viseur** (`canReview`) : le
 * même droit lit les états et vise (m6).
 */
export interface TimesheetReviewSettings {
  projectId: string;
  /** Jour de référence du serveur (jour local du poste) : une période est finie si sa fin est avant ce jour. */
  asOf: string;
  mode: ReviewMode;
  period: ReviewPeriod;
  /** Ce compte change le réglage (droit `timesheets.setFor` sur le projet : le « chef de projet », question 18 renvoyée). */
  canManage: boolean;
  /**
   * Ce compte lit les états et vise : `timesheets.setFor` **et** `timesheets.approve` sur le projet, et la lecture sans condition de tout
   * élément du projet (un visa couvre tous les temps d'une personne dans le projet).
   */
  canReview: boolean;
  /** Relance 8 (m4) : gestes permis à ce compte (ajout compatible). */
  gestures: TimesheetReviewGestures;
  /**
   * Avec `canReview` et le mode visa seulement : chaque (personne, période) qui porte au moins un temps ou un visa posé, triées par période
   * puis par nom. Périodes du réglage courant, sauf un jour couvert par un visa posé d'une autre période (sa période reste la sienne).
   */
  periods?: TimesheetReviewPeriodRow[];
  /**
   * EQUIPE-DROITS 5 (D-274) : en équipe, au viseur, en mode visa — le compte de l'appel n'est lié à **aucune personne** de la liste : ses
   * propres temps ne sont pas reconnus dans ce tableau (aucune ligne `own`). Avertissement seul, aucun refus. Absent sinon (espace
   * individuel, compte lié, compte qui ne vise pas, mode sans visa).
   */
  ownPersonMissing?: true;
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
   * R-c (D-265, question 20 : « Compté tout de suite ») : en mode visa et avec `canManage` seulement, la part du réalisé (`totals.actual`)
   * qu'aucun visa posé ne couvre — refusée comprise ; tout est déjà compté dans les chiffres. Absent sinon.
   */
  notReviewed?: number;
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

/** R-c : une (personne, période) visée, refusée ou dont on retire le visa ou le refus. */
const periodTarget = { projectId: idSchema, personId: idSchema, start: day, end: day };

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
  /** R-c : réglage de la validation des temps du projet (tout lecteur du projet) et, au viseur, les états par personne et période. */
  'timesheets.reviewSettings': z.strictObject({ projectId: idSchema }),
  /**
   * R-c : règle la validation des temps du projet — « Pas de validation » (défaut) ou « Visa du chef de projet » avec une période. Droit
   * `timesheets.setFor` sur le projet. Une ligne au Journal (« réglage changé »), sans nom de personne. Repasser en « Pas de validation »
   * garde les visas comme trace et lève le verrou.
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
   * R-c (D-265, question 19 : « Oui, refus avec motif ») : refuse une période « à viser » avec un **motif obligatoire** (une ligne de
   * texte simple, rognée, 1 à 500 caractères). Lu par la personne et le viseur seulement ; jamais au Journal. La période n'est pas
   * verrouillée ; dès qu'un temps de la personne y est saisi, corrigé ou retiré, le refus est levé (elle repasse « à viser »).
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
