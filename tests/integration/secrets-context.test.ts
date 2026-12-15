/**
 * Coffre à mots de passe dans l'application (revue du moment A du 2026-09-28, NOUVEAU-KLMN-10, contre-revue) : chaque
 * module reçoit dans son contexte une vue limitée à ses clés ; le coffre complet n'est conservé ni exposé par
 * l'application (ni champ, ni options, ni méthode).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('coffre des secrets : une vue par module', () => {
  it('chaque module ne lit et n’écrit que ses clés ; le coffre complet n’est pas atteignable depuis l’application', () => {
    env = testEnv();
    const store = new MemorySecretStore();
    store.set('connectors/agenda', 'jeton-connecteur');
    const seen = new Map<string, ModuleContext>();
    const probe = (id: string): BackendModule => ({
      id,
      migrations: [],
      guardApi: (ctx) => {
        seen.set(id, ctx);
        return () => undefined;
      },
    });
    const app = new BackendApp({
      settingsDir: env.settingsDir,
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Testeur',
      modules: [...BACKEND_MODULES, probe('essai'), probe('autre')],
      secrets: store,
    });
    const essai = seen.get('essai')!;
    const autre = seen.get('autre')!;
    essai.secrets.set('essai/cle', 'valeur-essai');
    expect(essai.secrets.get('essai/cle')).toBe('valeur-essai');
    expect(essai.secrets.keys()).toEqual(['essai/cle']);
    expect(autre.secrets.keys()).toEqual([]);
    for (const act of [
      () => autre.secrets.get('essai/cle'),
      () => autre.secrets.set('essai/cle', 'volé'),
      () => autre.secrets.delete('essai/cle'),
      () => essai.secrets.get('connectors/agenda'),
    ]) {
      expect(act).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    }
    expect(essai.secrets.keys('../connectors')).toEqual([]);
    // Ni champ, ni option, ni méthode de l'application ne rend le coffre complet.
    expect(Object.values(app).includes(store)).toBe(false);
    expect((Object.values(app.opts) as unknown[]).includes(store)).toBe(false);
    expect('secrets' in app.opts).toBe(false);
    expect((app as unknown as Record<string, unknown>).secretsFor).toBeUndefined();
    expect(store.get('connectors/agenda')).toBe('jeton-connecteur');
    expect(store.keys()).toEqual(['connectors/agenda', 'essai/cle']);
  });
});
