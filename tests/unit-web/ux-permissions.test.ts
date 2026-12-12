/**
 * Chantier U — droit d'un appel facultatif (MC69-U-2, MC71-UB-3, UB-8), espace individuel (D-313) : tout est permis à la
 * personne du poste, sans aucune lecture de droits ; `callIfAllowed` appelle la méthode.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    if (method === 'portfolio.overview') return { rows: [] };
    throw new Error(`appel inattendu : ${method}`);
  }),
}));

const { callIfAllowed, isAllowed, permissionFor } = await import('../../src/renderer/components/permissions');

beforeEach(() => {
  calls.length = 0;
});

describe('permissionFor, isAllowed, callIfAllowed', () => {
  it('espace individuel : permise, sans lire aucun droit', async () => {
    expect(await permissionFor('portfolio.overview')).toBe('yes');
    expect(await isAllowed('portfolio.overview')).toBe(true);
    expect(calls).toEqual([]);
  });

  it('callIfAllowed appelle la méthode, et elle seule', async () => {
    expect(await callIfAllowed('portfolio.overview', { today: '2026-10-05' })).toEqual({ rows: [] });
    expect(calls).toEqual(['portfolio.overview']);
  });
});
