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
}

/** Point d'avancement complet : cliché réduit aux éléments que le lecteur lit maintenant. */
export interface ProgressReport extends ProgressReportSummary {
  snapshot: ReportSnapshotItem[];
  /** Référence comparée (dernière référence lue par le créateur), ou `null`. */
  baselineId: string | null;
  /** Totaux du budget au jour du point, ou `null` (non configuré, ou non lu par le créateur). */
  budget: ReportBudgetTotals | null;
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

export const reportParams = {
  /** Points du projet, du plus récent au plus ancien (jour, puis création). */
  'report.list': z.strictObject({ projectId: idSchema }),
  /** Un point, cliché réduit aux éléments que le lecteur lit. */
  'report.get': z.strictObject({ id: idSchema }),
  /** Dernier point du projet et ses valeurs de rapport (sections permises seulement) ; `null` : aucun point. */
  'report.latest': z.strictObject({ projectId: idSchema, sections }),
  /** Nouveau point : météo choisie par la personne ; le cliché est pris par le serveur. */
  'report.create': z.strictObject({ projectId: idSchema, reportDate: isoDay, weather, weatherNote: note }),
  /** Change la météo et le commentaire ; le cliché ne change jamais. `rev` : révision lue (règle commune). */
  'report.update': z.strictObject({ id: idSchema, weather, weatherNote: note, rev: revSchema }),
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
