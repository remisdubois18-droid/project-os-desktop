/**
 * DOC-1b-réduit, point 6 — écran : message « votre copie part de la version N ; la version M est arrivée » de la copie de
 * travail modifiée. Rendu sans appel.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: vi.fn() }));

describe('copie de travail modifiée (point 6)', () => {
  it('dit d’où elle part quand une version est arrivée ; sinon le message habituel', async () => {
    const { workingCopyNotice } = await import('../../src/renderer/features/documents/DocumentView');
    expect(workingCopyNotice({ currentVersion: 3, workingCopyBase: { version: 1, latestVersion: 3 } })).toBe('Votre copie part de la version 1 ; la version 3 est arrivée.');
    expect(workingCopyNotice({ currentVersion: 3 })).toBe('Le fichier a été modifié hors de l’application depuis la version 3.');
  });
});
