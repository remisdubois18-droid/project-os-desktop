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
 *   de chaque méthode ; la capacité d'une personne est celle de sa fiche (D-328, `resources.setCapacity`), la même que dans chaque projet.
 */
import { z } from 'zod';
import type { HalvesChange } from '../../domain/day-halves';
import type { Id, ProjectStatus, Timestamp, UnreadableCount } from '../entities';
import type { StateCategory } from '../method';
import type { VatRoundings, WorkloadDays, WorkloadPeriod, WorkloadPeriodKind } from './finance';
import { type ModuleApi } from './common';
import type { PortfolioFreeze } from './portfolio-releases';

/* ------------------------------------------------------------------ Briques communes */

/**
 * Onglet du projet source où retrouver une valeur : `cockpit`, `phases`, `history`, `view:<clé>`,
 * `tab:<clé d'onglet de module>` (ex. `tab:raid`, `tab:finance`, `tab:workload`, `tab:dependencies`).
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
  /** `phase` : jalon de sortie de la phase courante ; `item` : objet de trait `milestone`, le plus ancien dépassé, sinon le prochain. */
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
  /** Mesures saisies sur au moins une ligne comptée (D-577) : un total 0 sans saisie n'est pas un montant connu. */
  entered?: ('planned' | 'committed' | 'actual')[];
  /** Dépassement : engagé ou réalisé supérieur au prévu (totaux du projet ou d'une ligne). */
  overrun: boolean;
  /** D-1216 : arrondis de TVA de chaque total ; absent sans conversion. */
  converted?: VatRoundings;
  /** Messages d'alerte du module Finance (dépassements, seuil). */
  alerts: string[];
  /**
   * BAO-8 (CH-172 ; D-271, réponse 21) : sorte de l'alerte du dépassement du payé au-delà du commandé, la plus forte parmi les
   * lignes comptées du projet — `paid_overrun` (cause obligatoire, « Dépassement à expliquer ») l'emporte sur
   * `paid_overrun_optional` (facultative, « Dépassement du commandé ») ; `null` sans alerte (aucun dépassement, ou tous vus
   * ou expliqués). Jamais tirée du texte d'une alerte ; `overrun` n'en dépend pas.
   * Absente d'une réponse d'avant ce champ : aucune marque.
   */
  paidOverrunKind?: 'paid_overrun' | 'paid_overrun_optional' | null;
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
  /** Programme du projet (audit FUN-03) ; null : aucun. */
  program: { id: Id; name: string } | null;
  /** Direction (service) du projet (audit FUN-03) ; null : aucune. */
  direction: string | null;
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
  /** Fiches qui ne se lisent pas (D-532), par projet : aucun nombre ne les compte ; absent s'il n'y en a pas. */
  unreadable?: UnreadableCount[];
}

/* ------------------------------------------------------------------ Dépendances */

/**
 * Nature d'une extrémité de dépendance (champ additif, lot L5-4, arbitrage REP-20261009-1030 §2) :
 * - `real` : objet lu dans la copie détenue (méthode de son projet appliquée) ;
 * - `replacement` : extrémité de remplacement, charge D8 servie par le lien (`link_ends`) quand l'objet cible est
 *   hors de la copie — référence, titre, état, catégorie, « supprimé » seulement : jamais de nom ni de statut de
 *   projet, de type ni de dates (champs neutres ci-dessous) ; non ouvrable à l'écran ;
 * Champ absent : `real` (compatibilité des lectures antérieures au lot).
 */
export type DependencyEndNature = 'real' | 'replacement';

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
  /** Découpé : `start` et `due` sont le premier début et la dernière fin de ses sous-éléments, comme au Gantt (D-1466). Absent : ses propres dates. */
  fromSubItems?: true;
  projectId: Id;
  projectName: string;
  /** Code du projet, absent s'il n'en a pas (RCD-19). */
  projectCode?: string;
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
  /** Fiches liées qui ne se lisent pas (D-532), par projet : leurs dépendances ne sont pas dans `edges` ; absent s'il n'y en a pas. */
  unreadable?: UnreadableCount[];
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
  /** Code du projet, absent s'il n'en a pas (RCD-19). */
  projectCode?: string;
}

/* ------------------------------------------------------------------ Charge partagée */

export interface SharedContribution {
  projectId: Id;
  projectName: string;
  /** Code du projet, absent s'il n'en a pas (RCD-19). */
  projectCode?: string;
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
  /** Capacité de cette période (CAL-g, Q6 (a)) : la capacité saisie réduite des jours non travaillés ; absente tant que la période est pleine. */
  capacity?: number;
  /** Mandat D-288, tranche l4-1 (L4.9-e ; ajout) : capacité de la personne de la période moins la charge (`periodAvailable`) ; négatif = surcharge ; absent sans capacité. */
  available?: number;
}

/**
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e ; ajout) : la période qui contient le jour du serveur, pour une ressource — charge déjà prévue
 * sur le plan, capacité de la personne de la période et disponible (capacité − charge, négatif = surcharge). Dite même sans charge cette période-là.
 * Seul son libellé la désigne (aucune date AAAA-MM-JJ de plus dans la réponse) ; quand elle a une charge, c'est la période de même libellé de `periods`.
 */
export interface SharedCurrentPeriod {
  label: string;
  load: number;
  /** Capacité de la période (réduite des jours non travaillés) ; null si aucune capacité de la personne n'est saisie. */
  capacity: number | null;
  /** `capacity − load` au centième ; null sans capacité. */
  available: number | null;
}

export interface SharedResource {
  /** Valeur du champ ressource ; null = objets sans ressource. */
  resource: string | null;
  label: string;
  /** Capacité (par période, dans l'unité du groupe) ; null si non saisie. */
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
  /** Origine des jours de travail comptés pour cette ressource (CAL-g) ; absente si aucun jour n'a été lu. */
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
  /** Mandat D-288, tranche l4-2 (ajout) : simulation demandée par `scenario` ; absente sans demande. Rien n'est écrit. */
  scenario?: WorkloadScenarioResult;
  /** D-1052 : lissage proposé, demandé par `level`. Rien n'est écrit. */
  leveling?: SharedLeveling;
}

/** D-1052 : reports proposés pour qu'une personne tienne dans sa capacité, tous projets réunis. */
export interface SharedLeveling {
  /** Sans repousser la fin d'aucun projet. */
  within: Extract<WorkloadScenarioChange, { kind: 'postpone' }>[];
  /** Les mêmes, et ceux qui repoussent la fin d'un projet ; vide s'il n'y en a pas. */
  beyond: Extract<WorkloadScenarioChange, { kind: 'postpone' }>[];
  /** Surcharges de la personne : aujourd'hui, et celles qui restent même avec tous les reports proposés. */
  overloads: { before: number; left: number };
}

/* ------------------------------------------------------------------ Simulation d'un arbitrage de charge (mandat D-288, tranche l4-2 ; ajout) */

/**
 * Mandat D-288, tranche l4-2 (L4.9-b, L4.9-c, EXT-C-b ; ajout) : un changement simulé, **jamais écrit**.
 * - `postpone` : repousser un élément de `workdays` jours de travail (règle du lissage et du Gantt : `shiftWorkdays`, suivantes du même projet par
 *   `planSuccessorShift`) ;
 * - `reassign` : réaffecter à `to` la charge que la personne visée porte sur l'élément — en entier (`percent` absent ou 100 : sa part change de
 *   personne), ou en partie (`percent` de 1 à 99 : renfort, part d'affectation BAO-5 prise sur la sienne) ;
 * - `catchUp` : reprendre le reste **en retard** d'un élément (règle du retard de l'onglet « Charge ») du jour du serveur à la fin de la période en
 *   cours (`periods` = 1) ou des `periods − 1` suivantes.
 */
export type WorkloadScenarioChange =
  | { kind: 'postpone'; itemId: Id; workdays: number }
  | { kind: 'reassign'; itemId: Id; to: string; percent?: number }
  | { kind: 'catchUp'; itemId: Id; periods: number };

/**
 * Mandat D-288, tranche l4-4b (S10-b ; ajout) : un genre de changement de plus, le glissement inter-projets déjà planifié par
 * `simulateDependencySlip` — chaque élément déplacé avec ses dates **du plan du glissement** (départ et éléments repoussés, liens entre projets
 * suivis), jamais recalculées. De 1 à `SHIFT_MAX + 1` déplacements. Un élément non lu ou d'une autre unité n'est ni compté ni nommé. Une option qui
 * en contient un n'a aucune écriture (`writes` vide). Type à part de `WorkloadScenarioChange` (changements composés à l'écran de la simulation de
 * charge, inchangés) : seule la demande l'accepte.
 */
export interface WorkloadScenarioSlipChange {
  kind: 'slip';
  moves: { itemId: Id; start: string | null; end: string | null }[];
}

/** Mandat D-288, tranche l4-2 (ajout) : demande d'une simulation — personne visée (unité du tableau) et un ou deux scénarios à comparer à l'état actuel. */
export interface WorkloadScenarioRequest {
  resource: string;
  unit: string;
  /** Tranche l4-4b (ajout) : un changement peut aussi être un glissement (`WorkloadScenarioSlipChange`). */
  options: { changes: (WorkloadScenarioChange | WorkloadScenarioSlipChange)[] }[];
}

/** Chiffres d'une personne dans un état (actuel ou simulé), calculés par la règle de la charge partagée. */
export interface WorkloadScenarioFigures {
  /** Capacité saisie (par période) ; null sans capacité. */
  capacity: number | null;
  /** Période du jour du serveur (charge, capacité de la période, disponible) ; null sans ce jour. */
  current: SharedCurrentPeriod | null;
  /** Charge totale comptée sur les projets (reste à faire quand il est connu, sinon charge saisie). */
  total: number;
  /** Charge non planifiée, dont `late` en retard. */
  unscheduled: number;
  late: number;
  overloadedPeriods: number;
  /** Somme des dépassements des périodes en surcharge. */
  overload: number;
}

export interface WorkloadScenarioPeriodRow {
  period: string;
  label: string;
  /** Charge de la période dans l'état actuel, puis dans chaque scénario (même ordre que `options`). */
  loads: number[];
  overloads: boolean[];
  /** Capacité jugée de la période (réduite des jours non travaillés) ; null sans capacité. */
  capacity: number | null;
}

export interface WorkloadScenarioPerson {
  resource: string;
  /** État actuel, puis chaque scénario. */
  figures: WorkloadScenarioFigures[];
  periods: WorkloadScenarioPeriodRow[];
}

/** Un élément dont les dates ou la personne changent dans un scénario. */
export interface WorkloadScenarioMove {
  itemId: Id;
  ref: string;
  title: string;
  /** `lead` : élément du changement ; `follower` : suivante repoussée ; `milestone` : jalon repoussé. */
  role: 'lead' | 'follower' | 'milestone';
  before: { start: string | null; end: string | null };
  after: { start: string | null; end: string | null };
  resourceBefore?: string | null;
  resourceAfter?: string | null;
  text: string;
}

export interface WorkloadScenarioProject {
  projectId: Id;
  projectName: string;
  /** Fin du projet (dernière fin des éléments lus, annulés exclus), avant et après ; null : aucun élément daté. */
  endBefore: string | null;
  endAfter: string | null;
  moves: WorkloadScenarioMove[];
  /** Éléments touchés sans être déplacés (lien vers un autre projet, terminé, sans dates…), avec la raison. */
  affected: { itemId: Id; ref: string; title: string; text: string }[];
}

export interface WorkloadScenarioOption {
  /** Changements simulés, une phrase chacun ; ceux qui ne s'appliquent pas, avec la raison. */
  applied: { index: number; text: string; warning: string | null }[];
  refused: { index: number; text: string }[];
  projects: WorkloadScenarioProject[];
  /** Surcharges (toutes personnes de l'unité) dans ce scénario. */
  alerts: number;
  /**
   * Mandat D-288, tranche l4-3 (L4.9-g, EXT-C-c ; ajout) : ce qu'appliquer ce scénario écrirait, **calculé par différence** entre la copie simulée et
   * les éléments lus — une écriture par élément changé, dans l'ordre de sa première modification ; aucune pour un changement refusé. La simulation
   * n'écrit rien : l'écran applique exactement ces écritures, après une nouvelle simulation identique.
   */
  writes: WorkloadScenarioWrite[];
}

/** Mandat D-288, tranche l4-3 (ajout) : une part d'affectation telle que la charge la compte (nom de la personne, pourcentage). */
export interface WorkloadScenarioPart {
  resource: string;
  percent: number;
}

/**
 * Mandat D-288, tranche l4-3 (L4.9-g, EXT-C-c ; ajout) : l'écriture d'un élément qu'appliquer un scénario ferait. `fields` : valeurs simulées des
 * seuls champs changés (clés réelles : dates du planning, champ personne de la charge) ; `before` : leur valeur lue (`null` : vide). `parts` : parts
 * d'affectation lues et simulées, seulement si elles changent (réaffectation ou renfort). `rev` : révision de l'élément lu ; le serveur refuse une
 * écriture sur une révision dépassée.
 */
export interface WorkloadScenarioWrite {
  projectId: Id;
  projectName: string;
  /** Code du projet, absent s'il n'en a pas (RCD-19). */
  projectCode?: string;
  itemId: Id;
  ref: string;
  title: string;
  rev: number;
  fields: Record<string, string>;
  before: Record<string, string | null>;
  /** Demi-journées à changer avec les dates (D-1368), ou seules. */
  halves?: HalvesChange;
  parts?: { before: WorkloadScenarioPart[]; after: WorkloadScenarioPart[] };
}

/** Élément que la personne visée porte, proposé au choix des changements. */
export interface WorkloadScenarioCandidate {
  itemId: Id;
  projectId: Id;
  projectName: string;
  /** Code du projet, absent s'il n'en a pas (RCD-19). */
  projectCode?: string;
  ref: string;
  title: string;
  /** Charge comptée pour la personne (somme de ses parts). */
  load: number;
  late: boolean;
  start: string | null;
  end: string | null;
  /** Raison pour laquelle l'élément ne peut pas être repoussé (règle du lissage) ; null s'il le peut. */
  noPostpone: string | null;
}

/** Mandat D-288, tranche l4-2 (ajout) : résultat d'une simulation ; rien n'est écrit (tranche l4-3 : chaque scénario dit ses écritures, `writes`). */
export interface WorkloadScenarioResult {
  resource: string;
  unit: string;
  candidates: WorkloadScenarioCandidate[];
  /** Personne visée d'abord, puis les autres personnes touchées. */
  persons: WorkloadScenarioPerson[];
  /** Surcharges actuelles (toutes personnes de l'unité). */
  alerts: number;
  options: WorkloadScenarioOption[];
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

/** Jalon daté : élément de trait `milestone` avec sa date (rôles `date`, `due`, `start`). */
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
  /** Période du projet : plus petit début et plus grande fin des éléments datés lus, un élément découpé ayant les dates de ses sous-éléments ; null : « Aucune date ». */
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
  /** Périodes sans mise en production qui touchent l'échelle (D-1062) ; absent : aucune. */
  freezes?: Pick<PortfolioFreeze, 'id' | 'title' | 'startsOn' | 'endsOn' | 'projectIds'>[];
}

/** D-1052 : un projet essayé plus tôt ou plus tard. Rien n'est écrit. */
export interface ProjectShiftTrial {
  projectId: Id;
  days: number;
  before: { start: string; end: string } | null;
  after: { start: string; end: string } | null;
  moved: number;
  /** Commencés ou terminés : ils gardent leurs dates. */
  held: number;
  /** Déplacés, pas commencés, qui commenceraient avant aujourd'hui. */
  past: number;
  /** Non déplacés : jours de travail illisibles, ou date hors du calendrier. */
  unread: number;
  /** Dépendances qui ne tiendraient plus ; `mended` : nombre de celles qui tiendraient de nouveau. */
  broken: { linkId: Id; crossProject: boolean; message: string }[];
  mended: number;
  /** Dates limites et dates imposées qui ne seraient plus tenues (D-1242) ; `limitsKept` : nombre de celles qui le seraient de nouveau. */
  limits: { itemId: Id; kind: 'deadline' | 'constraint'; message: string }[];
  limitsKept: number;
  /** Semaines où une personne passerait en surcharge ; `relieved` : nombre de surcharges qui disparaîtraient. */
  overloads: { resource: string; unit: string; periods: string[] }[];
  relieved: number;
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
  code: string | null;
  name: string;
  status: ProjectStatus;
  /** `incomplete` : une note manque sur un critère actif (ni score ni rang, jamais 0) ; `no_criteria` : aucun critère actif. */
  state: 'complete' | 'incomplete' | 'no_criteria';
  /** Notes par identifiant de critère (critères actifs et mis de côté). */
  scores: Record<Id, number>;
  /** Score pondéré en pour cent du score maximal ; null si incomplet ou sans critère. */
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

/** Mandat D-288, tranche l4-4b (ajout) : déplacements d'un glissement simulé, `SHIFT_MAX + 1` (`core/domain/successor-shift.ts`), vérifié par essai. */
export const SLIP_SCENARIO_MAX_MOVES = 201;
/** Mandat D-288, tranche l4-2 (ajout) : changements simulés (au plus 20 par scénario, deux scénarios au plus). */
const scenarioItemId = z.string().min(1).max(64);
const scenarioChange = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('postpone'), itemId: scenarioItemId, workdays: z.number().int('Nombre entier de jours de travail.').min(1, 'Au moins 1 jour de travail.').max(130, 'Au plus 130 jours de travail.') }),
  z.strictObject({
    kind: z.literal('reassign'),
    itemId: scenarioItemId,
    to: z.string().trim().min(1, 'Personne obligatoire.').max(200),
    percent: z.number().int('Part entière en %.').min(1, 'Part de 1 à 100 %.').max(100, 'Part de 1 à 100 %.').optional(),
  }),
  z.strictObject({ kind: z.literal('catchUp'), itemId: scenarioItemId, periods: z.number().int().min(1, 'Au moins 1 période.').max(12, 'Au plus 12 périodes.') }),
  // Tranche l4-4b (ajout) : glissement aux dates de son plan ; au plus `SHIFT_MAX + 1` déplacements (le départ et 200 éléments repoussés).
  z.strictObject({
    kind: z.literal('slip'),
    moves: z
      .array(z.strictObject({ itemId: scenarioItemId, start: isoDate.nullable(), end: isoDate.nullable() }))
      .min(1, 'Au moins un élément déplacé.')
      .max(SLIP_SCENARIO_MAX_MOVES, `Au plus ${SLIP_SCENARIO_MAX_MOVES} éléments déplacés.`),
  }),
]);
export const workloadScenarioSchema = z.strictObject({
  resource: z.string().trim().min(1, 'Personne obligatoire.').max(200),
  unit: z.string().trim().min(1, 'Unité obligatoire.').max(20),
  options: z.array(z.strictObject({ changes: z.array(scenarioChange).max(20, 'Au plus 20 changements par scénario.') })).min(1).max(2, 'Deux scénarios au plus.'),
});

/** D-1052 : proposer un lissage entre projets pour cette personne ; rien n'est écrit. */
const levelRequestSchema = z.strictObject({ resource: z.string().trim().min(1).max(200), unit: z.string().trim().min(1).max(20) });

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
  /**
   * Charge partagée par ressource et par période, sur l'ensemble des projets. Mandat D-288, tranche l4-2 (ajout) : avec `scenario`, la réponse porte
   * aussi la simulation (`SharedWorkload.scenario`) — calculée en mémoire, sur les seuls éléments lus ; rien n'est écrit.
   */
  'portfolio.workload': z.strictObject({ period: periodKind.default('week'), includeClosed: z.boolean().optional(), scenario: workloadScenarioSchema.optional(), level: levelRequestSchema.optional() }),
  /** Feuille de route (BAO-17) : une ligne par projet vu, période, étapes, jalons datés, conflits ; lecture seule. */
  'portfolio.roadmap': z.strictObject({ today: isoDate, includeClosed: z.boolean().optional() }),
  /** D-1052 : le projet `days` jours plus tard (plus tôt si négatif), dates, dépendances et charge ; lecture seule. */
  'portfolio.tryShift': z.strictObject({ today: isoDate, projectId: z.string().min(1).max(64), days: z.number().int().min(-3660).max(3660), includeClosed: z.boolean().optional() }),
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
  'portfolio.roadmap': PortfolioRoadmap;
  'portfolio.tryShift': ProjectShiftTrial;
  'portfolio.priorities': PortfolioPriorities;
  'portfolio.saveCriterion': PortfolioCriterion;
  'portfolio.archiveCriterion': PortfolioCriterion;
  'portfolio.setScore': PortfolioScoreSet;
}

export type PortfolioApi = ModuleApi<typeof portfolioParams, PortfolioResults>;
