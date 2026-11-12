/**
 * F1B — montage commun des essais de la signature : deux ou trois postes (Paul, Marie, Léa), chacun une application distincte
 * avec ses réglages, son profil, son espace, **son horloge injectée** et **son coffre mémoire passé explicitement** (pour que
 * l'aide d'essai atteigne la clé : resigner, lire l'empreinte). Un dossier partagé commun. Statut maximal de la preuve :
 * « intégré (Linux), postes simulés » : jamais deux ordinateurs réels, jamais un vrai trousseau.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sign } from 'node:crypto';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, vaultLockedError, type SecretStore } from '../../src/backend/app/secrets';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { PROJECT_SIGNATURE_ALGORITHM, PROJECT_SIGNATURE_VERSION } from '../../src/core/contracts/project-signature';
import { signedMessage } from '../../src/core/domain/project-signature';
import { fingerprintOf, readOwnSigner, SIGNING_KEY } from '../../src/backend/modules/projectfile/signature';
import { call, spaceFingerprint, tree, clockAt, type TestClock } from './f3-montage';
import { demenagementMethod, METHOD_KEY, seedDemenagement, testEnv, type Seed, type TestEnv } from './f1a-montage';

export { call, tree, spaceFingerprint };
export type { Seed, TestEnv, TestClock };

/** Coffre qu'on peut verrouiller (comme un coffre applicatif `.posvault` fermé) ou rendre inutilisable. */
export class SwitchVault implements SecretStore {
  locked = false;
  readonly inner = new MemorySecretStore();
  usable = true;
  reads = 0;
  writes = 0;
  available(): boolean {
    return this.usable;
  }
  set(key: string, value: string): void {
    if (this.locked) throw vaultLockedError();
    this.writes++;
    if (!this.usable) throw new Error('coffre inutilisable');
    this.inner.set(key, value);
  }
  get(key: string): string | null {
    this.reads++;
    if (this.locked) throw vaultLockedError();
    return this.inner.get(key);
  }
  delete(key: string): boolean {
    if (this.locked) throw vaultLockedError();
    return this.inner.delete(key);
  }
  keys(prefix?: string): string[] {
    if (this.locked) throw vaultLockedError();
    return this.inner.keys(prefix);
  }
}

export interface SignStation {
  app: BackendApp;
  directory: string;
  clock: TestClock;
  name: string;
  vault: SwitchVault;
}

export async function signStation(env: TestEnv, userName: string, iso: string): Promise<SignStation> {
  const clock = clockAt(iso);
  const vault = new SwitchVault();
  const app = env.makeApp({ settingsDir: join(env.root, `reglages-${userName}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: userName, clock, secrets: vault });
  const directory = join(env.root, 'espaces', userName);
  await app.call('workspace.create', { directory, name: `Espace de ${userName}` });
  await app.call('methods.importDefinition', { definition: demenagementMethod() });
  return { app, directory, clock, name: userName, vault };
}

export interface SignKit {
  env: TestEnv;
  paul: SignStation;
  marie: SignStation;
  lea: SignStation | null;
  seed: Seed;
  shared: string;
  reserved: string;
  files(): string[];
}

export async function signKit(options: { lea?: boolean; start?: string } = {}): Promise<SignKit> {
  const start = options.start ?? '2026-10-30T09:00:00.000Z';
  const env = testEnv();
  const shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  const paul = await signStation(env, 'Paul', start);
  await call(paul.app, 'documents.setFolder', { folderPath: shared });
  const seed = await seedDemenagement(paul.app, env);
  const marie = await signStation(env, 'Marie', start);
  await call(marie.app, 'documents.setFolder', { folderPath: shared });
  const lea = options.lea ? await signStation(env, 'Léa', start) : null;
  if (lea) await call(lea.app, 'documents.setFolder', { folderPath: shared });
  const reserved = join(shared, PROJECT_FILES_DIR);
  return { env, paul, marie, lea, seed, shared, reserved, files: () => (existsSync(reserved) ? readdirSync(reserved).sort() : []) };
}

/** Empreinte du sceau d'un poste telle que le coffre la garde (sans rien créer) : `null` s'il n'y en a pas. */
export function ownFingerprint(s: SignStation): string | null {
  const r = readOwnSigner(s.vault.inner);
  return r.state === 'ready' ? r.signer.fingerprint : null;
}

/** Octets de tout ce que le coffre d'un poste garde (pour chercher la clé dans les sorties). */
export const vaultDump = (s: SignStation): string => JSON.stringify(s.vault.inner.keys().map((k) => [k, s.vault.inner.get(k)]));

/** Sépare un fichier du projet en en-tête (objet) et corps (texte). */
export function split(bytes: Buffer): { header: Record<string, any>; bodyText: string } {
  const text = bytes.toString('utf8');
  const i = text.indexOf('\n');
  return { header: JSON.parse(text.slice(0, i)), bodyText: text.slice(i + 1) };
}

/**
 * Resigne un en-tête avec le sceau d'un poste simulé (clé lue dans son coffre mémoire). `header` perd son ancien membre
 * `signature`. Sert aux fichiers forgés des essais : le jugement, lui, reste le vrai.
 */
export function resign(header: Record<string, any>, station: SignStation, domain?: string): Record<string, any> {
  const r = readOwnSigner(station.vault.inner);
  if (r.state !== 'ready') throw new Error('Ce poste simulé n’a pas encore de sceau (createSigner).');
  const { signature: _drop, ...rest } = header;
  void _drop;
  const sig = sign(null, Buffer.from(signedMessage(rest, domain), 'utf8'), r.signer.privateKey);
  return { ...rest, signature: { v: PROJECT_SIGNATURE_VERSION, alg: PROJECT_SIGNATURE_ALGORITHM, publicKey: r.signer.publicKeyDer.toString('base64'), signature: sig.toString('base64') } };
}

export const joinFile = (header: object, bodyText: string): Buffer => Buffer.from(`${JSON.stringify(header)}\n${bodyText}`, 'utf8');

/** Un petit projet propre à un poste (Marie, Léa n'ont pas le jeu de Paul) : son identifiant. */
export async function ownProject(s: SignStation, name = 'Petit projet'): Promise<string> {
  const p = await call(s.app, 'projects.create', { name, code: name.slice(0, 3).toUpperCase(), methodKey: METHOD_KEY });
  await call(s.app, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Une action' });
  return p.id as string;
}

/** Fabrique le fichier d'un projet par `build` puis le signe avec le sceau de la station (le sceau est créé par le geste « createSigner »). */
export async function builtAndSigned(s: SignStation, projectId: string, to: string, name = 'fichier.posprojet'): Promise<string> {
  await call(s.app, 'projectfile.createSigner', {});
  const built = await call(s.app, 'projectfile.build', { projectId, filePath: join(to, name), plain: true });
  const { header, bodyText } = split(readFileSync(built.path));
  writeFileSync(built.path, joinFile(resign({ ...header, formatVersion: 2 }, s), bodyText));
  return built.path;
}

export { fingerprintOf, SIGNING_KEY };

/* ------------------------------------------------------------------ Aides de R2 (signer, juger) ------------ */

/** Aperçu puis reprise, comme l'écran : `expected` redonne ce que l'aperçu a montré, signataire compris. */
export async function takeFile(s: SignStation, path: string, motive?: string): Promise<any> {
  const insp = await call(s.app, 'projectfile.inspect', { filePath: path });
  return call(s.app, 'projectfile.take', {
    filePath: path,
    expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint },
    ...(motive === undefined ? {} : { motive }),
  });
}

/** Erreur d'un appel (jamais une réussite) ; échoue l'essai si l'appel réussit. */
export async function failure(p: Promise<unknown>): Promise<any> {
  const r = await p.then(() => ({ ok: true }) as const, (e) => ({ ok: false, e }) as const);
  if (r.ok) throw new Error('L’appel aurait dû être refusé.');
  return r.e;
}

export const headerOf = (path: string): Record<string, any> => split(readFileSync(path)).header;

/** Réécrit un fichier sur place : l'en-tête est transformé, puis resigné (par `signer`) ou laissé tel quel (`signer: null`). */
export function rewriteHeader(path: string, change: (h: Record<string, any>) => Record<string, any>, signer: SignStation | null): void {
  const { header, bodyText } = split(readFileSync(path));
  const next = change({ ...header });
  writeFileSync(path, joinFile(signer ? resign(next, signer) : next, bodyText));
}

/** Écrit un fichier de plus dans le dossier réservé (copie d'un fichier existant, transformée). */
export function plant(kit: SignKit, name: string, bytes: Buffer): string {
  mkdirSync(kit.reserved, { recursive: true });
  const path = join(kit.reserved, name);
  writeFileSync(path, bytes);
  return path;
}

/** Empreinte de ce qui peut changer chez un poste : toutes les tables, dossier partagé, clés du coffre (les valeurs ne sont pas lues). */
export const stationState = (kit: SignKit, s: SignStation): string => JSON.stringify([spaceFingerprint(s.app.requireSession().db), s.vault.inner.keys(), tree(kit.shared), tree(s.directory)]);
