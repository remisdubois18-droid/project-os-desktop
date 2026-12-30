/** D-870 : la page « Recette » ne se dit vide que si elle l'est, et ne nomme que ce que la méthode suit. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { phasesMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { qualityOverview } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { matrixShown } from '../../src/core/quality/traceability';
import { nothingText, recetteCreateTypes, RecetteView } from '../../src/renderer/features/quality/RecetteTab';
import { item } from '../fixtures/bao14/items';

const cycleV = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v' && e.definition.version === '2.6.0')!.definition;
const cfg = (d: typeof cycleV) => resolveQualityConfig(d).config!;
const page = (def: typeof cycleV, items: Item[]) =>
  renderToStaticMarkup(
    createElement(RecetteView, {
      ctx: { openItem: () => undefined, items, project: { id: 'p1', name: 'P', status: 'active' } as Project },
      def,
      config: cfg(def),
      overview: qualityOverview(def, cfg(def), items),
      decisions: [],
      links: [],
    } as never),
  );

describe('D-870 — page « Recette »', () => {
  it('Cycle en V sans rien : la phrase ne parle pas de campagnes, que cette méthode n’a pas, et propose l’exigence', () => {
    const html = page(cycleV, []);
    expect(html).toContain('Aucune anomalie ouverte ni réserve pour l’instant');
    expect(html).not.toMatch(/campagne/i);
    expect(recetteCreateTypes(cycleV)).toContain('exigence');
  });

  it.each([
    ['une exigence', item('E1', 'exigence', 'proposee')],
    ['un cas de test réussi', item('T1', 'cas_test', 'reussi')],
  ])('Cycle en V avec %s : la matrice, plus de page vide', (_n, x) => {
    const html = page(cycleV, [x]);
    expect(html).not.toContain('data-quality="vide"');
    expect(html).toContain('data-quality="matrice"');
  });

  it('D-1289 : la campagne se crée d’ici, puis ce que la page liste, selon la méthode ; la page n’a plus de bouton à elle', () => {
    expect(recetteCreateTypes(phasesMethod)).toEqual(['campagne', 'cas_de_test', 'exigence', 'reserve', 'anomalie']);
    expect(recetteCreateTypes(cycleV)).toEqual(['cas_test', 'exigence', 'reserve', 'anomalie']);
    expect(page(cycleV, [item('E1', 'exigence', 'proposee')])).not.toContain('+ Exigence<');
  });

  it('sans exigence, le résumé ne dit pas « toutes ont un cas de test »', () => {
    const html = page(cycleV, [item('T1', 'cas_test', 'reussi')]);
    expect(html).toContain('Aucune exigence ; 1 cas de test sans exigence.');
  });

  it('Méthode par phases : la matrice attend une exigence ou un cas de test relié, une exigence à la corbeille ne compte pas', () => {
    const c = cfg(phasesMethod);
    expect(matrixShown(c, [item('T1', 'cas_de_test', 'pret')])).toBe(false);
    expect(matrixShown(c, [item('T1', 'cas_de_test', 'pret', { exigence: 'E1' })])).toBe(true);
    expect(matrixShown(c, [item('E1', 'exigence', 'proposee')])).toBe(true);
    expect(matrixShown(c, [{ ...item('E1', 'exigence', 'proposee'), deletedAt: '2027-01-01T00:00:00.000Z' }])).toBe(false);
  });

  it('la phrase nomme ce que la méthode suit', () => {
    const { campaigns, anomalies, reserves } = cfg(phasesMethod);
    expect(nothingText({ campaigns, anomalies, reserves } as never)).toBe('Aucune campagne, anomalie ouverte ni réserve pour l’instant');
    expect(nothingText({ reserves } as never)).toBe('Aucune réserve pour l’instant');
    expect(nothingText({} as never)).toBe('Rien à montrer pour l’instant');
  });
});
