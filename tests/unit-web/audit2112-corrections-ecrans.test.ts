/**
 * Vérification de l'audit du 21/12/2026, chantier « corrections d'écran » : bloc replié qui annonce ses alertes (V-19), transition en une
 * ligne (V-18), planning vidé par un filtre (V-21), pages vides sobres (V-20).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TransitionDef, WorkflowDef } from '../../src/core/contracts/method';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';

vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => ({}) }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }),
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { FoldAlerts } = await import('../../src/renderer/components/fold-alerts');
const { weatherAlertsOf } = await import('../../src/renderer/features/portfolio/PortfolioWeather');
const { transitionLine } = await import('../../src/renderer/features/studio/WorkflowsEditor');
const { followOpen } = await import('../../src/renderer/features/studio/Fold');
const { filterEmptiesPlanning } = await import('../../src/renderer/features/projects/views/FilterHidesAll');
const { ChangesTab } = await import('../../src/renderer/features/changes/ChangesTab');

describe('V-19 — alertes d’un bloc replié', () => {
  const html = (p: Parameters<typeof FoldAlerts>[0]) => renderToStaticMarkup(createElement(FoldAlerts, p));
  it('rien sans alerte ; le nombre et l’accord sinon', () => {
    expect(html({ count: 0 })).toBe('');
    expect(html({ count: 1 })).toMatch(/data-fold-alerts="1".*1\s+alerte</);
    expect(html({ count: 3, danger: true })).toMatch(/data-fold-alerts="3".*3\s+alertes</);
  });

  it('météo du portefeuille : seuls les projets montrés, hors « bon »', () => {
    const data = { weather: [{ projectId: 'a', weather: 'good' }, { projectId: 'b', weather: 'watch' }, { projectId: 'c', weather: 'bad' }] } as never;
    expect(weatherAlertsOf(['a', 'b'], data)).toEqual({ count: 1, danger: false });
    expect(weatherAlertsOf(['a', 'b', 'c'], data)).toEqual({ count: 2, danger: true });
    expect(weatherAlertsOf(['a'], undefined)).toEqual({ count: 0, danger: false });
  });
});

describe('V-18 — une transition repliée se lit en une ligne', () => {
  const workflow = { states: [{ key: 'a', label: 'À faire' }, { key: 'b', label: 'Terminé' }] } as unknown as WorkflowDef;
  it('départ, arrivée et ce qui la conditionne', () => {
    expect(transitionLine({ from: ['a'], to: 'b' } as unknown as TransitionDef, workflow)).toEqual({ title: 'À faire → Terminé', detail: undefined });
    const t = transitionLine({ from: '*', to: 'b', label: 'Clore', commentRequired: true, conditions: [{}] } as unknown as TransitionDef, workflow);
    expect(t.title).toBe('Tout statut → Terminé');
    expect(t.detail).toContain('« Clore »');
    expect(t.detail).toContain('commentaire obligatoire');
  });
});

describe('V-18 — le bloc ouvert suit son élément', () => {
  const [a, b, c] = [{ n: 'a' }, { n: 'b' }, { n: 'c' }];
  it('retrait, annulation, déplacement, modification sur place', () => {
    expect(followOpen([a, b, c], [b, c], [2])).toEqual([1]);
    expect(followOpen([b, c], [a, b, c], [1])).toEqual([2]); // retrait annulé : toujours « c »
    expect(followOpen([a, b, c], [a, c, b], [2])).toEqual([1]);
    expect(followOpen([a, b, c], [a, { n: 'b2' }, c], [1])).toEqual([1]);
    expect(followOpen([a, b], [a, b, c], [2])).toEqual([2]); // ajouté et ouvert du même geste
    expect(followOpen([a, b], [a, b], [2])).toEqual([]);
    expect(followOpen([a, b, c], [a, c], [1])).toEqual([]); // l'élément ouvert est retiré : le voisin reste replié
  });
});

describe('V-21 — planning vide à cause du filtre', () => {
  it('dit le filtre seulement s’il est la cause', () => {
    expect(filterEmptiesPlanning({ active: false, total: 3, kept: 3, hasDated: true })).toBe(false);
    expect(filterEmptiesPlanning({ active: true, total: 3, kept: 0, hasDated: true })).toBe(true);
    // Le filtre garde un élément sans date et cache les éléments datés : c'est encore lui.
    expect(filterEmptiesPlanning({ active: true, total: 3, kept: 1, hasDated: true })).toBe(true);
    // Rien n'a de date dans le projet : l'invitation à ajouter une date reste la bonne phrase.
    expect(filterEmptiesPlanning({ active: true, total: 3, kept: 1, hasDated: false })).toBe(false);
    expect(filterEmptiesPlanning({ active: true, total: 0, kept: 0, hasDated: false })).toBe(false);
  });
});

describe('V-20 — « Impacts et fins réelles » sans aucune demande', () => {
  const render = (items: unknown[]) =>
    renderToStaticMarkup(
      createElement(ToastProvider, null, createElement(ChangesTab, { ctx: { project: { id: 'p', name: 'P', status: 'active', rev: 1, fields: {} }, method: { definition: phasesMethod as MethodDefinition }, items, openItem: () => undefined, createItem: () => undefined } as never })),
    );
  it('une phrase et son geste ; les cumuls paraissent avec la première demande', () => {
    const empty = render([]);
    expect(empty).toContain('Aucune demande de changement dans ce projet.');
    expect(empty).toContain('Créer une demande de changement');
    expect(empty).not.toContain('data-changes="cumul"');
    const one = render([{ id: 'c', ref: 'CHG-1', title: 'X', typeKey: 'changement', state: 'demandee', fields: {} }]);
    expect(one).toContain('data-changes="cumul"');
    expect(one).not.toContain('Créer une demande de changement');
  });
});
