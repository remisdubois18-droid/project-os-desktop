/** D-532 : la page imprimée du tableau de bord et du portefeuille porte l'avis des fiches qui ne se lisent pas. Rendu statique, lectures données. */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PortfolioOverview } from '../../src/core/contracts/api/portfolio';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

/** Réponse de chaque méthode de l'API ; absente : lecture en cours. */
let servi: Record<string, unknown> = {};
let demande = '';
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: (method: string) => ((demande = method), new Promise(() => undefined)),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (lire: () => Promise<unknown>) => {
    demande = '';
    void lire();
    return { data: servi[demande], error: null, loading: false, reload: () => undefined };
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { PortfolioPage } = await import('../../src/renderer/features/portfolio/PortfolioPage');
const { ProgramsPanel } = await import('../../src/renderer/features/portfolio/programs/ProgramsPanel');

const rendu = (ecran: ReactElement) =>
  renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, ecran)));
/** Ce qui s'imprime : la zone marquée, jusqu'à la fin de l'écran. */
const zone = (html: string, nom: string) => html.slice(html.indexOf(`data-print-root="${nom}"`));
beforeEach(() => void (servi = {}));

it('tableau de bord : la phrase est dans le titre imprimé, et seulement s’il y a de quoi', () => {
  const def = BUILTIN_METHODS[0]!;
  const ctx = (unreadable?: number) =>
    ({
      project: { id: 'p', name: 'Alpha', code: null, status: 'active', methodKey: def.key, methodVersion: def.version },
      method: { key: def.key, version: def.version, name: def.name, definition: def },
      items: [],
      moduleData: {},
      ...(unreadable ? { unreadable } : {}),
    }) as never;
  const titre = (n?: number) => /<header class="print-heading".*?<\/header>/.exec(zone(rendu(createElement(CockpitView, { ctx: ctx(n) })), 'dashboard'))![0];
  expect(titre(2)).toContain('2 fiches de ce projet ne peuvent pas être lues en entier. Cette page peut donc être incomplète.');
  expect(titre()).not.toContain('fiche');
});

it('portefeuille : une phrase par projet, dans la zone imprimée ; rien sans fiche abîmée', () => {
  const lu: PortfolioOverview = { today: '2026-12-24', includeClosed: false, rows: [], totals: [], excluded: { count: 0, statuses: [] }, rules: [] };
  servi['portfolio.overview'] = { ...lu, unreadable: [{ projectId: 'a', projectName: 'Alpha', count: 2 }, { projectId: 'b', projectName: 'Beta', count: 1 }] };
  const html = zone(rendu(createElement(PortfolioPage)), 'portfolio');
  expect(html).toContain('2 fiches du projet « Alpha » ne se lisent pas : elles ne sont pas comptées.');
  expect(html).toContain('1 fiche du projet « Beta » ne se lit pas : elle n’est pas comptée.');
  servi = { ...servi, 'portfolio.programs': { programs: [], directions: [] }, 'portfolio.goals': [] };
  expect(rendu(createElement(ProgramsPanel, { today: '2026-12-24' }))).toContain('2 fiches du projet « Alpha »');
  servi['portfolio.overview'] = lu;
  expect(rendu(createElement(PortfolioPage))).not.toContain('uncounted-items');
});
