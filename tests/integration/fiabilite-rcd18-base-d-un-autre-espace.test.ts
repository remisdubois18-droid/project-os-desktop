/**
 * RCD-18 (audit du 21/12/2026, chantier Fiabilité des données) — une base d'un autre espace posée dans le dossier (avec son fichier
 * de clé) est refusée juste après son ouverture, avant toute écriture : la base n'est pas modifiée, aucune copie de sécurité
 * d'avant mise à jour n'est faite.
 * V-22 : un essai par contrôle précoce. Le contrôle final de l'ouverture refuse aussi, mais trop tard : la base de l'autre espace
 * serait déjà mise à jour (base chiffrée) ou chiffrée (base d'avant le chiffrement).
 */
import { copyFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { KEY_COPY_FILE, KEY_FILE } from '../../src/backend/workspace/keys';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { openWorkspaceDb, testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());
const digest = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

describe('RCD-18 — base d’un autre espace', () => {
  it('refus avant toute écriture : base inchangée, rien d’ajouté au dossier', async () => {
    env = testEnv();
    const app = env.makeApp();
    const a = join(env.workspacesDir, 'a');
    const b = join(env.workspacesDir, 'b');
    await app.call('workspace.create', { directory: a, name: 'Espace de travail A' });
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: b, name: 'Espace B' });
    await app.call('projects.create', { name: 'Projet de B', methodKey: 'builtin.simple' });
    await app.call('workspace.close');
    for (const f of [DB_FILE, KEY_FILE, KEY_COPY_FILE]) copyFileSync(join(b, f), join(a, f));
    const before = digest(join(a, DB_FILE));
    const files = readdirSync(a).sort();
    await expect(app.call('workspace.open', { directory: a })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: 'Le manifeste et la base de données ne correspondent pas au même Espace de travail.' });
    expect(digest(join(a, DB_FILE))).toBe(before);
    expect(readdirSync(a).sort()).toEqual(files);
  });

  /** Dossiers de deux espaces fermés, créés par une même version. */
  async function two() {
    env = testEnv();
    const app = env.makeApp();
    const [a, b] = [join(env.workspacesDir, 'a'), join(env.workspacesDir, 'b')];
    for (const [directory, name] of [[a, 'Espace de travail A'], [b, 'Espace B']] as const) {
      await app.call('workspace.create', { directory, name });
      await app.call('workspace.close');
    }
    return { a, b };
  }
  const tree = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort();
  const refused = { code: 'WORKSPACE_INVALID', message: 'Le manifeste et la base de données ne correspondent pas au même Espace de travail.' };

  it('V-22 : une mise à jour attend : la base de l’autre espace n’est ni mise à jour, ni copiée', async () => {
    const { a, b } = await two();
    for (const f of [DB_FILE, KEY_FILE, KEY_COPY_FILE]) copyFileSync(join(b, f), join(a, f));
    const before = digest(join(a, DB_FILE));
    const files = tree(a);
    const newer = env.makeApp({ modules: [...BACKEND_MODULES, { id: 'demo', migrations: [{ id: 'demo.0001_table', description: 'essai', up: (db) => db.exec('CREATE TABLE demo_1 (id TEXT)') }] }] });
    await expect(newer.call('workspace.open', { directory: a })).rejects.toMatchObject(refused);
    expect(tree(a)).toEqual(files);
    expect(digest(join(a, DB_FILE))).toBe(before);
  });

  it('V-22 : base en clair d’un autre espace, protection acceptée : elle n’est pas chiffrée', async () => {
    const { a, b } = await two();
    const db = openWorkspaceDb(b, env.settingsDir);
    db.rekey(null);
    db.close();
    copyFileSync(join(b, DB_FILE), join(a, DB_FILE));
    for (const f of [KEY_FILE, KEY_COPY_FILE]) rmSync(join(a, f));
    const before = digest(join(a, DB_FILE));
    const files = tree(a);
    // Poste qui ne connaît pas l'espace : il propose de protéger la base par un mot de passe.
    const other = env.makeApp({ settingsDir: join(env.root, 'autre-poste') });
    await expect(other.call('workspace.open', { directory: a, protectWithPassword: 'essai-chiffrement' })).rejects.toMatchObject(refused);
    expect(digest(join(a, DB_FILE))).toBe(before);
    expect(tree(a)).toEqual(files);
  });
});
