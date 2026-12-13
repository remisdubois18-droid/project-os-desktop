/**
 * ANALYSES-DESSIN, étape AD-3 — matrice de décision dessinée, les deux formes au choix (décision du 2026-11-27).
 * Modèles purs (essai d'unité, placé ici parce que les modèles vivent dans les fichiers d'écran attribués) puis rendus réels
 * (`react-dom/server`) : barres égales aux scores de `weightedScores` ; option incomplète en « — », jamais 0 ; phrase de l'aide
 * visible ; grille teintée par la valeur de l'aide, inversée pour « plus haut = moins bien » ; note écrite dans chaque case ;
 * contraste du texte sur chaque teinte, clair et sombre.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MATRIX_SCORE_OPTIONS, scoreDecisionMatrix } from '../../src/core/analyses/decision-matrix';
import type { DecisionMatrixData } from '../../src/core/analyses/model';
import { weightedScores } from '../../src/core/domain/weighted-score';
import { cheminDe } from './chemin-fichier';

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({ call: (m: string) => Promise.reject(new Error(`appel inattendu : ${m}`)), toApiError: (e: unknown) => e }),
);
vi.mock('../../src/renderer/components/chart/Chart', () => ({
  Chart: ({ name, model }: { name: string; model: unknown }) => createElement('figure', { 'data-chart': name, 'data-model': JSON.stringify(model) }),
}));

const { matrixBarsModel, resultOrder } = await import('../../src/renderer/features/analyses/MatrixBars');
const { matrixGridModel, stepOf, GRID_STEPS, validatedMatrix } = await import('../../src/renderer/features/analyses/MatrixGrid');
const { DecisionMatrixContent } = await import('../../src/renderer/features/analyses/DecisionMatrixContent');
const { rememberChoice, resetAnalysisViewSession } = await import('../../src/renderer/features/analyses/AnalysisViewToggle');
const { MATRIX_AID_NOTE } = await import('../../src/renderer/features/analyses/analyses-text');
const { scoreChartModel } = await import('../../src/renderer/features/portfolio/priorities/model');

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

const DATA: DecisionMatrixData = {
  criteria: [
    { id: 'c1', label: 'Coût', weight: 3, direction: 'higher_worse' },
    { id: 'c2', label: 'Qualité', weight: 2, direction: 'higher_better' },
  ],
  options: [
    { id: 'o1', label: 'Logiciel A', scores: { c1: 2, c2: 5 } }, // 85
    { id: 'o2', label: 'Logiciel B', scores: { c1: 4, c2: 3 } }, // 35
    { id: 'o3', label: 'Logiciel C', scores: { c1: 1 } }, // incomplète
  ],
};
const label = (id: string) => DATA.options.find((o) => o.id === id)!.label;
const aid = weightedScores(
  { criteria: DATA.criteria.map((c) => ({ key: c.id, weight: c.weight, direction: c.direction })), rows: DATA.options.map((o) => ({ key: o.id, scores: o.scores })) },
  MATRIX_SCORE_OPTIONS,
);
const render = (data: DecisionMatrixData, editable = false) => renderToStaticMarkup(createElement(DecisionMatrixContent, { data, editable, onChange: () => undefined, ctx: {} as never }));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

beforeEach(() => resetAnalysisViewSession());

describe('AD-3 : barres des scores (modèle)', () => {
  it('une barre par option, valeur = score de `weightedScores` ; même forme que `scoreChartModel` (CH-12)', () => {
    const m = matrixBarsModel(scoreDecisionMatrix(DATA), label);
    expect(m.categories).toEqual(['Logiciel A', 'Logiciel B', 'Logiciel C']);
    const byKey = new Map(aid.rows.map((r) => [r.key, r.score]));
    expect(m.series[0]!.values).toEqual(['o1', 'o2', 'o3'].map((k) => byKey.get(k)));
    expect(m.series[0]!.values[0]).toBeCloseTo(85, 9);
    expect(m.unit).toEqual({ kind: 'percent' });
    expect(m.horizontal).toBe(true);
    const ref = scoreChartModel([]);
    expect(Object.keys(m).sort()).toEqual(Object.keys(ref).sort());
    expect(m.series[0]!.tone).toBe(ref.series[0]!.tone);
  });

  it('option incomplète : « — » (texte du tableau), jamais 0 ; état dit en remarque', () => {
    const m = matrixBarsModel(scoreDecisionMatrix(DATA), label);
    expect(m.series[0]!.values[2]).toBeNull();
    expect(m.missing).toEqual([null, null, '—']);
    expect(m.notes).toEqual(['Rang proposé : 1', 'Rang proposé : 2', 'Incomplète : 1 note sur 2']);
    expect(resultOrder(scoreDecisionMatrix(DATA)).map((r) => r.id)).toEqual(['o1', 'o2', 'o3']);
  });
});

describe('AD-3 : grille colorée (modèle)', () => {
  it('teinte = valeur de l’aide (`detail[].value`), inversée pour « plus haut = moins bien » ; note gardée', () => {
    const g = matrixGridModel(DATA);
    expect(g.columns.map((c) => c.direction)).toEqual(['plus haut = moins bien', 'plus haut = mieux']);
    const a = g.rows[0]!.cells;
    // Coût 2 (plus haut = moins bien) : 1 − (2 − 1) / 4 = 0,75 → teinte 4 ; Qualité 5 : 1 → teinte 5.
    expect(a).toEqual([
      { criterionId: 'c1', score: 2, value: 0.75, step: 4 },
      { criterionId: 'c2', score: 5, value: 1, step: 5 },
    ]);
    for (const [i, row] of g.rows.entries()) for (const [k, cell] of row.cells.entries()) expect(cell.value).toBe(aid.rows[i]!.detail[k]!.value);
    // Note absente : case neutre.
    expect(g.rows[2]!.cells[1]).toEqual({ criterionId: 'c2', score: null, value: null, step: null });
    // Coût 4 (moins bien) plus clair que coût 2.
    expect(g.rows[1]!.cells[0]!.step).toBe(2);
    expect([0, 0.25, 0.5, 0.75, 1].map(stepOf)).toEqual([1, 2, 3, 4, GRID_STEPS]);
  });
});

describe('AD-3 : à l’écran', () => {
  it('par défaut : tableaux des notes et du score ; aucune barre ni grille', () => {
    const html = render(DATA);
    expect(html).toContain('data-matrice="notes"');
    expect(html).toContain('data-matrice="score"');
    expect(html).not.toContain('data-matrice="barres"');
    expect(html).not.toContain('data-matrice="grille"');
  });

  it('« Dessin », barres : graphique de l’enveloppe à la place du tableau du score ; phrase de l’aide visible ; notes gardées', () => {
    rememberChoice(null, { decision_matrix: 'drawing' });
    const html = render(DATA);
    expect(html).toContain('data-chart="matrice-scores"');
    expect(html).not.toContain('data-matrice="score"');
    expect(html).toContain('data-matrice="notes"');
    expect(html).toContain(`data-matrice="aide-barres"><strong>${MATRIX_AID_NOTE}</strong>`);
    const model = JSON.parse(/data-model="([^"]+)"/.exec(html)![1]!.replace(/&quot;/g, '"')) as { series: { values: (number | null)[] }[]; missing: (string | null)[] };
    expect(model.series[0]!.values[2]).toBeNull();
    expect(model.missing[2]).toBe('—');
  });

  it('« Dessin », grille : grille à la place du tableau des notes en lecture ; note et sens écrits ; « — » neutre', () => {
    rememberChoice(null, { decision_matrix: 'drawing', matrixDrawing: 'grid' });
    const html = render(DATA);
    expect(html).toContain('data-matrice="grille"');
    expect(html).not.toContain('data-matrice="notes"');
    expect(html).toContain('data-matrice="score"');
    const t = text(html);
    expect(t).toContain('Coût (poids 3, plus haut = moins bien)');
    expect(t).toContain('Logiciel A 2 5');
    expect(html).toContain('analyses-dessin-step-4" data-teinte="4">2</td>');
    expect(html).toContain('analyses-dessin-step-5" data-teinte="5">5</td>');
    expect(html).toContain('analyses-dessin-step-0" data-teinte="0">—</td>');
  });

  it('« Dessin » en saisie : les listes de notes restent ; la grille vient en plus', () => {
    rememberChoice(null, { decision_matrix: 'drawing', matrixDrawing: 'grid' });
    const html = render(DATA, true);
    expect(html).toContain('data-matrice="notes"');
    expect(html).toContain('data-matrice="grille"');
  });

  it('contenu refusé par le schéma strict : aucun dessin, phrase dite', () => {
    rememberChoice(null, { decision_matrix: 'drawing' });
    const bad: DecisionMatrixData = { ...DATA, criteria: [...DATA.criteria, { id: 'c3', label: 'Coût', weight: 1, direction: 'higher_better' }] };
    expect(validatedMatrix(bad)).toBeNull();
    const html = render(bad);
    expect(html).toContain('data-matrice="dessin-refuse"');
    expect(html).not.toContain('data-chart=');
  });
});

describe('AD-3 : jetons `--analysis-…` (clair et sombre)', () => {
  const css = fs.readFileSync(cheminDe(new URL('../../src/renderer/styles.css', import.meta.url)), 'utf8');
  const block = (start: string) => {
    const i = css.indexOf(start);
    return css.slice(i, css.indexOf('\n}', i));
  };
  const tokens = (b: string) => Object.fromEntries([...b.matchAll(/(--analysis-[a-z0-9-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x! + 0.05) / (y! + 0.05);
  };
  it.each([
    ['clair', ':root {'],
    ['sombre', ":root[data-theme='dark'] {"],
  ])('%s : texte ≥ 4,5 : 1 sur chaque teinte et sur la case neutre', (_n, start) => {
    const t = tokens(block(start));
    const names = ['--analysis-cell-empty', ...Array.from({ length: GRID_STEPS }, (_, i) => `--analysis-cell-${i + 1}`)];
    for (const n of names) {
      expect(t[n], n).toBeDefined();
      expect(ratio(t['--analysis-cell-text']!, t[n]!), n).toBeGreaterThanOrEqual(4.5);
    }
    // Teintes rangées : de la plus claire à la plus foncée en clair, à l'inverse en sombre (la plus contrastée = la meilleure).
    const l = names.slice(1).map((n) => lum(t[n]!));
    for (let i = 1; i < l.length; i++) expect(_n === 'clair' ? l[i]! < l[i - 1]! : l[i]! > l[i - 1]!).toBe(true);
  });
});
