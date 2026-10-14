/**
 * Compte attendu du client (U-16 (a), `expectedAccountId`) face à l'ordre réel des messages : le backend émet la
 * notification d'un choix de compte **avant** la réponse de l'appel, et les écrans relisent aussitôt. Constat de la
 * recette e2e du 2026-10-14 (barre latérale, droits, réunions invitées) : ces relectures partaient sous l'ancien
 * compte et la garde les refusait. Le pont est simulé ; l'ordre des messages est celui observé dans l'application.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, onAppEvent, resetExpectedAccount } from '../../src/renderer/api/client';

type Listener = (payload: unknown) => void;
type Sent = { method: string; expected: string | null | undefined };

function fakeBridge(handler: (method: string) => unknown) {
  const listeners = new Map<string, Set<Listener>>();
  const sent: Sent[] = [];
  const invoke = vi.fn(async (method: string, _params: unknown, options?: { expectedAccountId?: string | null }) => {
    sent.push({ method, expected: options?.expectedAccountId });
    return handler(method);
  });
  const on = (event: string, listener: Listener) => {
    const set = listeners.get(event) ?? new Set<Listener>();
    set.add(listener);
    listeners.set(event, set);
    return () => set.delete(listener);
  };
  const emit = (event: string, payload: unknown) => {
    for (const l of [...(listeners.get(event) ?? [])]) l(payload);
  };
  (globalThis as unknown as { window: { projectOs?: unknown } }).window = { projectOs: { invoke, on } };
  return { sent, emit };
}

const status = (id: string | null) => ({ ok: true, data: { team: true, currentAccount: id === null ? null : { id } } });
const changed = { ok: false, error: { code: 'CONFLICT', message: 'Le compte de ce poste a changé : rechargez l’écran.', details: { reason: 'account_changed' } } };

afterEach(() => {
  resetExpectedAccount();
  (globalThis as unknown as { window: object }).window = {};
});

describe('compte attendu du client (U-16 (a))', () => {
  it('notification « compte choisi » reçue avant la réponse : les relectures des écrans partent sans compte attendu', async () => {
    let current = 'compte-a';
    const b = fakeBridge((m) => (m === 'access.status' ? status(current) : { ok: true, data: [] }));
    await call('access.status');
    await call('projects.list');
    expect(b.sent.at(-1)).toEqual({ method: 'projects.list', expected: 'compte-a' });
    // L'écran relit à chaque notification (comme `useQuery`).
    const off = onAppEvent('data.changed', () => void call('projects.list'));
    current = 'compte-b';
    b.emit('data.changed', [{ entityKind: 'access_account', entityId: 'compte-b', projectId: null, action: 'access.account_selected' }]);
    await Promise.resolve();
    expect(b.sent.at(-1)).toEqual({ method: 'projects.list', expected: undefined });
    off();
  });

  it('statut envoyé avant un changement connu, reçu après : jamais appris (il décrit l’ancien compte)', async () => {
    let release: (v: unknown) => void = () => undefined;
    let first = true;
    const b = fakeBridge((m) => {
      if (m === 'access.status' && first) {
        first = false;
        return new Promise((r) => (release = r));
      }
      return m === 'access.status' ? status('compte-b') : { ok: true, data: [] };
    });
    const off = onAppEvent('data.changed', () => undefined);
    const stale = call('access.status');
    b.emit('data.changed', [{ entityKind: 'access_account', entityId: 'compte-b', projectId: null, action: 'access.account_selected' }]);
    release(status('compte-a'));
    await stale;
    await call('projects.list');
    expect(b.sent.at(-1)).toEqual({ method: 'projects.list', expected: undefined });
    // Une lecture du statut postérieure est apprise.
    await call('access.status');
    await call('projects.list');
    expect(b.sent.at(-1)).toEqual({ method: 'projects.list', expected: 'compte-b' });
    off();
  });

  it('choix du compte : le statut rendu par `access.selectAccount` est appris', async () => {
    const b = fakeBridge((m) => (m === 'access.selectAccount' ? status('compte-b') : m === 'access.status' ? status('compte-a') : { ok: true, data: [] }));
    await call('access.status');
    await call('access.selectAccount', { accountId: 'compte-b' });
    await call('projects.list');
    expect(b.sent.at(-1)).toEqual({ method: 'projects.list', expected: 'compte-b' });
  });

  it('refus `account_changed` : erreur rendue telle quelle, compte oublié, une seule relecture des écrans', async () => {
    let refuse = true;
    const b = fakeBridge((m) => (m === 'access.status' ? status('compte-a') : refuse && m === 'items.list' ? changed : { ok: true, data: [] }));
    const reloads = vi.fn();
    const off = onAppEvent('data.changed', reloads);
    await call('access.status');
    const [one, two] = await Promise.allSettled([call('items.list', { projectId: 'p' }), call('items.list', { projectId: 'p' })]);
    expect(one).toMatchObject({ status: 'rejected', reason: { code: 'CONFLICT', details: { reason: 'account_changed' } } });
    expect(two.status).toBe('rejected');
    await new Promise((r) => setTimeout(r, 5));
    expect(reloads).toHaveBeenCalledTimes(1);
    expect(reloads.mock.calls[0]![0]).toEqual([expect.objectContaining({ entityKind: 'access_account', action: 'access.account_changed' })]);
    refuse = false;
    await call('items.list', { projectId: 'p' });
    expect(b.sent.at(-1)).toEqual({ method: 'items.list', expected: undefined });
    off();
  });
});
