/**
 * AUD-8 — trous d’essais du client d’API, relevés par mutation (chaque cas passait aussi quand la fonction était cassée) :
 * `joinPath` n’avait aucun essai ; `lentRefusalOf` acceptait un genre de prêt inconnu.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { joinPath, lentRefusalOf } from '../../src/renderer/api/client';

describe('AUD-8 — client d’API', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('joinPath : un seul séparateur, celui du chemin', () => {
    vi.stubGlobal('window', {});
    expect(joinPath('/home/moi', 'Espace')).toBe('/home/moi/Espace');
    expect(joinPath('/home/moi/', 'Espace')).toBe('/home/moi/Espace');
    expect(joinPath('C:\\Users\\moi', 'Espace')).toBe('C:\\Users\\moi\\Espace');
    expect(joinPath('C:\\Users\\moi\\', 'Espace')).toBe('C:\\Users\\moi\\Espace');
  });

  it('lentRefusalOf : un refus de prêt a un jeton, un projet et un genre connu (« lend » ou « transfer »)', () => {
    const base = { reason: 'lent_confirmation_required', token: 't', projectId: 'p', counterpartName: 'Ana', since: '2026-01-01', until: null, overdueDays: 2 };
    expect(lentRefusalOf('FORBIDDEN', { ...base, relayKind: 'lend' })).toMatchObject({ relayKind: 'lend', counterpartName: 'Ana', overdueDays: 2 });
    expect(lentRefusalOf('FORBIDDEN', { ...base, relayKind: 'transfer' })).toMatchObject({ relayKind: 'transfer' });
    expect(lentRefusalOf('FORBIDDEN', { ...base, relayKind: 'autre' })).toBeNull();
    expect(lentRefusalOf('FORBIDDEN', { ...base, relayKind: 'lend', token: '' })).toBeNull();
    expect(lentRefusalOf('VALIDATION', { ...base, relayKind: 'lend' })).toBeNull();
  });
});
