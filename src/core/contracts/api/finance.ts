/**
 * CONTRAT DE MODULE « finance » — responsable : Chantier E — Budget, achats, ressources et charge (UC-18).
 * Les méthodes de ce module sont préfixées par `finance.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une ligne budgétaire EST un objet (`Item`) d'un type portant le trait `cost` ; le cycle d'achat est le
 *   workflow de ce type (configurable) ; les montants sont des champs `number` désignés par le bloc
 *   `modules.finance` ; sans bloc, le module se déclare non configuré pour la méthode ;
 * - chaque total est accompagné de son explication (champ, objets retenus, valeurs vides, exclusions) ;
 * - ressources et charge : faute de comptes (UC-36, arbitrage A5), une ressource est la valeur d'un champ
 *   `person` ; la capacité par période est saisie dans le module (seule donnée propre au module).
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import type { Issue } from '../errors';
import type { StateCategory } from '../method';
import { idSchema, jsonDocumentSchema, METHOD_DEFINITION_MAX_BYTES, type ModuleApi } from './common';
// BAO-8, étape 2 (ajout) : formats et résultat des exports d'écran (contrat de BAO-16), repris tels quels.
import { SCREEN_EXPORT_FORMATS, type ScreenExportResult } from './documents-exports';

/* ------------------------------------------------------------------ Configuration (bloc `modules.finance`) */

export interface BudgetTypeConfig {
  /** Type d'objet (trait `cost`). */
  typeKey: string;
  /** Champs `number` des montants ; au moins un des trois. */
  plannedField?: string | undefined;
  committedField?: string | undefined;
  actualField?: string | undefined;
  /** Champ `enum` de catégorie (ventilation). */
  categoryField?: string | undefined;
  /** BAO-8 : champ `date` de la ligne (année de la prévision) ; par défaut le rôle `date`, puis le rôle `due` du type. */
  dateField?: string | undefined;
  /** BAO-8 : champ `enum` de nature (ex. investissement, fonctionnement : options saisies par la méthode). */
  natureField?: string | undefined;
  /** BAO-8, étape 4 (D-270) : champ `number` « Montant du devis » (le nom `quoteField` est pris par les achats). */
  quoteAmountField?: string | undefined;
  /** BAO-8, étape 4 (D-269, D-270) : champ `number` « Coût final estimé saisi » ; une valeur saisie l'emporte (jamais moins que le payé). */
  forecastField?: string | undefined;
  /** BAO-8, étape 4 (D-270) : champ `number` « Coût du dépassement » ; ancien, lu en repli (D-271) tant que le coût de l'outil est vide. */
  overrunCostField?: string | undefined;
  /** BAO-8, étape 4 (D-270) : champ `longtext` « Cause du dépassement » ; ancien, lu en repli (D-271) tant que la cause de l'outil est vide. */
  overrunCauseField?: string | undefined;
  /** BAO-8, relance 1 de 4a (D-271) : « Cause du dépassement obligatoire » ; absente : facultative. */
  overrunCauseRequired?: boolean | undefined;
  /** BAO-8, sous-étape 4c (D-269, D-270) : champ `date` « Fin de la ligne » ; la ligne couvre les années civiles de sa date à sa fin ; absent, vide ou avant le début : une seule année. */
  endDateField?: string | undefined;
  /**
   * BAO-8, sous-étape 4c (D-269, D-270) : champ `text` « Répartition prévue » de la ligne, liste « année : montant » (ex.
   * « 2026 : 8000 ; 2027 : 1000 »), facultative et modifiable, lue sous le seul droit de la ligne ; le prévu non couvert va
   * dans « Non réparti » ; une liste illisible n'est pas devinée.
   */
  plannedSplitField?: string | undefined;
}

/**
 * BAO-8, relance 1 de 4a (D-271) : clés des données de l'outil portées par `Item.fields` d'une ligne d'un type budgétaire
 * (cause, coût saisi, marque « vu », somme gardée), lues et écrites sous le seul droit de la ligne ; jamais des champs de la méthode.
 */
export const BUDGET_LINE_TOOL_FIELDS = {
  cause: 'outil_depassement_cause',
  cost: 'outil_depassement_cout',
  seen: 'outil_depassement_vu',
  treated: 'outil_depassement_traite',
  /** BAO-8, relance 2 de 4a (D-271, réponse 15) : marque « dépassement disparu », écrite par l'outil avec la modification de la ligne. */
  gone: 'outil_depassement_disparu',
  /** BAO-8, relance 3 de 4a (D-271, réponse 17) : commandé compté au moment du geste (vide compté 0), écrit par le geste avec la somme gardée. */
  committed: 'outil_depassement_commande',
} as const;

export interface BudgetConfig {
  types: BudgetTypeConfig[];
  /** Symbole ou code monétaire affiché (défaut « € »). */
  currency?: string | undefined;
  /** Seuil d'alerte préventive, part du prévu entre 0 et 1 : engagé ou réalisé ≥ ratio × prévu. Absent : pas d'alerte préventive. */
  warningRatio?: number | undefined;
  /** Champ `number` de la fiche projet donnant l'enveloppe budgétaire (facultatif). */
  envelopeField?: string | undefined;
}

export const WORKLOAD_PERIODS = ['week', 'month'] as const;
export type WorkloadPeriodKind = (typeof WORKLOAD_PERIODS)[number];

export interface WorkloadTypeConfig {
  typeKey: string;
  /** Champ `number` de charge (dans l'unité du bloc). */
  loadField: string;
  /** Champ `person` de la ressource ; par défaut le rôle `assignee` du type. */
  resourceField?: string | undefined;
  /** Champs `date` de début et de fin ; par défaut les rôles `start` et `due` du type. */
  startField?: string | undefined;
  endField?: string | undefined;
}

export interface WorkloadConfig {
  types: WorkloadTypeConfig[];
  period: WorkloadPeriodKind;
  /** Unité de charge affichée (ex. « j »). */
  unit: string;
  /** Compter aussi les objets terminés (défaut : non, seule la charge des objets non terminés compte). */
  includeDone?: boolean | undefined;
}

export interface FinanceConfig {
  budget?: BudgetConfig | undefined;
  workload?: WorkloadConfig | undefined;
}

export interface FinanceConfigState {
  config: FinanceConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

/* ------------------------------------------------------------------ Budget */

export const BUDGET_MEASURES = ['planned', 'committed', 'actual'] as const;
export type BudgetMeasure = (typeof BUDGET_MEASURES)[number];

export type BudgetAmounts = Record<BudgetMeasure, number>;

export interface BudgetLine {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  typeLabel: string;
  state: string | null;
  stateLabel: string | null;
  category: StateCategory | null;
  /** Clé et libellé de la catégorie budgétaire (champ configuré) ; null si non renseignée. */
  budgetCategory: string | null;
  budgetCategoryLabel: string | null;
  planned: number | null;
  committed: number | null;
  actual: number | null;
  /** Ligne annulée (catégorie d'état `cancelled`) : exclue des totaux. */
  excluded: boolean;
  /** Montants qui dépassent le prévu de la ligne. */
  overruns: ('committed' | 'actual')[];
  /* BAO-8 — prévision (toujours remplis par `computeBudget` ; facultatifs pour les lecteurs plus anciens). */
  /** Date de la ligne (AAAA-MM-JJ) et son année civile ; `null` sans date. */
  date?: string | null;
  year?: number | null;
  /** Clé et libellé de la nature (champ `natureField`) ; `null` sans valeur. */
  nature?: string | null;
  natureLabel?: string | null;
  /**
   * Coût final estimé (D-269, D-270) : valeur saisie, sinon commandé s'il est supérieur à 0, sinon montant du devis, sinon
   * prévu ; jamais moins que le payé ; `null` si aucun montant.
   */
  forecast?: number | null;
  /** BAO-8, étape 4 : montant du devis (`quoteAmountField`) et coût final estimé saisi (`forecastField`) ; `null` si vides ou non désignés. */
  quote?: number | null;
  forecastEntered?: number | null;
  /** BAO-8, étape 4 : d'où vient le coût final estimé ; `actual` quand le payé l'a relevé ; `null` sans aucun montant. */
  estimateSource?: 'entered' | 'committed' | 'quote' | 'planned' | 'actual' | null;
  /** BAO-8, étape 4 : « valeur saisie relevée au payé » (valeur saisie plus petite que le payé, D-270 réponse 10). */
  forecastRaised?: boolean;
  /**
   * BAO-8, étape 4 : dépassement du payé au-delà du commandé (vide compté 0), à côté de `overruns` (dépassement du prévu) ;
   * `computed` = payé − commandé, `cost` = coût saisi (outil, sinon ancien champ) sinon `computed`, `entered` = coût saisi,
   * `explained` = cause écrite (outil ou ancien champ). Relance 1 de 4a (D-271) : `causeText` (rendu avec la ligne, sous son
   * droit), `causeSource`, `costSource`, `required` (cause obligatoire), `seen` (marque « vu » qui vaut : cause facultative),
   * `treatedFor` (somme gardée au dernier geste), `returned` (dépassement plus grand que la somme gardée : alerte revenue).
   * Relance 2 de 4a (D-271, réponses 13 et 15) : `lapsed` (marque « dépassement disparu » posée : le dépassement traité par
   * le dernier geste a disparu depuis ; ses valeurs restent sur la ligne et dans l'historique mais ne valent plus : ni cause
   * ni « vu » montrés, coût calculé ou ancien champ, `returned` faux, `treatedFor` = somme du geste d'avant).
   * Relance 3 de 4a (D-271, réponses 17 et 18) : `committedCounted` (commandé compté du moment, vide = 0), que le geste
   * garde avec la somme ; quand une modification ramène la ligne exactement aux montants du geste (commandé au geste et
   * somme gardée, au centime), l'outil retire la marque à l'écriture : `lapsed` reste « marque posée ».
   * `null` sans dépassement ou si le type ne suit pas à la fois le commandé et le payé. N'entre dans aucun total.
   */
  paidOverrun?: {
    computed: number;
    cost: number;
    entered: boolean;
    explained: boolean;
    required: boolean;
    seen: boolean;
    causeText: string | null;
    causeSource: 'tool' | 'method' | null;
    costSource: 'tool' | 'method' | 'computed';
    treatedFor: number | null;
    returned: boolean;
    lapsed: boolean;
    committedCounted: number;
  } | null;
  /** Reste à commander (prévu − engagé, ≥ 0) et reste à payer (engagé − réalisé, ≥ 0) ; `null` si non configurés. */
  toCommit?: number | null;
  toPay?: number | null;
  /** Écart au coût final estimé : prévu − coût final estimé (négatif : dépassement attendu) ; `null` sans prévu configuré. */
  forecastVariance?: number | null;
  /** Montants venus d'ailleurs (paramètre `extra`, demande BAO-10-1), montrés à côté ; jamais comptés dans les totaux. */
  linked?: BudgetLinkedAmounts;
  /*
   * BAO-8, sous-étape 4c (D-269, D-270) : plusieurs années, répartition prévue, réel par année ; remplis par `computeBudget`
   * à partir de la sous-étape 4c-2, absents avant. Aucun n'entre dans les totaux de la ligne ni du projet.
   */
  /** Fin de la ligne (`endDateField`, AAAA-MM-JJ) et son année civile ; `null` sans fin ou fin avant le début (une seule année). */
  endDate?: string | null;
  endYear?: number | null;
  /** Prévu par année lu dans la répartition (`plannedSplitField`), années croissantes ; vide sans répartition lisible. */
  plannedByYear?: { year: number; amount: number }[];
  /**
   * « Non réparti » : prévu non couvert par la répartition, jamais négatif ; pour une ligne sur plusieurs années, et aussi pour une
   * ligne d'une seule année ou sans date dont la répartition est lisible (D-271, réponses 23 et 24) ; `null` pour une ligne d'une
   * seule année sans répartition, une ligne sans date sans répartition lisible, ou si le type ne suit pas le prévu.
   */
  plannedUnallocated?: number | null;
  /** `unreadable` : répartition illisible (tout le prévu « Non réparti » pour une ligne sur plusieurs années ; prévu dans son année pour une ligne d'une seule année ; « Sans année » pour une ligne sans date) ; `over_planned` : répartition supérieure au prévu (« Non réparti » à 0, écart dit). */
  plannedSplitIssue?: 'unreadable' | 'over_planned' | null;
  /**
   * Payé et commandé par année ; `year: null` = « année non connue ». Une commande compte à l'année de sa `date`, une facture
   * au payé de l'année de sa `paidDate` (même hors des années de la ligne) ; une facture sans date de paiement n'entre dans
   * aucun payé par année et n'ajoute rien au commandé par année, qui vient des seules commandes. Le reste non couvert par une
   * pièce datée va dans l'année de la ligne si elle n'a qu'une année, sinon en « année non connue ».
   */
  actualByYear?: { year: number | null; amount: number }[];
  committedByYear?: { year: number | null; amount: number }[];
  /** Pièces datées supérieures au payé ou au commandé saisis sur la ligne : montrées à leurs années, écart dit, reste non daté à 0. */
  datedOverLine?: boolean;
}

/**
 * BAO-8, sous-étape 4c (D-269, D-270 ; forme demandée à BAO-10, demande BAO-8-D15) : pièce liée à une ligne (paramètre
 * `extra`). Seul `itemId` est obligatoire ; une pièce sans `date` ni `paidDate` n'est pas datée (comme avant 4c).
 * `kind` : commande ou facture ; `amount` : montant de la pièce ; `date` : date de la commande (AAAA-MM-JJ), qui donne
 * l'année de son commandé (pour une facture, l'année vient de `paidDate` seulement) ; `paidDate` : date de paiement d'une
 * facture (AAAA-MM-JJ), qui donne l'année de son payé, même hors des années de la ligne ; `null` : facture pas encore
 * payée — elle n'entre dans aucun payé par année et n'ajoute rien au commandé par année, qui vient des seules commandes.
 */
export interface BudgetLinkedSource {
  itemId: string;
  kind?: 'order' | 'invoice';
  amount?: number;
  date?: string | null;
  paidDate?: string | null;
}

/** BAO-8 (demande BAO-10-1) : montants d'une ligne venus d'ailleurs (pièces liées), montrés à côté de la ligne. */
export interface BudgetLinkedAmounts {
  committed: number | null;
  actual: number | null;
  /** D-274 (BAO-8-D15) : somme des factures liées qui ont une date de paiement (« dont payé ») ; absent avant le branchement (4c-3). */
  paid?: number;
  /** D-274 : factures liées d'un type sans date de paiement (payé non connu pour elles) ; absent avant le branchement. */
  paidUnknownCount?: number;
  /** D-274 : explication du raccord écrite par le module des achats (nombres et libellés de champs seulement, jamais un titre ni une référence). */
  explanation?: string;
  /**
   * D-274, 4c-3 : écart entre le montant saisi de la ligne et les pièces liées, saisi − pièces : `committed` = commandé saisi − commandé
   * selon les pièces ; `paid` = payé saisi − payé selon les pièces. Chaque part vaut `null` en cas d'égalité ou si elle n'est pas connue
   * (mesure non suivie par le type ; pour `paid`, au moins une facture liée d'un type sans date de paiement). Montré à côté de la ligne ;
   * n'entre dans aucun total ; **jamais d'alerte du projet** (réponse 5 du propriétaire, D-274 : « Écart sur la ligne seulement »).
   */
  gap?: { committed: number | null; paid: number | null };
  sources: BudgetLinkedSource[];
}

/** BAO-8 (demande BAO-10-1) : dernier paramètre facultatif de `computeBudget`, clé = identifiant de la ligne. */
export interface BudgetExtra {
  lines?: Record<string, { committed?: number; actual?: number; paid?: number; paidUnknownCount?: number; explanation?: string; sources: BudgetLinkedSource[] }>;
}

/** BAO-8 : montants de prévision d'un ensemble de lignes non annulées (projet, année ou nature). */
export interface BudgetOutlookAmounts {
  /** Toujours un nombre : une ligne sans aucun montant compte 0. */
  forecast: number;
  /** `null` quand aucun type ne permet la mesure. */
  toCommit: number | null;
  toPay: number | null;
  variance: number | null;
}

export interface BudgetOutlookGroup extends BudgetOutlookAmounts {
  key: string;
  label: string;
  count: number;
  totals: BudgetAmounts;
  /**
   * BAO-8, sous-étape 4c (D-269, D-270) : genre d'une rangée « Par année » — `year` : une année civile ; `unallocated` :
   * « Non réparti » (prévu des lignes sur plusieurs années non couvert par leur répartition) ; `unknown_year` : « année non
   * connue » (payé et commandé des lignes sur plusieurs années, ou sans date avec une répartition lisible, non couverts par une
   * pièce datée). Absent : rangée par nature, rangée « Sans année » (ligne sans date et sans répartition lisible, inchangée), ou
   * résumé d'avant 4c.
   */
  kind?: 'year' | 'unallocated' | 'unknown_year';
}

/** BAO-8 : alerte de prévision, au niveau du projet seulement (jamais d'élément cité). */
export interface BudgetOutlookAlert {
  level: 'danger' | 'warning';
  message: string;
}

/** BAO-8, étape 3 : montants d'un total des ressources du projet. Jamais par personne ni par élément. */
export interface BudgetResourceAmounts {
  /** Coût de la charge qui a un taux appliqué, dans la devise du budget. */
  cost: number;
  /** Charge comptée, dans l'unité de charge de la méthode. */
  load: number;
  /** Charge sans taux appliqué : elle n'entre dans aucun coût. */
  unratedLoad: number;
}

/**
 * BAO-8, étape 3 : `shown`, totaux rendus ; `hidden`, « non montré (droit) » — même réponse que le compte ne lise pas les
 * ressources du projet ou pas les taux ; `no_rate`, charge sans aucun taux appliqué (jamais 0) ; `no_load`, aucune charge
 * saisie ; `not_configured`, la méthode ne configure pas la charge ; `unavailable` (relance 1, m2), la lecture du coût a
 * échoué pour un compte qui lit les ressources du projet et les taux (ni droit manquant, ni coût de 0). Un compte sans
 * l'un des deux droits ne reçoit **que** `hidden`, quel que soit l'état réel.
 */
export type BudgetResourcesStatus = 'shown' | 'hidden' | 'no_rate' | 'no_load' | 'not_configured' | 'unavailable';

/**
 * BAO-8, étape 3 : coût des ressources au budget, **en totaux seulement** — aucune personne, aucun taux, aucun coût par
 * élément (le taux d'une personne est une donnée personnelle ; un coût divisé par une charge le donne). Tous les montants
 * sont `null` hors de l'état `shown`. Ajouté par le gestionnaire `finance.budget` ; absent d'un calcul pur (`computeBudget`).
 */
export interface BudgetOutlookResources {
  status: BudgetResourcesStatus;
  /** Phrase lue à l'écran et dans l'export. */
  message: string;
  /** Unité de charge ; `null` hors de l'état `shown`. */
  unit: string | null;
  /** Coût prévu des ressources : éléments terminés compris, annulés exclus (R-a3), sur les éléments que le compte lit. */
  total: BudgetResourceAmounts | null;
  /** Coût restant des ressources : éléments non terminés seulement. */
  remaining: BudgetResourceAmounts | null;
  /**
   * Budget complet (D-269, D-270 ; BAO-8, sous-étape 4b) = somme des coûts finaux estimés des lignes comptées
   * (`BudgetOutlook.totals.forecast`, sur les lignes du budget que le compte lit) + coût prévu des ressources (`total.cost`),
   * montré à part. Sens changé à la sous-étape 4b (avant : total prévu des lignes + coût prévu des ressources). Calculé à
   * l'état `shown`, même quand aucun type ne suit le prévu (la somme des coûts finaux estimés est toujours un nombre) ;
   * `null` hors de l'état `shown`.
   */
  complete: number | null;
  /**
   * BAO-8, sous-étape 4b (D-269, D-270) : alertes du budget complet, au niveau du projet (aucun élément cité) : « Budget
   * complet au-delà de l’enveloppe » quand `complete` dépasse l'enveloppe du projet (`BudgetSummary.envelope`) ; égal ou
   * enveloppe vide : aucune. Présent (liste, vide sans dépassement) à l'état `shown` seulement ; absent dans tous les autres
   * états, pour qu'un compte sans le droit des ressources ou des taux reçoive la même réponse quel que soit le coût. Jamais
   * recopiées dans `BudgetOutlook.alerts` ni dans `BudgetSummary.alerts`.
   */
  alerts?: BudgetOutlookAlert[];
  /** Réalisé valorisé (temps passés × taux) : `null` tant qu'aucune source ne le rend (demande BAO-8-D8). */
  valuedActual: { value: number | null; message: string };
  explanations: BudgetExplanation[];
}

/** BAO-8 : prévision du budget (coût final estimé, restes, années, natures), calculée à la lecture, avec ses explications. */
export interface BudgetOutlook {
  totals: BudgetOutlookAmounts;
  byYear: BudgetOutlookGroup[];
  byNature: BudgetOutlookGroup[];
  /** Au moins un type désigne un champ de nature. */
  natureConfigured: boolean;
  alerts: BudgetOutlookAlert[];
  explanations: BudgetExplanation[];
  /** BAO-8, étape 3 : coût des ressources en totaux ; les totaux, alertes et explications ci-dessus n'en dépendent pas. */
  resources?: BudgetOutlookResources;
}

export interface BudgetGroup {
  key: string;
  label: string;
  count: number;
  totals: BudgetAmounts;
  overrun: boolean;
}

export interface BudgetAlert {
  level: 'danger' | 'warning';
  message: string;
  itemId: string | null;
  /**
   * BAO-8, étape 4 et relance 1 (D-271) : `paid_overrun` = payé au-delà du commandé, cause obligatoire (« dépassement à
   * expliquer ») ; `paid_overrun_optional` = cause facultative (« dépassement de N € »). Seule façon de les reconnaître (jamais par le texte).
   */
  kind?: 'paid_overrun' | 'paid_overrun_optional';
}

export interface BudgetExplanation {
  key: string;
  label: string;
  value: number | null;
  text: string;
}

export interface BudgetSummary {
  configured: boolean;
  issues: Issue[];
  currency: string;
  /** Mesures disponibles (au moins un type configure le champ) et leurs libellés de champs. */
  measures: { key: BudgetMeasure; label: string; available: boolean }[];
  totals: BudgetAmounts;
  /** Écarts : prévu − engagé, prévu − réalisé (positif = marge restante). */
  variances: { committed: number; actual: number };
  envelope: { label: string; value: number | null } | null;
  lines: BudgetLine[];
  byCategory: BudgetGroup[];
  byState: BudgetGroup[];
  alerts: BudgetAlert[];
  explanations: BudgetExplanation[];
  /** Types budgétaires configurés, pour la création. */
  types: { typeKey: string; label: string }[];
  /** BAO-8 : prévision ; présente dès que le budget est configuré. */
  outlook?: BudgetOutlook;
}

/* ------------------------------------------------------------------ Charge */

export interface WorkloadPeriod {
  key: string;
  label: string;
  start: string;
  end: string;
}

export interface WorkloadContribution {
  itemId: string;
  ref: string;
  title: string;
  load: number;
  /**
   * Mandat D-288, tranche suites-v2 (EXT-C-a ; ajout) : l'élément est un reste **en retard** (fin, ou seule date, passée au jour du serveur ; même
   * règle que `WorkloadResource.late`). Posé **seulement** dans `WorkloadSummary.unscheduled`, jamais dans les contributions d'une période ;
   * absent sinon (jamais `false`). La somme, par ressource, des éléments marqués redonne `WorkloadResource.late`.
   */
  late?: true;
}

/**
 * D'où viennent les jours de travail qui ont servi à compter une ressource (CAL-g, D-136 Q1) : ses jours (`person`, avec son nom), ceux du
 * projet porté (`project`), ceux de l'équipe (`team`), les jours de départ lundi à vendredi (`default`, rien de réglé) ou les jours du calendrier
 * (`calendar`, jours de travail non lus). Jamais une date.
 */
export interface WorkloadDays {
  origin: 'person' | 'project' | 'team' | 'default' | 'calendar';
  /** Nom de la personne dont les jours ont servi, sinon `null`. */
  person: string | null;
}

export interface WorkloadCell {
  period: string;
  load: number;
  overload: boolean;
  contributions: WorkloadContribution[];
  /**
   * Capacité de cette période (CAL-g, Q6 (a)) : la capacité saisie réduite des jours non travaillés de la ressource (jours notés, fermetures de l'équipe,
   * jours fériés). **Absente tant que la période est pleine** (rien à dire) ; la surcharge se juge sur elle quand elle est présente. Jamais une date.
   */
  capacity?: number;
  /**
   * Mandat D-288, tranche l4-1 (L4.9-e ; ajout) : disponible de la période = capacité jugée (celle de la période, sinon la capacité saisie) moins la
   * charge, au centième (`periodAvailable`) ; négatif = surcharge. Absent sans capacité.
   */
  available?: number;
}

export interface WorkloadResource {
  /** Valeur du champ ressource ; null = objets sans ressource. */
  resource: string | null;
  label: string;
  /** Capacité par période saisie dans le module ; null si non saisie. */
  capacity: number | null;
  cells: WorkloadCell[];
  total: number;
  /** Charge des objets sans date (non répartie). */
  unscheduled: number;
  /**
   * Mandat D-288, tranche l4-1 (EXT-C-a ; ajout) : part de `unscheduled` qui est un reste **en retard** (fin passée au jour du serveur, à
   * replanifier) ; le reste de `unscheduled` est la charge sans date. Absent si nul.
   */
  late?: number;
  overloadedPeriods: number;
  /**
   * Origine des jours de travail comptés pour cette ressource (CAL-g). Absente pour un compte qui ne lit aucun élément de la ressource (une ressource à
   * capacité seule) : D-60 (14), D-114, Q2 (1).
   */
  days?: WorkloadDays;
}

/** Capacité saisie dans une autre unité ou pour une autre période que la méthode actuelle du projet (EC-26). */
export interface IgnoredCapacity {
  resource: string;
  capacity: number;
  unit: string;
  period: WorkloadPeriodKind;
}

export interface WorkloadSummary {
  configured: boolean;
  issues: Issue[];
  unit: string;
  period: WorkloadPeriodKind | null;
  periods: WorkloadPeriod[];
  resources: WorkloadResource[];
  unscheduled: WorkloadContribution[];
  explanations: string[];
  alerts: { resource: string | null; period: string; message: string }[];
  /** Capacités non appliquées (jamais converties) : unité ou période différentes de la méthode du projet (EC-26). */
  ignoredCapacities: IgnoredCapacity[];
}

export interface ResourceCapacity {
  projectId: string;
  resource: string;
  capacity: number;
  /**
   * Unité et période dans lesquelles la capacité a été saisie (EC-26) ; `null` si la méthode du projet ne configurait
   * pas la charge lors de la saisie (capacité appliquée telle quelle).
   */
  unit: string | null;
  period: WorkloadPeriodKind | null;
  updatedAt: Timestamp;
  updatedBy: string;
}

/* ------------------------------------------------------------------ Valeur acquise (BAO-24, étape 2 ; agrégats seuls ; D-274) */

/**
 * `shown` : chiffres calculés ; `partial_read` : le compte ne lit pas tout le projet (« valeur acquise non calculée : lecture partielle
 * du projet »), aucun chiffre, aucun appel refusé ; `not_configured` : budget ou charge non configurés ; `unavailable` : une lecture
 * interne a échoué (ni droit manquant, ni montant nul), aucun chiffre.
 */
export type EarnedValueStatus = 'shown' | 'partial_read' | 'not_configured' | 'unavailable';

/**
 * Coût des personnes à l'état `shown` : `counted` (taux × charge et réalisé valorisé comptés) ; `no_right` : le compte n'a pas
 * `resources.project` ou le droit des taux — **état à part, avec sa phrase, et aucun chiffre** (jamais un coût réel des seules lignes
 * présenté comme la valeur acquise du projet) ; `no_rate` : aucun taux appliqué ; `no_load` : aucune charge. `null` hors `shown`.
 */
export type EarnedValuePeopleReason = 'counted' | 'no_right' | 'no_rate' | 'no_load';

export interface EarnedValuePeriodSummary extends WorkloadPeriod {
  status: 'past' | 'current' | 'future';
  planned: number;
  plannedCumulative: number;
  actual: number | null;
  actualCumulative: number | null;
  earnedCumulative: number | null;
}

export interface EarnedValueExcludedSummary {
  kind: 'task' | 'line' | 'actual';
  reason: 'cancelled' | 'noCost' | 'undated' | 'noProgress';
  count: number;
  countedActual: number;
  uncountedActual: number;
  text: string;
}

/**
 * Réponse de `finance.earnedValue` : **aucun identifiant, titre ni nom de personne, aucun taux, aucun coût par personne ou par
 * élément**. Hors `shown`, et à `shown` avec `peopleReason: 'no_right'`, tous les montants et indices sont `null` et les listes vides ;
 * `message` dit pourquoi.
 */
export interface EarnedValueSummary {
  status: EarnedValueStatus;
  peopleReason: EarnedValuePeopleReason | null;
  /** Les lignes du budget (coûts directs) entrent dans le calcul : budget configuré, prévu suivi. */
  linesCounted: boolean;
  currency: string;
  asOf: string;
  periodKind: WorkloadPeriodKind;
  calendarDays: boolean;
  plannedValue: number | null;
  earnedValue: number | null;
  actualCost: number | null;
  costVariance: number | null;
  scheduleVariance: number | null;
  /** `null` : non calculable (diviseur nul) ou non montré. */
  cpi: number | null;
  spi: number | null;
  budgetAtCompletion: number | null;
  /** « Projection par la valeur acquise » (budget à l'achèvement ÷ CPI) ; ne remplace jamais le coût final estimé. */
  estimateAtCompletion: number | null;
  periods: EarnedValuePeriodSummary[];
  excluded: EarnedValueExcludedSummary[];
  explanations: { key: string; text: string }[];
  message: string | null;
}

/* ------------------------------------------------------------------ Méthodes */

const resourceSchema = z.string().trim().min(1, 'Ressource obligatoire.').max(200);

export const financeParams = {
  /** Configuration effective du module pour la méthode du projet. */
  'finance.config': z.strictObject({ projectId: idSchema }),
  /**
   * Valide un bloc `modules.finance` ; avec une définition de méthode, vérifie aussi les types et champs désignés.
   * SEC-D-7 : documents JSON bornés à la frontière ; la forme est jugée par la validation du module.
   */
  'finance.validateConfig': z.strictObject({ block: jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES), definition: jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES).optional() }),
  /** Budget du projet : totaux, écarts, alertes, ventilations et explications. */
  'finance.budget': z.strictObject({ projectId: idSchema }),
  /** Charge par ressource et par période, avec capacités et surcharges. */
  'finance.workload': z.strictObject({ projectId: idSchema }),
  'finance.capacities': z.strictObject({ projectId: idSchema }),
  /** Saisit (ou retire avec `null`) la capacité d'une ressource par période. */
  'finance.setCapacity': z.strictObject({
    projectId: idSchema,
    resource: resourceSchema,
    capacity: z.number().finite().min(0, 'La capacité ne peut pas être négative.').max(1_000_000).nullable(),
    /**
     * Unité et période de la saisie (facultatives ; ajout de la tranche T6 de la fiche `sync-documents`, quatrième tour).
     * Saisie directe : celles de la configuration de charge de la méthode du projet (EC-26), seules admises — une autre
     * valeur est refusée (`VALIDATION`), jamais une capacité enregistrée dans une autre unité ni convertie ; absentes :
     * celles de la méthode (comportement inchangé). Posées par le point de synchronisation dans l'opération qu'il
     * distribue (valeurs qu'il a appliquées) : un poste qui la rejoue après réception les reprend telles quelles, quelle
     * que soit la méthode de son projet à ce moment (« le point fait foi » ; jamais une capacité réinterprétée).
     * Retrait (`capacity: null`) : sans effet.
     */
    unit: z.string().trim().min(1).max(20).nullable().optional(),
    period: z.enum(WORKLOAD_PERIODS).nullable().optional(),
  }),
  /** BAO-24 : valeur acquise du projet à la date d'état (par défaut, la date du jour lue par le serveur). Lecture seule. */
  'finance.earnedValue': z.strictObject({ projectId: idSchema, asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.').optional() }),
  /**
   * BAO-8, étape 2 (UC-18 ; UC-17 en lecture) : exporte le budget du projet en PDF (A4 paysage) ou en classeur `.xlsx` à
   * l'emplacement choisi (aide R-41 : jamais dans l'espace ; remplacement seulement avec `overwrite` ; extension imposée).
   * Le serveur relit le budget (`finance.budget`) et, si `risks` est vrai, les registres des risques (`risks.register`,
   * tous les risques) **sous les droits du compte** : le fichier ne contient que ce que le compte lit. Un seul document
   * pour les deux formats ; dans le classeur, un montant est un nombre au format de la devise du budget, une date une date,
   * un texte reste du texte (D-267, réponse 2). Lecture seule : rien n'est écrit dans l'espace ; jamais captée.
   * Étape 4d (D-271, réponses 14 et 20) : tableau « Dépassements » ; `overrunHistory` vrai : le serveur relit aussi
   * l'historique de chaque ligne rendue par `finance.budget`, ligne par ligne (`history.list`, **sous les droits du compte**),
   * pour y écrire les dépassements passés, leurs gestes et leurs dates ; une ligne dont le compte ne lit pas l'historique
   * reste à l'état présent, avec sa phrase, et l'export continue ; toute autre erreur l'arrête ; absent : l'état présent
   * seulement. L'écran le demande si l'aperçu du droit de lire l'historique est « oui » ou « selon l'élément » (`yes` ou
   * `partial`), jamais à « non ».
   */
  'finance.exportBudget': z.strictObject({
    projectId: idSchema,
    format: z.enum(SCREEN_EXPORT_FORMATS),
    targetPath: z.string().min(1).max(4096),
    overwrite: z.boolean().optional(),
    risks: z.boolean().optional(),
    overrunHistory: z.boolean().optional(),
  }),
} as const;

export interface FinanceResults {
  'finance.config': FinanceConfigState;
  'finance.validateConfig': { issues: Issue[] };
  'finance.budget': BudgetSummary;
  'finance.workload': WorkloadSummary;
  'finance.capacities': ResourceCapacity[];
  'finance.setCapacity': ResourceCapacity[];
  'finance.earnedValue': EarnedValueSummary;
  /** BAO-8 : fichier écrit (même forme que les exports d'écran de BAO-16). */
  'finance.exportBudget': ScreenExportResult;
}

export type FinanceApi = ModuleApi<typeof financeParams, FinanceResults>;
