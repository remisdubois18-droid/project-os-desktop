/**
 * ANALYSES-DESSIN, étape AD-1 — préférence d'affichage « Tableau / Dessin » et « Barres / Grille » (portée `analyses` du contrat
 * `ui.*`, CH-258). Document strict ; clé, format ou portée inconnus refusés ; valeurs par défaut (`table`, puis `bars`) ; cible
 * d'écriture tirée de `writesTo`, aucune sans compte choisi. La préférence n'entre jamais dans le contenu d'une analyse.
 */
import { describe, expect, it } from 'vitest';
import { AnalysesViewSchema, documentFitsScope, readDocument, uiScopeSchema, UiDocumentSchema } from '../../src/core/ui/layout';
import {
  ANALYSES_SCOPE,
  analysesViewOf,
  DEFAULT_ANALYSES_VIEW,
  preferenceTarget,
  resolveAnalysesView,
  withAnalysisView,
  withMatrixDrawing,
} from '../../src/core/analyses/view-preference';
import { ishikawaSchema, decisionMatrixSchema } from '../../src/core/analyses/model';

const DOC = { format: 'project-os/ui-analyses', version: 1, views: { ishikawa: 'drawing' }, matrixDrawing: 'grid' } as const;

describe('AD-1 : document de préférence `project-os/ui-analyses`', () => {
  it('document admis, dans la portée `analyses` seulement', () => {
    expect(AnalysesViewSchema.parse(DOC)).toEqual(DOC);
    expect(UiDocumentSchema.parse(DOC)).toEqual(DOC);
    expect(uiScopeSchema.parse('analyses')).toBe('analyses');
    expect(ANALYSES_SCOPE).toBe('analyses');
    expect(documentFitsScope('analyses', AnalysesViewSchema.parse(DOC))).toBe(true);
    expect(documentFitsScope('menu', AnalysesViewSchema.parse(DOC))).toBe(false);
    expect(readDocument('analyses', JSON.stringify(DOC))).toEqual(DOC);
    expect(readDocument('projects', JSON.stringify(DOC))).toBeNull();
    // Vues vides : admis (rien de choisi encore).
    expect(AnalysesViewSchema.safeParse({ format: 'project-os/ui-analyses', version: 1, views: {} }).success).toBe(true);
  });

  it('format, version, portée, clé ou valeur inconnus refusés', () => {
    const bad = [
      { ...DOC, format: 'project-os/ui-analyse' },
      { ...DOC, version: 2 },
      { ...DOC, extra: true },
      { ...DOC, views: { ishikawa: 'drawing', swot: 'drawing' } },
      { ...DOC, views: { ishikawa: 'dessin' } },
      { ...DOC, matrixDrawing: 'camembert' },
      { format: 'project-os/ui-analyses', version: 1 },
    ];
    for (const b of bad) expect(AnalysesViewSchema.safeParse(b).success, JSON.stringify(b)).toBe(false);
    expect(uiScopeSchema.safeParse('analyses:ishikawa').success).toBe(false);
    expect(uiScopeSchema.safeParse('analyse').success).toBe(false);
    expect(readDocument('analyses', JSON.stringify({ ...DOC, extra: 1 }))).toBeNull();
  });

  it('valeurs par défaut : `table` pour chaque sorte, `bars` si « Dessin » est choisi sans précision', () => {
    expect(DEFAULT_ANALYSES_VIEW).toEqual({ ishikawa: 'table', decision_matrix: 'table', matrixDrawing: 'bars' });
    expect(resolveAnalysesView(null)).toEqual(DEFAULT_ANALYSES_VIEW);
    const onlyDrawing = withAnalysisView(null, 'decision_matrix', 'drawing');
    expect(onlyDrawing).toEqual({ format: 'project-os/ui-analyses', version: 1, views: { decision_matrix: 'drawing' } });
    expect(resolveAnalysesView(onlyDrawing)).toEqual({ ishikawa: 'table', decision_matrix: 'drawing', matrixDrawing: 'bars' });
    expect(resolveAnalysesView(AnalysesViewSchema.parse(DOC))).toEqual({ ishikawa: 'drawing', decision_matrix: 'table', matrixDrawing: 'grid' });
  });

  it('changer une vue garde l’autre choix ; le document produit reste strict', () => {
    const a = withAnalysisView(AnalysesViewSchema.parse(DOC), 'decision_matrix', 'drawing');
    expect(a).toEqual({ format: 'project-os/ui-analyses', version: 1, views: { ishikawa: 'drawing', decision_matrix: 'drawing' }, matrixDrawing: 'grid' });
    const b = withMatrixDrawing(a, 'bars');
    expect(b).toEqual({ ...a, matrixDrawing: 'bars' });
    expect(withAnalysisView(b, 'ishikawa', 'table').views).toEqual({ ishikawa: 'table', decision_matrix: 'drawing' });
    for (const d of [a, b]) expect(AnalysesViewSchema.safeParse(d).success).toBe(true);
    // Rien n'est modifié en place.
    expect(DOC.views).toEqual({ ishikawa: 'drawing' });
  });

  it('lecture parmi les préférences du compte : la seule entrée `analyses`, document illisible ignoré', () => {
    const entries = [
      { scope: 'menu', data: { format: 'project-os/ui-menu' } },
      { scope: 'analyses', data: DOC },
    ];
    expect(analysesViewOf(entries)).toEqual(DOC);
    expect(analysesViewOf([{ scope: 'menu', data: DOC }])).toBeNull();
    expect(analysesViewOf([{ scope: 'analyses', data: { ...DOC, views: { swot: 'drawing' } } }])).toBeNull();
    expect(analysesViewOf([])).toBeNull();
  });

  it('cible d’écriture : `writesTo` suivi ; sans compte choisi, aucune écriture', () => {
    expect(preferenceTarget({ accountKey: 'local', writesTo: 'workspace' })).toBe('workspace');
    expect(preferenceTarget({ accountKey: 'a1', writesTo: 'station' })).toBe('station');
    expect(preferenceTarget({ accountKey: null, writesTo: null })).toBeNull();
    expect(preferenceTarget({ accountKey: null, writesTo: 'workspace' })).toBeNull();
    expect(preferenceTarget({ accountKey: 'a1', writesTo: null })).toBeNull();
    expect(preferenceTarget(null)).toBeNull();
  });

  it('la préférence n’entre pas dans le contenu d’une analyse (schémas stricts de BAO-22)', () => {
    expect(ishikawaSchema.safeParse({ effect: 'E', families: [], view: 'drawing' }).success).toBe(false);
    expect(decisionMatrixSchema.safeParse({ criteria: [], options: [], matrixDrawing: 'grid' }).success).toBe(false);
  });
});
