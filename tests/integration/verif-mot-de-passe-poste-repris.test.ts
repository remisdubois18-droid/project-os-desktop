/**
 * Vérification des corrections de l'audit du 21/12/2026 (`docs/qualite/audit-2112/VERIFICATION.md`, défaut V-02) — effet de bord entre
 * la reprise d'un espace par un autre poste (FSE-01, RCD-02) et le changement de mot de passe (D-315, D-396).
 *
 * Le poste A a perdu l'espace, repris par B. A change le mot de passe : la réponse est « rien n'a été enregistré », mais le fichier de
 * clé est déjà réécrit. L'ancien mot de passe, que B et les autres connaissent, n'ouvre plus l'espace.
 *
 * `defautConnu` : l'attente juste échoue aujourd'hui. Quand le défaut est corrigé, l'essai rougit et demande de retirer l'enveloppe.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { KEY_FILE } from '../../src/backend/workspace/keys';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

/** Réussit tant que `attendu` échoue ; rougit dès qu'il passe. */
async function defautConnu(attendu: () => unknown): Promise<void> {
  let corrige = true;
  try {
    await attendu();
  } catch {
    corrige = false;
  }
  expect(corrige, 'Défaut corrigé : garder l’attente, retirer `defautConnu`.').toBe(false);
}

describe('mot de passe changé par un poste dont l’espace a été repris ailleurs', () => {
  for (const renewKey of [false, true]) {
    it(`refus sans rien écrire : fichier de clé inchangé, ancien mot de passe toujours bon (${renewKey ? 'clé renouvelée' : 'clé gardée'})`, async () => {
      env = testEnv();
      const [ancien, nouveau] = [randomUUID(), randomUUID()];
      const dir = join(env.workspacesDir, 'commun');
      const a = env.makeApp({ settingsDir: join(env.root, 'poste-a') });
      await a.call('workspace.create', { directory: dir, name: 'Commun', password: ancien });

      // Verrou de A réécrit au nom d'un autre poste (même jeton), puis repris par B après confirmation.
      const verrou = join(dir, '.project-os.lock');
      const jeton = join(verrou, readdirSync(verrou)[0]!);
      const info = JSON.parse(readFileSync(jeton, 'utf8')) as { since: string };
      writeFileSync(jeton, JSON.stringify({ ...info, host: 'autre-poste' }));
      const b = env.makeApp({ settingsDir: join(env.root, 'poste-b') });
      await b.call('workspace.open', { directory: dir, password: ancien, takeOverLock: { host: 'autre-poste', since: info.since } });

      const cle = readFileSync(join(dir, KEY_FILE), 'utf8');
      await expect(a.call('workspace.setPassword', { current: ancien, password: nouveau, renewKey })).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED' });

      await defautConnu(() => expect(readFileSync(join(dir, KEY_FILE), 'utf8')).toBe(cle));
      await b.call('workspace.close');
      await a.call('workspace.close');
      const c = env.makeApp({ settingsDir: join(env.root, 'poste-c') });
      await defautConnu(() => c.call('workspace.open', { directory: dir, password: ancien }));
    });
  }
});
