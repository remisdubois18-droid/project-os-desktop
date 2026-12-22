/**
 * Chantier A1-MENU-SIMPLE, étape 1 : les dispositions enregistrées par une version d'avant se relisent à l'identique.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { providedMenu } from '../../src/core/ui/templates';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('dispositions déjà enregistrées', () => {
  it.each(['complet', 'essentiel'] as const)('un document enregistré avec base « %s » se relit à l’identique', async (base) => {
    const data = { ...providedMenu(base), base };
    await app.call('ui.setPreferences', { scope: 'menu', data });
    expect((await app.call('ui.getPreferences')).entries[0]!.data).toEqual(data);
  });

  it('une ancienne forme (base libre) se relit à l’identique', async () => {
    const data = { ...providedMenu('complet'), base: 'ancien-modele' };
    await app.call('ui.setPreferences', { scope: 'menu', data });
    expect((await app.call('ui.getPreferences')).entries[0]!.data).toEqual(data);
  });
});
