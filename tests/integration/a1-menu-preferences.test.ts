/**
 * Chantier A1-MENU-SIMPLE, étape 1 : `ui.adoptTemplate` et `ui.listTemplates` avec le modèle « Personne seule »,
 * relecture à l'identique des documents enregistrés avant, référence inconnue toujours refusée.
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

describe('modèle « Personne seule » côté service', () => {
  it('adopter écrit menu et « Mon travail » avec base personne-seule', async () => {
    expect(await app.call('ui.adoptTemplate', { from: 'personne-seule' })).toEqual({ scopes: ['menu', 'home'] });
    const got = await app.call('ui.getPreferences');
    expect(got.entries.find((e) => e.scope === 'menu')!.data).toMatchObject({ base: 'personne-seule', groups: providedMenu('personne-seule', { team: false }).groups });
    expect(got.entries.find((e) => e.scope === 'home')!.data).toMatchObject({ base: 'personne-seule' });
  });

  it('la liste rend Personne seule, Essentiel, Complet dans cet ordre', async () => {
    const t = await app.call('ui.listTemplates');
    expect(t.templates.map((x) => [x.ref, x.name])).toEqual([
      ['personne-seule', 'Personne seule'],
      ['essentiel', 'Essentiel'],
      ['complet', 'Complet'],
    ]);
  });

  it.each(['complet', 'essentiel'] as const)('un document enregistré avec base « %s » se relit à l’identique', async (base) => {
    const data = { ...providedMenu(base, { team: false }), base };
    await app.call('ui.setPreferences', { scope: 'menu', data });
    expect((await app.call('ui.getPreferences')).entries[0]!.data).toEqual(data);
  });

  it('une ancienne forme (base libre) se relit à l’identique', async () => {
    const data = { ...providedMenu('complet', { team: false }), base: 'ancien-modele' };
    await app.call('ui.setPreferences', { scope: 'menu', data });
    expect((await app.call('ui.getPreferences')).entries[0]!.data).toEqual(data);
  });

  it('une référence inconnue reste refusée par le contrat', async () => {
    await expect(app.call('ui.adoptTemplate', { from: 'inconnu' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
