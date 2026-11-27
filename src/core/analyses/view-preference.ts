/**
 * Préférence d'affichage des analyses (ANALYSES-DESSIN, étape AD-1 ; décisions D-264 question 1 et D-274) — aide pure : sur une
 * Ishikawa et une matrice de décision, « Tableau » ou « Dessin » ; pour la matrice dessinée, « Barres des scores » ou « Grille
 * colorée ». Le choix est **celui de la personne** (document `project-os/ui-analyses` de la portée `analyses` du module `ui`),
 * jamais une donnée de l'analyse : il n'entre ni dans son contenu ni dans sa réplication. Le tableau reste la vue par défaut.
 */
import { AnalysesViewSchema, type AnalysesView } from '../ui/layout';

export type { AnalysesView } from '../ui/layout';
export const ANALYSES_SCOPE = 'analyses' as const;

/** Sortes d'analyse qui ont une vue dessinée. */
export type DrawableKind = 'ishikawa' | 'decision_matrix';
export type AnalysisView = 'table' | 'drawing';
export type MatrixDrawing = 'bars' | 'grid';

/** Choix effectifs, valeurs par défaut comprises. */
export interface ResolvedAnalysesView {
  ishikawa: AnalysisView;
  decision_matrix: AnalysisView;
  matrixDrawing: MatrixDrawing;
}

/** `table` pour chaque sorte ; `bars` si « Dessin » est choisi sans précision. */
export const DEFAULT_ANALYSES_VIEW: Readonly<ResolvedAnalysesView> = Object.freeze({ ishikawa: 'table', decision_matrix: 'table', matrixDrawing: 'bars' });

const EMPTY: AnalysesView = { format: 'project-os/ui-analyses', version: 1, views: {} };

/** Document de la portée `analyses` parmi les préférences du compte ; `null` s'il manque ou s'il est illisible. */
export function analysesViewOf(entries: readonly { scope: string; data: unknown }[]): AnalysesView | null {
  const entry = entries.find((e) => e.scope === ANALYSES_SCOPE);
  if (!entry) return null;
  const parsed = AnalysesViewSchema.safeParse(entry.data);
  return parsed.success ? parsed.data : null;
}

/** Choix effectifs d'un document (ou de son absence). */
export function resolveAnalysesView(doc: AnalysesView | null): ResolvedAnalysesView {
  return {
    ishikawa: doc?.views.ishikawa ?? DEFAULT_ANALYSES_VIEW.ishikawa,
    decision_matrix: doc?.views.decision_matrix ?? DEFAULT_ANALYSES_VIEW.decision_matrix,
    matrixDrawing: doc?.matrixDrawing ?? DEFAULT_ANALYSES_VIEW.matrixDrawing,
  };
}

/** Nouveau document : la vue d'une sorte changée, le reste gardé. Le document reçu n'est jamais modifié. */
export function withAnalysisView(doc: AnalysesView | null, kind: DrawableKind, view: AnalysisView): AnalysesView {
  const base = doc ?? EMPTY;
  return { ...base, views: { ...base.views, [kind]: view } };
}

/** Nouveau document : le dessin de la matrice changé, le reste gardé. */
export function withMatrixDrawing(doc: AnalysesView | null, drawing: MatrixDrawing): AnalysesView {
  return { ...(doc ?? EMPTY), matrixDrawing: drawing };
}

/**
 * Où écrire la préférence (comme les favoris, `use-project-marks.ts`) : `ui.setPreferences` pour l'espace,
 * `ui.setStationPreferences` pour le poste ; `null` sans compte choisi : la bascule vaut alors pour la session seulement.
 */
export function preferenceTarget(prefs: { accountKey: string | null; writesTo: 'workspace' | 'station' | null } | null): 'workspace' | 'station' | null {
  if (!prefs || prefs.accountKey === null) return null;
  return prefs.writesTo;
}
