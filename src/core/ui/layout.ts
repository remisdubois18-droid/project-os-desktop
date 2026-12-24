/**
 * Documents de disposition de l'interface (chantier U, lot U3 ; ADR-U1 v3 §3.4) : menu, « Mon travail », surcouche d'un
 * tableau de bord de méthode. Présentation seulement : aucune donnée métier, aucun droit. Une clé inconnue de
 * l'application est acceptée et conservée (rubrique d'une extension retirée) ; elle est ignorée à l'affichage.
 */
import { z } from 'zod';
import { METHOD_KEY_PATTERN } from '../contracts/method';
import { UUID_PATTERN } from '../domain/ids';
import { FAVORITES_MAX, RECENT_MAX } from '../domain/project-marks';

/** Libellé saisi par la personne (nom de groupe, de modèle). */
export const uiLabel = z.string().trim().min(1).max(80);
const key = z.string().min(1).max(120);
const keys = z.array(key).max(200);

const METHOD_KEY_SOURCE = METHOD_KEY_PATTERN.source.replace(/^\^/, '').replace(/\$$/, '');
/** Portée d'une préférence : `menu`, `home` ou `dashboard:<clé de méthode>` (ADR-U1 §10, MC71-UC-13). */
export const DASHBOARD_SCOPE_PATTERN = new RegExp(`^dashboard:(${METHOD_KEY_SOURCE})$`);
/** Affichage des listes d'un projet (D-561) : `lists:<identifiant du projet>`. */
export const LISTS_SCOPE_PATTERN = new RegExp(`^lists:(${UUID_PATTERN.source.replace(/^\^/, '').replace(/\$$/, '')})$`, UUID_PATTERN.flags);
export const uiScopeSchema = z.union([z.literal('menu'), z.literal('home'), z.literal('projects'), z.literal('analyses'), z.string().max(90).regex(DASHBOARD_SCOPE_PATTERN, 'Portée de préférence invalide.'), z.string().max(60).regex(LISTS_SCOPE_PATTERN, 'Portée de préférence invalide.')]);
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

export const DashboardOverlaySchema = z.strictObject({
  format: z.literal('project-os/ui-dashboard'),
  version: z.literal(1),
  methodKey: z.string().regex(METHOD_KEY_PATTERN),
  seenMethodVersion: z.string().min(1).max(40),
  order: keys,
  hidden: keys,
  known: keys,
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

/** Nombre de vues enregistrées par liste, au plus. */
export const SAVED_LISTS_MAX = 20;
/** Comment une personne regarde une liste : colonnes (`null` : celles de la méthode), regroupement, tri, éléments terminés masqués. */
export const ListDisplaySchema = z.strictObject({
  columns: keys.nullable(),
  groupBy: key,
  sort: z.strictObject({ key, dir: z.union([z.literal(1), z.literal(-1)]) }),
  hideClosed: z.boolean(),
});
export type ListDisplay = z.infer<typeof ListDisplaySchema>;
/**
 * Affichage des listes d'un projet (portée `lists:<projet>`, D-561) : celui en cours et les vues enregistrées sous un nom, par vue de la
 * méthode. Une présentation, jamais une donnée du projet : elle ne voyage pas avec son fichier.
 */
export const ListsLayoutSchema = z.strictObject({
  format: z.literal('project-os/ui-lists'),
  version: z.literal(1),
  projectId: z.string().regex(UUID_PATTERN, 'Identifiant de projet invalide.'),
  lists: z.record(
    key,
    z.strictObject({
      current: ListDisplaySchema.nullable(),
      saved: z.array(z.strictObject({ name: uiLabel, display: ListDisplaySchema })).max(SAVED_LISTS_MAX, `Vous pouvez enregistrer ${SAVED_LISTS_MAX} vues par liste.`),
    }),
  ),
});
export type ListsLayout = z.infer<typeof ListsLayoutSchema>;

export const UiDocumentSchema = z.discriminatedUnion('format', [ListsLayoutSchema, MenuLayoutSchema, HomeLayoutSchema, DashboardOverlaySchema, ProjectsMarksSchema, AnalysesViewSchema]);
export type UiDocument = z.infer<typeof UiDocumentSchema>;

/** Taille maximale d'un document enregistré (64 Kio). */
export const MAX_DOCUMENT_BYTES = 64 * 1024;

/** Vrai si le document convient à la portée (menu ↔ menu, home ↔ home, dashboard:<m> ↔ surcouche de m). */
export function documentFitsScope(scope: string, doc: UiDocument): boolean {
  if (scope === 'menu') return doc.format === 'project-os/ui-menu';
  if (scope === 'home') return doc.format === 'project-os/ui-home';
  if (scope === 'projects') return doc.format === 'project-os/ui-projects';
  if (scope === 'analyses') return doc.format === 'project-os/ui-analyses';
  const list = LISTS_SCOPE_PATTERN.exec(scope);
  if (list) return doc.format === 'project-os/ui-lists' && doc.projectId === list[1];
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
