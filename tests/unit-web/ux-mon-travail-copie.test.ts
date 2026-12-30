/**
 * « Mon travail » et copies partielles (arbitrage REP-20261009-2200, adaptation de la coordination) : les totaux
 * de l'écran d'arrivée agrègent les éléments des copies — pour un compte à portée `partial` ce ne sont jamais des
 * nombres globaux. L'écran le dit (note `role="status"`), comme il le fait déjà pour les lectures partielles.
 * Rendu par `react-dom/server`, comme `ux-copie-partielle.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MyWork } from '../../src/renderer/features/my-work/data';

const project = (copy?: true) => ({
  id: 'p-1',
  code: null,
  name: 'Chantier nord',
  description: '',
  methodKey: 'builtin.simple',
  methodVersion: '1.3.0',
  status: 'active' as const,
  fields: {},
  currentPhase: null,
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  rev: 1,
  methodName: 'Méthode simple',
  counts: { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 },
  ...(copy ? { copy } : {}),
});

let W: MyWork;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: { ...W, people: [], kinds: [] }, loading: false, error: null }),
}));
vi.mock('../../src/renderer/components/toast', () => ({
  useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }),
}));
// « Confié par vos collègues » (D-540) a ses propres essais.
vi.mock('../../src/renderer/features/my-work/MyWorkHanded', () => ({ HANDED_TITLE: '', HandedOver: () => null, useHandedOver: () => [] }));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({ usePrefs: () => null }));
// Les étapes de déroulé du jour (D-819) ont leurs propres essais.
vi.mock('../../src/renderer/components/runsheet-steps', async (orig) => ({ ...(await orig<object>()), useRunsheetSteps: () => ({ mine: [], all: [], today: '2026-10-09', failed: false }) }));
// Le plan du jour (D-563) a ses propres essais.
vi.mock('../../src/renderer/features/projects/time/my-day-store', () => ({ useMyDay: () => ({ data: undefined }), writeMyDay: () => Promise.resolve() }));
vi.mock('../../src/renderer/shell/navigation', () => ({ useNavigation: () => ({ route: { kind: 'my-work' }, navigate: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/module-panels', () => ({ ModulePanels: () => null }));
vi.mock('../../src/renderer/features/projects/NewProjectWizard', () => ({ NewProjectWizard: () => null }));
vi.mock('../../src/renderer/features/my-work/data', async () => ({
  // Sélections réelles (UI-09) : seuls le chargement et l'annulation sont simulés.
  ...(await vi.importActual('../../src/renderer/features/my-work/data')),
  loadMyWork: () => Promise.resolve(W),
  cancelMyWork: () => undefined,
}));

const { MyWorkPage } = await import('../../src/renderer/features/my-work/MyWorkPage');

const work = (copy?: true): MyWork => ({
  today: '2026-10-09',
  weekEnd: '2026-10-15',
  activeCount: 1,
  projects: [{ project: project(copy), overdue: [], decisions: [], meetings: [], proposals: [], failed: [] }],
});

describe('« Mon travail » : périmètre des copies partielles', () => {
  it('un projet en copie : la note de périmètre est rendue (les nombres ne sont pas des totaux globaux)', () => {
    W = work(true);
    const html = renderToStaticMarkup(createElement(MyWorkPage));
    expect(html).toContain('data-testid="my-work-copy-note"');
    expect(html).toContain('copie partielle');
    expect(html).toContain('périmètre');
  });

  it('aucun projet en copie : pas de note', () => {
    W = work();
    const html = renderToStaticMarkup(createElement(MyWorkPage));
    expect(html).not.toContain('my-work-copy-note');
  });
});
