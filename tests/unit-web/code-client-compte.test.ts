/**
 * UC-36, tranche C5b (demande 5 de C5) : `access.claimAccount` change le compte courant ; le client l'apprend de sa
 * réponse (comme d'un choix de compte), sans relecture manuelle par l'écran. Le pont est simulé.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, resetExpectedAccount } from '../../src/renderer/api/client';

type Sent = { method: string; expected: string | null | undefined };

function fakeBridge(handler: (method: string) => unknown) {
  const sent: Sent[] = [];
  const invoke = vi.fn(async (method: string, _params: unknown, options?: { expectedAccountId?: string | null }) => {
    sent.push({ method, expected: options?.expectedAccountId });
    return handler(method);
  });
  (globalThis as unknown as { window: { projectOs?: unknown } }).window = { projectOs: { invoke, on: () => () => undefined } };
  return { sent };
}

const status = (id: string | null) => ({ ok: true, data: { team: true, currentAccount: id === null ? null : { id } } });

afterEach(() => {
  resetExpectedAccount();
  (globalThis as unknown as { window: object }).window = {};
});

describe('prise d’un compte et compte attendu du client', () => {
  it('après access.claimAccount, l’appel suivant annonce le compte pris (sans relire le statut)', async () => {
    const b = fakeBridge((m) => (m === 'access.claimAccount' ? status('compte-bob') : m === 'access.status' ? status(null) : { ok: true, data: [] }));
    await call('access.status');
    await call('access.claimAccount', { accountId: 'compte-bob', secret: 'code-bob-1' });
    await call('projects.list');
    expect(b.sent.at(-1)).toEqual({ method: 'projects.list', expected: 'compte-bob' });
  });
});
