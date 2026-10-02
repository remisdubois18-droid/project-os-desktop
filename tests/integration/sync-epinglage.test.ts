/**
 * Épinglage de l'empreinte du certificat du point (demande O-3, UC42.epinglage-point, choix de la coordination R-42) :
 * point HTTPS **réel** à certificat autosigné produit par `deploy/point/generer-certificat.sh` (comme l'essai d'O, §6 de
 * `docs/exploitation/POINT_SYNCHRONISATION.md`) :
 * - bonne empreinte → émission du jeton et inscription ; adresse IP et certificat autosigné acceptés (ni autorité ni nom
 *   d'hôte exigés) ;
 * - mauvaise empreinte → refus clair, **aucune requête** reçue par le point (jeton jamais envoyé) ;
 * - sans empreinte → refus actuel (certificat autosigné non validé) ;
 * - empreinte gardée avec l'adresse ; même adresse réenregistrée sans empreinte : gardée ; déménagement vers un autre
 *   certificat : refus sans la nouvelle empreinte, accepté avec ;
 * - `sync.join` avec l'empreinte : jonction ; mauvaise empreinte : refus sans envoi.
 * Exige `sh` et OpenSSL ≥ 1.1.1 (sautés sinon, dit au lancement).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { certificateSha256 } from '../../src/backend/point-admin/certificate';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SCRIPT = resolve('deploy/point/generer-certificat.sh');

const hasOpenssl = (() => {
  if (process.platform === 'win32') return false;
  try {
    execFileSync('openssl', ['version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
if (!hasOpenssl) console.info('[épinglage] sh ou OpenSSL absent : essais sur point HTTPS réel sautés.');

let env: TestEnv;
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

/** Certificat autosigné pour 127.0.0.1, produit par le script d'O ; rend PEM et empreinte. */
function certificate(name: string): { cert: string; key: string; sha: string } {
  const dir = join(env.root, `certificat-${name}`);
  execFileSync('sh', [SCRIPT, '127.0.0.1', dir], { stdio: 'ignore' });
  const cert = readFileSync(join(dir, 'point.crt'), 'utf8');
  return { cert, key: readFileSync(join(dir, 'point.key'), 'utf8'), sha: certificateSha256(cert) };
}

/** Point HTTPS réel ; compte les requêtes HTTP reçues (toute requête, jeton ou non). */
async function httpsPoint(authority: PointAuthority, tls: { cert: string; key: string }) {
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority, tls });
  const seen = { tls: 0, requests: 0, withToken: 0 };
  // Connexions TLS établies : une seule par requête (la requête part sur la connexion vérifiée, jamais une seconde).
  server.on('secureConnection', () => {
    seen.tls += 1;
  });
  server.prependListener('request', (req) => {
    seen.requests += 1;
    if (req.headers.authorization) seen.withToken += 1;
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { server, seen, url: `https://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function world() {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  await openPointWorkspace(p, join(env.root, 'point'), archive);
  const authority = new PointAuthority(p, join(env.root, 'point'));
  return { a, camille, authority };
}

describe.skipIf(!hasOpenssl)('O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné)', () => {
  it('bonne empreinte : jeton émis et poste inscrit ; mauvaise : refus sans aucune requête ; sans empreinte : refus actuel', async () => {
    const w = await world();
    const c1 = certificate('un');
    const point = await httpsPoint(w.authority, c1);

    // Mauvaise empreinte : refus clair, le point ne reçoit aucune requête (ni jeton d'amorçage ni jeton de compte).
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: 'b'.repeat(64) });
    expect((await w.a.call('sync.status')).point!.certificateSha256).toBe('b'.repeat(64));
    await expect(w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringMatching(/n’a pas l’empreinte épinglée sur ce poste : certificat du point changé, ou point usurpé\. Rien n’a été envoyé/),
    });
    // Aucune requête HTTP n'a suivi la poignée de main (le poste ferme la connexion dès l'empreinte lue).
    expect(point.seen).toMatchObject({ requests: 0, withToken: 0 });

    // Sans empreinte (adresse oubliée puis configurée sans) : validation habituelle, certificat autosigné refusé.
    await w.a.call('sync.forget');
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local' });
    expect((await w.a.call('sync.status')).point!.certificateSha256).toBeNull();
    await expect(w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/Point injoignable/) });
    expect(point.seen.requests).toBe(0);

    // Bonne empreinte (majuscules acceptées) : jeton émis, poste inscrit, essai de connexion réussi.
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: c1.sha.toUpperCase() });
    expect((await w.a.call('sync.status')).point!.certificateSha256).toBe(c1.sha);
    const token = (await w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).token;
    await w.a.call('sync.setToken', { token });
    await w.a.call('sync.register');
    expect(await w.a.call('sync.node')).toMatchObject({ state: 'registered', tokenAccountId: w.camille.id });
    expect((await w.a.call('sync.test')).ok).toBe(true);
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(point.seen.withToken).toBeGreaterThan(0);
    // Chaque requête sur sa connexion vérifiée : autant de connexions TLS que de requêtes depuis l'épinglage correct.
    const tlsBefore = point.seen.tls;
    const requestsBefore = point.seen.requests;
    await w.a.call('sync.syncNow');
    expect(point.seen.tls - tlsBefore).toBe(point.seen.requests - requestsBefore);

    // Même adresse réenregistrée sans empreinte (écran) : l'épinglage est gardé, jamais retiré en silence.
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local' });
    expect((await w.a.call('sync.status')).point!.certificateSha256).toBe(c1.sha);
    // Une empreinte sur une adresse sans HTTPS est refusée.
    await expect(w.a.call('sync.configure', { url: 'http://127.0.0.1:9', profile: 'poste', certificateSha256: c1.sha })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('déménagement vers un autre certificat : refus sans la nouvelle empreinte, accepté avec ; jonction épinglée', async () => {
    const w = await world();
    const c1 = certificate('un');
    const c2 = certificate('deux');
    const first = await httpsPoint(w.authority, c1);
    const moved = await httpsPoint(w.authority, c2);
    await w.a.call('sync.configure', { url: first.url, profile: 'serveur-local', certificateSha256: c1.sha });
    const token = (await w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).token;
    await w.a.call('sync.setToken', { token });
    await w.a.call('sync.register');
    // Nouvelle adresse, certificat différent, empreinte non donnée : l'empreinte épinglée vaut, refus (rien n'est changé).
    await expect(w.a.call('sync.movePoint', { url: moved.url })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/empreinte épinglée/) });
    expect((await w.a.call('sync.status')).point).toMatchObject({ url: first.url, certificateSha256: c1.sha });
    expect(moved.seen.withToken).toBe(0);
    // Avec la nouvelle empreinte : même point (identité), adresse et empreinte changées, synchronisation possible.
    await w.a.call('sync.movePoint', { url: moved.url, certificateSha256: c2.sha });
    expect((await w.a.call('sync.status')).point).toMatchObject({ url: moved.url, certificateSha256: c2.sha });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });

    // Jonction d'un second poste : mauvaise empreinte → refus, aucune requête ; bonne → espace rejoint, empreinte gardée.
    const b = app('Second-poste');
    const before = first.seen.requests;
    await expect(b.call('sync.join', { url: first.url, profile: 'serveur-local', token, directory: join(env.root, 'espaces', 'B'), certificateSha256: c2.sha })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(first.seen.requests).toBe(before);
    await b.call('sync.join', { url: first.url, profile: 'serveur-local', token, directory: join(env.root, 'espaces', 'B2'), certificateSha256: c1.sha });
    await b.call('access.selectAccount', { accountId: w.camille.id });
    expect((await b.call('sync.status')).point).toMatchObject({ url: first.url, certificateSha256: c1.sha });
    expect(await b.call('sync.node')).toMatchObject({ state: 'registered' });
  });
});
