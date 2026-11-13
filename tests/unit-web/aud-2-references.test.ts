/**
 * AUD-2 — onglet « Références » : accord des nombres (jamais « élément(s) », « modifié(s) »). Client et lecteurs simulés comme
 * `cal-planning-pret-ecrans.test.ts` ; les composants rendus sont les vrais.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let compare: unknown = null;
const baseline = { id: 'b1', projectId: 'p1', number: 1, label: 'Initiale', changeId: null, capturedAt: '2031-03-01T10:00:00.000Z', capturedBy: 'Paul', itemCount: 1 };

vi.mock('../../src/renderer/components/permissions', async (orig) => ({ ...(await orig<object>()), decisionFor: async () => ({ permission: 'yes', account: 'a' }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => ({}), callFor: async () => ({}) }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return q({ can: () => true });
    if (src.includes('baselines.list')) return q([baseline]);
    if (src.includes('baselines.compare')) return q(compare);
    if (src.includes('loadTeamCalendar')) return q(null);
    return q(undefined);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { BaselinesTab } = await import('../../src/renderer/features/projects/BaselinesTab');
const ctx = (n: number) =>
  ({
    project: { id: 'p1', name: 'P', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.simple', methodVersion: '1.2.0' },
    method: { definition: { phases: [], objectTypes: [], workflows: [], views: [] } },
    items: Array.from({ length: n }, (_, i) => ({ id: `i${i}`, ref: `A-${i}`, title: 'x', typeKey: 'action' })),
    openItem: () => undefined,
    openTab: () => undefined,
  }) as never;
const render = (n = 0) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(BaselinesTab, { ctx: ctx(n) })));
const row = (id: string) => ({ id, ref: id.toUpperCase(), title: 'T', changes: [{ field: 'title', label: 'Titre', baseline: 'a', current: 'b' }] });
const gap = (changed: number, added: number, removed: number) => ({
  baseline,
  added: Array.from({ length: added }, (_, i) => ({ id: `a${i}`, ref: `A-${i}`, title: 'T' })),
  removed: Array.from({ length: removed }, (_, i) => ({ id: `r${i}`, ref: `R-${i}`, title: 'T' })),
  changed: Array.from({ length: changed }, (_, i) => row(`c${i}`)),
  milestones: [], milestonesCaptured: true, budgetCaptured: false, budget: null,
});

describe('AUD-2 : références, accord des nombres', () => {
  it('AUD-5 : le résumé des écarts s’accorde (1 modifié / 2 modifiés) sans « (s) »', () => {
    compare = gap(1, 1, 1);
    render();
    const one = render();
    expect(one).toContain('1 élément modifié, 1 ajouté, 1 retiré depuis le');
    compare = gap(2, 2, 2);
    const many = render();
    expect(many).toContain('2 éléments modifiés, 2 ajoutés, 2 retirés depuis le');
    expect(many).not.toMatch(/[a-zéèêû]\(s\)/);
  });
});
