/**
 * Déverrouillage paresseux du coffre (CH-87) : une opération rendant `VALIDATION` avec
 * `details.vaultLocked` déclenche le geste installé par `VaultGate` (invite mot de passe →
 * `vault.unlock`), puis l'appel est rejoué une fois. Jamais pour les méthodes `vault.*` elles-mêmes
 * (`vault.unlock` qui échoue ne se relance pas) ; sans geste ou refus de l'utilisateur, l'erreur
 * remonte telle quelle — aucun repli en clair n'est tenté.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, onVaultUnlockRequest, ApiError } from '../../src/renderer/api/client';

const locked = { ok: false as const, error: { code: 'VALIDATION' as const, message: 'Coffre verrouillé', details: { vaultLocked: true } } };

function fakeBridge(queue: unknown[]) {
  const invoke = vi.fn(async () => (queue.length > 0 ? queue.shift() : { ok: true, data: 'valeur' }));
  (globalThis as unknown as { window: { projectOs?: unknown } }).window = { projectOs: { invoke } };
  return invoke;
}

afterEach(() => {
  onVaultUnlockRequest(null);
  (globalThis as unknown as { window: object }).window = {};
});

describe('déverrouillage paresseux (client API)', () => {
  it('vaultLocked : le geste déverrouille puis l’appel est rejoué une fois', async () => {
    const invoke = fakeBridge([locked, { ok: true, data: 'secret-lu' }]);
    const handler = vi.fn(async () => true);
    onVaultUnlockRequest(handler);
    await expect(call('providers.list')).resolves.toBe('secret-lu');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('le geste refuse (annulation) : l’erreur « verrouillé » remonte sans rejeu', async () => {
    const invoke = fakeBridge([locked]);
    onVaultUnlockRequest(async () => false);
    await expect(call('providers.list')).rejects.toMatchObject({ code: 'VALIDATION', details: { vaultLocked: true } });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('sans geste installé : l’erreur remonte immédiatement', async () => {
    const invoke = fakeBridge([locked]);
    await expect(call('providers.list')).rejects.toBeInstanceOf(ApiError);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('les méthodes vault.* ne sont jamais rejouées par le geste (pas de boucle sur vault.unlock)', async () => {
    const invoke = fakeBridge([locked]);
    const handler = vi.fn(async () => true);
    onVaultUnlockRequest(handler);
    await expect(call('vault.unlock', { password: 'faux' })).rejects.toMatchObject({ details: { vaultLocked: true } });
    expect(handler).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('une erreur sans vaultLocked ne déclenche pas le geste', async () => {
    const invoke = fakeBridge([{ ok: false, error: { code: 'VALIDATION', message: 'Autre', details: {} } }]);
    const handler = vi.fn(async () => true);
    onVaultUnlockRequest(handler);
    await expect(call('providers.list')).rejects.toMatchObject({ message: 'Autre' });
    expect(handler).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
