/**
 * RCD-18 (audit du 21/12/2026, chantier Fiabilité des données) — une base d'un autre espace posée dans le dossier (avec son fichier
 * de clé) est refusée juste après son ouverture, avant toute écriture : la base n'est pas modifiée, aucune copie de sécurité
 * d'avant mise à jour n'est faite.
 */
import { copyFileSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { KEY_COPY_FILE, KEY_FILE } from '../../src/backend/workspace/keys';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());
const digest = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

describe('RCD-18 — base d’un autre espace', () => {
  it('refus avant toute écriture : base inchangée, rien d’ajouté au dossier', async () => {
    env = testEnv();
    const app = env.makeApp();
    const a = join(env.workspacesDir, 'a');
    const b = join(env.workspacesDir, 'b');
    await app.call('workspace.create', { directory: a, name: 'Espace A' });
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: b, name: 'Espace B' });
    await app.call('projects.create', { name: 'Projet de B', methodKey: 'builtin.simple' });
    await app.call('workspace.close');
    for (const f of [DB_FILE, KEY_FILE, KEY_COPY_FILE]) copyFileSync(join(b, f), join(a, f));
    const before = digest(join(a, DB_FILE));
    const files = readdirSync(a).sort();
    await expect(app.call('workspace.open', { directory: a })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: 'Le manifeste et la base de données ne correspondent pas au même espace.' });
    expect(digest(join(a, DB_FILE))).toBe(before);
    expect(readdirSync(a).sort()).toEqual(files);
  });
});
