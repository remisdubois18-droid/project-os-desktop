/**
 * Sonde de la recette Windows (audit du 17/12/2026, G1 : espace pas ouvert 10 s après « Créer l'espace » dans des
 * parcours) : durée de chaque étape de la création d'un espace dans un processus neuf (caches de `acl.ts` vides, comme
 * la partie locale à chaque lancement, D-331). Imprime les durées ; n'échoue que sur une erreur. Jouée sous Windows seulement.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'vitest';
import { currentUserSid, hardenDirectory, volumeFileSystem } from '../../src/backend/util/acl';
import { newWorkspaceKey } from '../../src/backend/workspace/keys';
import { testEnv } from '../helpers/backend';

const ms = (t0: number) => Math.round(performance.now() - t0);

describe.skipIf(process.platform !== 'win32')('G1 — création d’un espace sous Windows', () => {
  it('sonde : durée de chaque étape de la création d’un espace (processus neuf)', async () => {
    const env = testEnv();
    const lignes: string[] = [];
    let t = performance.now();
    currentUserSid();
    lignes.push(`compte (whoami) : ${ms(t)} ms`);
    const d = join(env.workspacesDir, 'nu');
    mkdirSync(d, { recursive: true });
    t = performance.now();
    const pose = hardenDirectory(d);
    lignes.push(`durcissement d'un dossier (icacls) : ${pose.kind} en ${ms(t)} ms`);
    const app = env.makeApp();
    t = performance.now();
    newWorkspaceKey(app.keys, new Date().toISOString(), 'essai-chiffrement', true);
    lignes.push(`clé et mot de passe (scrypt, coffre) : ${ms(t)} ms`);
    for (let i = 0; i < 3; i++) {
      t = performance.now();
      await app.call('workspace.create', { directory: join(env.workspacesDir, `ws${i}`), name: 'Espace', password: 'essai-chiffrement', rememberOnStation: true });
      lignes.push(`workspace.create n° ${i + 1} : ${ms(t)} ms`);
    }
    // En dernier : relever le type plus tôt remplirait le cache et masquerait un coût resté dans la création.
    t = performance.now();
    const fs = volumeFileSystem(env.workspacesDir);
    lignes.push(`type du volume (PowerShell, plus demandé à la création) : ${fs ?? '?'} en ${ms(t)} ms`);
    env.cleanup();
    console.log(lignes.map((l) => `[g1-creation] ${l}`).join('\n'));
  }, 180_000);
});
