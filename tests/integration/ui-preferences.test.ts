/**
 * Module `ui` (ADR-U1 v3) sur l'application backend réelle : portées et formats contrôlés, révision, retour au modèle, taille au plus.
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

const menu = (label: string) => ({ ...providedMenu('complet'), groups: [{ key: 'g', label, entries: ['studio', 'shell:projects'] }] });

describe('préférences d’interface (module ui)', () => {
  it('rien d’enregistré au départ, écriture, lecture, retour au modèle', async () => {
    expect(await app.call('ui.getPreferences')).toEqual({ entries: [] });
    const r = await app.call('ui.setPreferences', { scope: 'menu', data: menu('Mon groupe') });
    expect(r).toMatchObject({ scope: 'menu', rev: 1 });
    expect((await app.call('ui.setPreferences', { scope: 'menu', data: menu('Renommé') })).rev).toBe(2);
    const got = await app.call('ui.getPreferences');
    expect(got.entries).toHaveLength(1);
    expect(got.entries[0]).toMatchObject({ scope: 'menu', rev: 2 });
    expect(got.entries[0]!.data).toMatchObject({ groups: [{ label: 'Renommé' }] });
    await app.call('ui.resetPreferences', { scope: 'menu' });
    expect((await app.call('ui.getPreferences')).entries).toEqual([]);
  });

  it('portée et format contrôlés ; une préférence n’écrit aucun événement au Journal', async () => {
    await expect(app.call('ui.setPreferences', { scope: 'home', data: menu('X') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', { scope: 'dashboard:-x', data: menu('X') } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    const before = await app.call('history.list', { limit: 1000 });
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Sans trace') });
    expect((await app.call('history.list', { limit: 1000 })).length).toBe(before.length);
  });

  const big = () => ({ ...menu('X'), groups: Array.from({ length: 40 }, (_, i) => ({ key: `g${i}`, label: 'É'.repeat(80), entries: Array.from({ length: 200 }, (__, j) => `rubrique.${i}.${j}`) })) });

  it('document de plus de 64 Kio refusé', async () => {
    await expect(app.call('ui.setPreferences', { scope: 'menu', data: big() })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('64 Kio') });
  });
});
