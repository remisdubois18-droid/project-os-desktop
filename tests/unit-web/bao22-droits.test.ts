/**
 * BAO-22 (D-259), étape 1a — écran « Analyses » et droits : la liste passe par `callIfAllowed` (aucun appel « pour voir »),
 * le droit d'écrire par `permissionFor` ; un compte sans droit d'écrire, un projet clos, une copie ou une copie rendue voient
 * l'onglet en lecture, **sans bouton ni champ**, et aucun appel d'écriture ni de lecture refusée n'est fait (rien d'inscrit au
 * Journal). Rendus réels (`react-dom/server`). Fichier `.test.ts` : la configuration des essais n'inclut pas `.test.tsx`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisRecord } from '../../src/core/contracts/api/analyses';

type Decision = 'granted' | 'denied' | 'partial';
const server: { team: boolean; caps: Record<string, Decision>; calls: string[]; records: AnalysisRecord[] } = { team: true, caps: {}, calls: [], records: [] };

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: (method: string) => {
      server.calls.push(method);
      if (method === 'access.status') return Promise.resolve(server.team ? { team: true, currentAccount: { id: 'acc-1' } } : { team: false });
      if (method === 'access.myPermissions')
        return Promise.resolve({ account: { id: 'acc-1' }, capabilities: Object.entries(server.caps).map(([m, decision]) => ({ method: m, decision })) });
      if (method === 'analysis.list') return Promise.resolve(server.records);
      return Promise.reject(new Error(`appel inattendu : ${method}`));
    },
    toApiError: (e: unknown) => e,
  }),
);

/** Lectures de l'onglet servies sans attente : `useQuery` rend la vue préparée par l'essai. */
const screen: { view: unknown } = { view: null };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: screen.view, error: null, loading: false, reload: () => undefined }),
}));

const { loadAnalyses } = await import('../../src/renderer/features/analyses/data');
const { AnalysesTab } = await import('../../src/renderer/features/analyses/AnalysesTab');
const { AnalysisEditor } = await import('../../src/renderer/features/analyses/editors');
const { ANALYSES_NO_READ, ANALYSES_READ_ONLY } = await import('../../src/renderer/features/analyses/analyses-text');
const dataSource = (await import('../../src/renderer/features/analyses/data.ts?raw')).default;

const SWOT: AnalysisRecord = {
  id: 'a1',
  projectId: 'p1',
  kind: 'swot',
  title: 'Diagnostic',
  data: { strengths: ['Équipe motivée'], weaknesses: [], opportunities: ['Subvention'], threats: ['Retard'] },
  archived: false,
  archivedAt: null,
  archivedBy: null,
  createdAt: '2026-11-19T08:00:00.000Z',
  createdBy: 'Rita',
  updatedAt: '2026-11-19T09:00:00.000Z',
  updatedBy: 'Rita',
  rev: 2,
};
const ACTIVE = { id: 'p1', status: 'active' as const };

beforeEach(() => {
  server.team = true;
  server.caps = {};
  server.calls = [];
  server.records = [SWOT];
});

describe('lecture des analyses et droit d’écrire, sans appel pour voir', () => {
  it('lecteur : la liste est lue, l’écriture n’est pas offerte, aucune méthode d’écriture appelée', async () => {
    server.caps = { 'analysis.list': 'granted', 'analysis.create': 'denied' };
    expect(await loadAnalyses(ACTIVE, false)).toEqual({ records: [SWOT], canWrite: false });
    expect(server.calls.filter((m) => m.startsWith('analysis.'))).toEqual(['analysis.list']);
  });

  it('sans droit de lire (ou droit partiel) : aucun appel `analysis.list`, donc aucun refus inscrit', async () => {
    for (const d of ['denied', 'partial'] as const) {
      server.calls = [];
      server.caps = { 'analysis.list': d, 'analysis.create': 'granted' };
      expect(await loadAnalyses(ACTIVE, false)).toEqual({ records: null, canWrite: false });
      expect(server.calls.filter((m) => m.startsWith('analysis.'))).toEqual([]);
    }
  });

  it('rédacteur : écriture offerte sur un projet actif ; jamais sur un projet clos, une copie ou une copie rendue', async () => {
    server.caps = { 'analysis.list': 'granted', 'analysis.create': 'granted' };
    expect((await loadAnalyses(ACTIVE, true)).canWrite).toBe(true);
    expect((await loadAnalyses({ id: 'p1', status: 'closed' }, false)).canWrite).toBe(false);
    expect((await loadAnalyses({ ...ACTIVE, copy: true }, false)).canWrite).toBe(false);
    expect((await loadAnalyses({ ...ACTIVE, handedBack: { to: 'Paul', at: '2026-11-04T08:00:00.000Z' } }, false)).canWrite).toBe(false);
  });

  it('hors équipe : tout est permis par l’aperçu (le noyau juge chaque appel)', async () => {
    server.team = false;
    expect(await loadAnalyses(ACTIVE, false)).toEqual({ records: [SWOT], canWrite: true });
  });

  it('garde de source : la liste passe par `callIfAllowed`, le droit par `permissionFor` ; aucun `call(` direct', () => {
    expect(dataSource).toMatch(/callIfAllowed\('analysis\.list'/);
    expect(dataSource).toMatch(/permissionFor\('analysis\.create'/);
    expect(dataSource).not.toMatch(/\bcall\(/);
  });
});

const ctx = (project: Record<string, unknown> = ACTIVE) => ({ project, method: {}, items: [] }) as never;

describe('rendu de l’onglet selon les droits', () => {
  it('lecture seule : la phrase est dite, aucun bouton « Créer », aucun champ', () => {
    screen.view = { records: [SWOT], canWrite: false };
    const html = renderToStaticMarkup(createElement(AnalysesTab, { ctx: ctx() }));
    expect(html).toContain(ANALYSES_READ_ONLY);
    expect(html).not.toContain('Créer');
    expect(html).not.toMatch(/<select|<input(?![^>]*type="checkbox")/);
  });

  it('sans droit de lire : seule la phrase est rendue', () => {
    screen.view = { records: null, canWrite: false };
    const html = renderToStaticMarkup(createElement(AnalysesTab, { ctx: ctx() }));
    expect(html).toContain(ANALYSES_NO_READ);
    expect(html).not.toContain('<button');
  });

  it('avec droit : « Nouvelle analyse » offre les sortes livrées (SWOT, Pareto, Ishikawa, matrice de décision, dossier d’opportunité)', () => {
    screen.view = { records: [], canWrite: true };
    const html = renderToStaticMarkup(createElement(AnalysesTab, { ctx: ctx() }));
    expect(html).toContain('Nouvelle analyse');
    // Étape 3 : le dossier d'opportunité est offert.
    for (const k of ['swot', 'pareto', 'ishikawa', 'decision_matrix', 'opportunity']) expect(html).toContain(`<option value="${k}"`);
  });

  it('éditeur SWOT en lecture : contenu lisible, aucun bouton ni champ', () => {
    const html = renderToStaticMarkup(createElement(AnalysisEditor, { ctx: ctx(), record: SWOT, canWrite: false }));
    for (const t of ['Forces', 'Faiblesses', 'Opportunités', 'Menaces', 'Équipe motivée', 'Subvention', 'Retard', 'Rien d’écrit.']) expect(html).toContain(t);
    expect(html).not.toContain('<button');
    expect(html).not.toContain('<input');
  });

  it('éditeur de la matrice sans droit d’écrire : notes et score lisibles, phrase de l’aide ; aucun bouton, champ ni liste', () => {
    const matrix: AnalysisRecord = {
      ...SWOT,
      id: 'a2',
      kind: 'decision_matrix',
      title: 'Choix',
      data: { criteria: [{ id: 'c1', label: 'Coût', weight: 2, direction: 'higher_worse' }], options: [{ id: 'o1', label: 'A', scores: { c1: 1 } }] },
    };
    const html = renderToStaticMarkup(createElement(AnalysisEditor, { ctx: ctx(), record: matrix, canWrite: false }));
    expect(html).toContain('Ce score aide à comparer ; il ne décide pas.');
    expect(html).toContain('100 %');
    expect(html).not.toMatch(/<button|<input|<select/);
    expect(server.calls).toEqual([]);
  });

  it('éditeur SWOT avec droit : champs, « Enregistrer » et « Archiver » ; archivée : « Restaurer » seul, sans champ', () => {
    const html = renderToStaticMarkup(createElement(AnalysisEditor, { ctx: ctx(), record: SWOT, canWrite: true }));
    expect(html).toContain('Enregistrer');
    expect(html).toContain('Archiver');
    expect(html).toContain('aria-label="Forces, ligne 1"');
    const archived = renderToStaticMarkup(createElement(AnalysisEditor, { ctx: ctx(), record: { ...SWOT, archived: true, archivedAt: SWOT.updatedAt, archivedBy: 'Rita' }, canWrite: true }));
    expect(archived).toContain('Restaurer');
    expect(archived).not.toContain('Enregistrer');
    expect(archived).not.toContain('<input');
  });
});
