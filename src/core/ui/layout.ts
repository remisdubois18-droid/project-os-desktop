/**
 * Documents de disposition de l'interface (chantier U, lot U3 ; ADR-U1 v3 §3.4) : menu, « Mon travail », surcouche d'un
 * tableau de bord de méthode. Présentation seulement : aucune donnée métier, aucun droit. Une clé inconnue de
 * l'application est acceptée et conservée (rubrique d'une extension retirée) ; elle est ignorée à l'affichage.
 */
import { z } from 'zod';
import { blockSizeSchema } from '../contracts/block-size';
import { LABEL_COLORS } from '../domain/labels';
import { COLOR_RULES_MAX, ListTotalSchema, type ListTotal } from '../contracts/list-looks';
import { FilterRulesSchema, StoredFilterSchema } from '../contracts/filter-rules';
import { METHOD_KEY_PATTERN } from '../contracts/method';
import { projectChartSchema } from '../contracts/report-widget';
import { LEVELS_MAX } from '../domain/list-levels';
import { DAY_MINUTES } from '../domain/day-load';
import { UUID_PATTERN } from '../domain/ids';
import { SEARCH_DUES, SEARCH_PERSON_MAX, SEARCH_STATUSES, SEARCH_TYPE_MAX } from '../domain/search-filters';
import { SEARCH_SORTS } from '../domain/search-rank';
import { SAVED_SEARCHES_MAX, savedSearchKey } from '../domain/saved-searches';
import { FAVORITES_MAX, RECENT_MAX } from '../domain/project-marks';
import { DEFAULT_LATE_UNIT, LATE_UNITS, type LateUnit } from '../domain/late-days';

/** Libellé saisi par la personne (nom de groupe, de modèle). */
export const uiLabel = z.string().trim().min(1).max(80);
const key = z.string().min(1).max(120);
const keys = z.array(key).max(200);

const METHOD_KEY_SOURCE = METHOD_KEY_PATTERN.source.replace(/^\^/, '').replace(/\$$/, '');
/** Portée d'une préférence : `menu`, `home` ou `dashboard:<clé de méthode>` (ADR-U1 §10, MC71-UC-13). */
export const DASHBOARD_SCOPE_PATTERN = new RegExp(`^dashboard:(${METHOD_KEY_SOURCE})$`);
/** Tableau de bord propre à un projet (D-698) : `project-dashboard:<identifiant du projet>` ; il l'emporte sur `dashboard:<méthode>`. */
export const PROJECT_DASHBOARD_SCOPE_PATTERN = new RegExp(`^project-dashboard:(${UUID_PATTERN.source.replace(/^\^/, '').replace(/\$$/, '')})$`, UUID_PATTERN.flags);
export const projectDashboardScope = (projectId: string): string => `project-dashboard:${projectId}`;
/** « Toutes les tâches » (D-923) : à la place d'un identifiant de projet, dans la portée et dans le document de ses vues de liste. */
export const ALL_TASKS_LISTS = 'all-tasks';
/** Affichage des listes d'un projet (D-561) : `lists:<identifiant du projet>`, ou de tous (`lists:all-tasks`). */
export const LISTS_SCOPE_PATTERN = new RegExp(`^lists:(${ALL_TASKS_LISTS}|${UUID_PATTERN.source.replace(/^\^/, '').replace(/\$$/, '')})$`, UUID_PATTERN.flags);
/** Colonnes du planning d'un projet (D-941) : `plan:<identifiant du projet>`. */
export const PLAN_SCOPE_PATTERN = new RegExp(`^plan:(${UUID_PATTERN.source.replace(/^\^/, '').replace(/\$$/, '')})$`, UUID_PATTERN.flags);
export const planScope = (projectId: string): string => `plan:${projectId}`;
/** Comment compter un retard (D-620). */
export const LATE_SCOPE = 'late';
/** Durée d'une journée, pour le temps libre (D-1100). */
export const DAY_SCOPE = 'day';
/** Rubriques favorites du menu (D-1103). */
export const FAVORITES_SCOPE = 'favorites';
/** Projet d'exemple et premiers pas (D-1102, D-1108). */
export const START_SCOPE = 'start';
export const uiScopeSchema = z.union([z.literal('menu'), z.literal('home'), z.literal('projects'), z.literal('analyses'), z.literal('searches'), z.literal(LATE_SCOPE), z.literal(DAY_SCOPE), z.literal(FAVORITES_SCOPE), z.literal(START_SCOPE), z.string().max(90).regex(DASHBOARD_SCOPE_PATTERN, 'Portée de préférence invalide.'), z.string().max(60).regex(LISTS_SCOPE_PATTERN, 'Portée de préférence invalide.'), z.string().max(60).regex(PROJECT_DASHBOARD_SCOPE_PATTERN, 'Portée de préférence invalide.'), z.string().max(60).regex(PLAN_SCOPE_PATTERN, 'Portée de préférence invalide.')]);
export type UiScope = z.infer<typeof uiScopeSchema>;

/** Modèles fournis (dans le code) ; un modèle d'équipe s'écrit `team:<id>`. */
export const PROVIDED_TEMPLATES = ['personne-seule', 'essentiel', 'complet'] as const;
export type ProvidedTemplate = (typeof PROVIDED_TEMPLATES)[number];
const baseSchema = z.string().min(1).max(80);

export const MenuLayoutSchema = z.strictObject({
  format: z.literal('project-os/ui-menu'),
  version: z.literal(1),
  base: baseSchema,
  groups: z.array(z.strictObject({ key: z.string().min(1).max(60), label: uiLabel, entries: keys })).max(40),
  hidden: keys,
  shownDespiteDenied: keys,
  known: keys,
  landing: key,
});
export type MenuLayout = z.infer<typeof MenuLayoutSchema>;

export const HomeLayoutSchema = z.strictObject({
  format: z.literal('project-os/ui-home'),
  version: z.literal(1),
  base: baseSchema,
  encarts: z
    .array(
      z.strictObject({
        key,
        hidden: z.boolean().optional(),
        options: z.record(z.string().max(60), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
      }),
    )
    .max(60),
});
export type HomeLayout = z.infer<typeof HomeLayoutSchema>;

/** Graphiques ajoutés par la personne à un tableau de bord. */
export const OWN_CHARTS_MAX = 12;

/**
 * Tableau de bord arrangé par la personne, pour un projet ou pour tous ceux d'une méthode : ordre et encarts retirés, tailles posées à la
 * souris (D-698) et graphiques à elle (D-699). Une présentation, jamais une donnée du projet : elle ne voyage pas avec son fichier.
 */
export const DashboardOverlaySchema = z.strictObject({
  format: z.literal('project-os/ui-dashboard'),
  version: z.literal(1),
  methodKey: z.string().regex(METHOD_KEY_PATTERN),
  seenMethodVersion: z.string().min(1).max(40),
  order: keys,
  hidden: keys,
  known: keys,
  sizes: z.record(key, blockSizeSchema).optional(),
  charts: z
    .array(projectChartSchema)
    .max(OWN_CHARTS_MAX, `Vous pouvez ajouter ${OWN_CHARTS_MAX} graphiques à un tableau de bord.`)
    .refine((l) => new Set(l.map((c) => c.id)).size === l.length, 'Deux graphiques ont le même identifiant.')
    .optional(),
});
export type DashboardOverlay = z.infer<typeof DashboardOverlaySchema>;

const projectIdList = (max: number) =>
  z
    .array(z.string().regex(UUID_PATTERN, 'Identifiant de projet invalide.'))
    .max(max)
    .refine((l) => new Set(l).size === l.length, 'Un projet ne figure qu’une fois.');

/**
 * Favoris et récents de la page « Projets » (T9a ; portée `projects`) : des identifiants de projet seulement, jamais un
 * nom ni un nombre. Document strict ; il ne voyage pas avec le fichier d'un projet (`ui_preferences` en est exclue).
 */
export const ProjectsMarksSchema = z.strictObject({
  format: z.literal('project-os/ui-projects'),
  version: z.literal(1),
  favorites: projectIdList(FAVORITES_MAX),
  recent: projectIdList(RECENT_MAX),
});
export type ProjectsMarks = z.infer<typeof ProjectsMarksSchema>;

/** Vue d'une analyse : tableau (par défaut) ou dessin calculé des mêmes données (ANALYSES-DESSIN, AD-1 ; CH-258). */
export const ANALYSIS_VIEWS = ['table', 'drawing'] as const;
/** Dessin d'une matrice de décision : barres des scores (par défaut) ou grille colorée (décision du 2026-11-27). */
export const MATRIX_DRAWINGS = ['bars', 'grid'] as const;

/**
 * Affichage des analyses d'un projet (portée `analyses`, ANALYSES-DESSIN AD-1) : choix de la personne, par sorte d'analyse.
 * Présentation seulement : jamais dans le contenu d'une analyse ni dans sa réplication. Document strict : clé inconnue refusée.
 */
export const AnalysesViewSchema = z.strictObject({
  format: z.literal('project-os/ui-analyses'),
  version: z.literal(1),
  views: z.strictObject({ ishikawa: z.enum(ANALYSIS_VIEWS).optional(), decision_matrix: z.enum(ANALYSIS_VIEWS).optional() }),
  matrixDrawing: z.enum(MATRIX_DRAWINGS).optional(),
});
export type AnalysesView = z.infer<typeof AnalysesViewSchema>;

export { COLOR_RULES_MAX, ListTotalSchema, type ListTotal };
/** Nombre de vues enregistrées par liste, au plus. */
export const SAVED_LISTS_MAX = 20;
/** Couleurs selon une condition (D-1092), dans l'ordre où elles s'essaient. */
export const ColorRuleSchema = z.strictObject({ color: z.enum(LABEL_COLORS.map((c) => c.key)), rules: FilterRulesSchema });
export type ColorRule = z.infer<typeof ColorRuleSchema>;

const ColumnSortSchema = z.strictObject({ key, dir: z.union([z.literal(1), z.literal(-1)]) });
/** Largeur d'une colonne réglée à la souris (D-1386), en pixels. */
export const COLUMN_WIDTH = { min: 56, max: 900 } as const;

/** Comment une personne regarde une liste : colonnes (`null` : celles de la méthode), regroupement, tri, éléments terminés masqués. */
export const ListDisplaySchema = z.strictObject({
  columns: keys.nullable(),
  groupBy: key,
  sort: ColumnSortSchema,
  /** Tris et regroupements suivants (D-1386). */
  sortThen: z.array(ColumnSortSchema).max(LEVELS_MAX - 1).optional(),
  groupThen: z.array(key).max(LEVELS_MAX - 1).optional(),
  /** Largeur des colonnes ; absent : l'écran les répartit seul. */
  widths: z.record(key, z.number().int().min(COLUMN_WIDTH.min).max(COLUMN_WIDTH.max)).optional(),
  hideClosed: z.boolean(),
  /** Total de chaque colonne qui en porte un. */
  totals: z.record(key, ListTotalSchema).optional(),
  /** Filtre d'une vue enregistrée (D-921) : `null` = aucun ; absent (vues d'avant) = le filtre en cours reste. Jamais dans l'affichage en cours. */
  filter: StoredFilterSchema.nullable().optional(),
  /** « Toutes les tâches » : le projet choisi avec cette vue. */
  project: z.string().regex(UUID_PATTERN, 'Identifiant de projet invalide.').optional(),
});
export type ListDisplay = z.infer<typeof ListDisplaySchema>;
/**
 * Affichage des listes d'un projet (portée `lists:<projet>`, D-561) : celui en cours et les vues enregistrées sous un nom, par vue de la
 * méthode. Une présentation, jamais une donnée du projet : elle ne voyage pas avec son fichier.
 */
export const ListsLayoutSchema = z.strictObject({
  format: z.literal('project-os/ui-lists'),
  version: z.literal(1),
  projectId: z.union([z.literal(ALL_TASKS_LISTS), z.string().regex(UUID_PATTERN, 'Identifiant de projet invalide.')]),
  /** Couleurs du projet, les mêmes dans toutes ses vues. */
  colors: z.array(ColorRuleSchema).max(COLOR_RULES_MAX).optional(),
  lists: z.record(
    key,
    z.strictObject({
      current: ListDisplaySchema.nullable(),
      saved: z.array(z.strictObject({ name: uiLabel, display: ListDisplaySchema })).max(SAVED_LISTS_MAX, `Vous pouvez enregistrer ${SAVED_LISTS_MAX} vues par liste.`),
    }),
  ),
});
export type ListsLayout = z.infer<typeof ListsLayoutSchema>;

/** Colonnes montrées à côté des barres du planning (portée `plan:<projet>`, D-941), par vue de la méthode ; `null` : celles de départ, selon la largeur. */
export const PlanLayoutSchema = z.strictObject({
  format: z.literal('project-os/ui-plan'),
  version: z.literal(1),
  projectId: z.string().regex(UUID_PATTERN, 'Identifiant de projet invalide.'),
  views: z.record(key, z.strictObject({ columns: keys.nullable() })),
});
export type PlanLayout = z.infer<typeof PlanLayoutSchema>;

/**
 * Recherches enregistrées (D-600 ; portée `searches`) : ce que la personne a choisi de garder, jamais ce qu'elle a seulement tapé. `person` : un nom,
 * `me` (la personne qui utilise l'application, relue à chaque recherche) ou `none` (sans responsable).
 */
export const SavedSearchesSchema = z.strictObject({
  format: z.literal('project-os/ui-searches'),
  version: z.literal(1),
  searches: z
    .array(
      z.strictObject({
        id: z.string().regex(UUID_PATTERN, 'Recherche non reconnue.'),
        name: uiLabel,
        query: z.string().max(200),
        type: z.string().max(SEARCH_TYPE_MAX).optional(),
        status: z.enum(SEARCH_STATUSES).optional(),
        person: z.union([z.strictObject({ kind: z.enum(['me', 'none']) }), z.strictObject({ kind: z.literal('named'), name: z.string().trim().min(1).max(SEARCH_PERSON_MAX) })]).optional(),
        due: z.enum(SEARCH_DUES).optional(),
        without: z.string().max(200).optional(),
        projectId: z.string().regex(UUID_PATTERN, 'Identifiant de projet invalide.').optional(),
        includeArchived: z.boolean().optional(),
        includeTrash: z.boolean().optional(),
        sort: z.enum(SEARCH_SORTS),
      }),
    )
    .max(SAVED_SEARCHES_MAX, `${SAVED_SEARCHES_MAX} recherches enregistrées au plus : supprimez-en une.`)
    .refine((l) => new Set(l.map((s) => savedSearchKey(s.name))).size === l.length, 'Deux recherches enregistrées ne portent pas le même nom.'),
});
export type SavedSearches = z.infer<typeof SavedSearchesSchema>;

/** Compte d'un retard choisi par la personne (portée `late`, D-620) : jours de travail ou jours du calendrier. */
export const LateCountSchema = z.strictObject({ format: z.literal('project-os/ui-late'), version: z.literal(1), unit: z.enum(LATE_UNITS) });
export type LateCount = z.infer<typeof LateCountSchema>;

const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Heure attendue au format HH:MM.');
/** Journée choisie par la personne (portée `day`) : sa durée (D-1100), ses heures de travail et l'affichage en heures (D-1391). */
export const DayLengthSchema = z.strictObject({
  format: z.literal('project-os/ui-day'),
  version: z.literal(1),
  minutes: z.number().int().min(30).max(24 * 60),
  hours: z.strictObject({ from: clock, to: clock }).refine((h) => h.from < h.to, 'La fin vient après le début.').optional(),
  view: z.literal('hours').optional(),
});
export interface DayPrefs {
  minutes: number;
  /** Absent : heures déduites de la durée (`workHours`). */
  hours?: { from: string; to: string } | undefined;
  view: 'list' | 'hours';
}
export const dayPrefsOf = (doc: UiDocument | undefined): DayPrefs => (doc?.format === 'project-os/ui-day' ? { minutes: doc.minutes, hours: doc.hours, view: doc.view ?? 'list' } : { minutes: DAY_MINUTES, view: 'list' });
/** Document à enregistrer ; `null` : rien ne diffère du départ, on revient au modèle. */
export const dayDocument = (p: DayPrefs): UiDocument | null =>
  p.minutes === DAY_MINUTES && !p.hours && p.view === 'list' ? null : { format: 'project-os/ui-day', version: 1, minutes: p.minutes, ...(p.hours ? { hours: p.hours } : {}), ...(p.view === 'hours' ? { view: 'hours' as const } : {}) };

export const FAVORITE_ENTRIES_MAX = 12;
/** Rubriques favorites (portée `favorites`, D-1103) : clés du menu, dans l'ordre voulu ; une clé inconnue est gardée et ne se montre pas. */
export const MenuFavoritesSchema = z.strictObject({
  format: z.literal('project-os/ui-favorites'),
  version: z.literal(1),
  entries: z
    .array(key)
    .max(FAVORITE_ENTRIES_MAX, `Vous pouvez choisir ${FAVORITE_ENTRIES_MAX} favoris au plus.`)
    .refine((l) => new Set(l).size === l.length, 'Une rubrique ne figure qu’une fois.'),
});

/** Portée `start` : projet d'exemple posé ici (D-1102) et projets dont les premiers pas ont été masqués (D-1108). */
export const StartSchema = z.strictObject({ format: z.literal('project-os/ui-start'), version: z.literal(1), example: z.string().regex(UUID_PATTERN).nullable(), hidden: z.array(z.string().regex(UUID_PATTERN)).max(200) });
export type StartDocument = z.infer<typeof StartSchema>;
export const NO_START: StartDocument = { format: 'project-os/ui-start', version: 1, example: null, hidden: [] };

export const UiDocumentSchema = z.discriminatedUnion('format', [ListsLayoutSchema, PlanLayoutSchema, MenuLayoutSchema, HomeLayoutSchema, DashboardOverlaySchema, ProjectsMarksSchema, AnalysesViewSchema, SavedSearchesSchema, LateCountSchema, DayLengthSchema, MenuFavoritesSchema, StartSchema]);
export type UiDocument = z.infer<typeof UiDocumentSchema>;

/** Taille maximale d'un document enregistré (64 Kio). */
export const MAX_DOCUMENT_BYTES = 64 * 1024;

/** Vrai si le document convient à la portée (menu ↔ menu, home ↔ home, dashboard:<m> ↔ surcouche de m). */
export function documentFitsScope(scope: string, doc: UiDocument): boolean {
  if (scope === 'menu') return doc.format === 'project-os/ui-menu';
  if (scope === 'home') return doc.format === 'project-os/ui-home';
  if (scope === 'projects') return doc.format === 'project-os/ui-projects';
  if (scope === 'analyses') return doc.format === 'project-os/ui-analyses';
  if (scope === 'searches') return doc.format === 'project-os/ui-searches';
  if (scope === LATE_SCOPE) return doc.format === 'project-os/ui-late';
  if (scope === DAY_SCOPE) return doc.format === 'project-os/ui-day';
  if (scope === FAVORITES_SCOPE) return doc.format === 'project-os/ui-favorites';
  if (scope === START_SCOPE) return doc.format === 'project-os/ui-start';
  const list = LISTS_SCOPE_PATTERN.exec(scope);
  if (list) return doc.format === 'project-os/ui-lists' && doc.projectId === list[1];
  const plan = PLAN_SCOPE_PATTERN.exec(scope);
  if (plan) return doc.format === 'project-os/ui-plan' && doc.projectId === plan[1];
  if (PROJECT_DASHBOARD_SCOPE_PATTERN.test(scope)) return doc.format === 'project-os/ui-dashboard';
  const m = DASHBOARD_SCOPE_PATTERN.exec(scope);
  return !!m && doc.format === 'project-os/ui-dashboard' && doc.methodKey === m[1];
}

/** Lecture tolérante d'un document enregistré : `null` si le format ou la version sont inconnus (rien n'est effacé). */
export function readDocument(scope: string, json: string): UiDocument | null {
  try {
    const parsed = UiDocumentSchema.safeParse(JSON.parse(json));
    return parsed.success && documentFitsScope(scope, parsed.data) ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Choix gardé, sinon celui de départ. */
export function lateUnitOf(entries: readonly { scope: string; data: unknown }[] | undefined): LateUnit {
  const read = LateCountSchema.safeParse(entries?.find((e) => e.scope === LATE_SCOPE)?.data);
  return read.success ? read.data.unit : DEFAULT_LATE_UNIT;
}

/** Arrangement qui vaut pour ce projet : le sien, sinon celui que la personne a choisi pour tous les projets de la méthode. */
export function dashboardOverlayOf(entries: readonly { scope: string; data: unknown }[] | undefined, projectId: string, methodKey: string): DashboardOverlay | null {
  const of = (scope: string) => entries?.find((e) => e.scope === scope)?.data as DashboardOverlay | undefined;
  return of(projectDashboardScope(projectId)) ?? of(`dashboard:${methodKey}`) ?? null;
}
