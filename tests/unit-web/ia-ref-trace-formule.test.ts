/**
 * IA-REF (UC-41) — tableau « Envois » de l'aide « Formule proposée par l'assistant » du Studio : mêmes colonnes que
 * celui de l'onglet Assistants, dit « envois faits depuis ce poste », sans contenu ; la lecture passe par
 * `callIfAllowed` (espace individuel, D-313 : la lecture part toujours).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FormulaRun } from '../../src/core/contracts/api/assistantFill';

const calls: [string, unknown][] = [];
let broken = false;
const RUNS: FormulaRun[] = [
  { id: 'r3', configId: 'c1', configLabel: 'IA en ligne', model: 'modele-a', destination: 'ia.example:443', at: '2026-11-19T10:03:00.000Z', byName: 'Camille', sentChars: 812, outcome: 'failed', errorKind: 'server' },
  { id: 'r2', configId: 'c1', configLabel: 'IA en ligne', model: 'modele-a', destination: 'ia.example:443', at: '2026-11-19T10:02:00.000Z', byName: 'Camille', sentChars: 640, outcome: 'unreadable', errorKind: 'invalid_response' },
  { id: 'r1', configId: 'c2', configLabel: 'IA du poste', model: 'modele-b', destination: 'ce poste (127.0.0.1:1234)', at: '2026-11-19T10:01:00.000Z', byName: 'Léa', sentChars: 501, outcome: 'proposed', errorKind: null },
];

vi.mock('../../src/renderer/api/client', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...(await import('../helpers/client-pin-mock')).withPinned({
    call: vi.fn(async (method: string, params?: unknown) => {
      calls.push([method, params]);
      if (method === 'assistantFill.formulaRuns') {
        if (broken) throw new Error('lecture impossible');
        return RUNS;
      }
      throw new Error(`appel inattendu : ${method}`);
    }),
  }),
}));

const { FormulaRunsTable, readFormulaRuns } = await import('../../src/renderer/features/providers/FormulaByAssistant');
const { FORMULA_RUNS_INTRO, FORMULA_RUNS_TITLE, FORMULA_RUNS_UNREADABLE, formulaRunOutcome } = await import('../../src/renderer/features/providers/anonymize-texts');

beforeEach(() => {
  calls.length = 0;
  broken = false;
});

describe('lecture des envois de demandes de formule', () => {
  it('espace individuel : un appel à `assistantFill.formulaRuns`, sans lire aucun droit', async () => {
    expect(await readFormulaRuns()).toEqual(RUNS);
    expect(calls.map((c) => c[0])).toEqual(['assistantFill.formulaRuns']);
  });
});

describe('relance 1 : erreur de lecture', () => {
  const html = (runs: FormulaRun[] | null | 'unreadable') => renderToStaticMarkup(createElement(FormulaRunsTable, { runs }));

  it('la lecture échoue : « unreadable », et le tableau dit une phrase courte sous son titre', async () => {
    broken = true;
    expect(await readFormulaRuns()).toBe('unreadable');
    expect(calls.map((c) => c[0])).toContain('assistantFill.formulaRuns');
    const markup = html('unreadable');
    expect(markup).toContain('>Envois<');
    expect(FORMULA_RUNS_UNREADABLE).toBe('Les envois n’ont pas pu être lus.');
    expect(markup).toContain(`<p class="providers-error small">${FORMULA_RUNS_UNREADABLE}</p>`);
    expect(markup).not.toContain('<table');
    expect(markup).not.toContain('Aucun envoi.');
  });

});

describe('tableau « Envois » du Studio', () => {
  const html = (runs: FormulaRun[] | null) => renderToStaticMarkup(createElement(FormulaRunsTable, { runs }));

  it('mêmes colonnes que l’onglet Assistants ; dit « envois faits depuis ce poste » ; une ligne par envoi, la plus récente d’abord', () => {
    const markup = html(RUNS);
    expect(FORMULA_RUNS_TITLE).toBe('Envois');
    expect(markup).toContain('>Envois<');
    expect(FORMULA_RUNS_INTRO).toContain('envois faits depuis ce poste');
    expect(markup).toContain(FORMULA_RUNS_INTRO);
    expect([...markup.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1])).toEqual(['Date', 'Connexion', 'Destination', 'Envoyé', 'Résultat']);
    expect(markup).toContain('class="table providers-table"');
    expect([...markup.matchAll(/data-formula-run="([^"]+)"/g)].map((m) => m[1])).toEqual(['failed', 'unreadable', 'proposed']);
    expect(markup).toContain('· Camille');
    expect(markup).toContain('IA en ligne (modele-a)');
    expect(markup).toContain('ce poste (127.0.0.1:1234)');
    expect(markup).toContain('812 caractères');
  });

  it('issue de chaque envoi : formule proposée, réponse illisible, échec et son genre', () => {
    expect(formulaRunOutcome(RUNS[2]!)).toBe('Formule proposée');
    expect(formulaRunOutcome(RUNS[1]!)).toBe('Réponse illisible : aucune formule proposée');
    expect(formulaRunOutcome(RUNS[0]!)).toMatch(/^Échec : /);
    expect(formulaRunOutcome({ ...RUNS[0]!, errorKind: 'bad_request' })).not.toBe(formulaRunOutcome(RUNS[0]!));
    const markup = html(RUNS);
    expect(markup).toContain('Formule proposée');
    expect(markup).toContain('<span class="providers-error">Échec : ');
  });

  it('aucun envoi : dit ; compte sans le droit de les lire : rien n’est affiché', () => {
    expect(html([])).toContain('Aucun envoi.');
    expect(html(null)).toBe('');
  });
});
