/**
 * Point d'application des permissions (pré-câblage du 2026-09-28 pour le chantier K, décision R-21) : les contrôles
 * `guardApi` des modules sont appelés pour tout appel d'API, après la validation des paramètres et avant le
 * gestionnaire ; un refus est rendu tel quel ; une panne d'un contrôle refuse l'appel (jamais d'accès par défaut).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { PosError } from '../../src/core/contracts/errors';
import { EXT_ID, buildExtension } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

function appWith(guard: BackendModule['guardApi']): BackendApp {
  env = testEnv();
  const probe: BackendModule = { id: 'essai', migrations: [], guardApi: guard };
  const app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Testeur',
    modules: [...BACKEND_MODULES, probe],
  });
  return app;
}

describe('contrôle d’accès des appels d’API (crochet guardApi)', () => {
  it('refus explicite d’une méthode ; les autres passent ; paramètres validés avant le contrôle', async () => {
    const seen: { method: string; params: unknown }[] = [];
    const app = appWith(() => (call) => {
      seen.push(call);
      if (call.method === 'projects.create') throw new PosError('FORBIDDEN', 'Permission manquante : créer un projet.', { capability: 'projects.create' });
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await expect(app.call('projects.create', { name: 'Refusé', methodKey: 'builtin.simple' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Permission manquante : créer un projet.',
      details: { capability: 'projects.create' },
    });
    expect(await app.call('projects.list')).toEqual([]);
    // Le contrôle reçoit les paramètres validés (valeurs par défaut comprises), jamais des paramètres invalides.
    expect(seen.find((c) => c.method === 'projects.create')!.params).toMatchObject({ name: 'Refusé', methodKey: 'builtin.simple' });
    const before = seen.length;
    await expect(app.call('projects.create', { name: '' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(seen.length).toBe(before);
    expect(seen.some((c) => c.method === 'workspace.create')).toBe(true);
  });

  it('panne d’un contrôle : l’appel est refusé (INTERNAL), le gestionnaire n’est pas exécuté', async () => {
    // Même un message qui ressemble à une erreur de contrainte (« UNIQUE ») reste une panne du contrôle : INTERNAL.
    const app = appWith(() => (call) => {
      if (call.method === 'projects.create') throw new Error('UNIQUE constraint failed: base des permissions illisible');
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await expect(app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Le contrôle des droits a échoué : l’opération est refusée.',
    });
    expect(await app.call('projects.list')).toEqual([]);
  });

  it('les appels imbriqués d’un module (ctx.app.call) passent aussi par les contrôles, sans marque « interne »', async () => {
    const seen: string[] = [];
    let refuseMethodsList = false;
    const app = appWith(() => (call) => {
      seen.push(call.method);
      if (refuseMethodsList && call.method === 'methods.list') throw new PosError('FORBIDDEN', 'Permission manquante : lire les méthodes.');
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
    const path = buildExtension(join(env.root, 'ext.posext'));
    const inspection = await app.call('extensions.inspect', { path });
    await app.call('extensions.install', { path, checksum: inspection.checksum });
    seen.length = 0;
    await app.call('extensions.get', { id: EXT_ID });
    // `extensions.get` lit les méthodes installées par l'API : cet appel imbriqué est contrôlé comme les autres.
    expect(seen).toEqual(['extensions.get', 'methods.list', 'documents.listTemplates']);
    refuseMethodsList = true;
    await expect(app.call('extensions.get', { id: EXT_ID })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('contrôle asynchrone attendu ; sans module qui fournit un contrôle, rien ne change', async () => {
    const app = appWith(() => async (call) => {
      await new Promise((r) => setTimeout(r, 5));
      if (call.method === 'methods.createDraft') throw new PosError('FORBIDDEN', 'Refusé.');
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await expect(app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    env.cleanup();
    const plain = appWith(undefined);
    await plain.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    expect((await plain.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).name).toBe('P');
  });

  it('filtrage des résultats (crochet filterApiResult, demande K-4) : résultat réduit ; refus rendu tel quel ; panne = INTERNAL', async () => {
    env = testEnv();
    let mode: 'filtrer' | 'refuser' | 'panne' = 'filtrer';
    const probe: BackendModule = {
      id: 'essai',
      migrations: [],
      filterApiResult: () => (call, result) => {
        if (call.method !== 'projects.list') return result;
        if (mode === 'refuser') throw new PosError('FORBIDDEN', 'Lecture de la liste non permise.');
        if (mode === 'panne') throw new Error('base des droits illisible');
        return (result as { name: string }[]).filter((p) => p.name !== 'Caché');
      },
    };
    const app = env.makeApp({
      settingsDir: env.settingsDir,
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Testeur',
      modules: [...BACKEND_MODULES, probe],
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('projects.create', { name: 'Visible', methodKey: 'builtin.simple' });
    await app.call('projects.create', { name: 'Caché', methodKey: 'builtin.simple' });
    expect((await app.call('projects.list')).map((p) => p.name)).toEqual(['Visible']);
    mode = 'refuser';
    await expect(app.call('projects.list')).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Lecture de la liste non permise.' });
    mode = 'panne';
    await expect(app.call('projects.list')).rejects.toMatchObject({ code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.' });
  });
});
