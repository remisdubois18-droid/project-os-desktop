/**
 * CONTRAT DE MODULE « portfolio » — responsable : Chantier F — Portefeuille (UC-21).
 * Les méthodes de ce module sont préfixées par `portfolio.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - aucune donnée métier en double : chaque indicateur est recalculé à la lecture à partir des projets sources,
 *   selon la configuration de la méthode de chaque projet (traits, rôles, catégories d'état, blocs de module) ;
 * - un indicateur sans objet pour une méthode est « non applicable » (avec la raison), jamais 0 ;
 * - chaque valeur désigne son projet source et l'onglet où la retrouver (`PortfolioTarget`), et, si possible, les
 *   objets d'origine ;
 * - chaque agrégat est accompagné de sa règle de calcul (projets retenus, objets retenus, exclusions) ;
 * - dépendances : liens `depends_on` du noyau (`links.create` / `links.delete`) ; le module ne crée aucune autre
 *   forme de lien, il les lit et signale les conflits ;
 * - charge partagée : somme, sur les projets, de la charge calculée par la configuration `modules.finance.workload`
 *   de chaque méthode ; la capacité partagée d'une ressource est la seule donnée propre au module.
 */
import { z } from 'zod';
import type { Id, ProjectStatus, Timestamp } from '../entities';
import type { StateCategory } from '../method';
import type { WorkloadDays, WorkloadPeriod, WorkloadPeriodKind } from './finance';
import { noParams, type ModuleApi } from './common';

/* ------------------------------------------------------------------ Briques communes */

/**
 * Onglet du projet source où retrouver une valeur : `cockpit`, `phases`, `history`, `view:<clé>`,
 * `tab:<clé d'onglet de module>` (ex. `tab:risks`, `tab:finance`, `tab:workload`, `tab:dependencies`).
 */
export type PortfolioTab = string;

/** Valeur d'indicateur : applicable (avec sa valeur) ou « non applicable » pour la méthode du projet (avec la raison). */
export type Indicator<T> = { applicable: true; value: T } | { applicable: false; reason: string };

/** Objet d'origine d'une valeur (pour remonter à la source). */
export interface PortfolioItemRef {
  id: Id;
  ref: string;
  title: string;
  /** Date utile (échéance, date…), AAAA-MM-JJ. */
  date: string | null;
}

/* ------------------------------------------------------------------ Indicateurs par projet */

export interface PortfolioProgress {
  done: number;
  /** Objets de travail non annulés (dénominateur). */
  counted: number;
  /** Part terminée (0 à 1) ; null si aucun objet de travail. */
  ratio: number | null;
  byType: { typeKey: string; label: string; done: number; counted: number }[];
}

export interface PortfolioPhase {
  key: string | null;
  label: string;
  /** Rang de la phase courante (1…n) et nombre de phases ; null après la dernière phase. */
  position: number | null;
  count: number;
}

export interface PortfolioMilestone {
  label: string;
  /** Date du jalon : date de l'objet de trait `milestone`, ou date prévue du jalon de phase (F-3) ; null si non planifiée. */
  date: string | null;
  /** Date prévue passée et projet actif (même règle que le tableau de bord). */
  late: boolean;
  /** Objet jalon d'origine ; null pour le jalon de sortie d'une phase. */
  item: PortfolioItemRef | null;
  /** `phase` : jalon de sortie de la phase courante ; `item` : prochain objet de trait `milestone`. */
  source: 'phase' | 'item';
}

export interface PortfolioRisks {
  /** Risques ouverts (catégorie d'état « à faire », « en cours » ou sans état), tous types de risque configurés. */
  open: number;
  /** Niveau le plus élevé atteint par un risque ouvert ; null si aucun risque ouvert coté. */
  highest: { key: string; label: string; color: string | null; count: number; isTopOfScale: boolean } | null;
  /** Risques ouverts sans cotation complète. */
  unrated: number;
  /** Risques ouverts au niveau le plus élevé. */
  items: PortfolioItemRef[];
}

export interface PortfolioBudget {
  currency: string;
  planned: number | null;
  committed: number | null;
  actual: number | null;
  /** Dépassement : engagé ou réalisé supérieur au prévu (totaux du projet ou d'une ligne). */
  overrun: boolean;
  /** Messages d'alerte du module Finance (dépassements, seuil). */
  alerts: string[];
  /**
   * BAO-8 (CH-172 ; D-271, réponse 21) : sorte de l'alerte du dépassement du payé au-delà du commandé, la plus forte parmi les
   * lignes comptées du projet — `paid_overrun` (cause obligatoire, « Dépassement à expliquer ») l'emporte sur
   * `paid_overrun_optional` (facultative, « Dépassement du commandé ») ; `null` sans alerte (aucun dépassement, ou tous vus
   * ou expliqués). Jamais tirée du texte d'une alerte ; `overrun` n'en dépend pas. Pour un compte qui ne lit pas tous les éléments
   * du projet : calculée sur les seules lignes qu'il lit, avec `alerts` vidées et `partialRead` (EQUIPE-DROITS étape 2, CH-294 ;
   * avant : remise à `null`, CH-171). Absente d'une réponse d'avant ce champ : aucune marque.
   */
  paidOverrunKind?: 'paid_overrun' | 'paid_overrun_optional' | null;
  /**
   * EQUIPE-DROITS étape 2 (CH-294) : montants, « Dépassement » et marque calculés sur les seules lignes que le compte lit
   * (« Lignes que vous lisez ») — au moins un élément vivant du projet ne lui est pas lu. Absent pour un lecteur de tout le projet.
   */
  partialRead?: true;
}

export interface PortfolioActivity {
  at: Timestamp;
  actorName: string | null;
  summary: string;
}

export interface PortfolioProjectRow {
  projectId: Id;
  code: string | null;
  name: string;
  status: ProjectStatus;
  methodKey: string;
  methodName: string;
  methodVersion: string;
  phase: Indicator<PortfolioPhase>;
  nextMilestone: Indicator<PortfolioMilestone | null>;
  progress: Indicator<PortfolioProgress>;
  overdue: Indicator<PortfolioItemRef[]>;
  blocked: Indicator<PortfolioItemRef[]>;
  pendingDecisions: Indicator<PortfolioItemRef[]>;
  risks: Indicator<PortfolioRisks>;
  budget: Indicator<PortfolioBudget>;
  /** Dépendances de ce projet (objets de ce projet qui dépendent d'autres objets) en conflit. */
  dependencyConflicts: number;
  lastActivity: PortfolioActivity | null;
  /** Onglet du projet source pour chaque indicateur. */
  tabs: Record<'phase' | 'nextMilestone' | 'progress' | 'overdue' | 'blocked' | 'pendingDecisions' | 'risks' | 'budget' | 'dependencies' | 'lastActivity', PortfolioTab>;
}

export interface PortfolioTotal {
  key: string;
  label: string;
  /** Valeur affichée (déjà mise en forme : nombre, montant avec devise…). */
  value: string;
  /** Règle de calcul : projets retenus, objets retenus, exclusions. */
  rule: string;
  /**
   * Projets exclus de cette synthèse (indicateur sans objet pour leur méthode), phrase affichée hors du repli de la
   * règle ; absent si aucun (U-6, ajout seul demandé par LIV-20261005-1430-R).
   */
  exclusion?: string;
  /** Projets qui contribuent à la valeur (pour remonter aux sources). */
  projectIds: Id[];
}

export interface PortfolioOverview {
  today: string;
  includeClosed: boolean;
  rows: PortfolioProjectRow[];
  totals: PortfolioTotal[];
  /** Projets exclus par le filtre (clôturés ou archivés). */
  excluded: { count: number; statuses: ProjectStatus[] };
  /** Règles générales (sélection des projets, non applicable, avancement…). */
  rules: string[];
}

/* ------------------------------------------------------------------ Dépendances */

/**
 * Nature d'une extrémité de dépendance (champ additif, lot L5-4, arbitrage REP-20261009-1030 §2) :
 * - `real` : objet lu dans la copie détenue (méthode de son projet appliquée) ;
 * - `replacement` : extrémité de remplacement, charge D8 servie par le lien (`link_ends`) quand l'objet cible est
 *   hors de la copie — référence, titre, état, catégorie, « supprimé » seulement : jamais de nom ni de statut de
 *   projet, de type ni de dates (champs neutres ci-dessous) ; non ouvrable à l'écran ;
 * - `masked` : objet d'un projet que le compte ne lit pas, remplacé par la règle neutre (MC19-K-8/MC20-K-2).
 * Champ absent : `real` (compatibilité des lectures antérieures au lot).
 */
export type DependencyEndNature = 'real' | 'replacement' | 'masked';

export interface DependencyEnd {
  itemId: Id;
  ref: string;
  title: string;
  deleted: boolean;
  typeLabel: string;
  stateLabel: string | null;
  category: StateCategory | null;
  /** Dates utiles lues par les rôles du type : début (`start`) et échéance (`due`, à défaut `date`). */
  start: string | null;
  due: string | null;
  projectId: Id;
  projectName: string;
  projectStatus: ProjectStatus;
  /** Nature de l'extrémité ; absent = `real`. */
  nature?: DependencyEndNature;
}

export type DependencyConflictKind = 'upstream_cancelled' | 'upstream_deleted' | 'upstream_overdue' | 'upstream_after_start' | 'upstream_after_due';

export interface DependencyConflict {
  kind: DependencyConflictKind;
  /** Explication en français, avec les références et les dates. */
  message: string;
}

export interface DependencyEdge {
  linkId: Id;
  /** Projet propriétaire du lien (celui de l'objet aval). */
  linkProjectId: Id;
  /** Objet aval : dépend de `upstream`. */
  downstream: DependencyEnd;
  /** Objet amont : nécessaire à `downstream`. */
  upstream: DependencyEnd;
  crossProject: boolean;
  conflicts: DependencyConflict[];
  createdAt: Timestamp;
  createdBy: string;
}

export interface DependencyOverview {
  today: string;
  /** Projet demandé (onglet « Dépendances ») ; null pour la vue d'ensemble du portefeuille. */
  projectId: Id | null;
  edges: DependencyEdge[];
  conflictCount: number;
  rules: string[];
}

/** Export du graphe des dépendances (`portfolio.exportDependenciesVsdx`). */
export interface DependencyGraphExport {
  path: string;
  size: number;
  sha256: string;
  /** Un fichier existant a été remplacé (remplacement confirmé). */
  replaced: boolean;
  /** Formes (objets) et liens (dépendances) du diagramme. */
  nodes: number;
  edges: number;
}

export interface DependencyTarget {
  itemId: Id;
  ref: string;
  title: string;
  typeLabel: string;
  stateLabel: string | null;
  projectId: Id;
  projectName: string;
}

/* ------------------------------------------------------------------ Charge partagée */

export interface SharedContribution {
  projectId: Id;
  projectName: string;
  itemId: Id;
  ref: string;
  title: string;
  load: number;
  /**
   * Mandat D-288, tranche l4-1 (EXT-C-a ; ajout) : reste **en retard** — élément ouvert dont la fin (ou la seule date) est avant le jour du serveur,
   * compté « non planifié », qui attend un arbitrage (onglet « Temps » du projet, section « À replanifier »). Absent : charge placée ou sans date.
   */
  late?: true;
}

export interface SharedCell {
  period: string;
  load: number;
  overload: boolean;
  contributions: SharedContribution[];
  /** Capacité partagée de cette période (CAL-g, Q6 (a)) : la capacité saisie réduite des jours non travaillés ; absente tant que la période est pleine. */
  capacity?: number;
  /** Mandat D-288, tranche l4-1 (L4.9-e ; ajout) : capacité partagée de la période moins la charge (`periodAvailable`) ; négatif = surcharge ; absent sans capacité. */
  available?: number;
}

/**
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e ; ajout) : la période qui contient le jour du serveur, pour une ressource — charge déjà prévue
 * sur le plan, capacité partagée de la période et disponible (capacité − charge, négatif = surcharge). Dite même sans charge cette période-là.
 * Seul son libellé la désigne (aucune date AAAA-MM-JJ de plus dans la réponse) ; quand elle a une charge, c'est la période de même libellé de `periods`.
 */
export interface SharedCurrentPeriod {
  label: string;
  load: number;
  /** Capacité partagée de la période (réduite des jours non travaillés) ; null si aucune capacité partagée n'est saisie. */
  capacity: number | null;
  /** `capacity − load` au centième ; null sans capacité. */
  available: number | null;
}

export interface SharedResource {
  /** Valeur du champ ressource ; null = objets sans ressource. */
  resource: string | null;
  label: string;
  /** Capacité partagée (par période, dans l'unité du groupe) ; null si non saisie. */
  capacity: number | null;
  cells: SharedCell[];
  total: number;
  unscheduled: number;
  /** Mandat D-288, tranche l4-1 (EXT-C-a ; ajout) : part de `unscheduled` en retard, à replanifier ; le reste est sans date. Absent si nul. */
  late?: number;
  /** Mandat D-288, tranche l4-1 (EXT-C-a ; ajout) : période du jour du serveur ; absente sans ce jour (paramètre absent ou illisible). */
  current?: SharedCurrentPeriod;
  overloadedPeriods: number;
  /** Charge totale par projet. */
  byProject: { projectId: Id; projectName: string; total: number }[];
  /** Origine des jours de travail comptés pour cette ressource (CAL-g) ; absente pour un compte qui ne lit aucun élément de la ressource. */
  days?: WorkloadDays;
}

/** Charges d'une même unité (les unités différentes ne sont jamais additionnées). */
export interface SharedWorkloadGroup {
  unit: string;
  periods: WorkloadPeriod[];
  resources: SharedResource[];
  unscheduled: SharedContribution[];
}

/**
 * Limite des ressources identifiées par texte libre (hypothèse E-5, arbitrage A5) : un même nom dans plusieurs
 * projets est additionné (homonymie possible) ; des écritures voisines (casse, accents, espaces) ne le sont pas.
 */
export interface SharedNameWarning {
  unit: string;
  kind: 'several_projects' | 'variants';
  names: string[];
  message: string;
}

export interface SharedWorkload {
  period: WorkloadPeriodKind;
  includeClosed: boolean;
  groups: SharedWorkloadGroup[];
  /** Projets retenus et, pour chacun, si la charge est configurée par sa méthode (sinon : non applicable, raison). */
  projects: { projectId: Id; projectName: string; configured: boolean; unit: string | null; reason: string | null }[];
  alerts: { unit: string; resource: string; period: string; message: string }[];
  /** Signalements liés aux noms de ressources (jamais masqués par une somme). */
  nameWarnings: SharedNameWarning[];
  explanations: string[];
}

export interface SharedCapacity {
  resource: string;
  unit: string;
  period: WorkloadPeriodKind;
  capacity: number;
  updatedAt: Timestamp;
  updatedBy: string;
}

/* ------------------------------------------------------------------ Feuille de route (BAO-17, D-259) */

/** Étape d'un projet sur la feuille de route : seulement pour un projet dont la fiche est lue. */
export interface PortfolioRoadmapPhase {
  key: string;
  label: string;
  /** Fin prévue de l'étape (jalon de sortie planifié), AAAA-MM-JJ ; null si non planifiée. */
  plannedEnd: string | null;
  /**
   * `passed` : avant l'étape en cours (ou toutes, si le projet n'en a plus en cours) ; `current` : étape en cours ;
   * `upcoming` : après ; `unknown` : l'étape en cours n'est pas parmi celles de la méthode (on ne dit rien).
   */
  state: 'passed' | 'current' | 'upcoming' | 'unknown';
  /** Libellé du jalon de sortie de l'étape. */
  milestoneLabel: string;
  /** Fin prévue dépassée de l'étape en cours, projet actif (même règle que le tableau de bord, `PortfolioMilestone.late`). */
  late: boolean;
}

/** Jalon daté : élément de trait `milestone` lu par le compte, avec sa date (rôles `date`, `due`, `start`). */
export interface PortfolioRoadmapMilestone {
  itemId: Id;
  ref: string;
  title: string;
  date: string;
}

export interface PortfolioRoadmapRow {
  projectId: Id;
  /** Code du projet ; null sans lecture de la fiche (résumé projeté de la liste des projets). */
  code: string | null;
  name: string;
  status: ProjectStatus;
  /** Période du projet : plus petit début et plus grande fin des éléments datés lus ; null : « Aucune date ». */
  span: { start: string; end: string } | null;
  /** Éléments lus qui ont une période (dénominateur de `span`). */
  datedItems: number;
  /** Étapes et leur fin prévue ; non applicables sans étapes à la méthode ou sans lecture de la fiche (« Étapes non lues »). */
  phases: Indicator<PortfolioRoadmapPhase[]>;
  /** Jalons datés, par date puis référence. */
  milestones: PortfolioRoadmapMilestone[];
  /** Dépendances en conflit de ce projet (lues dans `portfolio.overview`, jamais recomptées). */
  dependencyConflicts: number;
}

export interface PortfolioRoadmap {
  today: string;
  includeClosed: boolean;
  rows: PortfolioRoadmapRow[];
  /** Échelle commune : du plus petit au plus grand jour dessiné (périodes, fins prévues, jalons, aujourd'hui). */
  range: { start: string; end: string };
  /** Projets vus écartés par le filtre (clôturés ou archivés). */
  excluded: { count: number };
  rules: string[];
}

/* ------------------------------------------------------------------ Priorités (BAO-17, D-259) */

/** Sens d'un critère : une note plus haute vaut mieux (`higher_better`) ou moins bien (`higher_worse`). */
export type PortfolioCriterionDirection = 'higher_better' | 'higher_worse';

/** Critère de priorité commun à l'espace. Mis de côté (`archivedAt`) : hors du score, jamais supprimé. */
export interface PortfolioCriterion {
  id: Id;
  name: string;
  /** Poids entier (bornes : `PortfolioPriorities.bounds.weight`). */
  weight: number;
  direction: PortfolioCriterionDirection;
  /** Rang d'affichage. */
  position: number;
  archivedAt: Timestamp | null;
  archivedBy: string | null;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
}

/** Détail du score d'un projet pour un critère actif. */
export interface PortfolioPriorityDetail {
  criterionId: Id;
  /** Note ; null si non notée. */
  score: number | null;
  /** Valeur de 0 à 1, sens du critère compris ; null si non notée. */
  value: number | null;
  /** Part du score, en pour cent du score maximal ; null sans score. */
  contribution: number | null;
}

export interface PortfolioPriorityRow {
  projectId: Id;
  /** Code du projet ; null sans lecture de la fiche. */
  code: string | null;
  name: string;
  status: ProjectStatus;
  /**
   * Notes et score lus : seulement si le compte lit la fiche du projet. Sinon `not_read` : ni note, ni score, ni rang.
   * `incomplete` : une note manque sur un critère actif (ni score ni rang, jamais 0) ; `no_criteria` : aucun critère actif.
   */
  state: 'complete' | 'incomplete' | 'no_criteria' | 'not_read';
  /** Notes par identifiant de critère (critères actifs et mis de côté) ; vide si non lues. */
  scores: Record<Id, number>;
  /** Score pondéré en pour cent du score maximal ; null si incomplet, sans critère ou non lu. */
  score: number | null;
  /** Critères actifs notés et nombre de critères actifs. */
  rated: number;
  total: number;
  /** Rang proposé (1 = en tête) ; null sans score. Une aide, jamais une décision. */
  rank: number | null;
  /** Rang partagé (« ex aequo »). */
  tied: boolean;
  /** Détail par critère actif, dans l'ordre des critères ; vide si non lu. */
  detail: PortfolioPriorityDetail[];
}

export interface PortfolioPriorities {
  includeClosed: boolean;
  /** Critères de l'espace, actifs puis mis de côté, par rang d'affichage. */
  criteria: PortfolioCriterion[];
  rows: PortfolioPriorityRow[];
  bounds: { score: { min: number; max: number }; weight: { min: number; max: number } };
  /** Nombre maximal de critères actifs. */
  maxActiveCriteria: number;
  excluded: { count: number };
  rules: string[];
}

export interface PortfolioScoreSet {
  projectId: Id;
  criterionId: Id;
  score: number | null;
}

/* ------------------------------------------------------------------ Méthodes */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const periodKind = z.enum(['week', 'month']);

export const portfolioParams = {
  /** Tableau du portefeuille : indicateurs par projet et synthèses, calculés à la date `today` (poste de l'utilisateur). */
  'portfolio.overview': z.strictObject({ today: isoDate, includeClosed: z.boolean().optional() }),
  /**
   * Dépendances (`depends_on`) avec conflits. Avec `projectId` : dépendances dont un des deux objets appartient au
   * projet (quel que soit l'état des projets). Sans : vue d'ensemble, limitée aux projets actifs sauf `includeClosed`.
   */
  'portfolio.dependencies': z.strictObject({ today: isoDate, projectId: z.string().min(1).max(64).optional(), includeClosed: z.boolean().optional() }),
  /**
   * Exporte en diagramme Visio `.vsdx` le graphe des dépendances que rend `portfolio.dependencies` avec les mêmes
   * paramètres (écrivain de L, L-13 (2)) : fichier écrit hors du dossier de l'espace ; un fichier existant n'est
   * remplacé que si `overwrite` (confirmation de `shell.chooseSaveTarget`, R-41), de façon atomique. Aucune dépendance :
   * refus (`VALIDATION`).
   */
  'portfolio.exportDependenciesVsdx': z.strictObject({
    today: isoDate,
    projectId: z.string().min(1).max(64).optional(),
    includeClosed: z.boolean().optional(),
    targetPath: z.string().min(1).max(4096),
    overwrite: z.boolean().optional(),
  }),
  /** Cibles possibles d'une dépendance : objets non supprimés des projets actifs, filtrés par texte. */
  'portfolio.targets': z.strictObject({
    projectId: z.string().min(1).max(64),
    fromId: z.string().min(1).max(64).optional(),
    query: z.string().max(200).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }),
  /** Charge partagée par ressource et par période, sur l'ensemble des projets. */
  'portfolio.workload': z.strictObject({ period: periodKind.default('week'), includeClosed: z.boolean().optional() }),
  'portfolio.capacities': noParams,
  /** Saisit (ou retire avec `null`) la capacité partagée d'une ressource, dans une unité et par période. */
  'portfolio.setCapacity': z.strictObject({
    resource: z.string().trim().min(1, 'Ressource obligatoire.').max(200),
    unit: z.string().trim().min(1, 'Unité obligatoire.').max(20),
    period: periodKind,
    capacity: z.number().finite().min(0, 'La capacité ne peut pas être négative.').max(1_000_000).nullable(),
  }),
  /** Feuille de route (BAO-17) : une ligne par projet vu, période, étapes, jalons datés, conflits ; lecture seule. */
  'portfolio.roadmap': z.strictObject({ today: isoDate, includeClosed: z.boolean().optional() }),
  /** Priorités (BAO-17) : critères de l'espace, notes des projets vus dont la fiche est lue, score pondéré et rang proposé. */
  'portfolio.priorities': z.strictObject({ includeClosed: z.boolean().optional() }),
  /**
   * Crée (sans `id` : identifiant créé par l'application ; `position` obligatoire) ou modifie un critère de priorité de
   * l'espace. Nom de 1 à 80 signes, sans saut de ligne ; poids entier de 1 à 10.
   */
  'portfolio.saveCriterion': z.strictObject({
    id: z.string().min(1).max(64).optional(),
    name: z
      .string()
      .trim()
      .min(1, 'Nom du critère obligatoire.')
      .max(80, 'Nom du critère : 80 signes au plus.')
      .refine((v) => !/[\r\n]/.test(v), 'Nom du critère : sur une seule ligne.'),
    weight: z.number().int('Poids entier attendu.').min(1, 'Poids de 1 à 10.').max(10, 'Poids de 1 à 10.'),
    direction: z.enum(['higher_better', 'higher_worse']),
    position: z.number().int().min(0).max(10_000).optional(),
  }),
  /** Met de côté (`archived: true`) ou remet (`false`) un critère : jamais supprimé ; ses notes sont gardées. */
  'portfolio.archiveCriterion': z.strictObject({ id: z.string().min(1).max(64), archived: z.boolean() }),
  /** Note d'un projet pour un critère actif (entier de 1 à 5), ou `null` pour la retirer. Ne change rien d'autre au projet. */
  'portfolio.setScore': z.strictObject({
    projectId: z.string().min(1).max(64),
    criterionId: z.string().min(1).max(64),
    score: z.number().int('Note entière attendue.').min(1, 'Note de 1 à 5.').max(5, 'Note de 1 à 5.').nullable(),
  }),
} as const;

export interface PortfolioResults {
  'portfolio.overview': PortfolioOverview;
  'portfolio.dependencies': DependencyOverview;
  'portfolio.exportDependenciesVsdx': DependencyGraphExport;
  'portfolio.targets': DependencyTarget[];
  'portfolio.workload': SharedWorkload;
  'portfolio.capacities': SharedCapacity[];
  'portfolio.setCapacity': SharedCapacity[];
  'portfolio.roadmap': PortfolioRoadmap;
  'portfolio.priorities': PortfolioPriorities;
  'portfolio.saveCriterion': PortfolioCriterion;
  'portfolio.archiveCriterion': PortfolioCriterion;
  'portfolio.setScore': PortfolioScoreSet;
}

export type PortfolioApi = ModuleApi<typeof portfolioParams, PortfolioResults>;
