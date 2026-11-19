/**
 * BAO-19, relance 1 — `pointsText` (onglet « Suivi des sprints ») réutilise `valueText` du modèle commun des graphiques (unité
 * `count`) : une seule mise en forme des quantités, la même dans les phrases, les tableaux et les graphiques.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/renderer/components/chart/model', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/components/chart/model')>();
  return { ...real, valueText: vi.fn(real.valueText) };
});

const model = await import('../../src/renderer/components/chart/model');
const { pointsText } = await import('../../src/renderer/features/agile/agile-texts');

describe('pointsText', () => {
  it('passe par valueText avec l’unité count de la méthode ; rendu inchangé', () => {
    expect(pointsText(1234.5, 'points')).toBe(model.valueText({ kind: 'count', label: 'points' }, 1234.5));
    vi.mocked(model.valueText).mockClear();
    expect(pointsText(8, 'jours')).toBe('8 jours');
    expect(model.valueText).toHaveBeenCalledWith({ kind: 'count', label: 'jours' }, 8);
  });
});
