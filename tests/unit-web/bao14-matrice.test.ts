/**
 * BAO-14 étape 3 — matrice de traçabilité à l'écran : tableau accessible (légende résumée, en-têtes de colonne, de ligne et de
 * groupe), exigence sans test et test sans exigence signalés, dernier résultat écrit en toutes lettres.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { traceabilityMatrix } from '../../src/core/quality/traceability';
import { matrixSummary, ORPHANS_TITLE, TraceabilityMatrix, UNTESTED_TEXT } from '../../src/renderer/features/quality/TraceabilityMatrix';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;
const items = [
  item('e1', 'exigence', 'validee', {}, { ref: 'EX-1' }),
  item('e2', 'exigence', 'validee', {}, { ref: 'EX-2' }),
  item('t1', 'cas_test', 'en_echec', { exigence: 'e1' }, { ref: 'CT-1' }),
  item('t2', 'cas_test', 'reussi', { exigence: 'e1' }, { ref: 'CT-2' }),
  item('t3', 'cas_test', 'a_executer', {}, { ref: 'CT-3' }),
];
const html = renderToStaticMarkup(createElement(TraceabilityMatrix, { ctx: { openItem: () => undefined }, def, config, items, links: [] }));

describe('matrice à l’écran', () => {
  it('tableau accessible : légende résumée, en-têtes de colonne, de groupe et de ligne', () => {
    const summary = matrixSummary(traceabilityMatrix(def, config, items));
    expect(summary).toBe('2 exigences ; 1 exigence sans cas de test ; 1 cas de test sans exigence.');
    expect(html).toContain(`<caption class="sr-only">Matrice de traçabilité : ${summary}</caption>`);
    expect(html.match(/<th scope="col">/g)).toHaveLength(6);
    expect(html).toMatch(/scope="rowgroup" rowspan="2"/i);
    expect(html.match(/<th scope="row">/g)).toHaveLength(2);
  });

  it('exigence sans test et test sans exigence signalés ; résultats écrits', () => {
    expect(html).toMatch(/data-requirement="EX-2" data-untested="true"/);
    expect(html).toContain(UNTESTED_TEXT);
    expect(html).toContain(ORPHANS_TITLE);
    expect(html).toMatch(/data-test="CT-3"/);
    expect(html).toMatch(/data-outcome="failed"><span class="badge badge-danger">En échec</);
    expect(html).toMatch(/data-outcome="passed"><span class="badge badge-success">Réussi</);
  });
});
