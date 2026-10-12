/**
 * MC34-M-3, règle 1 : un refus au rejeu reçu (opération acceptée au point, non appliquée ici) est signalé en tête du
 * journal (divergence visible), jamais ignoré. Rendu par `react-dom/server` (environnement `node`) ; le parcours réel
 * (refus consigné, compté, présenté) est vérifié par `tests/integration/sync-source-rejeu.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ReceivedDivergence } from '../../src/renderer/features/sync/ReceivedDivergence';

describe('MC34-M-3 : écart avec le point visible', () => {
  it('aucun refus : rien ; refus : avertissement avec chaque opération et son motif', () => {
    expect(renderToStaticMarkup(createElement(ReceivedDivergence, { failed: [] }))).toBe('');
    const html = renderToStaticMarkup(
      createElement(ReceivedDivergence, {
        failed: [{ id: 'o1', method: 'items.create', accountName: 'Camille', accountId: 'acc-1', pointSeq: 7, error: { code: 'CONFLICT', message: 'Refus du module.' } }],
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Écart avec le point');
    expect(html).toContain('1 opération(s) acceptée(s) au point n’ont pas pu être appliquées sur ce poste');
    expect(html).toContain('items.create — Camille (numéro 7 au point) : Refus du module.');
  });
});
