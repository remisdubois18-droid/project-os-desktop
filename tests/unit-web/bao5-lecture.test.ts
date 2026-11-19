/**
 * BAO-5, relance 1 — lecture de l'onglet « Ressources » selon le droit, lu sans trace (`readProjectResources`) :
 *   - droit acquis (ou espace individuel) : la lecture part, épinglée au compte de la décision ;
 *   - droit « partial » (droits limités à un type, à des éléments, ou à un autre projet) : **aucun appel** — le centre des droits
 *     refuserait et inscrirait le refus au Journal (prouvé dans `tests/integration/bao5-relance1.test.ts`) — et l'écran dit
 *     pourquoi, autrement que pour un compte sans aucun droit ;
 *   - droit refusé : aucun appel.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
let team = true;
let decision: string | undefined = 'granted';
const RESULT = { configured: true, unit: 'j', currency: '€', items: [], people: [], loads: [], rateAccess: false, rates: null, cost: null };

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string, params?: { projectId?: string }) => {
    calls.push(params?.projectId ? `${method}:${params.projectId}` : method);
    if (method === 'access.status') return { team, currentAccount: { id: 'compte' } };
    if (method === 'access.myPermissions') return { account: { id: 'compte' }, capabilities: decision ? [{ method: 'resources.project', decision }] : [] };
    if (method === 'resources.project') return RESULT;
    throw new Error(`appel inattendu : ${method}`);
  }),
}));

const { readProjectResources } = await import('../../src/renderer/features/resources/resources-read');
const { LIMITED_READ, NO_READ_RIGHT, readNote } = await import('../../src/renderer/features/resources/resources-messages');

beforeEach(() => {
  calls.length = 0;
  team = true;
  decision = 'granted';
});

describe('BAO-5 — lecture de l’onglet « Ressources » selon le droit', () => {
  it('droit acquis : la lecture part, après la lecture du droit', async () => {
    expect(await readProjectResources('P1')).toEqual({ state: 'read', data: RESULT });
    expect(calls).toEqual(['access.status', 'access.myPermissions:P1', 'resources.project:P1']);
  });
  it('espace individuel : la lecture part sans lire les droits détaillés', async () => {
    team = false;
    expect((await readProjectResources('P1')).state).toBe('read');
    expect(calls).toEqual(['access.status', 'resources.project:P1']);
  });
  it('droit « partial » : aucun appel « pour voir », et l’écran dit que les droits ne couvrent pas tout le projet', async () => {
    decision = 'partial';
    const r = await readProjectResources('P1');
    expect(r).toEqual({ state: 'limited' });
    expect(calls).toEqual(['access.status', 'access.myPermissions:P1']);
    expect(readNote(r.state)).toBe(LIMITED_READ);
    expect(LIMITED_READ).not.toBe(NO_READ_RIGHT);
    expect(LIMITED_READ).toContain('ne couvrent pas tout ce projet');
  });
  it.each(['denied', undefined])('droit refusé (%s) : aucun appel, « Vous n’avez pas le droit… »', async (d) => {
    decision = d;
    const r = await readProjectResources('P1');
    expect(r).toEqual({ state: 'none' });
    expect(calls).toEqual(['access.status', 'access.myPermissions:P1']);
    expect(readNote(r.state)).toBe(NO_READ_RIGHT);
  });
});
