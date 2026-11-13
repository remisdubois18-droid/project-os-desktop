/** V2-4 (D-10 d'AUD-5) : réglages du poste illisibles (copie gardée) ; réglages qui ne s'écrivent pas pendant l'ouverture d'un espace. */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

describe('V2-4 : réglages du poste', () => {
  it('fichier illisible : les valeurs par défaut servent, mais une copie du fichier abîmé est gardée avant tout écrasement', () => {
    env = testEnv();
    mkdirSync(env.settingsDir, { recursive: true });
    const file = join(env.settingsDir, 'settings.json');
    const abime = '{"version":1,"profile":{"id":"p1","name":"Camille"},"recent":[';
    writeFileSync(file, abime);
    const store = new AppSettingsStore(env.settingsDir);
    expect(store.get().profile).toBeNull();
    store.update((s) => {
      s.lastWorkspace = '/tmp/x';
    });
    const copies = readdirSync(env.settingsDir).filter((n) => n !== 'settings.json' && n.startsWith('settings') && n.includes('illisible'));
    expect(copies).toHaveLength(1);
    expect(readFileSync(join(env.settingsDir, copies[0]!), 'utf8')).toBe(abime);
    // Le fichier courant est un réglage valide.
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ version: 1, lastWorkspace: '/tmp/x' });
  });

  it('fichier valide ou absent : aucune copie', () => {
    env = testEnv();
    const store = new AppSettingsStore(env.settingsDir);
    store.update((s) => {
      s.lastWorkspace = '/tmp/x';
    });
    new AppSettingsStore(env.settingsDir).update((s) => {
      s.lastWorkspace = '/tmp/y';
    });
    expect(readdirSync(env.settingsDir).filter((n) => n.includes('illisible'))).toEqual([]);
  });

  it('les réglages ne s’écrivent pas (disque plein) : l’espace s’ouvre quand même et reste cohérent', async () => {
    env = testEnv();
    const app = env.makeApp();
    // Le profil du poste est déjà écrit (sans lui, l'ouverture est refusée à juste titre : l'identité ne serait pas gardée).
    app.profile();
    // Un dossier à la place du fichier : le renommage du réglage échoue ensuite à chaque écriture.
    rmSync(join(env.settingsDir, 'settings.json'));
    mkdirSync(join(env.settingsDir, 'settings.json'));
    const dir = join(env.root, 'espaces', 'e');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const info = await app.call('workspace.create', { directory: dir, name: 'E' });
    expect(info.name).toBe('E');
    expect(app.currentSession).not.toBeNull();
    expect(existsSync(dir)).toBe(true);
    // L'échec n'est pas muet : il est journalisé.
    expect(log).toHaveBeenCalled();
  });
});
