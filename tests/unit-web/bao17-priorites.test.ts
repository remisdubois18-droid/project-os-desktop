/**
 * BAO-17 (D-259), étape 2 — onglet « Priorités » rendu par `react-dom/server` : la phrase « Aide à la décision : ce
 * classement ne change rien aux projets. » dans **chaque** état (chargement, erreur, droit refusé, vide, données) ;
 * aucun critère : explication de l'ajout (ou à qui le demander) ; lecture seule dite ; note modifiable seulement pour un
 * projet permis ; « Score incomplet (1 critère sur 2 noté) », « Notes non lues », « 2e ex aequo » ; graphique en pour
 * cent du score maximal (BAO-6), score absent jamais dessiné comme 0.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PortfolioCriterion, PortfolioPriorities, PortfolioPriorityRow } from '../../src/core/contracts/api/portfolio';
import { ApiError } from '../../src/renderer/api/client';
import { PrioritiesBody, type PrioritiesActions, type PrioritiesState } from '../../src/renderer/features/portfolio/priorities/PrioritiesPanel';
import { DECISION_NOTICE, orderedRows, rankText, scoreChartModel, scoreText } from '../../src/renderer/features/portfolio/priorities/model';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const crit = (id: string, name: string, over: Partial<PortfolioCriterion> = {}): PortfolioCriterion => ({
  id,
  name,
  weight: 3,
  direction: 'higher_better',
  position: 0,
  archivedAt: null,
  archivedBy: null,
  createdAt: '2026-11-19T10:00:00Z',
  createdBy: 'Lou',
  updatedAt: '2026-11-19T10:00:00Z',
  updatedBy: 'Lou',
  ...over,
});
const row = (over: Partial<PortfolioPriorityRow>): PortfolioPriorityRow => ({
  projectId: 'p-a',
  code: null,
  name: 'Alpha',
  status: 'active',
  state: 'complete',
  scores: { c1: 5, c2: 1 },
  score: 100,
  rated: 2,
  total: 2,
  rank: 1,
  tied: false,
  detail: [
    { criterionId: 'c1', score: 5, value: 1, contribution: 75 },
    { criterionId: 'c2', score: 1, value: 1, contribution: 25 },
  ],
  ...over,
});
const data = (rows: PortfolioPriorityRow[], criteria: PortfolioCriterion[] = [crit('c1', 'Valeur'), crit('c2', 'Risque', { weight: 1, direction: 'higher_worse', position: 1 }), crit('c3', 'Ancien', { archivedAt: '2026-11-19T11:00:00Z' })]): PortfolioPriorities => ({
  includeClosed: false,
  criteria,
  rows,
  bounds: { score: { min: 1, max: 5 }, weight: { min: 1, max: 10 } },
  maxActiveCriteria: 20,
  excluded: { count: 0 },
  rules: ['Règle.'],
});
const ROWS = [
  row({}),
  row({ projectId: 'p-b', name: 'Beta', scores: { c1: 3, c2: 5 }, score: 37.5, rank: 2, tied: true }),
  row({ projectId: 'p-g', name: 'Gamma', state: 'incomplete', scores: { c1: 4 }, score: null, rated: 1, rank: null }),
  row({ projectId: 'p-t', name: 'Travaux', state: 'not_read', scores: {}, score: null, rated: 0, rank: null, detail: [] }),
  row({ projectId: 'p-d', name: 'Delta', scores: { c1: 3, c2: 5 }, score: 37.5, rank: 2, tied: true }),
];
const actions: PrioritiesActions = { onOpen: () => undefined, onSaveCriterion: async () => undefined, onArchive: async () => undefined, onScore: async () => undefined };
const render = (state: PrioritiesState) => renderToStaticMarkup(createElement(NavigationContext.Provider, { value: { route: { kind: 'projects' }, navigate: () => undefined } }, createElement(PrioritiesBody, { state, actions })));
const ok = (d: PortfolioPriorities, canEditCriteria: boolean, writable: string[]): PrioritiesState => ({ kind: 'data', value: { data: d, canEditCriteria, writable: new Set(writable) } });

describe('BAO-17 — onglet « Priorités » : la phrase d’aide toujours visible, états', () => {
  it.each([
    ['chargement', { kind: 'loading' } as PrioritiesState, 'role="status"'],
    ['erreur', { kind: 'error', error: new ApiError('INTERNAL', 'Lecture impossible.') } as PrioritiesState, 'Lecture impossible.'],
    ['droit refusé', { kind: 'refused' } as PrioritiesState, 'Les priorités du portefeuille ne peuvent pas être lues'],
    ['vide', ok(data([]), true, []), 'data-priorities="vide"'],
    ['données', ok(data(ROWS), true, ['p-a']), 'data-priorities="tableau"'],
  ])('%s', (_, state, marker) => {
    const html = render(state);
    expect(html).toContain(DECISION_NOTICE);
    expect(html).toContain(marker);
  });

  it('aucun critère : comment en ajouter un (droit d’écrire) ; à qui le demander (sans le droit)', () => {
    const editable = render(ok(data([row({ state: 'no_criteria', score: null, rank: null, rated: 0, total: 0, scores: {}, detail: [] })], []), true, ['p-a']));
    expect(editable).toContain('data-priorities="sans-critere"');
    expect(editable).toContain('Ajoutez un critère ci-dessous');
    expect(editable).toContain('Ajouter le critère');
    const readOnly = render(ok(data([], []), false, []));
    expect(readOnly).toContain('Une personne qui peut modifier le portefeuille peut en ajouter.');
    expect(readOnly).not.toContain('Ajouter le critère');
    expect(readOnly).toContain('data-priorities="lecture-seule"');
  });
});

describe('BAO-17 — onglet « Priorités » : tableau', () => {
  it('note modifiable au clavier seulement pour un projet permis ; textes du score et du rang ; critères mis de côté à part', () => {
    const html = render(ok(data(ROWS), true, ['p-a']));
    expect(html.match(/<select aria-label="Note de /g)).toHaveLength(2); // Alpha : deux critères actifs
    expect(html).toContain('aria-label="Note de Alpha pour « Valeur »"');
    expect(html).not.toContain('aria-label="Note de Beta');
    expect(html).toContain('Score incomplet (1 critère sur 2 noté)');
    expect(html).toContain('Notes non lues');
    expect(html).toContain('2e ex aequo');
    expect(html).toContain('100 %');
    expect(html).toContain('1 critère mis de côté');
    expect(html).toContain('Remettre');
    expect(html).not.toContain('data-priorities="lecture-seule"');
    // Ordre : rang proposé (Alpha, Beta, Delta), puis sans rang (Gamma, Travaux).
    expect([...html.matchAll(/data-priority-row="([^"]+)"/g)].map((m) => m[1])).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma', 'Travaux']);
  });

  it('textes purs : rang, score, ordre', () => {
    expect([rankText({ rank: 1, tied: false }), rankText({ rank: 1, tied: true }), rankText({ rank: 3, tied: false }), rankText({ rank: null, tied: false })]).toEqual(['1er', '1er ex aequo', '3e', '—']);
    expect(scoreText(row({ state: 'incomplete', rated: 3, total: 5, score: null }))).toBe('Score incomplet (3 critères sur 5 notés)');
    expect(scoreText(row({ score: 62.5 }))).toBe('63 %');
    expect(orderedRows(ROWS).map((r) => r.name)).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma', 'Travaux']);
  });

  it('graphique : pour cent du score maximal, score absent jamais 0 et dit', () => {
    const m = scoreChartModel(orderedRows(ROWS));
    expect(m.unit).toEqual({ kind: 'percent' });
    expect(m.series[0]!.values).toEqual([100, 37.5, 37.5, null, null]);
    expect(m.missing).toEqual([null, null, null, 'Score incomplet (1 critère sur 2 noté)', 'Notes non lues']);
  });
});
