/**
 * MC72-N-1 (suite de MC71-UB-7, U-12) : chargement des panneaux d'extension par l'interface (`panels-load.ts`), avec un
 * pont simulé (`window.projectOs`). V1 individuelle (D-313) : appel direct de `extensions.panels`, sans lecture de droit,
 * liste rendue telle quelle (aucun panneau masqué par l'interface) ; le projet du panneau est transmis s'il y en a un.
 * Le module est chargé dynamiquement : il relève de l'interface (types du navigateur), non de la configuration Node.
 */
import { afterEach, describe, expect, it } from 'vitest';

type Call = { method: string; params: unknown };
const PANEL = { extensionId: 'exemple.panneau', name: 'Panneau', placement: 'workspace' };

function bridge(): Call[] {
  const calls: Call[] = [];
  const answers: Record<string, unknown> = { 'extensions.panels': [PANEL] };
  (globalThis as unknown as { window: unknown }).window = {
    projectOs: {
      invoke: async (method: string, params: unknown) => {
        calls.push({ method, params });
        return { ok: true, data: answers[method] };
      },
    },
  };
  return calls;
}

async function load(ctx: { placement: 'workspace' | 'project'; projectId: string | null }): Promise<unknown> {
  const path = '../../src/renderer/features/extensions/panels-load';
  const mod = (await import(/* @vite-ignore */ path)) as { loadExtensionPanels: (c: typeof ctx) => Promise<unknown> };
  return mod.loadExtensionPanels(ctx);
}

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe('panneaux d’extension : appel direct de extensions.panels (MC72-N-1)', () => {
  it('panneau de l’espace : un seul appel, liste rendue telle quelle', async () => {
    const calls = bridge();
    expect(await load({ placement: 'workspace', projectId: null })).toEqual([PANEL]);
    expect(calls).toEqual([{ method: 'extensions.panels', params: { placement: 'workspace', projectId: null } }]);
  });

  it('panneau d’un projet : le projet est transmis, un seul appel', async () => {
    const calls = bridge();
    expect(await load({ placement: 'project', projectId: 'p1' })).toEqual([PANEL]);
    expect(calls).toEqual([{ method: 'extensions.panels', params: { placement: 'project', projectId: 'p1' } }]);
  });
});
