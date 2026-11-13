/**
 * AUD-4 — l’état du lecteur ODB est montré à l’écran d’import tel quel : la phrase ne porte jamais la clé technique
 * (« … Debian 13 amd64. (PLATFORM_UNSUPPORTED) ») ; la clé voyage à part, dans `code`. Seule la phrase affichée est en cause :
 * les messages des erreurs levées gardent leur clé (attendue telle quelle par `imports-odb.test.ts`, Demande AUD-4-D5).
 */
import { describe, expect, it } from 'vitest';
import { createOdbReader } from '../../src/backend/modules/imports/odb';

const KEY = /\([A-Z][A-Z0-9]*_[A-Z0-9_]+\)/;

describe('état du lecteur ODB montré à la personne', () => {
  it.each([['win32'], ['darwin']] as const)('plateforme non qualifiée (%s) : phrase sans clé technique, clé dans `code`', async (platform) => {
    const reader = createOdbReader({ platform, architecture: 'x64', runtime: async () => { throw new Error('Must not inspect or start runtime'); } });
    const status = await reader.status();
    expect(status).toMatchObject({ state: 'unsupported', code: 'PLATFORM_UNSUPPORTED' });
    expect(status.message).not.toMatch(KEY);
    expect(status.message.length).toBeGreaterThan(20);
  });
  it('composant absent : phrase sans clé technique', async () => {
    const reader = createOdbReader({ platform: 'linux', architecture: 'x64', componentDirectory: '/nonexistent-project-os-odb', runtime: async () => { throw new Error('Must not start'); } });
    const status = await reader.status();
    expect(status).toMatchObject({ state: 'missing', code: 'ENGINE_MISSING' });
    expect(status.message).not.toMatch(KEY);
  });
});
