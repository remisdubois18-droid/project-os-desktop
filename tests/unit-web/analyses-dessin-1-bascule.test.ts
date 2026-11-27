/**
 * ANALYSES-DESSIN, étape AD-1 — bascule « Tableau / Dessin » et « Barres / Grille » à l'écran. Rendus réels
 * (`react-dom/server`) ; écriture simulée au niveau de `callIfAllowed` (aucun appel refusé possible). Boutons natifs à bascule
 * (`aria-pressed`, donc utilisables au clavier) ; le tableau reste atteignable ; la cible d'écriture suit `writesTo` ; sans
 * compte, rien n'est écrit et l'écran le dit ; un échec est dit ; un autre compte ne voit pas le choix de la session.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withAnalysisView, withMatrixDrawing } from '../../src/core/analyses/view-preference';

type Prefs = { accountKey: string | null; writesTo: 'workspace' | 'station' | null; entries: { scope: string; data: unknown }[] };
let prefs: Prefs | null = null;
let failWrite = false;
const calls: { method: string; params: unknown }[] = [];
vi.mock('../../src/renderer/components/permissions', () => ({
  callIfAllowed: async (method: string, params: unknown) => {
    calls.push({ method, params });
    if (method === 'ui.getPreferences') return prefs;
    if (prefs === null) return null;
    if (failWrite) throw new Error('disque plein');
    return { scope: 'analyses', updatedAt: 'x', rev: 1 };
  },
}));
vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({ call: () => Promise.reject(new Error('appel direct inattendu')), toApiError: (e: unknown) => e, onAppEvent: () => () => undefined }),
);

const mod = await import('../../src/renderer/features/analyses/AnalysisViewToggle');
const { AnalysisViewToggle, saveAnalysesView, rememberChoice, viewFor, resetAnalysisViewSession, VIEW_SESSION_ONLY, VIEW_SAVE_FAILED } = mod;
const source = (await import('../../src/renderer/features/analyses/AnalysisViewToggle.tsx?raw')).default;

const state = (view: Partial<{ ishikawa: 'table' | 'drawing'; decision_matrix: 'table' | 'drawing'; matrixDrawing: 'bars' | 'grid' }>, notice: string | null = null, ready = true) => ({
  ready,
  view: { ishikawa: 'table' as const, decision_matrix: 'table' as const, matrixDrawing: 'bars' as const, ...view },
  notice,
  setView: async () => undefined,
  setMatrixDrawing: async () => undefined,
});
const render = (kind: 'ishikawa' | 'decision_matrix', s: ReturnType<typeof state>) => renderToStaticMarkup(createElement(AnalysisViewToggle, { kind, state: s }));

beforeEach(() => {
  prefs = null;
  failWrite = false;
  calls.length = 0;
  resetAnalysisViewSession();
});

describe('AD-1 : bascule à l’écran', () => {
  it('Ishikawa : deux boutons natifs, « Tableau » pressé par défaut ; aucune seconde bascule', () => {
    const html = render('ishikawa', state({}));
    expect(html).toContain('role="group" aria-label="Affichage de l’Ishikawa"');
    expect(html).toMatch(/<button type="button"[^>]*aria-pressed="true" data-vue="table"[^>]*>Tableau<\/button>/);
    expect(html).toMatch(/<button type="button"[^>]*aria-pressed="false" data-vue="drawing"[^>]*>Dessin<\/button>/);
    expect(html).not.toContain('Barres des scores');
  });

  it('matrice dessinée : seconde bascule « Barres / Grille » ; le tableau reste atteignable', () => {
    expect(render('decision_matrix', state({ decision_matrix: 'table' }))).not.toContain('Grille colorée');
    const html = render('decision_matrix', state({ decision_matrix: 'drawing', matrixDrawing: 'grid' }));
    expect(html).toContain('aria-label="Dessin de la matrice"');
    expect(html).toMatch(/aria-pressed="false" data-dessin="bars"[^>]*>Barres des scores/);
    expect(html).toMatch(/aria-pressed="true" data-dessin="grid"[^>]*>Grille colorée/);
    expect(html).toMatch(/aria-pressed="false" data-vue="table"[^>]*>Tableau/);
  });

  it('avant la lecture de la préférence : aucune bascule (jamais un faux état pressé)', () => {
    expect(render('ishikawa', state({}, null, false))).toBe('');
  });

  it('avis dit à l’écran (session seulement, échec)', () => {
    expect(render('ishikawa', state({}, VIEW_SESSION_ONLY))).toContain(`role="status" data-analyses-vue-avis="">${VIEW_SESSION_ONLY.replace(/’/g, '’')}`);
    expect(render('ishikawa', state({}, VIEW_SAVE_FAILED))).toContain(VIEW_SAVE_FAILED);
    expect(render('ishikawa', state({}))).not.toContain('data-analyses-vue-avis');
  });

  it('aucun `innerHTML` ni `dangerouslySetInnerHTML`', () => {
    expect(source).not.toMatch(/\.innerHTML|dangerouslySetInnerHTML/);
  });
});

describe('AD-1 : écriture de la préférence', () => {
  const change = (doc: Parameters<typeof withAnalysisView>[0]) => withMatrixDrawing(withAnalysisView(doc, 'decision_matrix', 'drawing'), 'grid');

  it('espace : `ui.setPreferences`, document relu juste avant puis complété', async () => {
    prefs = { accountKey: 'local', writesTo: 'workspace', entries: [{ scope: 'analyses', data: withAnalysisView(null, 'ishikawa', 'drawing') }] };
    expect(await saveAnalysesView(change)).toBe('saved');
    expect(calls.map((c) => c.method)).toEqual(['ui.getPreferences', 'ui.setPreferences']);
    expect(calls[1]!.params).toEqual({ scope: 'analyses', data: { format: 'project-os/ui-analyses', version: 1, views: { ishikawa: 'drawing', decision_matrix: 'drawing' }, matrixDrawing: 'grid' } });
  });

  it('poste « station » : `ui.setStationPreferences`, jamais `ui.setPreferences`', async () => {
    prefs = { accountKey: 'a1', writesTo: 'station', entries: [] };
    expect(await saveAnalysesView(change)).toBe('saved');
    expect(calls.map((c) => c.method)).toEqual(['ui.getPreferences', 'ui.setStationPreferences']);
  });

  it('sans compte choisi ou sans droit : aucune écriture tentée', async () => {
    prefs = { accountKey: null, writesTo: null, entries: [] };
    expect(await saveAnalysesView(change)).toBe('session');
    prefs = null;
    expect(await saveAnalysesView(change)).toBe('session');
    expect(calls.map((c) => c.method)).toEqual(['ui.getPreferences', 'ui.getPreferences']);
  });

  it('échec dit (`failed`) ; l’écriture suivante passe', async () => {
    prefs = { accountKey: 'local', writesTo: 'workspace', entries: [] };
    failWrite = true;
    expect(await saveAnalysesView(change)).toBe('failed');
    failWrite = false;
    expect(await saveAnalysesView(change)).toBe('saved');
  });

  it('choix de la session : gardé pour ce compte seulement ; préférence enregistrée lue sinon', () => {
    rememberChoice('a1', { ishikawa: 'drawing' });
    expect(viewFor({ accountKey: 'a1', entries: [] }).ishikawa).toBe('drawing');
    expect(viewFor({ accountKey: 'b2', entries: [] }).ishikawa).toBe('table');
    expect(viewFor(null).ishikawa).toBe('table');
    expect(viewFor({ accountKey: 'b2', entries: [{ scope: 'analyses', data: withMatrixDrawing(withAnalysisView(null, 'decision_matrix', 'drawing'), 'grid') }] })).toEqual({ ishikawa: 'table', decision_matrix: 'drawing', matrixDrawing: 'grid' });
  });
});
