/**
 * D-396 (SEC-N09) : échec juste après la bascule du renouvellement de la clé (fichier de clé impossible à réécrire, ex.
 * antivirus) : l'espace est fermé (aucune sauvegarde ne peut joindre l'ancien fichier de clé à la base rechiffrée), rien
 * n'est perdu, et la prochaine ouverture termine le renouvellement.
 */
import { existsSync, readFileSync } from 'node:fs';

import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RENEW_KEY_FILE } from '../../src/backend/workspace/key-renewal';
import { KEY_COPY_FILE, KEY_FILE, openKeyFile, readKeyFile } from '../../src/backend/workspace/keys';
import { removeTreeSync } from '../../src/backend/util/files';
import { testEnv, type TestEnv } from '../helpers/backend';

const refus = vi.hoisted(() => ({ actif: false }));
vi.mock('../../src/backend/workspace/keys', async (original) => {
  const m = await original<typeof import('../../src/backend/workspace/keys')>();
  return {
    ...m,
    writeKeyFile: (...args: Parameters<typeof m.writeKeyFile>) => {
      // Réécriture du fichier de clé définitif refusée (le fichier à part s'écrit) : comme un antivirus qui le retient.
      if (refus.actif && (args[2] === undefined || args[2] === m.KEY_FILE)) throw new Error('écriture refusée (essai)');
      return m.writeKeyFile(...args);
    },
  };
});

const OLD_PW = 'girafe cartable orage velours';
const NEW_PW = 'marteau citron nuage piano';
let env: TestEnv | null = null;
const extra: string[] = [];
afterEach(() => {
  refus.actif = false;
  env?.cleanup();
  env = null;
  for (const d of extra.splice(0)) removeTreeSync(d);
});

describe('renouvellement de la clé : échec après la bascule', () => {
  it('espace fermé, ancien fichier de clé gardé, renouvellement terminé à la réouverture avec le nouveau mot de passe', async () => {
    env = testEnv();
    const dir = join(env.workspacesDir, 'h');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'H', password: OLD_PW });
    await app.call('projects.create', { name: 'Témoin', methodKey: 'builtin.simple' });
    const oldKeyId = readKeyFile(dir)!.keyId;
    refus.actif = true;
    await expect(app.call('workspace.setPassword', { current: OLD_PW, password: NEW_PW, renewKey: true })).rejects.toMatchObject({
      code: 'INTERNAL',
      message: expect.stringMatching(/l’Espace de travail a été fermé/),
      details: { keyRenewed: true },
    });
    refus.actif = false;
    expect(await app.call('workspace.current')).toBeNull();
    expect(readKeyFile(dir)!.keyId).toBe(oldKeyId);
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(true);
    // Ni clé gardée, ni clé en mémoire : le mot de passe est demandé ; l'ancien n'ouvre plus la base.
    await expect(app.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await expect(app.call('workspace.open', { directory: dir, password: OLD_PW })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { renewalInterrupted: true } });
    await app.call('workspace.open', { directory: dir, password: NEW_PW });
    expect((await app.call('projects.list')).map((p) => p.name)).toEqual(['Témoin']);
    const file = readKeyFile(dir)!;
    expect(file.keyId).not.toBe(oldKeyId);
    expect(openKeyFile(file, NEW_PW)).not.toBeNull();
    expect(readFileSync(join(dir, KEY_COPY_FILE), 'utf8')).toBe(readFileSync(join(dir, KEY_FILE), 'utf8'));
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
  });
});
