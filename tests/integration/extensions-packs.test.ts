/**
 * Pack d'éléments apporté par une extension (mission 4 du chantier N, côté manifeste et installation) : lecture par
 * `packs.read` et import par `packs.import` (fonctions de G, jamais réécrites ici) ; aucun remplacement ni copie sous
 * une autre clé ; pack illisible ou en conflit refusé avant toute écriture ; le pack reste dans la bibliothèque après la
 * désactivation ou la désinstallation (la bibliothèque des éléments réutilisables n'a pas de retrait).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildExtension } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let packText = '';
const EXT = 'exemple.suivi_leger';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  // Pack de référence créé et exporté par les fonctions de G dans un premier espace.
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Source' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
  await app.call('packs.create', { methodKey: 'builtin.simple', methodVersion: '1.3.0', key: 'suivi_actions', version: '1.0.0', name: 'Suivi des actions', workflows: ['action'], forms: [], templates: [] });
  const out = join(env.root, 'suivi.json');
  await app.call('packs.export', { key: 'suivi_actions', version: '1.0.0', path: out });
  packText = readFileSync(out, 'utf8');
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'cible'), name: 'Cible' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
});
afterEach(() => env.cleanup());

const file = (n: string) => join(env.root, n);
const withPack = (name: string, text = packText, version = '1.0.0') => buildExtension(file(name), { version, elementPacks: [{ name: 'Suivi des actions', text }] });

describe('ensemble d’éléments réutilisables apporté par une extension (mission 4)', () => {
  it('inspection puis installation : pack ajouté par l’import de G ; réinstallation sans doublon ; désactivation et désinstallation : le pack reste', async () => {
    const path = withPack('p.posext');
    const i = await app.call('extensions.inspect', { path });
    expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
    const c = i.contributions.find((x) => x.kind === 'pack')!;
    expect(c).toMatchObject({ action: 'add', pack: { key: 'suivi_actions', version: '1.0.0', name: 'Suivi des actions', counts: { workflows: 1, forms: 0, templates: 0 } } });
    // Glossaire (MC77-N-1) : texte affiché par la fenêtre d'installation ; « bibliothèque des éléments réutilisables », jamais seul.
    expect(c.message).toContain('ajouté à la bibliothèque des éléments réutilisables');
    expect(c.message).toContain('il reste dans la bibliothèque des éléments réutilisables si l’extension est désactivée');
    expect(await app.call('packs.list')).toEqual([]);
    const r = await app.call('extensions.install', { path, checksum: i.checksum });
    expect(r.extension.capabilities).toMatchObject({ pack: 1 });
    expect(r.extension.contributions.find((x) => x.kind === 'pack')).toMatchObject({ outcome: 'added', pack: { key: 'suivi_actions', version: '1.0.0', exists: true } });
    expect((await app.call('packs.list')).map((p) => [p.key, p.version, p.origin])).toEqual([['suivi_actions', '1.0.0', 'imported']]);
    // Provenance tracée par le module des packs (contrat de G, MC10-N-1).
    expect((await app.call('packs.list'))[0]!.source).toEqual({ kind: 'extension', extensionId: EXT, extensionVersion: '1.0.0' });
    // Réinstallation : déjà présent à l'identique, aucun doublon.
    const again = await app.call('extensions.inspect', { path });
    expect(again.contributions.find((x) => x.kind === 'pack')!.action).toBe('unchanged');
    await app.call('extensions.install', { path, checksum: again.checksum });
    expect(await app.call('packs.list')).toHaveLength(1);
    // Désactivation, désinstallation : le pack reste dans la bibliothèque.
    await app.call('extensions.disable', { id: EXT, reason: 'essai' });
    await app.call('extensions.uninstall', { id: EXT, reason: 'essai' });
    expect(await app.call('packs.list')).toHaveLength(1);
    expect((await app.call('extensions.get', { id: EXT })).contributions.find((x) => x.kind === 'pack')).toMatchObject({ disabledByExtension: false, pack: { exists: true } });
  });

  it('même clé et version déjà présentes avec un autre contenu : refus bloquant, rien remplacé ni copié ; pack illisible : refus', async () => {
    await app.call('packs.create', { methodKey: 'builtin.simple', methodVersion: '1.3.0', key: 'suivi_actions', version: '1.0.0', name: 'Autre contenu', workflows: ['action'], forms: [], templates: [] });
    const path = withPack('conflit.posext');
    const i = await app.call('extensions.inspect', { path });
    expect(i.findings.find((f) => f.code === 'element_pack_conflict')).toMatchObject({ severity: 'blocking', message: expect.stringContaining('ne la remplace pas et ne l’importe pas sous une autre clé') });
    // Glossaire (MC76-UB-2) : « bibliothèque des éléments réutilisables », jamais « bibliothèque » seul.
    expect(i.findings.find((f) => f.code === 'element_pack_conflict')!.message).toContain('existe déjà dans la bibliothèque des éléments réutilisables avec un autre contenu');
    await expect(app.call('extensions.install', { path, checksum: i.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('packs.list')).map((p) => [p.key, p.name])).toEqual([['suivi_actions', 'Autre contenu']]);
    const broken = buildExtension(file('illisible.posext'), { elementPacks: [{ name: 'Illisible', text: '{"format":"project-os/element-pack","formatVersion":1}' }] });
    const b = await app.call('extensions.inspect', { path: broken });
    expect(b.findings.find((f) => f.code === 'element_pack')).toMatchObject({ severity: 'blocking', message: expect.stringContaining('Ensemble d’éléments réutilisables illisible') });
  });
});

describe('migration extensions.0005_station_grants (table des contributions reconstruite)', () => {
  it('lignes existantes recopiées telles quelles, nature « pack » admise, aucune suppression possible', async () => {
    const { SqliteDb } = await import('../../src/backend/db/sqlite');
    const { extensionsMigrations } = await import('../../src/backend/modules/extensions/migrations');
    const db = new SqliteDb(join(env.root, 'migration.db'));
    try {
      db.exec('PRAGMA foreign_keys = ON');
      for (const m of extensionsMigrations.filter((x) => x.id < 'extensions.0005')) m.up(db as never);
      db.run("INSERT INTO extensions (id, name, description, current_version, state, installed_at, installed_by, updated_at, updated_by) VALUES ('e', 'E', '', '1.0.0', 'active', 't', 'u', 't', 'u')");
      db.run("INSERT INTO extension_versions (extension_id, version, manifest, sha256, stored_path, complete, installed_at, installed_by) VALUES ('e', '1.0.0', '{}', 'x', 'p', 1, 't', 'u')");
      db.run("INSERT INTO extension_contributions (extension_id, version, contribution_id, kind, name, sha256, outcome, method_key, method_version, disabled_by_extension, installed_at) VALUES ('e', '1.0.0', 'm', 'method', 'M', 'h', 'added', 'k', '1.0.0', 1, 't')");
      extensionsMigrations.find((x) => x.id === 'extensions.0005_station_grants')!.up(db as never);
      expect(db.all('SELECT contribution_id, kind, method_key, disabled_by_extension, pack_key FROM extension_contributions')).toEqual([
        { contribution_id: 'm', kind: 'method', method_key: 'k', disabled_by_extension: 1, pack_key: null },
      ]);
      db.run("INSERT INTO extension_contributions (extension_id, version, contribution_id, kind, name, sha256, outcome, installed_at, pack_key, pack_version) VALUES ('e', '1.0.0', 'p', 'pack', 'P', 'h', 'added', 't', 'k', '1.0.0')");
      expect(() => db.run("INSERT INTO extension_contributions (extension_id, version, contribution_id, kind, name, sha256, outcome, installed_at) VALUES ('e', '1.0.0', 'z', 'code', 'Z', 'h', 'added', 't')")).toThrow(/CHECK/);
      expect(() => db.run("DELETE FROM extension_contributions WHERE contribution_id = 'm'")).toThrow(/IMMUTABLE/);
      expect(db.all("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'extension_contributions' AND name LIKE 'extension_%' ORDER BY name").map((r) => (r as { name: string }).name)).toEqual([
        'extension_contributions_method',
        'extension_contributions_pack',
        'extension_contributions_template',
      ]);
    } finally {
      db.close();
    }
  });
});
