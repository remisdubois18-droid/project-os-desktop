/**
 * GANTT-LIENS (D-258, CH-128) — le type et le décalage voyagent avec la ligne `links` : fichier du projet (`.posprojet`, fait après et
 * avant `core.0018`), export JSON (en clair, anonymisé ou non). Harnais : `f1a-montage` (fichier du projet).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';
import { poste, recognizes, signerOf } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const LINKS = (x: BackendApp) => x.requireSession().db.all<{ id: string; from_id: string; to_id: string; dep_type: string | null; lag_days: number | null }>('SELECT id, from_id, to_id, dep_type, lag_days FROM links ORDER BY id');

describe('fichier du projet (.posprojet)', () => {
  it('déposé puis relu dans un autre espace : le type et le décalage sont gardés, un lien simple reste simple', async () => {
    env = testEnv();
    const paul = (await poste(env, 'Paul')).app;
    const marie = (await poste(env, 'Marie')).app;
    const pr = await paul.call('projects.create', { name: 'Déménagement', methodKey: 'builtin.simple' });
    const a = await paul.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'A' });
    const b = await paul.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'B' });
    const c = await paul.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'C' });
    const typed = await paul.call('links.create', { projectId: pr.id, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'sf', lagDays: 3 });
    const plain = await paul.call('links.create', { projectId: pr.id, fromId: c.id, toId: b.id, kind: 'depends_on' });
    mkdirSync(join(env.root, 'echanges'), { recursive: true });
    const file = join(env.root, 'echanges', 'projet.posprojet');
    await paul.call('projectfile.build', { projectId: pr.id, filePath: file, plain: true });
    const sha = (await call(marie, 'projectfile.inspect', { filePath: file })).bodySha256;
    await call(marie, 'projectfile.apply', { filePath: file, expected: { bodySha256: sha, signerFingerprint: await signerOf(marie, file) } });
    const listed = await marie.call('links.list', { projectId: pr.id });
    expect(listed.find((l) => l.id === typed.id)).toEqual(typed);
    expect(listed.find((l) => l.id === plain.id)).toEqual(plain);
    expect(LINKS(marie)).toEqual(LINKS(paul));
  }, 180_000);

  it('fichier fait avant la migration core.0018 : refusé par un poste à jour (règle du fichier du projet) ; l’espace d’avant, migré, lit « fin → début, 0 jour »', async () => {
    env = testEnv();
    const sans = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: m.migrations.filter((x) => !/^core\.0018_/.test(x.id)) } : m));
    const ancien = env.makeApp({ settingsDir: join(env.root, 'reglages-ancien'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ancien', secrets: new MemorySecretStore(), modules: sans });
    await ancien.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(env.root, 'espaces', 'Ancien'), name: 'Espace ancien' });
    const marie = (await poste(env, 'Marie')).app;
    const pr = await ancien.call('projects.create', { name: 'Avant', methodKey: 'builtin.simple' });
    const a = await ancien.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'A' });
    const b = await ancien.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'B' });
    // Lien écrit comme par une version d'avant (colonnes d'avant).
    const link = newId();
    ancien.requireSession().db.run('INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', link, pr.id, b.id, a.id, 'depends_on', '2026-11-01T08:00:00.000Z', 'Ancien');
    mkdirSync(join(env.root, 'echanges'), { recursive: true });
    const file = join(env.root, 'echanges', 'avant.posprojet');
    await ancien.call('projectfile.build', { projectId: pr.id, filePath: file, plain: true });
    await recognizes(marie, file, 'Ancien');
    // Constat (limite écrite au journal) : le fichier du projet exige le même schéma des deux côtés ; un fichier fait par une version d'avant
    // `core.0018` est refusé par un poste à jour (« version plus ancienne », règle existante du fichier du projet), sans rien écrire. Le lien n'est
    // donc jamais lu de travers : il ne passe pas.
    const refused = await call(marie, 'projectfile.inspect', { filePath: file }).then(() => null, (e) => e);
    expect(refused).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/version plus ancienne/) });
    expect(LINKS(marie)).toEqual([]);
    // Le même espace, ouvert par la version à jour (migration), lit le lien « fin → début, 0 jour » (voir aussi `gantt-liens-contrat`).
    await ancien.call('workspace.close');
    const neuf = env.makeApp({ settingsDir: join(env.root, 'reglages-neuf'), secrets: new MemorySecretStore() });
    await neuf.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(env.root, 'espaces', 'Ancien') });
    expect(await neuf.call('links.list', { projectId: pr.id })).toEqual([
      { id: link, projectId: pr.id, fromId: b.id, toId: a.id, kind: 'depends_on', createdAt: '2026-11-01T08:00:00.000Z', createdBy: 'Ancien' },
    ]);
  }, 180_000);
});

describe('export JSON', () => {
  it('en clair, anonymisé ou non : le lien typé porte ses deux champs ; un lien « fin → début, 0 jour » n’en porte aucun', async () => {
    env = testEnv();
    const x = env.makeApp();
    await x.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const pr = await x.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await x.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'A' });
    const b = await x.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'B' });
    const c = await x.call('items.create', { projectId: pr.id, typeKey: 'action', title: 'C' });
    const typed = await x.call('links.create', { projectId: pr.id, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'ff', lagDays: -2 });
    const plain = await x.call('links.create', { projectId: pr.id, fromId: c.id, toId: b.id, kind: 'depends_on' });
    for (const anonymizeOthers of [false, true]) {
      const dest = join(env.root, `export-${anonymizeOthers ? 'anonyme' : 'complet'}.json`);
      await call(x, 'backup.exportData', { destination: dest, plain: true, ...(anonymizeOthers ? { privacy: { anonymizeOthers: true } } : {}) });
      const doc = JSON.parse(readFileSync(dest, 'utf8')) as { links: Record<string, unknown>[] };
      const t = doc.links.find((l) => l.id === typed.id)!;
      const s = doc.links.find((l) => l.id === plain.id)!;
      expect(t, `export ${anonymizeOthers ? 'anonymisé' : 'complet'}`).toMatchObject({ dependencyType: 'ff', lagDays: -2 });
      expect(s).not.toHaveProperty('dependencyType');
      expect(s).not.toHaveProperty('lagDays');
    }
  }, 120_000);
});
