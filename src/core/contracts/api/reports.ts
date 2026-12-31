/**
 * CONTRAT DE MODULE « reports » (UC-15, UC-21, UC-29) : points d’avancement d’un projet, méthodes `report.*`.
 * Un point = un jour, une météo choisie par une personne, un commentaire, un cliché et des valeurs figées qui ne changent jamais,
 * et une annexe en ajout seul (éditions diffusées, pièces ajoutées). Diffuser n’est pas approuver.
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
   * Personne responsable d’un élément en retard, telle qu’écrite au jour du point ; jamais relue dans l’élément du jour.
   * `null` : personne. Absent : point ancien, ou partie autre que les retards.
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
  /** D-570 : opportunité, dite à part dans le rapport ; absent : menace, ou point enregistré avant cette mention. */
  opportunity?: true | undefined;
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

/** Parties du rapport d’un point qu’un point ancien peut dire incomplètes (`incompleteParts`). */
export const REPORT_FROZEN_PARTS = ['progress', 'overdue', 'blocked', 'pendingDecisions', 'nextAction', 'nextMeeting', 'risks'] as const;
export type ReportFrozenPart = (typeof REPORT_FROZEN_PARTS)[number];

/**
 * Mesure figée d'un point (tranche l3-4, L3.7-b) : même forme que `Measure` du noyau (`core/domain/cockpit.ts`) ; `na` : non
 * calculable au jour du point, la raison est gardée telle qu'elle était dite.
 */
export type ReportFrozenMeasure<T> = ({ status: 'ok' } & T) | { status: 'na'; reason: string };

/**
 * Mesures de la charge de l’encart « Avancement » au jour du point (règle unique `computeProgressMeasures`).
 * Le nombre d’éléments terminés n’y est pas : il est recompté sur le cliché.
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

/** Pièce d’un point : document du projet lié par identifiant, avec sa version courante au jour du point ; aucun contenu copié. */
export interface ReportFrozenPiece {
  id: string;
  ref: string;
  title: string;
  /** Version courante du document à la création du point ; `null` : document sans version. */
  version: number | null;
  /** Cette version, par son identifiant : son numéro peut changer dans une équipe (D-538). Absent : point plus ancien. */
  versionId?: string | undefined;
}

/** Éditions diffusées d'un point au plus (tranche l3-4b, L3.8-e) : très au-delà de l'usage réel. */
export const REPORT_EDITIONS_MAX = 50;

/**
 * Édition diffusée d’un point : version d’un document du projet où l’export du point a été rangé par « Diffuser… ».
 * Relue par le serveur au rattachement ; aucun nom gardé.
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

/** Annexe d’un point, gardée à part du cliché, en ajout seul : éditions diffusées et pièces ajoutées après le point. */
export interface ReportAnnex {
  editions: ReportEdition[];
  /** Pièces ajoutées après la création du point (référence, titre et version courante au jour de l'ajout ; aucun contenu). */
  addedPieces: ReportFrozenPiece[];
  /** Rendu seulement, jamais gardé : nombre d’éditions dont le document a été supprimé depuis, sans titre. */
  editionsRemoved?: number;
  /** **Rendu seulement** : pièces ajoutées supprimées depuis, même règle. */
  addedPiecesRemoved?: number;
}

/**
 * Indicateur de comité : valeur, unité, date d’arrêté, règle, exclusions et sources.
 * Même forme pour l’encart « Avancement » du jour et pour la photographie d’un point.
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
 * Valeurs du rapport figées à la création d’un point, au jour du point, jamais recalculées.
 * Lues sans les éléments supprimés depuis.
 */
export interface ReportFrozen {
  /** Jour de référence des retards et de la date du rapport (le jour du point), `AAAA-MM-JJ`. */
  asOf: string;
  /** Phase du projet à la création du point. */
  phase: string | null;
  /** Types comptés dans l'avancement (comptes refaits sur le cliché). */
  progressTypes: { typeKey: string; label: string }[];
  overdue: ReportFrozenEntry[];
  blocked: ReportFrozenEntry[];
  pendingDecisions: ReportFrozenEntry[];
  nextAction: ReportFrozenEntry | null;
  nextMeeting: ReportFrozenEntry | null;
  /** `null` : registre des risques non lu, non configuré, ou section non demandée. */
  risks: ReportFrozenRisk[] | null;
  /** `null` : aucune référence comparée, ou section non demandée. */
  baselineGaps: ReportFrozenGaps | null;
  /**
   * Parties qu’un point ancien n’a pas vues entières : elles restent « à compléter » et une mention le dit.
   * Toujours vide pour un point neuf.
   */
  incompleteParts: ReportFrozenPart[];
  /** Mesures de la charge au jour du point ; absentes ou `null` : non conservées (point ancien), dit et jamais remplacé par le jour. */
  measures?: ReportFrozenMeasures | null;
  /** Pièces du point (documents liés par identifiant), sans les documents supprimés depuis. */
  pieces?: ReportFrozenPiece[];
  /**
   * Éléments du cliché retirés de l’avancement : éditions diffusées hors de la méthode (`editionsOutOfProgress`).
   * Posé sur chaque point neuf (vide sans édition) ; absent : point ancien, sans responsable de ses retards.
   */
  progressExcluded?: string[];
  /** Rendu seulement, jamais gardé : éléments terminés comptés sur le cliché entier, quand un élément a été supprimé depuis le point. */
  wholeProgress?: ReportFrozenProgress[];
  /** Rendu seulement, jamais gardé : nombre de pièces du point supprimées depuis, sans leur titre. */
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
   * Rendu seulement par `report.list` : documents des éditions diffusées de ce point, à retirer de l’avancement du jour.
   * Absent : aucune édition.
   */
  editionDocumentIds?: string[];
  /**
   * Tranche l3-1 (L3.8-h) : présent et vrai quand le point n'a pas ses valeurs figées (point fait avant leur conservation, ou
   * reçu d'un poste qui ne les gardait pas) ou que la portée de son cliché est inconnue. Ses rapports ne reprennent alors rien
   * de la date du jour : la partie manquante reste « à compléter » et la mention le dit. Absent : historique complet.
   */
  historyIncomplete?: true;
}

/** Point d'avancement complet : cliché sans les éléments supprimés depuis. */
export interface ProgressReport extends ProgressReportSummary {
  snapshot: ReportSnapshotItem[];
  /** Référence comparée (dernière référence lue par le créateur), ou `null`. */
  baselineId: string | null;
  /** Totaux du budget au jour du point, ou `null` (non configuré, ou non lu par le créateur). */
  budget: ReportBudgetTotals | null;
  /** Valeurs figées du point, ou `null` (historique incomplet). Rendu par `report.get` et `report.create`. */
  frozen?: ReportFrozen | null;
  /** Valeurs de rapport de ce point, pour l’onglet « Communications ». Rendu par `report.get` et `report.create`. */
  context?: ReportContextValues;
  /** Indicateurs de comité du point, au jour du point ; `null` : historique incomplet. Rendu par `report.get` et `report.create`. */
  indicators?: CommitteeIndicators | null;
  /** Annexe du point, sans les documents supprimés depuis ; absente : ni édition ni pièce ajoutée. Rendu par `report.get`. */
  annex?: ReportAnnex;
  /**
   * Tranche b3-editeur (ajout ; choix provisoire de la coordination, question 1 de b3-notes) : choix « Notes et images du
   * diaporama… » gardés avec le point, servis à « Exporter le diaporama » et à « Diffuser… » quand l'écran n'en envoie pas. Absent :
   * aucun choix gardé (le diaporama d'avant).
   */
  deck?: ReportDeckOptions;
  /** Tranche b3-editeur (ajout) : le point a été diffusé en diaporama ; ses choix sont ceux de cette diffusion et ne changent plus. */
  deckFrozen?: true;
}

/** Sections facultatives d'un rapport : l'écran n'envoie que celles qu'il demande. */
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
   * Lignes de « fait depuis le dernier point » ; vide : `sinceEmpty` est la phrase rendue.
   * `null` : deux points anciens sans aucun type d’élément en commun, variable « à compléter ».
   */
  since: string[] | null;
  sinceEmpty: string;
  /** Lignes d'écarts (dates à la référence, totaux du budget) ; `null` : aucune section d'écarts lue. */
  gaps: string[] | null;
}

/** Dernier point d'un projet et ses valeurs de rapport (sections demandées seulement). */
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

/** Schéma d’un élément du cliché : validé à l’écriture et revalidé à la lecture (entrée non fiable). */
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
/** Portée d'un cliché : types d'éléments pris, `null` : tout le projet (toujours le cas d'un point neuf). */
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

/** Bornes des valeurs figées (tranche l3-1) : celles du cliché, une entrée non fiable est revalidée. */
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
const pieceSchema = z.strictObject({ id: idSchema, ref: z.string().max(REPORT_REF_MAX), title: z.string().max(REPORT_TITLE_MAX), version: z.number().int().nonnegative().nullable(), versionId: idSchema.optional() });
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
    .array(z.strictObject({ id: idSchema, ref: z.string().max(REPORT_REF_MAX), title: z.string().max(REPORT_TITLE_MAX), level: z.string().max(LABEL_MAX).nullable(), score: z.number().finite().nullable(), opportunity: z.literal(true).optional() }))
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
 * annexe, jamais une exception) et à `report.update` (le serveur la refait depuis les documents relus).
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

/**
 * Point d'avancement tel que `report.create` le valide avant de l'écrire (cliché, portée, référence, totaux du budget, valeurs
 * figées). Ancienne méthode interne `report.record`, retirée de l'API (D-460).
 */
export const reportRecordSchema = z.strictObject({
  projectId: idSchema,
  reportDate: isoDay,
  weather,
  weatherNote: note,
  snapshot: reportSnapshotSchema,
  /** Portée du cliché (`null` : tout le projet). « Fait depuis » ne compare deux points que sur leurs types communs. */
  snapshotScope: reportScopeSchema,
  baselineId: idSchema.nullable(),
  budget: reportBudgetSchema.nullable(),
  /**
   * Tranche l3-1 (L3.8-b) : valeurs du rapport figées à la création (jamais recalculées). Facultatif : un point qui ne les a pas
   * est « historique incomplet ».
   */
  frozen: reportFrozenSchema.optional(),
});
export type ReportRecordParams = z.infer<typeof reportRecordSchema>;

/* ------------------------------------------------------------------ Page de suivi (D-1082) */

export const FOLLOW_PARTS = ['weather', 'note', 'rollout', 'progress', 'milestones', 'deliverables', 'actions'] as const;
export type FollowPart = (typeof FOLLOW_PARTS)[number];
/** Lignes d'une liste au plus : une page de suivi se lit d'un trait. Le reste est compté et dit. */
export const FOLLOW_LINES_MAX = 200;
export const FOLLOW_MESSAGE_MAX = 4000;
export const followOptionsSchema = z.strictObject({
  /** Texte de la personne, en tête de la page. */
  message: z.string().max(FOLLOW_MESSAGE_MAX, `Le texte de la page compte ${FOLLOW_MESSAGE_MAX} caractères au plus.`),
  parts: z.array(z.enum(FOLLOW_PARTS)).max(FOLLOW_PARTS.length),
  /** Éléments que la personne a retirés de la page. */
  hidden: z.array(idSchema).max(REPORT_SNAPSHOT_MAX),
});
export type FollowOptions = z.infer<typeof followOptionsSchema>;

export interface FollowLine {
  id: string;
  title: string;
  date: string | null;
  /** Dernier jour d'un élément qui en dure plusieurs (D-1226) ; absent : un seul jour. */
  until?: string;
  category: StateCategory | null;
  state: string;
  /** Avancement en nombres d'une vague ou d'un site (D-1378) : « 3 terminés sur 12 ». */
  detail?: string;
  hidden: boolean;
}
export interface FollowContent {
  title: string;
  message: string;
  weather: { level: WeatherLevel; date: string; note: string } | null;
  progress: number | null;
  /** `summary` : total de la liste, lignes écartées comprises. */
  lists: { part: FollowPart; label: string; summary?: string; lines: FollowLine[]; more: number }[];
}
export interface FollowPage {
  /** Fichier de la page, tel que cet ordinateur le connaît ; `null` : aucune page. */
  place: { path: string; writtenAt: Timestamp } | null;
  options: FollowOptions;
  /** Parties que ce projet peut montrer : « Déploiement » seulement s'il en suit un. */
  parts: FollowPart[];
  content: FollowContent;
  /** Lignes de cette page que la dernière ne portait pas, ou pas sous ce titre ; vide sans page. */
  added: string[];
  /** Le commentaire de la météo n'est pas celui de la dernière page. */
  noteChanged: boolean;
  /** Empreinte des titres et du commentaire montrés, lignes écartées comprises : à rendre à `report.followWrite`. */
  seen: string;
}

export const reportParams = {
  /** Page de suivi du projet : ce qu'elle montrerait avec ces choix (absents : les derniers enregistrés). Rien n'est écrit. */
  'report.followPage': z.strictObject({ projectId: idSchema, options: followOptionsSchema.optional() }),
  /** Écrit la page. `seen` : ce que la personne a vu, refusé si le projet a changé depuis ; `targetPath` : nouvel emplacement choisi ; absent : même fichier que la dernière fois. */
  'report.followWrite': z.strictObject({ projectId: idSchema, options: followOptionsSchema, seen: z.string().max(64), targetPath: z.string().min(1).max(4096).optional(), overwrite: z.boolean().optional() }),
  /** Cet ordinateur oublie la page ; le fichier reste où il est. */
  'report.followForget': z.strictObject({ projectId: idSchema }),
  /** Points du projet, du plus récent au plus ancien (jour, puis création). */
  'report.list': z.strictObject({ projectId: idSchema }),
  /** Un point, avec ses valeurs figées (`frozen`), ses valeurs de rapport (`context`) et ses indicateurs. */
  'report.get': z.strictObject({ id: idSchema }),
  /** Dernier point du projet et ses valeurs de rapport (sections demandées seulement) ; `null` : aucun point. */
  'report.latest': z.strictObject({ projectId: idSchema, sections }),
  /** Nouveau point : météo choisie par la personne ; le cliché est pris par le serveur. */
  'report.create': z.strictObject({
    projectId: idSchema,
    reportDate: isoDay,
    weather,
    weatherNote: note,
    /** Pièces du point : documents du projet choisis par identifiant, sans copie de contenu. Absent : aucune pièce. */
    pieces: z
      .array(idSchema)
      .max(REPORT_PIECES_MAX, `Un point garde ${REPORT_PIECES_MAX} pièces au plus.`)
      .refine((l) => new Set(l).size === l.length, 'Une pièce figure une seule fois.')
      .optional(),
  }),
  /**
   * Change la météo et le commentaire, jamais le cliché. `rev` : révision lue (règle commune).
   * `edition` et `addedPieces` s’ajoutent à l’annexe, sans rien retirer ; déjà rattachées, elles ne changent rien.
   * Pièces figées et ajoutées : `REPORT_PIECES_MAX` au plus.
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
  /** Dernière météo des projets donnés (portefeuille) : un projet inconnu ou sans point n’apparaît pas, jamais un niveau inventé. */
  'report.latestByProject': z.strictObject({ projectIds: z.array(idSchema).max(REPORT_PROJECTS_MAX) }),
  /**
   * Fichier Word du rapport d’un point : texte « Rapport d’avancement ou de comité » du projet, sinon le texte fourni.
   * Écrit hors de l’espace, au chemin choisi (R-41).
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
  'report.followPage': FollowPage;
  'report.followWrite': { path: string; writtenAt: Timestamp; replaced: boolean };
  'report.followForget': { forgotten: boolean };
  'report.list': ProgressReportSummary[];
  'report.get': ProgressReport;
  'report.latest': LatestReport | null;
  'report.create': ProgressReport;
  'report.update': ProgressReportSummary;
  'report.remove': { removed: true };
  'report.exportWord': ReportExport;
  'report.latestByProject': ProjectWeather[];
  'report.exportDeck': ReportExport;
  'report.exportPdf': ReportExport;
}

export type ReportsApi = ModuleApi<typeof reportParams, ReportResults>;
