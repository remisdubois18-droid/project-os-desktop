/** V2-4 (D-1 d'AUD-8) : le serveur refuse un dossier relatif à la création et à l'ouverture d'un espace, avec la phrase de l'écran. */
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

const PHRASE = 'Indiquez le chemin complet du dossier, depuis la racine du disque (ou utilisez « Parcourir… »).';
let env: TestEnv;
afterEach(() => {
  env?.cleanup();
  // Défaut d'avant correctif : un dossier relatif serait créé ici ; jamais laissé derrière l'essai.
  rmSync(join(process.cwd(), `v2-4-relatif-${process.pid}`), { recursive: true, force: true });
});

describe('V2-4 : dossier d’espace sans chemin complet', () => {
  it('création : refusée, rien n’est créé dans le dossier de travail du processus', async () => {
    env = testEnv();
    const app = env.makeApp();
    const relatif = `v2-4-relatif-${process.pid}/x`;
    await expect(app.call('workspace.create', { directory: relatif, name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION', message: PHRASE });
    expect(existsSync(join(process.cwd(), relatif))).toBe(false);
    expect(app.currentSession).toBeNull();
  });

  it('ouverture : même refus, pas « ne contient pas d’espace »', async () => {
    env = testEnv();
    const app = env.makeApp();
    await expect(app.call('workspace.open', { directory: 'Mon Espace de travail' })).rejects.toMatchObject({ code: 'VALIDATION', message: PHRASE });
  });

  it('chemin complet : inchangé', async () => {
    env = testEnv();
    const app = env.makeApp();
    const info = await app.call('workspace.create', { directory: join(env.root, 'espaces', 'ok'), name: 'OK' });
    expect(info.name).toBe('OK');
  });
});
