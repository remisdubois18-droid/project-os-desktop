/**
 * D235-COURSE-DROITS (UC-36) : l'aperçu des droits (`access.myPermissions`) ne vaut que pour le compte attendu, celui
 * que `access.status` a rendu. Contrôle strict : en équipe, un aperçu qui ne nomme pas son compte ne donne aucun droit.
 * Le pont est simulé (réponses choisies, dont celles que le noyau ne rend jamais) ; la course elle-même est rejouée
 * contre le noyau réel dans `tests/integration/d235-course-droits.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetExpectedAccount } from '../../src/renderer/api/client';
import { callIfAllowed, capabilitiesFor, decisionFor, readProjectRights } from '../../src/renderer/components/permissions';

const GRANTED = [{ method: 'board.get', decision: 'granted' }];

/** `status` : compte rendu par `access.status` (`null` : équipe sans compte choisi) ; `preview` : réponse d'`access.myPermissions`. */
function fakeBridge(status: string | null, preview: Record<string, unknown>) {
  const sent: string[] = [];
  const invoke = vi.fn(async (method: string) => {
    sent.push(method);
    if (method === 'access.status') return { ok: true, data: { team: true, currentAccount: status === null ? null : { id: status } } };
    if (method === 'access.myPermissions') return { ok: true, data: preview };
    return { ok: true, data: { done: true } };
  });
  (globalThis as unknown as { window: { projectOs?: unknown } }).window = { projectOs: { invoke, on: () => () => undefined } };
  return sent;
}
const named = (id: string) => ({ account: { id, name: 'Compte fictif', active: true }, capabilities: GRANTED });

afterEach(() => {
  resetExpectedAccount();
  (globalThis as unknown as { window: object }).window = {};
});

describe('aperçu des droits comparé au compte attendu (D-235)', () => {
  it('même compte : les capacités de l’aperçu ; autre compte : aucune', async () => {
    fakeBridge('X', named('X'));
    expect(await capabilitiesFor('X', 'p')).toEqual(GRANTED);
    expect(await capabilitiesFor('Y', 'p')).toEqual([]);
    expect(await capabilitiesFor(null, 'p')).toEqual([]);
  });

  it('équipe sans compte choisi : l’aperçu sans compte (`account: null`) vaut pour le compte attendu `null`, pas pour un compte', async () => {
    fakeBridge(null, { account: null, capabilities: GRANTED });
    expect(await capabilitiesFor(null)).toEqual(GRANTED);
    expect(await capabilitiesFor('X')).toEqual([]);
    expect(await decisionFor('board.get')).toEqual({ permission: 'yes', account: null });
  });

  it('contrôle strict : un aperçu qui ne nomme pas son compte ne donne aucun droit, quel que soit le compte attendu', async () => {
    const sent = fakeBridge('X', { capabilities: GRANTED });
    expect(await capabilitiesFor('X', 'p')).toEqual([]);
    expect(await capabilitiesFor(null, 'p')).toEqual([]);
    expect(await decisionFor('board.get', 'p')).toEqual({ permission: 'no', account: 'X' });
    sent.length = 0;
    expect(await callIfAllowed('board.get' as never, { projectId: 'p' } as never, 'p')).toBeNull();
    expect(sent).toEqual(['access.status', 'access.myPermissions']);
    const rights = await readProjectRights(['board.get']);
    expect((await rights.forProject('p'))('board.get')).toBe(false);
  });

  it('contrôle strict, équipe sans compte choisi : un aperçu sans champ `account` ne donne aucun droit non plus', async () => {
    fakeBridge(null, { capabilities: GRANTED });
    expect(await decisionFor('board.get')).toEqual({ permission: 'no', account: null });
  });

  it('hors équipe (compte attendu `undefined`) : aucun compte à comparer, l’aperçu est rendu tel quel', async () => {
    fakeBridge('X', { account: { id: 'profil', active: true }, capabilities: GRANTED });
    expect(await capabilitiesFor(undefined, 'p')).toEqual(GRANTED);
  });

  it('aperçu d’un autre compte : `decisionFor` rend « non » pour le compte du statut ; `readProjectRights` ne donne aucun droit', async () => {
    fakeBridge('X', named('Y'));
    expect(await decisionFor('board.get', 'p')).toEqual({ permission: 'no', account: 'X' });
    const rights = await readProjectRights(['board.get']);
    expect(rights.account).toBe('X');
    expect((await rights.forProject('p'))('board.get')).toBe(false);
  });

  it('même compte : `decisionFor` et `readProjectRights` rendent le droit de l’aperçu', async () => {
    fakeBridge('X', named('X'));
    expect(await decisionFor('board.get', 'p')).toEqual({ permission: 'yes', account: 'X' });
    const rights = await readProjectRights(['board.get']);
    expect((await rights.forProject('p'))('board.get')).toBe(true);
  });
});
