/**
 * Essai versionné du §6 de `docs/exploitation/POINT_SYNCHRONISATION.md` (chantier O, UC-42, lot C6 ; revues MC42-O-1,
 * MC43-O-1, MC43-O-3) : point HTTPS réel lancé par `hosting.createLocal` avec le certificat produit par
 * `deploy/point/generer-certificat.sh`. Sans empreinte : configuration acceptée (adresse enregistrée) ; émission d'un
 * jeton de compte, jonction (aucun dossier créé) et déménagement (adresse et empreinte gardées) refusés avec le message
 * cité au §6 ; avec l'empreinte : jeton émis (revue MC45-O-1).
 * Le message attendu est lu dans le §6 lui-même : une citation qui s'écarterait du code fait échouer ce test.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { stopAllLocalPoints } from '../../src/backend/modules/hosting';
import { testEnv, type TestEnv } from '../helpers/backend';

const hasOpenssl = spawnSync('openssl', ['version']).status === 0;
/**
 * Sauté sous Windows (revue MC44-O-2 ; choix réversible, à revoir) : l'essai dépend de `sh` et de
 * `generer-certificat.sh` avec des chemins Windows, et de la résolution de `localhost`, rien de cela n'a été essayé
 * sous Windows ; l'option B de la recette Windows s'arrête à la première erreur. Même garde que le test de K
 * (`sync-epinglage.test.ts`).
 */
const runnable = hasOpenssl && process.platform !== 'win32';
let build: string;
let env: TestEnv | null = null;

beforeAll(() => {
  build = mkdtempSync(join(tmpdir(), 'pos-point-build-'));
  execFileSync(process.execPath, ['scripts/build-point.mjs', join(build, 'point')], { stdio: 'pipe' });
  process.env.POS_POINT_ENTRY = join(build, 'point', 'point.js');
}, 120_000);

afterAll(() => {
  delete process.env.POS_POINT_ENTRY;
  rmSync(build, { recursive: true, force: true });
});

afterEach(async () => {
  await stopAllLocalPoints();
  env?.cleanup();
  env = null;
});

/** Message du §6 (puce « sans empreinte »), lignes du document rejointes. */
function quotedMessage(): string {
  const doc = readFileSync('docs/exploitation/POINT_SYNCHRONISATION.md', 'utf8').replace(/\n\s*/g, ' ');
  const m = /le message « (Certificat du point non reconnu \(DEPTH_ZERO_SELF_SIGNED_CERT\) : .*?« Empreinte du certificat du point »\.) »/.exec(doc);
  expect(m, 'citation du §6 introuvable').not.toBeNull();
  return m![1]!;
}

async function refusal(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  return 'aucune erreur';
}

describe('point HTTPS à certificat autosigné joint sans empreinte (§6)', () => {
  it.skipIf(!runnable)('configuration acceptée (adresse enregistrée) ; émission d’un jeton, jonction et déménagement refusés avec le message cité au §6', async () => {
    env = testEnv();
    const root = env.root;
    const message = quotedMessage();
    const certs = join(root, 'certs');
    const script = spawnSync('sh', ['deploy/point/generer-certificat.sh', '127.0.0.1', certs], { encoding: 'utf8' });
    expect(script.status, script.stderr).toBe(0);
    const app = (name: string): BackendApp =>
      env!.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name });

    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'Camille'), name: 'Équipe' });
    const account = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const created = await a.call('hosting.createLocal', { directory: join(root, 'point'), certificatePath: join(certs, 'point.crt'), keyPath: join(certs, 'point.key') });
    const { url, certificateSha256 } = created.status.point!;
    expect(url).toMatch(/^https:\/\/127\.0\.0\.1:\d+$/);

    // Configuration sans empreinte : adresse enregistrée ; émission d'un jeton refusée avec le message du §6.
    await a.call('sync.configure', { url: url!, profile: 'serveur-local' });
    expect(await a.call('sync.test')).toMatchObject({ ok: false }); // aucun jeton encore sur ce poste
    expect(await refusal(a.call('sync.issueAccountToken', { accountId: account.id, bootstrapToken: created.bootstrapToken }))).toBe(message);

    // Avec l'empreinte : jeton émis.
    await a.call('sync.configure', { url: url!, profile: 'serveur-local', certificateSha256: certificateSha256! });
    const issued = await a.call('sync.issueAccountToken', { accountId: account.id, bootstrapToken: created.bootstrapToken });
    expect(issued.token.length).toBeGreaterThan(20);

    // Jonction sans empreinte : refusée, aucun dossier créé.
    const b = app('Dominique');
    const joined = join(root, 'espaces', 'Dominique');
    expect(await refusal(b.call('sync.join', { url: url!, profile: 'serveur-local', token: issued.token, directory: joined }))).toBe(message);
    expect(existsSync(joined)).toBe(false);

    // Déménagement sans empreinte vers une autre adresse du même point : refusé, adresse et empreinte inchangées.
    const other = url!.replace('127.0.0.1', 'localhost');
    expect(await refusal(a.call('sync.movePoint', { url: other, certificateSha256: null }))).toBe(message);
    const status = await a.call('sync.status');
    expect(status.point).toMatchObject({ url, certificateSha256 });
  }, 120_000);
});
