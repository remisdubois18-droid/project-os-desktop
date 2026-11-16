/**
 * CORR-COURSE-COMPTE (D-116) : le droit lu sous un compte épingle ce compte pour l'appel qui en découle ; un autre écran
 * qui relit `access.status` sous un nouveau compte ne déplace pas l'appel déjà préparé. Le pont est simulé ; la garde du
 * noyau (refus `account_changed` sans Journal) est essayée dans `tests/integration/corr-course-compte.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, resetExpectedAccount } from '../../src/renderer/api/client';
import { callIfAllowed, decisionFor, readProjectRights } from '../../src/renderer/components/permissions';

type Sent = { method: string; expected: string | null | undefined };

function fakeBridge(state: { current: string }, gate?: { hold: Promise<void> }) {
  const sent: Sent[] = [];
  const invoke = vi.fn(async (method: string, _p: unknown, options?: { expectedAccountId?: string | null }) => {
    sent.push({ method, expected: options?.expectedAccountId });
    if (method === 'access.status') return { ok: true, data: { team: true, currentAccount: { id: state.current } } };
    if (method === 'access.myPermissions') {
      // L'aperçu nomme le compte du poste au moment où la demande arrive (D-235), avant l'attente.
      const account = { id: state.current, name: state.current, active: true };
      await gate?.hold;
      return { ok: true, data: { account, capabilities: [{ method: 'board.get', decision: 'granted' }] } };
    }
    return { ok: true, data: { done: true } };
  });
  (globalThis as unknown as { window: { projectOs?: unknown } }).window = { projectOs: { invoke, on: () => () => undefined } };
  return sent;
}

afterEach(() => {
  resetExpectedAccount();
  (globalThis as unknown as { window: object }).window = {};
});

describe('compte épinglé à la lecture du droit (D-116)', () => {
  it('droit lu sous X, statut relu sous Y par un autre écran : l’appel part avec X', async () => {
    const state = { current: 'X' };
    let release: () => void = () => undefined;
    const sent = fakeBridge(state, { hold: new Promise<void>((r) => (release = r)) });
    const screenA = callIfAllowed('board.get' as never, { projectId: 'p' } as never, 'p');
    await vi.waitFor(() => expect(sent.some((s) => s.method === 'access.myPermissions')).toBe(true));
    // Le compte passe à Y, l'écran B relit le statut : le compte global appris devient Y.
    state.current = 'Y';
    await call('access.status');
    release();
    await screenA;
    expect(sent.at(-1)).toEqual({ method: 'board.get', expected: 'X' });
  });

  it('decisionFor rend le compte de la lecture du statut', async () => {
    fakeBridge({ current: 'X' });
    expect(await decisionFor('board.get', 'p')).toEqual({ permission: 'yes', account: 'X' });
  });

  it('readProjectRights rend le compte de sa lecture pour les appels qui suivent', async () => {
    fakeBridge({ current: 'X' });
    const rights = await readProjectRights(['board.get']);
    expect(rights.account).toBe('X');
  });
});
