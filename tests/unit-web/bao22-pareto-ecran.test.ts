/**
 * BAO-22 (D-259), étape 2 — écrans Pareto et Ishikawa : modèle du graphique (enveloppe commune BAO-6, pour cent seulement tant
 * que BAO-19 n'a pas ajouté la courbe), tableau du résultat, lecture seule sans bouton ni champ, cartes archivées lues par
 * `callIfAllowed` seulement (aucun appel « pour voir »), comptage depuis `ctx.items`. Rendus réels (`react-dom/server`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computePareto } from '../../src/core/analyses/pareto';

type Decision = 'granted' | 'denied' | 'partial';
const server: { caps: Record<string, Decision>; calls: string[] } = { caps: {}, calls: [] };
vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: (method: string) => {
      server.calls.push(method);
      if (method === 'access.status') return Promise.resolve({ team: true, currentAccount: { id: 'acc-1' } });
      if (method === 'access.myPermissions')
        return Promise.resolve({ account: { id: 'acc-1' }, capabilities: Object.entries(server.caps).map(([m, decision]) => ({ method: m, decision })) });
      if (method === 'board.getArchive')
        return Promise.resolve({ projectId: 'p1', viewKey: null, cards: [{ itemId: 'c1', archivedAt: 'x', archivedBy: 'R', columnId: null }], columns: [{ columnId: 'k', archivedAt: 'x', archivedBy: 'R', cardIds: ['c2', 'c3'] }], intakeColumnId: null });
      return Promise.reject(new Error(`appel inattendu : ${method}`));
    },
    toApiError: (e: unknown) => e,
  }),
);
vi.mock('../../src/renderer/components/chart/Chart', () => ({ Chart: ({ name }: { name: string }) => createElement('figure', { 'data-chart': name }) }));

const { loadArchivedIds } = await import('../../src/renderer/features/analyses/data');
const { paretoChartModel } = await import('../../src/renderer/features/analyses/pareto-chart');
const { ParetoContent } = await import('../../src/renderer/features/analyses/ParetoContent');
const { IshikawaContent } = await import('../../src/renderer/features/analyses/IshikawaContent');
const { cleanIshikawa, cleanPareto, percentText } = await import('../../src/renderer/features/analyses/analyses-text');
const paretoSource = (await import('../../src/renderer/features/analyses/ParetoContent.tsx?raw')).default;

beforeEach(() => {
  server.caps = {};
  server.calls = [];
});

describe('cartes archivées : lues seulement si le droit est acquis', () => {
  it('droit refusé ou partiel : `null`, aucun appel `board.getArchive`', async () => {
    for (const d of ['denied', 'partial'] as const) {
      server.calls = [];
      server.caps = { 'board.getArchive': d };
      expect(await loadArchivedIds('p1')).toBeNull();
      expect(server.calls).not.toContain('board.getArchive');
    }
  });
  it('droit acquis : cartes archivées une à une et cartes des colonnes archivées', async () => {
    server.caps = { 'board.getArchive': 'granted' };
    expect([...(await loadArchivedIds('p1'))!].sort()).toEqual(['c1', 'c2', 'c3']);
  });
  it('garde de source : le comptage lit `ctx.items` et les cartes archivées par `loadArchivedIds`, aucun `call(` direct', () => {
    expect(paretoSource).toMatch(/countParetoFromItems\(ctx\.method\.definition, ctx\.items,/);
    expect(paretoSource).toMatch(/await loadArchivedIds\(ctx\.project\.id\)/);
    expect(paretoSource).not.toMatch(/\bcall\(/);
  });
});

describe('graphique de Pareto par l’enveloppe commune', () => {
  it('part et part cumulée en pour cent, repère à 80, égalités en remarque ; aucune unité ni forme nouvelle', () => {
    const model = paretoChartModel('Pareto', computePareto([{ label: 'A', count: 2 }, { label: 'B', count: 1 }, { label: 'C', count: 1 }]));
    expect(model.categories).toEqual(['A', 'B', 'C']);
    expect(model.unit).toEqual({ kind: 'percent' });
    expect(model.series.map((s) => [s.label, s.values])).toEqual([
      ['Part', [50, 25, 25]],
      ['Part cumulée', [50, 75, 100]],
    ]);
    expect(model.marker).toEqual({ label: 'Repère 80 %', value: 80 });
    expect(model.notes).toEqual([null, 'à égalité', 'à égalité']);
  });
  it('pour cent écrit avec une virgule ; absent : « — »', () => {
    expect([percentText(33.3), percentText(100), percentText(null)]).toEqual(['33,3 %', '100 %', '—']);
  });
});

const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: { objectTypes: [] } }, items: [] } as never;

describe('rendus', () => {
  it('Pareto en lecture : tableau trié avec le repère, origine du comptage, graphique ; aucun bouton ni champ', () => {
    const data = {
      source: { typeKey: 'action', typeLabel: 'Actions', fieldKey: 'priorite', fieldLabel: 'Priorité', countedAt: '2026-11-19T10:00:00.000Z' },
      categories: [{ label: 'Basse', count: 1 }, { label: 'Haute', count: 3 }, { label: 'Normale', count: 1 }],
    };
    const html = renderToStaticMarkup(createElement(ParetoContent, { data, editable: false, onChange: () => undefined, ctx }));
    expect(html).toContain('Compté le 19/11/2026 depuis Actions, champ « Priorité »');
    expect(html).toContain('sans le filtre des vues');
    expect(html.indexOf('>Haute<')).toBeLessThan(html.indexOf('>Basse<'));
    expect(html).toContain('60 %');
    expect(html).toContain('80 % atteint');
    expect(html).toContain('à égalité');
    expect(html).toContain('data-chart="pareto"');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<select');
  });
  it('Pareto modifiable sans champ à options dans la méthode : la saisie à la main est dite', () => {
    const html = renderToStaticMarkup(createElement(ParetoContent, { data: { source: null, categories: [] }, editable: true, onChange: () => undefined, ctx }));
    expect(html).toContain('aucun champ à options');
    expect(html).toContain('Ajouter une catégorie');
    expect(html).not.toContain('data-chart="pareto"');
  });
  it('Ishikawa en lecture : effet et tableau famille × causes ; aucun bouton ni champ', () => {
    const data = { effect: 'Retards de livraison', families: [{ label: 'Méthodes', causes: ['Procédure floue'] }, { label: 'Milieu', causes: [] }] };
    const html = renderToStaticMarkup(createElement(IshikawaContent, { data, editable: false, onChange: () => undefined }));
    for (const t of ['Retards de livraison', 'Méthodes', 'Procédure floue', 'Milieu', 'Aucune cause écrite.']) expect(html).toContain(t);
    expect(html).toContain('<table');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('<input');
  });
  it('Ishikawa modifiable : champs nommés pour chaque famille et cause', () => {
    const html = renderToStaticMarkup(createElement(IshikawaContent, { data: { effect: '', families: [{ label: 'Méthodes', causes: ['A'] }] }, editable: true, onChange: () => undefined }));
    expect(html).toContain('aria-label="Nom de la famille 1"');
    expect(html).toContain('aria-label="Méthodes, cause 1"');
    expect(html).toContain('Ajouter une famille');
  });
});

describe('préparation avant l’envoi', () => {
  it('Pareto : libellés rognés, lignes vides à zéro retirées ; Ishikawa : causes vides retirées, famille vide retirée', () => {
    expect(cleanPareto({ source: null, categories: [{ label: ' A ', count: 2 }, { label: '', count: 0 }, { label: '', count: 3 }] })).toEqual({
      source: null,
      categories: [{ label: 'A', count: 2 }, { label: '', count: 3 }],
    });
    expect(cleanIshikawa({ effect: ' E ', families: [{ label: ' M ', causes: [' x ', ' '] }, { label: '', causes: [] }, { label: '', causes: ['y'] }] })).toEqual({
      effect: 'E',
      families: [{ label: 'M', causes: ['x'] }, { label: '', causes: ['y'] }],
    });
  });
});
