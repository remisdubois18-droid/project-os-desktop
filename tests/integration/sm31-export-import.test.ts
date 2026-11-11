/**
 * SM-31 et SM-32 — les six méthodes 2.0.0 dans un espace réel : ajout depuis la bibliothèque (barre de publication « zéro bloquant »),
 * export puis import dans un espace vide (même empreinte), projet resté sur sa 1.0.0 après l'ajout de la 2.0.0, projet neuf sur la 2.0.0.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEYS = ['pret.etapes', 'pret.cinq_temps', 'pret.iterations_courtes', 'pret.flux', 'pret.cycle_v', 'pret.services'] as const;
const lib = (key: string, version: string): MethodDefinition => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version)!.definition;

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

async function workspace(name = 'ws', settings = 'reglages'): Promise<BackendApp> {
  env ??= testEnv();
  const app = env.makeApp({ settingsDir: join(env.root, settings) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, name), name });
  return app;
}

describe.each(KEYS)('SM-31 / SM-32 : %s@2.0.0 dans un espace', (key) => {
  it('critère 2 : ajoutée par la barre de publication sans bloquant, exportée, importée dans un espace vide avec la même empreinte', async () => {
    const def = lib(key, '2.0.0');
    expect(def, `${key}@2.0.0`).toBeDefined();
    const a = await workspace('a', 'reglages-a');
    const added = await a.call('methods.importDefinition', { definition: def });
    expect(added.created).toBe(true);
    expect(added.warnings).toBeUndefined();
    expect(added.record).toMatchObject({ key, version: '2.0.0', status: 'published', origin: 'imported', checksum: checksumOf(def) });
    expect((await a.call('methods.validate', { definition: def })).issues).toEqual([]);

    const file = join(env!.root, `${key}.json`);
    const exported = await a.call('studio.exportPack', { key, version: '2.0.0', path: file });
    const envelope = JSON.parse(readFileSync(file, 'utf8')) as { formatVersion: number; methodChecksum: string };
    expect(envelope.formatVersion).toBe(2);
    expect(envelope.methodChecksum).toBe(added.record.checksum);

    const b = await workspace('b', 'reglages-b');
    expect((await b.call('methods.list')).some((m) => m.key === key)).toBe(false);
    const preview = await b.call('studio.readPack', { path: file });
    expect(preview.issues).toEqual([]);
    expect(preview.checksum).toBe(exported.checksum);
    const imported = await b.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: key });
    expect(imported.created).toBe(true);
    expect(imported.record.checksum).toBe(added.record.checksum);
    expect((await b.call('methods.get', { key, version: '2.0.0' })).definition).toEqual(def);
  }, 60_000);

  it('critère 4 : un projet sur la 1.0.0 continue après l’ajout de la 2.0.0 ; un projet neuf peut choisir l’une ou l’autre', async () => {
    const v1 = lib(key, '1.0.0');
    const v2 = lib(key, '2.0.0');
    expect(v2, `${key}@2.0.0`).toBeDefined();
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: v1 });
    const project = await app.call('projects.create', { name: 'Sur 1.0.0', methodKey: key, methodVersion: '1.0.0' });
    expect(project.methodVersion).toBe('1.0.0');
    const action = v1.objectTypes.find((t) => t.traits.includes('action'))!.key;
    const item = await app.call('items.create', { projectId: project.id, typeKey: action, title: 'Avant la 2.0.0' });
    const before = await app.call('phases.overview', { projectId: project.id });

    await app.call('methods.importDefinition', { definition: v2 });
    const after = await app.call('projects.get', { id: project.id });
    expect(after.project.methodVersion).toBe('1.0.0');
    expect((await app.call('items.get', { id: item.id })).title).toBe('Avant la 2.0.0');
    const overview = await app.call('phases.overview', { projectId: project.id });
    expect(overview.current).toBe(before.current);
    expect(overview.checks.map((c) => c.message)).toEqual(before.checks.map((c) => c.message));
    // L'élément se déplace toujours : la 1.0.0 n'a pas bougé.
    const moved = await app.call('items.update', { id: item.id, rev: (await app.call('items.get', { id: item.id })).rev, title: 'Toujours modifiable' });
    expect(moved.title).toBe('Toujours modifiable');

    const neuf = await app.call('projects.create', { name: 'Sur 2.0.0', methodKey: key, methodVersion: '2.0.0' });
    expect(neuf.methodVersion).toBe('2.0.0');
    const first = (await app.call('phases.overview', { projectId: neuf.id })).current;
    expect(first).toBe(v2.phases[0]!.key);
  }, 60_000);
});
