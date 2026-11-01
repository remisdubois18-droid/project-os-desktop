/**
 * F2 — montage commun des essais du dépôt dans le dossier partagé : Paul et Marie sont deux applications distinctes (leurs
 * réglages, leur profil, leur espace) qui règlent **le même dossier temporaire** comme Dossier des documents ; le jeu
 * « Déménagement » de F1A est rangé après le réglage du dossier de Paul, donc son document est dans le dossier partagé et sa
 * pièce de carte reste dans l'espace. Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import type { MemorySecretStore } from '../../src/backend/app/secrets';
import { introduce, poste, setForgeSigner, seedDemenagement, spaceFingerprint, testEnv, type Seed, type TestEnv } from './f1a-montage';

export { poste, seedDemenagement, spaceFingerprint, testEnv };
export type { Seed, TestEnv };

export const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

export interface DepositKit {
  env: TestEnv;
  paul: { app: BackendApp; directory: string; secrets: MemorySecretStore };
  marie: { app: BackendApp; directory: string; secrets: MemorySecretStore };
  seed: Seed;
  shared: string;
  reserved: string;
  deposit(app?: BackendApp, projectId?: string): Promise<any>;
  files(): string[];
  /** Empreinte de tout ce qui peut changer : tables de l'espace, dossier partagé (noms, types, tailles), temporaires. */
  state(app?: BackendApp): string;
}

/** Arbre d'un dossier : chemins relatifs, genre et taille ; sans suivre les liens. */
export function tree(dir: string): string[] {
  if (!existsSync(dir)) return ['(absent)'];
  const out: string[] = [];
  const walk = (d: string, rel: string): void => {
    for (const name of readdirSync(d).sort()) {
      const path = join(d, name);
      const st = lstatSync(path);
      const r = rel ? `${rel}/${name}` : name;
      out.push(`${r}:${st.isDirectory() ? 'd' : st.isSymbolicLink() ? 'l' : `f${st.size}`}`);
      if (st.isDirectory()) walk(path, r);
    }
  };
  walk(dir, '');
  return out;
}

export async function depositKit(options: { seedProject?: boolean } = {}): Promise<DepositKit> {
  const env = testEnv();
  const shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  const paul = await poste(env, 'Paul');
  await call(paul.app, 'documents.setFolder', { folderPath: shared });
  const seed = options.seedProject === false ? ({ projectId: '' } as Seed) : await seedDemenagement(paul.app, env);
  const marie = await poste(env, 'Marie');
  await call(marie.app, 'documents.setFolder', { folderPath: shared });
  // Chacun a reconnu l'autre par le vrai geste (un fichier de présentation signé, hors du dossier partagé).
  await introduce(paul, 'Paul', marie.app, env);
  await introduce(marie, 'Marie', paul.app, env);
  setForgeSigner(paul.secrets); // les fichiers forgés des essais sont resignés par Paul, que Marie reconnaît
  const reserved = join(shared, PROJECT_FILES_DIR);
  return {
    env,
    paul,
    marie,
    seed,
    shared,
    reserved,
    deposit: (app = paul.app, projectId = seed.projectId) => call(app, 'projectfile.deposit', { projectId, plain: true }),
    files: () => (existsSync(reserved) ? readdirSync(reserved).sort() : []),
    state: (app = paul.app) => JSON.stringify([tree(shared), spaceFingerprint(app.requireSession().db), statSync(shared).isDirectory()]),
  };
}
