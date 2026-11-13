/** AUD-5 : deux appels qui demandent le déverrouillage du coffre en même temps sont tous deux résolus (le second n'écrase pas le premier). */
import { describe, expect, it } from 'vitest';
import { chainUnlock, type PendingUnlock } from '../../src/renderer/features/vault/vault-state';

describe('AUD-5 : déverrouillages simultanés', () => {
  it('résoudre la demande en attente résout les deux appels', async () => {
    let pending: PendingUnlock | null = null;
    const demander = () => new Promise<boolean>((resolve) => (pending = chainUnlock(pending, resolve)));
    const a = demander();
    const b = demander();
    pending!.resolve(true);
    await expect(Promise.all([a, b])).resolves.toEqual([true, true]);
  });
});
