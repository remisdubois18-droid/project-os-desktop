/**
 * Chantier U — droit lu sans trace avant un appel facultatif (MC69-U-2, MC71-UB-3, UB-8) : mode individuel, `granted`,
 * `always`, `partial`, `denied`, capacité absente et erreur ; `callIfAllowed` n'appelle la méthode que si le droit est
 * acquis.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
let team = true;
let decision: string | undefined = 'granted';
let failStatus = false;

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    if (method === 'access.status') {
      if (failStatus) throw new Error('lecture impossible');
      return { team };
    }
    if (method === 'access.myPermissions') return { account: null, capabilities: decision ? [{ method: 'portfolio.overview', decision }] : [] };
    if (method === 'portfolio.overview') return { rows: [] };
    throw new Error(`appel inattendu : ${method}`);
  }),
}));

const { callIfAllowed, isAllowed, permissionFor } = await import('../../src/renderer/components/permissions');

beforeEach(() => {
  calls.length = 0;
  team = true;
  decision = 'granted';
  failStatus = false;
});

describe('permissionFor, isAllowed, callIfAllowed', () => {
  it('espace individuel : permise, sans lire les droits détaillés', async () => {
    team = false;
    expect(await permissionFor('portfolio.overview')).toBe('yes');
    expect(calls).toEqual(['access.status']);
  });

  it('équipe : granted et always → oui ; partial → selon l’élément ; denied et capacité absente → non', async () => {
    decision = 'granted';
    expect(await permissionFor('portfolio.overview')).toBe('yes');
    decision = 'always';
    expect(await permissionFor('portfolio.overview')).toBe('yes');
    decision = 'partial';
    expect(await permissionFor('portfolio.overview')).toBe('partial');
    expect(await isAllowed('portfolio.overview')).toBe(false);
    decision = 'denied';
    expect(await permissionFor('portfolio.overview')).toBe('no');
    decision = undefined;
    expect(await permissionFor('portfolio.overview')).toBe('no');
  });

  it('callIfAllowed appelle seulement si le droit est acquis', async () => {
    expect(await callIfAllowed('portfolio.overview', { today: '2026-10-05' })).toEqual({ rows: [] });
    expect(calls).toContain('portfolio.overview');
    for (const d of ['partial', 'denied']) {
      calls.length = 0;
      decision = d;
      expect(await callIfAllowed('portfolio.overview', { today: '2026-10-05' })).toBeNull();
      expect(calls).not.toContain('portfolio.overview');
    }
  });

  it('une erreur de lecture des droits est rendue à l’appelant, sans appel de la méthode', async () => {
    failStatus = true;
    await expect(callIfAllowed('portfolio.overview', { today: '2026-10-05' })).rejects.toThrow('lecture impossible');
    expect(calls).not.toContain('portfolio.overview');
  });
});
