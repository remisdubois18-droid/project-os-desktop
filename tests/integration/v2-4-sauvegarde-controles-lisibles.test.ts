/** V2-4 (D-6 d'AUD-5) : « Contrôles réalisés » d'une sauvegarde sans nom de format ni de commande interne. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('V2-4 : contrôles d’une sauvegarde en langage clair', () => {
  it('chiffrée : « Archive chiffrée. », empreintes des fichiers, base intègre ; aucun nom technique', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'e'), name: 'E' });
    const path = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: path, password: 'mot-de-passe-de-test' });
    const { checks } = await app.call('backup.inspect', { path, password: 'mot-de-passe-de-test' });
    expect(checks).toContain('Archive chiffrée.');
    expect(checks).toContain('Base de données intègre.');
    expect(checks.filter((c) => /^Empreintes des fichiers conformes \(\d+ éléments\)\.$/.test(c))).toHaveLength(1);
    expect(checks.join('\n')).not.toMatch(/POSENC|SHA-256|quick_check/);
  });
});
