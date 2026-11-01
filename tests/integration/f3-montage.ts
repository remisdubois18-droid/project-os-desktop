/**
 * F3 — montage commun des essais du relais d'un projet : Paul, Marie (et Léa) sont des applications distinctes (leurs
 * réglages, leur profil, leur espace) qui règlent **le même dossier temporaire** comme Dossier des documents, chacune avec
 * **sa propre horloge injectée** (jamais une variable d'environnement). Statut maximal de la preuve : « intégré (Linux), postes
 * simulés » : aucun deuxième ordinateur, aucun vrai décalage d'horloge.
 */
import { mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { call, tree, type DepositKit } from './f2-montage';
import { demenagementMethod, introduce, setForgeSigner, seedDemenagement, spaceFingerprint, testEnv, type Seed, type TestEnv } from './f1a-montage';

export { call, tree, spaceFingerprint };
export type { Seed, TestEnv };

/** Horloge d'un poste : réglable, jamais lue d'ailleurs. */
export interface TestClock {
  (): Date;
  set(iso: string): void;
  shift(ms: number): void;
}

export function clockAt(iso: string): TestClock {
  let now = new Date(iso).getTime();
  const fn = (() => new Date(now)) as TestClock;
  fn.set = (v: string) => {
    now = new Date(v).getTime();
  };
  fn.shift = (ms: number) => {
    now += ms;
  };
  return fn;
}

export interface Station {
  app: BackendApp;
  directory: string;
  clock: TestClock;
  name: string;
  secrets: MemorySecretStore;
}

export interface RelayKit {
  env: TestEnv;
  paul: Station;
  marie: Station;
  lea: Station | null;
  seed: Seed;
  shared: string;
  reserved: string;
  files(): string[];
  /** Empreinte de ce qui peut changer chez un poste : toutes les tables (project_relays comprise), dossier partagé. */
  state(s?: Station): string;
}

/** Poste à horloge injectée : même chaîne de création que `poste` de F1A, plus `clock`. */
export async function stationAt(env: TestEnv, userName: string, iso: string): Promise<Station> {
  const clock = clockAt(iso);
  const secrets = new MemorySecretStore();
  const app = env.makeApp({ settingsDir: join(env.root, `reglages-${userName}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: userName, clock, secrets });
  const directory = join(env.root, 'espaces', userName);
  await app.call('workspace.create', { directory, name: `Espace de ${userName}` });
  await app.call('methods.importDefinition', { definition: demenagementMethod() });
  return { app, directory, clock, name: userName, secrets };
}

export async function relayKit(options: { lea?: boolean; seedProject?: boolean; start?: string } = {}): Promise<RelayKit> {
  const start = options.start ?? '2026-10-30T09:00:00.000Z';
  const env = testEnv();
  const shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  const paul = await stationAt(env, 'Paul', start);
  await call(paul.app, 'documents.setFolder', { folderPath: shared });
  const seed = options.seedProject === false ? ({ projectId: '' } as Seed) : await seedDemenagement(paul.app, env);
  const marie = await stationAt(env, 'Marie', start);
  await call(marie.app, 'documents.setFolder', { folderPath: shared });
  const lea = options.lea ? await stationAt(env, 'Léa', start) : null;
  if (lea) await call(lea.app, 'documents.setFolder', { folderPath: shared });
  // Chacun a reconnu les autres par le vrai geste (un fichier de présentation signé, hors du dossier partagé).
  const everyone = [paul, marie, ...(lea ? [lea] : [])];
  for (const from of everyone) for (const to of everyone) if (from !== to) await introduce(from, from.name, to.app, env);
  setForgeSigner(paul.secrets);
  const reserved = join(shared, PROJECT_FILES_DIR);
  return {
    env,
    paul,
    marie,
    lea,
    seed,
    shared,
    reserved,
    files: () => (existsSync(reserved) ? readdirSync(reserved).sort() : []),
    state: (s = paul) => JSON.stringify([tree(shared), spaceFingerprint(s.app.requireSession().db)]),
  };
}

/**
 * F3B : une écriture chez celui qui a donné demande l'accord de la personne. Comme l'écran, cet appel tente l'écriture ; si le
 * service la refuse (`lent_confirmation_required`), il confirme avec le jeton du refus puis la rejoue **une fois**. L'assertion
 * des essais qui l'emploient reste la même : seul le geste d'accord est ajouté.
 */
export async function callConfirmed(app: BackendApp, method: string, params: unknown): Promise<any> {
  try {
    return await call(app, method, params);
  } catch (e: any) {
    const d = e?.details;
    if (d?.reason !== 'lent_confirmation_required' || !d.token) throw e;
    await call(app, 'projectfile.confirmLentWrite', { projectId: d.projectId, token: d.token });
    return call(app, method, params);
  }
}

export type { DepositKit };
