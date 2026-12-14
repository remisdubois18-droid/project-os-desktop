/**
 * BAO-22 (reprise, CH-12) — source unique de la phrase « Ce score aide à comparer ; il ne décide pas. ». Elle est écrite dans
 * le noyau (`core/analyses/decision-matrix.ts`) et nulle part ailleurs entre guillemets de code ; l'écran de la matrice, les
 * barres et le HTML du dossier imprimé portent tous trois exactement `MATRIX_AID_NOTE` du noyau.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MATRIX_AID_NOTE, scoreDecisionMatrix } from '../../src/core/analyses/decision-matrix';
import type { DecisionMatrixData } from '../../src/core/analyses/model';
import { opportunityPrintDocument } from '../../src/core/analyses/opportunity-print';
import { printHtml } from '../../src/core/documents/print-html';
import { cheminDe } from './chemin-fichier';

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({ call: (m: string) => Promise.reject(new Error(`appel inattendu : ${m}`)), toApiError: (e: unknown) => e }),
);
vi.mock('../../src/renderer/components/chart/Chart', () => ({
  Chart: ({ name }: { name: string }) => createElement('figure', { 'data-chart': name }),
}));

const { DecisionMatrixContent } = await import('../../src/renderer/features/analyses/DecisionMatrixContent');
const { MatrixBars } = await import('../../src/renderer/features/analyses/MatrixBars');
const { rememberChoice, resetAnalysisViewSession } = await import('../../src/renderer/features/analyses/AnalysisViewToggle');

const nodeFs = 'node:fs';
const nodePath = 'node:path';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string, o: { recursive: true }): string[]; statSync(p: string): { isFile(): boolean } };
const path = (await import(nodePath)) as { join(...p: string[]): string };

const PHRASE = 'Ce score aide à comparer ; il ne décide pas.';
const DATA: DecisionMatrixData = {
  criteria: [
    { id: 'c1', label: 'Coût', weight: 3, direction: 'higher_worse' },
    { id: 'c2', label: 'Qualité', weight: 2, direction: 'higher_better' },
  ],
  options: [
    { id: 'o1', label: 'Logiciel A', scores: { c1: 2, c2: 5 } },
    { id: 'o2', label: 'Logiciel B', scores: { c1: 4, c2: 3 } },
  ],
};

describe('source unique de la phrase de l’aide', () => {
  it('la constante du noyau porte la phrase, point final compris', () => {
    expect(MATRIX_AID_NOTE).toBe(PHRASE);
  });

  it('Claire : l’écran de la matrice montre la phrase du noyau', () => {
    const html = renderToStaticMarkup(createElement(DecisionMatrixContent, { data: DATA, editable: false, onChange: () => undefined, ctx: {} as never }));
    expect(html).toContain(MATRIX_AID_NOTE);
  });

  it('Paul : les barres montrent la même phrase', () => {
    resetAnalysisViewSession();
    rememberChoice(null, { decision_matrix: 'drawing' });
    const html = renderToStaticMarkup(createElement(MatrixBars, { result: scoreDecisionMatrix(DATA), labelOf: (id: string) => id }));
    expect(html).toContain(`<strong>${MATRIX_AID_NOTE}</strong>`);
  });

  it('Marc : le HTML reçu par l’imprimeur pour le dossier citant la matrice contient la phrase du noyau', () => {
    const doc = opportunityPrintDocument({
      title: 'Dossier',
      archived: false,
      data: { context: '', options: '', risks: '', recommendation: '', matrixId: 'm1', currency: '€', investment: 1000, years: [{ gain: 600, cost: 0 }], rate: null },
      projectName: 'Projet',
      projectCode: null,
      matrix: { status: 'ok', title: 'Choix du progiciel', data: DATA },
      footer: 'pied',
    });
    expect(printHtml(doc)).toContain(MATRIX_AID_NOTE);
  });

  it('lecture des fichiers : la phrase n’est écrite entre guillemets de code que dans decision-matrix.ts', () => {
    const root = cheminDe(new URL('../../src', import.meta.url));
    const quoted = new RegExp(`['"\`]${PHRASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\`]`);
    const holders = fs
      .readdirSync(root, { recursive: true })
      .map((f) => String(f).replace(/\\/g, '/'))
      .filter((f) => /\.(ts|tsx|js|mjs)$/.test(f) && fs.statSync(path.join(root, f)).isFile())
      .filter((f) => quoted.test(fs.readFileSync(path.join(root, f), 'utf8')));
    expect(holders).toEqual(['core/analyses/decision-matrix.ts']);
  });
});
