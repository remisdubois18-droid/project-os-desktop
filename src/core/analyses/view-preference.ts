/**
 * Préférence d'affichage des analyses (D-264 question 1, D-274) : « Tableau » (par défaut) ou « Dessin », et le dessin de la matrice.
 * Elle est gardée avec les préférences d'interface (portée `analyses` du module `ui`), jamais dans le contenu de l'analyse.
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

/** Document de la portée `analyses` parmi les préférences ; `null` s'il manque ou s'il est illisible. */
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
