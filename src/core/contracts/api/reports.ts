/**
 * CONTRAT DE MODULE « reports » — responsable : chantier BAO-7 (UC-15, UC-21, UC-29 en partie ; D-259).
 * Les méthodes de ce module sont préfixées par `report.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un **point d'avancement** = un jour (`AAAA-MM-JJ`), une **météo choisie par une personne** (jamais calculée par le
 *   produit), un commentaire borné et un **cliché** du projet à cette date ;
 * - la météo actuelle d'un projet est celle de son dernier point (aucun champ sur le projet, Demande BAO-7-D1) ;
 * - le cliché est pris **par le serveur** à la création, sur `items.list` lu sous les droits du compte ; il ne garde,
 *   par élément non supprimé, que l'identifiant, la référence, le titre, le type, la catégorie d'état et l'échéance :
 *   **aucun champ libre, aucun nom** ; 5 000 éléments au plus ;
 * - le cliché ne change jamais ; `report.update` ne change que la météo et le commentaire ;
 * - toute lecture ne rend du cliché que les éléments que le **lecteur** lit maintenant ;
 * - `report.create` se journalise sous la méthode interne de rejeu `report.record` (cliché compris) : un autre poste
 *   écrit le cliché reçu, revalidé, sans le recalculer. Un appel direct de `report.record` est refusé.
 * - MANDAT-AUTONOMIE, tranche l3-1 (L3.8-b, L3.8-g, L3.8-h, S07-b ; D-288) : le cliché garde aussi, par ajout, les **valeurs du
 *   rapport au jour du point** (`ReportFrozen` : phase, retards, blocages, décisions attendues, prochaine action et réunion,
 *   risques ouverts, écarts à la référence en jours de travail de l'équipe), prises par le serveur à la création sous les droits
 *   de l'auteur, sans aucun nom. Le rapport d'un point (exports, `report.get`, `report.latest`) ne lit que ces valeurs figées,
 *   réduites aux éléments que le lecteur lit ; un point qui ne les a pas (point plus ancien) est dit « historique incomplet » et
 *   n'est jamais complété avec les données du jour.
 * - MANDAT-AUTONOMIE, tranche l3-4 (L3.7-b, L3.8-d, S31 ; D-288) : par ajout, les valeurs figées gardent aussi les **mesures de la
 *   charge** de l'encart « Avancement » au jour du point (`ReportFrozenMeasures`) et les **pièces du point** choisies à la création
 *   (`ReportFrozenPiece` : documents du projet liés par identifiant, sans copie de contenu). Le rapport d'un point rend ses
 *   **indicateurs de comité** (`CommitteeIndicators` : valeur, unité, date d'arrêté, règle, exclusions, sources lisibles par le
 *   lecteur), calculés par la seule fonction `committeeIndicators` du noyau, la même que l'encart « Avancement » du jour.
 * - MANDAT-AUTONOMIE, tranche l3-4b (L3.8-e, L3.8-d, S31 ; D-288) : par ajout, un point porte une **annexe** (`ReportAnnex`), gardée à
 *   part du cliché (colonne `annex`, jamais dans `snapshot`), en ajout seul et sans aucun nom : ses **éditions diffusées** (versions
 *   de documents du projet où l'export du point a été rangé, avec numéro, nom de fichier, empreinte, taille et date de la version) et
 *   ses **pièces ajoutées après le point** (distinctes des pièces figées à la création). `report.update` les reçoit (`edition`,
 *   `addedPieces`) ; le serveur relit chaque document sous les droits du compte. Diffuser n'est pas approuver (Q16, choix de la
 *   session) : aucun état, aucun visa, aucune décision n'est posé.
 */
import { z } from 'zod';
import type { StateCategory } from '../method';
import { STATE_CATEGORIES } from '../method';
import type { Timestamp } from '../entities';
import { idSchema, revSchema, type ModuleApi } from './common';

/** Niveaux de météo (Question 1 de la fiche BAO-7, proposition appliquée en attendant le propriétaire). */
export const WEATHER_LEVELS = ['good', 'watch', 'bad'] as const;
export type WeatherLevel = (typeof WEATHER_LEVELS)[number];

/** Bornes : très au-delà de l'usage réel, seule une entrée anormale est refusée. */
export const REPORT_NOTE_MAX = 2000;
export const REPORT_SNAPSHOT_MAX = 5000;
export const REPORT_TITLE_MAX = 1000;
export const REPORT_REF_MAX = 200;

/** Élément du cliché : ni champ libre, ni nom. */
export interface ReportSnapshotItem {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  /** Catégorie de l'état au moment du point (`null` : objet sans workflow). */
  category: StateCategory | null;
  /** Échéance (rôle `due`, sinon `date`), `AAAA-MM-JJ`, ou `null`. */
  due: string | null;
}

/** Totaux du budget lus à la création (`finance.budget`), quand le créateur les lisait. */
export interface ReportBudgetTotals {
  currency: string;
  planned: number;
  committed: number;
  actual: number;
}

/**
 * Élément repris dans les valeurs figées d'un point (retards, blocages, décisions attendues, prochaine action, prochaine
 * réunion) : ni champ libre, ni nom (le responsable n'est pas gardé). Tranche l3-1 (L3.8-b).
 * Tranche l3-5 (D-290 Q13) : sauf le nom de la personne responsable d'un **retard** (`assignee`).
 */
export interface ReportFrozenEntry {
  id: string;
  ref: string;
  title: string;
  typeLabel: string;
  stateLabel: string | null;
  /** Date utile (échéance, date de la décision ou de la réunion), `AAAA-MM-JJ`, ou `null`. */
  date: string | null;
  /**
   * Tranche l3-5 (D-290 Q13) : personne responsable d'un élément **en retard**, telle qu'écrite dans le champ « personne » de l'élément
   * au jour du point (personne de l'équipe ou nom saisi ; aucun compte exigé) ; figée, jamais relue dans l'élément du jour. `null` :
   * personne n'est nommé. Absent : point plus ancien, ou partie autre que les retards (blocages, décisions : aucun nom gardé).
   */
  assignee?: string | null;
}

/** Risque ouvert au jour du point (registre lu par l'auteur) : ni propriétaire, ni traitement. */
export interface ReportFrozenRisk {
  id: string;
  ref: string;
  title: string;
  level: string | null;
  score: number | null;
}

/** Ligne d'écart à la référence : `id` de l'élément, `null` pour un jalon de phase. */
export interface ReportFrozenGapLine {
  id: string | null;
  text: string;
}

/**
 * Écarts à la référence au jour du point (S07-b) : `workdays` = en jours de travail de l'équipe (même règle que l'onglet
 * « Références », `workdayGap`) ; `calendar` = les jours de travail ne se lisaient pas, écarts en jours du calendrier (dit).
 */
export interface ReportFrozenGaps {
  unit: 'workdays' | 'calendar';
  lines: ReportFrozenGapLine[];
}

/**
 * Parties du rapport d'un point qui dépendent des types d'éléments lus par l'auteur (relecture R1 de la tranche l3-1) : avancement,
 * retards, blocages, décisions attendues, prochaine action, prochaine réunion, risques ouverts.
 */
export const REPORT_FROZEN_PARTS = ['progress', 'overdue', 'blocked', 'pendingDecisions', 'nextAction', 'nextMeeting', 'risks'] as const;
export type ReportFrozenPart = (typeof REPORT_FROZEN_PARTS)[number];

/**
 * Mesure figée d'un point (tranche l3-4, L3.7-b) : même forme que `Measure` du noyau (`core/domain/cockpit.ts`) ; `na` : non
 * calculable au jour du point, la raison est gardée telle qu'elle était dite.
 */
export type ReportFrozenMeasure<T> = ({ status: 'ok' } & T) | { status: 'na'; reason: string };

/**
 * Mesures de la charge de l'encart « Avancement » au jour du point (tranche l3-4, L3.7-b ; règle unique `computeProgressMeasures`),
 * calculées par le serveur sous les droits de l'auteur ; le nombre d'éléments terminés n'y est pas : il est recompté sur le cliché
 * réduit au lecteur. Rendues seulement à un lecteur qui lit chaque élément du projet (sinon : « non communiquée »).
 */
export interface ReportFrozenMeasures {
  /** Unité de la charge de la méthode ; `null` : la méthode ne suit pas la charge. */
  unit: string | null;
  scope: 'actions' | 'elements';
  loadShare: ReportFrozenMeasure<{ ratio: number; doneLoad: number; plannedLoad: number }>;
  /** Éléments suivis sans charge prévue (hors de la part). */
  unloaded: number;
  actual: ReportFrozenMeasure<{ value: number; noTimes: boolean }>;
  remaining: ReportFrozenMeasure<{ value: number; unknown: number }>;
  /** Phrases dites sous les mesures au jour du point (données absentes, unités différentes). */
  notes: string[];
}

/** Pièces d'un point au plus (tranche l3-4, L3.8-d). */
export const REPORT_PIECES_MAX = 50;

/**
 * Pièce d'un point (tranche l3-4, L3.8-d) : un document du projet lié **par identifiant** (l'élément document), avec la référence,
 * le titre et le numéro de sa version courante au jour du point ; aucun contenu n'est copié. Lue seulement par un lecteur qui lit
 * ce document.
 */
export interface ReportFrozenPiece {
  id: string;
  ref: string;
  title: string;
  /** Version courante du document à la création du point ; `null` : document sans version. */
  version: number | null;
}

/** Éditions diffusées d'un point au plus (tranche l3-4b, L3.8-e) : très au-delà de l'usage réel. */
export const REPORT_EDITIONS_MAX = 50;

/**
 * Édition diffusée d'un point (tranche l3-4b, L3.8-e) : une **version** d'un document du projet où l'export du point (PDF, Word ou
 * diaporama) a été rangé par « Diffuser… ». Relue par le serveur dans le module Documents au rattachement (numéro, nom du fichier,
 * empreinte, taille, date d'enregistrement de la version) ; aucun nom n'est gardé avec le point (l'auteur de la version se lit dans
 * l'historique du document). Lue seulement par un lecteur qui lit ce document ; consultable par `documents.viewVersion`.
 */
export interface ReportEdition {
  documentId: string;
  versionId: string;
  /** Numéro de la version du document. */
  version: number;
  fileName: string;
  /** Empreinte SHA-256 du fichier de la version, en hexadécimal. */
  sha256: string;
  size: number;
  /** Enregistrement de la version (horodatage du module Documents). */
  at: Timestamp;
}

/**
 * Annexe d'un point (tranche l3-4b ; L3.8-e, L3.8-d) : gardée **à part** du cliché et des valeurs figées (jamais dans `snapshot`), en
 * ajout seul : éditions diffusées et pièces ajoutées après le point (documents liés par identifiant, distincts des pièces figées à la
 * création). Réduite aux documents que le lecteur lit.
 */
export interface ReportAnnex {
  editions: ReportEdition[];
  /** Pièces ajoutées après la création du point (référence, titre et version courante au jour de l'ajout ; aucun contenu). */
  addedPieces: ReportFrozenPiece[];
  /**
   * **Rendu seulement, jamais gardé** : éditions dont le document a été supprimé depuis, dites par leur nombre, sans titre, au seul
   * lecteur qui lit chaque élément du projet, supprimés compris (même règle que `piecesRemoved`).
   */
  editionsRemoved?: number;
  /** **Rendu seulement** : pièces ajoutées supprimées depuis, même règle. */
  addedPiecesRemoved?: number;
}

/**
 * Indicateur de comité (tranche l3-4, L3.7-b) : valeur dite avec son unité, sa date d'arrêté, sa règle, ses exclusions et ses
 * sources **lisibles par le lecteur**. Même forme pour l'encart « Avancement » du jour et pour la photographie d'un point.
 */
export interface CommitteeIndicator {
  key: string;
  label: string;
  /** Valeur dite (« 50 % », « 2 j », « Aucun temps saisi ») ; `null` : non disponible, `missing` dit pourquoi. */
  value: string | null;
  /** Détail de la valeur (« 1 sur 2 », « 1 j sur 10 j prévus »), ou `null`. */
  detail: string | null;
  unit: string;
  /** Date d'arrêté, `AAAA-MM-JJ`. */
  asOf: string;
  rule: string;
  exclusions: string[];
  sources: string[];
  missing: string | null;
}

/** Indicateurs de comité d'une date d'arrêté, avec les phrases dites sous eux (données absentes, unités différentes). */
export interface CommitteeIndicators {
  asOf: string;
  indicators: CommitteeIndicator[];
  notes: string[];
}

/**
 * Valeurs du rapport figées à la création d'un point (tranche l3-1, L3.8-b) : calculées par le serveur sous les droits de
 * l'auteur, au jour du point, jamais recalculées. Lues réduites aux éléments que le lecteur lit maintenant.
 */
export interface ReportFrozen {
  /** Jour de référence des retards et de la date du rapport (le jour du point), `AAAA-MM-JJ`. */
  asOf: string;
  /** Phase du projet à la création du point. */
  phase: string | null;
  /** Types comptés dans l'avancement (comptes refaits sur le cliché réduit au lecteur). */
  progressTypes: { typeKey: string; label: string }[];
  overdue: ReportFrozenEntry[];
  blocked: ReportFrozenEntry[];
  pendingDecisions: ReportFrozenEntry[];
  nextAction: ReportFrozenEntry | null;
  nextMeeting: ReportFrozenEntry | null;
  /** `null` : registre des risques non lu par l'auteur, non configuré, ou non lu par le lecteur. */
  risks: ReportFrozenRisk[] | null;
  /** `null` : aucune référence comparée (aucune, ou non lue par l'auteur ou le lecteur). */
  baselineGaps: ReportFrozenGaps | null;
  /**
   * Relecture R1 : parties que l'auteur ne pouvait pas voir entières (il ne lisait pas tous les types qui y entrent, ou pas chaque
   * élément du projet). Pour **tout** lecteur, elles restent « à compléter » et une mention le dit : jamais « aucune décision en
   * attente » affirmé d'après une lecture partielle. Liste vide : l'auteur lisait tout ce qui y entre.
   */
  incompleteParts: ReportFrozenPart[];
  /**
   * Tranche l3-4 (L3.7-b) : mesures de la charge au jour du point ; absent : point enregistré avant leur conservation (dit, jamais
   * remplacé par le jour) ; `null` : mesures non communiquées au lecteur (il ne lit pas chaque élément du projet).
   */
  measures?: ReportFrozenMeasures | null;
  /** Tranche l3-4 (L3.8-d) : pièces du point (documents liés par identifiant), réduites aux documents que le lecteur lit. */
  pieces?: ReportFrozenPiece[];
  /**
   * Tranche l3-5 (D-291 Q26) : éléments du cliché retirés de l'avancement — documents des éditions diffusées des points du projet, à la
   * création, qui ne portent aucun document attendu par la méthode (`editionsOutOfProgress`). Retirés de tout recompte de ce point
   * (cliché réduit et cliché entier). Absent : point plus ancien, comptes d'avant (photographie historique, S31). Réduit au lecteur.
   * Posé sur chaque point créé depuis la tranche (vide sans édition) : il marque aussi un point qui garde le responsable de ses retards.
   */
  progressExcluded?: string[];
  /**
   * Relecture de la tranche l3-4 (R2, S31) — **rendu seulement, jamais gardé** (absent du schéma enregistré) : éléments terminés
   * par type comptés sur le cliché **entier** du point, rendus au seul lecteur qui lit chaque élément du projet, supprimés compris.
   * Un élément supprimé après le point ne change donc plus ses comptes. Présent seulement quand un élément du cliché a été supprimé
   * depuis ; absent : comptes refaits sur le cliché réduit au lecteur (les mêmes quand rien n'a été supprimé).
   */
  wholeProgress?: ReportFrozenProgress[];
  /**
   * Relecture de la tranche l3-4 (R3) — **rendu seulement, jamais gardé** : nombre de pièces du point supprimées depuis, dit au seul
   * lecteur qui lit chaque élément du projet, supprimés compris (sans leur titre, comme tout élément supprimé après le point).
   */
  piecesRemoved?: number;
}

/** Éléments terminés d'un type, comptés sur le cliché d'un point (même forme que `TypeProgress` du noyau). */
export interface ReportFrozenProgress {
  typeKey: string;
  label: string;
  total: number;
  done: number;
  cancelled: number;
  open: number;
  /** Part terminée parmi les éléments non annulés (0 à 1) ; `null` si aucun. */
  ratio: number | null;
}

/** Point d'avancement sans son cliché (listes). */
export interface ProgressReportSummary {
  id: string;
  projectId: string;
  /** Jour du point, `AAAA-MM-JJ`. */
  reportDate: string;
  weather: WeatherLevel;
  weatherNote: string;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
  /**
   * Tranche l3-5 (D-291 Q26) — **rendu seulement par `report.list`, jamais gardé** : documents des éditions diffusées de ce point que le
   * lecteur lit (même règle que l'annexe, `readableAnnex`), pour les retirer de l'avancement du jour (`editionsOutOfProgress`).
   * Absent : aucune édition lisible.
   */
  editionDocumentIds?: string[];
  /**
   * Tranche l3-1 (L3.8-h) : présent et vrai quand le point n'a pas ses valeurs figées (point fait avant leur conservation, ou
   * reçu d'un poste qui ne les gardait pas) ou que la portée de son cliché est inconnue. Ses rapports ne reprennent alors rien
   * de la date du jour : la partie manquante reste « à compléter » et la mention le dit. Absent : historique complet.
   */
  historyIncomplete?: true;
}

/** Point d'avancement complet : cliché réduit aux éléments que le lecteur lit maintenant. */
export interface ProgressReport extends ProgressReportSummary {
  snapshot: ReportSnapshotItem[];
  /** Référence comparée (dernière référence lue par le créateur), ou `null`. */
  baselineId: string | null;
  /** Totaux du budget au jour du point, ou `null` (non configuré, ou non lu par le créateur). */
  budget: ReportBudgetTotals | null;
  /**
   * Tranche l3-1 (L3.8-a, L3.8-b) : valeurs figées du point réduites aux éléments que le lecteur lit (risques et écarts seulement
   * s'il lit le registre des risques et la comparaison aux références ; décision à blanc), ou `null` (historique incomplet).
   * Rendu par `report.get` et `report.create`.
   */
  frozen?: ReportFrozen | null;
  /**
   * Tranche l3-1 (L3.8-a) : valeurs de rapport de **ce** point (sections que le lecteur lit, décidées par le serveur à blanc),
   * pour préparer son rapport depuis l'onglet « Communications ». Rendu par `report.get` et `report.create`.
   */
  context?: ReportContextValues;
  /**
   * Tranche l3-4 (L3.7-b, S31) : indicateurs de comité du point, **photographie** au jour du point (date d'arrêté = jour du point),
   * réduits à ce que le lecteur lit ; `null` : historique incomplet. Rendu par `report.get` et `report.create`.
   */
  indicators?: CommitteeIndicators | null;
  /**
   * Tranche l3-4b (L3.8-e, L3.8-d) : annexe du point (éditions diffusées, pièces ajoutées après le point), réduite aux documents que le
   * lecteur lit. Absente : le point n'a ni édition ni pièce ajoutée. Rendu par `report.get`.
   */
  annex?: ReportAnnex;
  /**
   * Tranche b3-editeur (ajout ; choix provisoire de la coordination, question 1 de b3-notes) : choix « Notes et images du
   * diaporama… » gardés avec le point, servis à « Exporter le diaporama » et à « Diffuser… » quand l'écran n'en envoie pas. Absent :
   * aucun choix gardé (le diaporama d'avant).
   */
  deck?: ReportDeckOptions;
  /** Tranche b3-editeur (ajout) : le point a été diffusé en diaporama ; ses choix sont ceux de cette diffusion et ne changent plus. */
  deckFrozen?: true;
  /**
   * Tranche b3-editeur, relance 1 (ajout) : le compte ne lit pas tout le projet et son budget ; les choix gardés ne lui sont pas rendus
   * et il ne peut pas les remplacer (`report.update`, `deck` : `VALIDATION`). Ses choix servent alors à l'export sans être gardés.
   */
  deckHidden?: true;
}

/** Sections facultatives d'un rapport : l'écran n'envoie que celles qu'il a le droit de lire (`permissionFor`). */
export const REPORT_SECTIONS = ['risks', 'budget', 'baseline'] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

/**
 * Valeurs du rapport calculées par le serveur pour les communications (même forme que `ContextReport` de
 * `src/core/communications/context.ts`) : météo dite en mots, « fait depuis le dernier point », écarts.
 */
export interface ReportContextValues {
  /** Météo en symbole et mot, avec la date du point : « ⛅ À surveiller (point du 19/11/2026) ». */
  weather: string;
  weatherNote: string | null;
  /**
   * Lignes de « fait depuis le dernier point » ; vide : `sinceEmpty` est la phrase rendue ; `null` : rien de comparable (les
   * deux points, ou le lecteur, n'ont aucun type d'élément lu en commun) : variable « à compléter ».
   */
  since: string[] | null;
  sinceEmpty: string;
  /** Lignes d'écarts (dates à la référence, totaux du budget) ; `null` : aucune section d'écarts lue. */
  gaps: string[] | null;
}

/** Dernier point d'un projet et ses valeurs de rapport (sections permises seulement). */
export interface LatestReport {
  report: ProgressReportSummary;
  context: ReportContextValues;
}

/** Dernière météo d'un projet lu (portefeuille, étape 3). */
export interface ProjectWeather {
  projectId: string;
  reportId: string;
  reportDate: string;
  weather: WeatherLevel;
}

/** Projets demandés au plus par `report.latestByProject` (liste du portefeuille). */
export const REPORT_PROJECTS_MAX = 2000;

/** Fichier écrit hors de l'espace, au chemin choisi (R-41). */
export interface ReportExport {
  fileName: string;
  written: { path: string; size: number; sha256: string; replaced: boolean };
}

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const weather = z.enum(WEATHER_LEVELS);
const note = z.string().max(REPORT_NOTE_MAX, `Commentaire trop long (${REPORT_NOTE_MAX} signes au plus).`);

/** Schéma d'un élément du cliché : revalidé au rejeu (entrée non fiable). */
export const reportSnapshotItemSchema = z.strictObject({
  id: idSchema,
  ref: z.string().max(REPORT_REF_MAX),
  title: z.string().max(REPORT_TITLE_MAX),
  typeKey: z.string().min(1).max(200),
  category: z.enum(STATE_CATEGORIES).nullable(),
  due: isoDay.nullable(),
});
export const reportSnapshotSchema = z
  .array(reportSnapshotItemSchema)
  .max(REPORT_SNAPSHOT_MAX, `Cliché trop grand (${REPORT_SNAPSHOT_MAX} éléments au plus).`);
/** Portée d'un cliché : types d'éléments lus par le créateur, `null` : tout le projet. */
export const reportScopeSchema = z.array(z.string().min(1).max(200)).max(500).nullable();
export const reportBudgetSchema = z.strictObject({
  currency: z.string().max(16),
  planned: z.number().finite(),
  committed: z.number().finite(),
  actual: z.number().finite(),
});
const sections = z.array(z.enum(REPORT_SECTIONS)).max(REPORT_SECTIONS.length).optional();

/**
 * Tranche b3-notes (D-288, vague 10 ; L2bis-B4, B5, B6, B8, B10) : diapositives du diaporama d'un point, par clé stable, dans
 * l'ordre du diaporama. Une note de l'orateur ou une image se rattache à l'une d'elles ; une diapositive facultative absente
 * (indicateurs, frise, pièces) reçoit sa note sans effet, et une image placée après elle va après la précédente présente.
 */
export const REPORT_DECK_SLIDE_KEYS = ['titre', 'meteo', 'fait', 'avancement', 'indicateurs', 'retards', 'blocages', 'ecarts', 'risques', 'decisions', 'echeances', 'jalons', 'pieces', 'pieces-ajoutees'] as const;
export type ReportDeckSlideKey = (typeof REPORT_DECK_SLIDE_KEYS)[number];
/** Note de l'orateur d'une diapositive : signes au plus. */
export const REPORT_DECK_NOTE_MAX = 4000;
/** Images au plus dans un diaporama : borne de l'écrivain (`DECK_IMAGES_MAX`, celle du tableau blanc), reprise ici. */
export const REPORT_DECK_IMAGES_MAX = 20;
/** Octets d'une image (1 Mio, borne du tableau blanc) écrits en base64 ; toutes les images ensemble : 8 Mio de base64 au plus. */
const DECK_IMAGE_BASE64_MAX = Math.ceil((1024 * 1024) / 3) * 4;
const DECK_IMAGES_BASE64_TOTAL = 8 * 1024 * 1024;
const deckText = (max: number, what: string) => z.string().trim().min(1, `${what} : texte attendu.`).max(max, `${what} trop long (${max} signes au plus).`);
export const reportDeckOptionsSchema = z
  .strictObject({
    /** Ajoute aux notes la provenance générée des données de chaque diapositive (date et origine). */
    provenanceNotes: z.boolean().optional(),
    /** Notes écrites par le chef de projet, une par diapositive au plus. */
    notes: z
      .array(z.strictObject({ slide: z.enum(REPORT_DECK_SLIDE_KEYS), text: z.string().max(REPORT_DECK_NOTE_MAX, `Note trop longue (${REPORT_DECK_NOTE_MAX} signes au plus).`) }))
      .max(REPORT_DECK_SLIDE_KEYS.length)
      .refine((l) => new Set(l.map((n) => n.slide)).size === l.length, 'Une seule note par diapositive.')
      .optional(),
    /** Frise des jalons du cliché du point, après « Prochaines échéances ». */
    milestones: z.boolean().optional(),
    /** Images (graphique, photo, schéma) : PNG ou JPEG ré-encodés par la fenêtre, contrôlés de nouveau par l'écrivain. */
    images: z
      .array(
        z.strictObject({
          after: z.enum(REPORT_DECK_SLIDE_KEYS),
          title: deckText(200, 'Titre de l’image'),
          alt: deckText(300, 'Texte de remplacement'),
          caption: z.string().max(300, 'Légende trop longue (300 signes au plus).').optional(),
          data: z.string().min(1).max(DECK_IMAGE_BASE64_MAX, 'Image trop grande (1 Mio au plus).'),
        }),
      )
      .max(REPORT_DECK_IMAGES_MAX, `${REPORT_DECK_IMAGES_MAX} images au plus dans un diaporama.`)
      .refine((l) => l.reduce((n, i) => n + i.data.length, 0) <= DECK_IMAGES_BASE64_TOTAL, 'Images du diaporama trop lourdes ensemble (8 Mio en base64 au plus, soit environ 6 Mio d’images).')
      .optional(),
  })
  .optional();
export type ReportDeckOptions = NonNullable<z.infer<typeof reportDeckOptionsSchema>>;

/** Bornes des valeurs figées (tranche l3-1) : celles du cliché, une entrée non fiable au rejeu est revalidée. */
const LABEL_MAX = 500;
const frozenEntrySchema = z.strictObject({
  id: idSchema,
  ref: z.string().max(REPORT_REF_MAX),
  title: z.string().max(REPORT_TITLE_MAX),
  typeLabel: z.string().max(LABEL_MAX),
  stateLabel: z.string().max(LABEL_MAX).nullable(),
  date: isoDay.nullable(),
  /** Tranche l3-5 : responsable d'un retard (ajout ; absent : point plus ancien). */
  assignee: z.string().max(LABEL_MAX).nullable().optional(),
});
const frozenEntries = z.array(frozenEntrySchema).max(REPORT_SNAPSHOT_MAX);
const finite = z.number().finite();
const count = z.number().int().nonnegative();
const reason = z.strictObject({ status: z.literal('na'), reason: z.string().max(2000) });
/** Pièce d'un point (tranches l3-4 et l3-4b) : même schéma pour les pièces figées et les pièces ajoutées après le point. */
const pieceSchema = z.strictObject({ id: idSchema, ref: z.string().max(REPORT_REF_MAX), title: z.string().max(REPORT_TITLE_MAX), version: z.number().int().nonnegative().nullable() });
/** Mesure figée (tranche l3-4) : `ok` et ses valeurs, ou `na` et sa raison. */
const frozenMeasure = <T extends z.ZodRawShape>(shape: T) => z.discriminatedUnion('status', [z.strictObject({ status: z.literal('ok'), ...shape }), reason]);
export const reportFrozenSchema = z.strictObject({
  asOf: isoDay,
  phase: z.string().max(LABEL_MAX).nullable(),
  progressTypes: z.array(z.strictObject({ typeKey: z.string().min(1).max(200), label: z.string().max(LABEL_MAX) })).max(500),
  overdue: frozenEntries,
  blocked: frozenEntries,
  pendingDecisions: frozenEntries,
  nextAction: frozenEntrySchema.nullable(),
  nextMeeting: frozenEntrySchema.nullable(),
  risks: z
    .array(z.strictObject({ id: idSchema, ref: z.string().max(REPORT_REF_MAX), title: z.string().max(REPORT_TITLE_MAX), level: z.string().max(LABEL_MAX).nullable(), score: z.number().finite().nullable() }))
    .max(REPORT_SNAPSHOT_MAX)
    .nullable(),
  baselineGaps: z
    .strictObject({
      unit: z.enum(['workdays', 'calendar']),
      lines: z.array(z.strictObject({ id: idSchema.nullable(), text: z.string().max(2 * REPORT_TITLE_MAX + 1000) })).max(2 * REPORT_SNAPSHOT_MAX + 500),
    })
    .nullable(),
  incompleteParts: z.array(z.enum(REPORT_FROZEN_PARTS)).max(REPORT_FROZEN_PARTS.length),
  measures: z
    .strictObject({
      unit: z.string().max(LABEL_MAX).nullable(),
      scope: z.enum(['actions', 'elements']),
      loadShare: frozenMeasure({ ratio: finite, doneLoad: finite, plannedLoad: finite }),
      unloaded: count,
      actual: frozenMeasure({ value: finite, noTimes: z.boolean() }),
      remaining: frozenMeasure({ value: finite, unknown: count }),
      notes: z.array(z.string().max(2000)).max(50),
    })
    .nullable()
    .optional(),
  pieces: z.array(pieceSchema).max(REPORT_PIECES_MAX).optional(),
  /** Tranche l3-5 : éléments retirés de l'avancement du point (ajout ; absent : point plus ancien). */
  progressExcluded: z.array(idSchema).max(REPORT_SNAPSHOT_MAX).optional(),
});

/**
 * Annexe gardée d'un point (tranche l3-4b) : colonne `annex`, à part du cliché. Revalidée à chaque lecture (ligne illisible : aucune
 * annexe, jamais une exception) et au rejeu de `report.update` (le serveur la refait depuis les documents relus).
 */
export const reportAnnexSchema = z.strictObject({
  editions: z
    .array(
      z.strictObject({
        documentId: idSchema,
        versionId: idSchema,
        version: z.number().int().positive(),
        fileName: z.string().max(REPORT_TITLE_MAX),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
        size: z.number().int().nonnegative(),
        at: z.string().max(64),
      }),
    )
    .max(REPORT_EDITIONS_MAX),
  addedPieces: z.array(pieceSchema).max(REPORT_PIECES_MAX),
});

export const reportParams = {
  /** Points du projet, du plus récent au plus ancien (jour, puis création). */
  'report.list': z.strictObject({ projectId: idSchema }),
  /**
   * Un point, cliché réduit aux éléments que le lecteur lit ; avec ses valeurs figées (`frozen`) et ses valeurs de rapport
   * (`context`), sections décidées à blanc par le serveur (tranche l3-1 : préparer le rapport d'un point choisi).
   */
  'report.get': z.strictObject({ id: idSchema }),
  /** Dernier point du projet et ses valeurs de rapport (sections permises seulement) ; `null` : aucun point. */
  'report.latest': z.strictObject({ projectId: idSchema, sections }),
  /** Nouveau point : météo choisie par la personne ; le cliché est pris par le serveur. */
  'report.create': z.strictObject({
    projectId: idSchema,
    reportDate: isoDay,
    weather,
    weatherNote: note,
    /**
     * Tranche l3-4 (L3.8-d) : pièces du point, documents du projet choisis par identifiant (éléments documents que l'auteur lit) ;
     * gardées avec les valeurs figées (référence, titre, version courante), sans copie de contenu. Absent : aucune pièce.
     */
    pieces: z
      .array(idSchema)
      .max(REPORT_PIECES_MAX, `Un point garde ${REPORT_PIECES_MAX} pièces au plus.`)
      .refine((l) => new Set(l).size === l.length, 'Une pièce figure une seule fois.')
      .optional(),
  }),
  /**
   * Change la météo et le commentaire ; le cliché ne change jamais. `rev` : révision lue (règle commune).
   * Tranche l3-4b (ajout) : `edition` rattache au point une **édition diffusée** (version d'un document du projet que le compte lit,
   * relue par le serveur ; la même version deux fois ne change rien) ; `addedPieces` ajoute des **pièces après le point** (documents
   * du projet que le compte lit ; une pièce figée à la création est refusée, une pièce déjà ajoutée ne change rien ; pièces figées et
   * ajoutées : `REPORT_PIECES_MAX` au plus). En ajout seul : rien n'est retiré. Aucun chemin local (l'opération reste captée).
   */
  'report.update': z.strictObject({
    id: idSchema,
    weather,
    weatherNote: note,
    rev: revSchema,
    edition: z.strictObject({ documentId: idSchema, versionId: idSchema }).optional(),
    addedPieces: z
      .array(idSchema)
      .min(1)
      .max(REPORT_PIECES_MAX, `Un point garde ${REPORT_PIECES_MAX} pièces au plus.`)
      .refine((l) => new Set(l).size === l.length, 'Une pièce figure une seule fois.')
      .optional(),
    /**
     * Tranche b3-editeur (ajout) : choix du diaporama gardés avec le point (`null` : retirés ; absent : inchangés). Refusés
     * (`VALIDATION`) une fois le point diffusé en diaporama : ils restent ceux de la diffusion.
     */
    deck: reportDeckOptionsSchema.unwrap().nullable().optional(),
  }),
  'report.remove': z.strictObject({ id: idSchema }),
  /**
   * Méthode interne de rejeu (`REPLAY_ONLY_METHODS`) : `report.create` se journalise sous elle, cliché compris. Jamais
   * appelée directement (refus du dispatcher).
   */
  'report.record': z.strictObject({
    projectId: idSchema,
    reportDate: isoDay,
    weather,
    weatherNote: note,
    snapshot: reportSnapshotSchema,
    /**
     * Portée du cliché (relance 1) : types d'éléments que le créateur lisait (`null` : tout le projet). « Fait depuis » ne
     * compare deux points que sur l'intersection de leurs portées.
     */
    snapshotScope: reportScopeSchema,
    baselineId: idSchema.nullable(),
    budget: reportBudgetSchema.nullable(),
    /**
     * Tranche l3-1 (L3.8-b) : valeurs du rapport figées par l'auteur à la création (jamais recalculées au rejeu). Facultatif : une
     * opération d'un poste qui ne les gardait pas reste acceptée, et le point est alors « historique incomplet ».
     */
    frozen: reportFrozenSchema.optional(),
  }),
  /**
   * Dernière météo des projets donnés que le compte lit (portefeuille) : un projet illisible, inconnu ou sans point
   * n'apparaît pas, sans le dire ; jamais un niveau inventé.
   */
  'report.latestByProject': z.strictObject({ projectIds: z.array(idSchema).max(REPORT_PROJECTS_MAX) }),
  /**
   * Fichier Word du rapport d'un point : le serveur refait le contexte (tableau de bord sur `items.list` sous les droits du
   * compte, point et point précédent, sections permises) et rend la copie du projet du texte « Rapport d'avancement ou de
   * comité », sinon le texte fourni. Écrit hors de l'espace, au chemin choisi (R-41) ; jamais capté (chemin local).
   */
  'report.exportWord': z.strictObject({
    projectId: idSchema,
    reportId: idSchema,
    targetPath: z.string().min(1).max(4096),
    overwrite: z.boolean().optional(),
    sections,
  }),
  /**
   * Diaporama de comité d'un point (étape 4) : mêmes données que le rapport, une diapositive par partie, présentation neutre
   * générée par le produit (Question 3). Écrit hors de l'espace, au chemin choisi (R-41) ; jamais capté (chemin local).
   */
  'report.exportDeck': z.strictObject({
    projectId: idSchema,
    reportId: idSchema,
    targetPath: z.string().min(1).max(4096),
    overwrite: z.boolean().optional(),
    sections,
    /** Tranche b3-notes : notes de l'orateur, frise des jalons et images ; absent : le diaporama d'avant. */
    deck: reportDeckOptionsSchema,
  }),
  /**
   * Rapport d'un point en PDF (étape 2 b) : même texte que le fichier Word, imprimé par la brique commune (`printHtml`) et le
   * port d'impression du module (A4 portrait). Écrit hors de l'espace, au chemin choisi (R-41) ; jamais capté (chemin local).
   * Sans imprimeur (hors de l'application de bureau) : `UNSUPPORTED`.
   */
  'report.exportPdf': z.strictObject({
    projectId: idSchema,
    reportId: idSchema,
    targetPath: z.string().min(1).max(4096),
    overwrite: z.boolean().optional(),
    sections,
  }),
} as const;

export interface ReportResults {
  'report.list': ProgressReportSummary[];
  'report.get': ProgressReport;
  'report.latest': LatestReport | null;
  'report.create': ProgressReport;
  'report.update': ProgressReportSummary;
  'report.remove': { removed: true };
  'report.record': { id: string };
  'report.exportWord': ReportExport;
  'report.latestByProject': ProjectWeather[];
  'report.exportDeck': ReportExport;
  'report.exportPdf': ReportExport;
}

export type ReportsApi = ModuleApi<typeof reportParams, ReportResults>;
