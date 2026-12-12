/**
 * BAO-5, relance 1 — lecture de l'onglet « Ressources » (`readProjectResources`), espace individuel (D-313) : la lecture part,
 * sans aucune lecture de droits.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
const RESULT = { configured: true, unit: 'j', currency: '€', items: [], people: [], loads: [], rateAccess: false, rates: null, cost: null };

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string, params?: { projectId?: string }) => {
    calls.push(params?.projectId ? `${method}:${params.projectId}` : method);
    if (method === 'resources.project') return RESULT;
    throw new Error(`appel inattendu : ${method}`);
  }),
}));

const { readProjectResources } = await import('../../src/renderer/features/resources/resources-read');

beforeEach(() => {
  calls.length = 0;
});

describe('BAO-5 — lecture de l’onglet « Ressources »', () => {
  it('espace individuel : la lecture part, seule', async () => {
    expect(await readProjectResources('P1')).toEqual({ state: 'read', data: RESULT });
    expect(calls).toEqual(['resources.project:P1']);
  });
});
