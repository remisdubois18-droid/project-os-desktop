/**
 * MC72-N-1 (suite de MC71-UB-7, U-12) : chargement des panneaux d'extension par l'interface (`panels-load.ts`), avec un
 * pont simulé (`window.projectOs`). En espace d'équipe, droit acquis : `extensions.panels` est appelée et sa liste rendue
 * telle quelle (aucun panneau masqué par l'interface) ; droit partiel ou refusé : aucun appel (donc aucun refus inscrit),
 * rien d'affiché ; mode individuel : appel direct. La cible du droit est le projet du panneau s'il y en a un.
 * Le module est chargé dynamiquement : il relève de l'interface (types du navigateur), non de la configuration Node.
 */
import { afterEach, describe, expect, it } from 'vitest';

type Call = { method: string; params: unknown };
const PANEL = { extensionId: 'exemple.panneau', name: 'Panneau', placement: 'workspace' };

function bridge(team: boolean, decision: string | null): Call[] {
  const calls: Call[] = [];
  const answers: Record<string, unknown> = {
    'access.status': { team },
    // Le noyau réel nomme toujours le compte de l'aperçu (D235-COURSE-DROITS : `capabilitiesFor` le compare au compte du statut) ;
    // ici aucun compte n'est choisi, des deux côtés.
    'access.myPermissions': { account: null, capabilities: decision === null ? [] : [{ method: 'extensions.panels', decision }] },
    'extensions.panels': [PANEL],
  };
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

describe('panneaux d’extension : droit lu sans trace avant extensions.panels (MC72-N-1)', () => {
  it('espace d’équipe, droit acquis (accordé ou toujours) : appel fait, liste rendue telle quelle', async () => {
    for (const decision of ['granted', 'always']) {
      const calls = bridge(true, decision);
      expect(await load({ placement: 'workspace', projectId: null })).toEqual([PANEL]);
      expect(calls.map((c) => c.method)).toEqual(['access.status', 'access.myPermissions', 'extensions.panels']);
      expect(calls[1]!.params).toEqual({});
    }
  });

  it('espace d’équipe, droit partiel, refusé ou absent : aucun appel à extensions.panels, rien d’affiché', async () => {
    for (const decision of ['partial', 'denied', null]) {
      const calls = bridge(true, decision);
      expect(await load({ placement: 'workspace', projectId: null })).toBeNull();
      expect(calls.map((c) => c.method)).not.toContain('extensions.panels');
    }
  });

  it('panneau d’un projet : droit lu pour ce projet ; mode individuel : appel direct', async () => {
    let calls = bridge(true, 'granted');
    expect(await load({ placement: 'project', projectId: 'p1' })).toEqual([PANEL]);
    expect(calls[1]).toEqual({ method: 'access.myPermissions', params: { projectId: 'p1' } });
    expect(calls[2]).toEqual({ method: 'extensions.panels', params: { placement: 'project', projectId: 'p1' } });
    calls = bridge(false, null);
    expect(await load({ placement: 'workspace', projectId: null })).toEqual([PANEL]);
    expect(calls.map((c) => c.method)).toEqual(['access.status', 'extensions.panels']);
  });
});
