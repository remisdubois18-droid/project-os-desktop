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
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { certificateSha256 } from '../../src/backend/point-admin/certificate';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { CERTIFICATE_SHA256_INVALID_MESSAGE } from '../../src/core/sync';
import { PIN_MISMATCH_MESSAGE } from '../../src/backend/modules/sync/service';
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

/**
 * Chaîne réelle racine → intermédiaire → feuille (`openssl`) : le point présente la feuille et l'intermédiaire ; seule
 * l'empreinte de la **feuille** est acceptée (revue MC35-K-E2 : jamais celle de l'émetteur).
 */
function chain(): { cert: string; key: string; leafSha: string; interSha: string; rootSha: string } {
  const dir = join(env.root, 'chaine');
  mkdirSync(dir, { recursive: true });
  const f = (n: string) => join(dir, n);
  const run = (args: string[]) => execFileSync('openssl', args, { stdio: 'ignore', cwd: dir });
  const ec = ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes'];
  writeFileSync(f('ca.ext'), 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\n');
  writeFileSync(f('feuille.ext'), 'basicConstraints=critical,CA:FALSE\nsubjectAltName=IP:127.0.0.1\nextendedKeyUsage=serverAuth\n');
  run(['req', '-x509', ...ec, '-keyout', f('racine.key'), '-out', f('racine.crt'), '-subj', '/CN=Racine essai', '-days', '30', '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
  run(['req', ...ec, '-keyout', f('inter.key'), '-out', f('inter.csr'), '-subj', '/CN=Intermediaire essai']);
  run(['x509', '-req', '-in', f('inter.csr'), '-CA', f('racine.crt'), '-CAkey', f('racine.key'), '-CAcreateserial', '-out', f('inter.crt'), '-days', '30', '-extfile', f('ca.ext')]);
  run(['req', ...ec, '-keyout', f('feuille.key'), '-out', f('feuille.csr'), '-subj', '/CN=127.0.0.1']);
  run(['x509', '-req', '-in', f('feuille.csr'), '-CA', f('inter.crt'), '-CAkey', f('inter.key'), '-CAcreateserial', '-out', f('feuille.crt'), '-days', '30', '-extfile', f('feuille.ext')]);
  const leaf = readFileSync(f('feuille.crt'), 'utf8');
  const inter = readFileSync(f('inter.crt'), 'utf8');
  return { cert: leaf + inter, key: readFileSync(f('feuille.key'), 'utf8'), leafSha: certificateSha256(leaf), interSha: certificateSha256(inter), rootSha: certificateSha256(readFileSync(f('racine.crt'), 'utf8')) };
}

describe.skipIf(!hasOpenssl)('O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné)', () => {
  it('chaîne feuille + intermédiaire : empreintes de l’intermédiaire et de la racine refusées sans requête ; celle de la feuille acceptée', async () => {
    const w = await world();
    const c = chain();
    expect(new Set([c.leafSha, c.interSha, c.rootSha]).size).toBe(3);
    const point = await httpsPoint(w.authority, c);
    for (const sha of [c.interSha, c.rootSha]) {
      await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: sha });
      await expect(w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/empreinte épinglée/) });
      expect(point.seen).toMatchObject({ requests: 0, withToken: 0 });
    }
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: c.leafSha });
    const token = (await w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).token;
    await w.a.call('sync.setToken', { token });
    expect((await w.a.call('sync.test')).ok).toBe(true);
  });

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
    // « Tester la connexion » dit l'empreinte différente, jamais « Serveur injoignable » (revue MC35-K-E1).
    await w.a.call('sync.setToken', { token: 'jeton-factice-pour-l-essai-0123456789' });
    const tested = await w.a.call('sync.test');
    // Poste configuré : message entier, fin « configurez de nouveau l’adresse » comprise (MC42-K-2), jamais celle de la jonction.
    expect(tested).toMatchObject({ ok: false, message: PIN_MISMATCH_MESSAGE });
    // MC43-K-3 : texte de la fin tenu, pas seulement la constante.
    expect(tested.message).toMatch(/ Rien n’a été envoyé \(ni jeton ni donnée\)\. Vérifiez l’empreinte auprès de la personne qui administre le point, puis configurez de nouveau l’adresse avec la nouvelle empreinte\.$/);
    expect(tested.message).not.toMatch(/injoignable/i);
    // Empreinte différente au **dernier** octet seulement : refus, aucune requête (comparaison entière, MC35-K-E2).
    const lastByte = c1.sha.slice(0, 62) + (c1.sha.endsWith('00') ? '01' : '00');
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: lastByte });
    expect((await w.a.call('sync.test')).message).toMatch(/empreinte épinglée/);
    await expect(w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(point.seen).toMatchObject({ requests: 0, withToken: 0 });

    // Sans empreinte (adresse oubliée puis configurée sans) : validation habituelle, certificat autosigné refusé.
    await w.a.call('sync.forget');
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local' });
    expect((await w.a.call('sync.status')).point!.certificateSha256).toBeNull();
    // MC38-P-4 : certificat non reconnu dit comme tel, jamais « injoignable ».
    await expect(w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/Certificat du point non reconnu \(DEPTH_ZERO_SELF_SIGNED_CERT\).*Empreinte du certificat du point/) });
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
    // Empreinte retirée, jeton présent : l'essai de connexion dit « certificat non reconnu », sans requête (MC38-P-4).
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: null });
    const seen = point.seen.requests;
    expect(await w.a.call('sync.test')).toMatchObject({ ok: false, message: expect.stringMatching(/Certificat du point non reconnu \(DEPTH_ZERO_SELF_SIGNED_CERT\).*Empreinte du certificat du point/) });
    expect(point.seen.requests).toBe(seen);
  });

  it('saisie normalisée (sortie d’OpenSSL), refus au message exact ; retrait sans oublier l’adresse ; empreinte héritée vers http (MC35-K-E5, E8)', async () => {
    const w = await world();
    const c1 = certificate('un');
    const point = await httpsPoint(w.authority, c1);
    const openssl = `sha256 Fingerprint=${c1.sha.toUpperCase().match(/.{2}/g)!.join(':')}\n`;
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: openssl });
    expect((await w.a.call('sync.status')).point!.certificateSha256).toBe(c1.sha);
    for (const bad of ['pas une empreinte', c1.sha.slice(0, 63)]) {
      const err = await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: bad }).then(() => null, (e: unknown) => e as { code: string; message: string });
      expect(err).toMatchObject({ code: 'VALIDATION', message: CERTIFICATE_SHA256_INVALID_MESSAGE });
    }
    expect((await w.a.call('sync.status')).point!.certificateSha256).toBe(c1.sha);
    const token = (await w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).token;
    await w.a.call('sync.setToken', { token });
    await w.a.call('sync.register');
    const node = (await w.a.call('sync.node')).node;
    // Empreinte héritée vers une adresse sans HTTPS : message propre au cas hérité (rien n'est changé).
    await expect(w.a.call('sync.movePoint', { url: 'http://127.0.0.1:9' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/épinglée pour l’adresse actuelle .* retirez l’empreinte/) });
    // Retrait explicite (`null`) : adresse, jeton et nœud gardés ; le certificat autosigné est alors refusé (validation habituelle).
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: null });
    const st = await w.a.call('sync.status');
    expect(st.point).toMatchObject({ url: point.url, certificateSha256: null });
    expect(st.token).toBe('ok');
    expect(await w.a.call('sync.node')).toMatchObject({ state: 'registered', node });
    expect((await w.a.call('sync.test')).ok).toBe(false);
    // Nouvelle empreinte sans oublier l'adresse : même nœud, synchronisation de nouveau possible.
    await w.a.call('sync.configure', { url: point.url, profile: 'serveur-local', certificateSha256: c1.sha });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect((await w.a.call('sync.node')).node).toBe(node);
  });

  it('MC36-KE-1, KE-4 : déménagement avec `null` (épinglage retiré, même nœud) ; messages exacts par l’API', async () => {
    const w = await world();
    const c1 = certificate('un');
    const secure = await httpsPoint(w.authority, c1);
    await w.a.call('sync.configure', { url: secure.url, profile: 'serveur-local', certificateSha256: c1.sha });
    const token = (await w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).token;
    await w.a.call('sync.setToken', { token });
    await w.a.call('sync.register');
    const node = (await w.a.call('sync.node')).node;
    // Même point servi aussi en http local : déménagement avec `null`, empreinte retirée, nœud gardé.
    const plain = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: w.authority });
    servers.push(plain);
    await new Promise<void>((r) => plain.listen(0, '127.0.0.1', () => r()));
    const plainUrl = `http://127.0.0.1:${(plain.address() as AddressInfo).port}`;
    await w.a.call('sync.movePoint', { url: plainUrl, certificateSha256: null });
    expect((await w.a.call('sync.status')).point).toMatchObject({ url: plainUrl, certificateSha256: null });
    expect(await w.a.call('sync.node')).toMatchObject({ state: 'registered', node });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    // MC42-S-3 : déménagement sans empreinte vers un point autosigné : « certificat non reconnu », jamais « ne répond
    // pas comme un point » ; rien n'est changé, aucune requête n'atteint le point.
    const before = secure.seen.requests;
    await expect(w.a.call('sync.movePoint', { url: secure.url })).rejects.toMatchObject({
      code: 'UNSUPPORTED',
      message: expect.stringMatching(/^Certificat du point non reconnu \(DEPTH_ZERO_SELF_SIGNED_CERT\).*Empreinte du certificat du point/),
    });
    expect((await w.a.call('sync.status')).point).toMatchObject({ url: plainUrl, certificateSha256: null });
    expect(secure.seen.requests).toBe(before);
    // MC43-K-1 : service HTTP qui n'est pas un point, port fermé : message exact « ne répond pas comme un point »,
    // jamais « certificat non reconnu » ; rien n'est changé.
    const NOT_A_POINT = 'La nouvelle adresse ne répond pas comme un point de synchronisation Project OS : rien n’est changé.';
    const other = createServer((_req, res) => {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('Pas un point.');
    });
    servers.push(other);
    await new Promise<void>((r) => other.listen(0, '127.0.0.1', () => r()));
    await expect(w.a.call('sync.movePoint', { url: `http://127.0.0.1:${(other.address() as AddressInfo).port}` })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: NOT_A_POINT });
    const probe = createServer();
    await new Promise<void>((r) => probe.listen(0, '127.0.0.1', () => r()));
    const closedPort = (probe.address() as AddressInfo).port;
    await new Promise<void>((r) => probe.close(() => r()));
    await expect(w.a.call('sync.movePoint', { url: `http://127.0.0.1:${closedPort}` })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: NOT_A_POINT });
    expect((await w.a.call('sync.status')).point).toMatchObject({ url: plainUrl, certificateSha256: null });
    // KE-4 : saisie démesurée et `null` à la jonction : message exact, jamais « Paramètres invalides ».
    await expect(w.a.call('sync.configure', { url: secure.url, profile: 'serveur-local', certificateSha256: c1.sha + ' '.repeat(400) + 'x' })).rejects.toMatchObject({ code: 'VALIDATION', message: CERTIFICATE_SHA256_INVALID_MESSAGE });
    const b = app('Second-poste');
    await expect(b.call('sync.join', { url: secure.url, profile: 'serveur-local', token, directory: join(env.root, 'espaces', 'B'), certificateSha256: null })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucune empreinte à retirer à la jonction/) });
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
    // MC40-K-7 : fin adaptée à la jonction ; extraits communs gardés à l'identique (team-setup de P, guide de S).
    const joinRefusal = b.call('sync.join', { url: first.url, profile: 'serveur-local', token, directory: join(env.root, 'espaces', 'B'), certificateSha256: c2.sha });
    await expect(joinRefusal).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('n’a pas l’empreinte épinglée sur ce poste') });
    await expect(joinRefusal).rejects.toMatchObject({ message: expect.stringContaining('Rien n’a été envoyé (ni jeton ni donnée).') });
    await expect(joinRefusal).rejects.toMatchObject({ message: expect.stringMatching(/« Empreinte du certificat du point » du formulaire « Rejoindre une équipe »\.$/) });
    await expect(joinRefusal).rejects.toMatchObject({ message: expect.not.stringContaining('configurez de nouveau l’adresse') });
    expect(first.seen.requests).toBe(before);
    // MC38-P-4 : jonction sans empreinte vers ce point autosigné : certificat non reconnu, rien d'envoyé.
    const plainBefore = first.seen.requests;
    await expect(b.call('sync.join', { url: first.url, profile: 'serveur-local', token, directory: join(env.root, 'espaces', 'B1') })).rejects.toMatchObject({ message: expect.stringMatching(/Certificat du point non reconnu/) });
    expect(first.seen.requests).toBe(plainBefore);
    await b.call('sync.join', { url: first.url, profile: 'serveur-local', token, directory: join(env.root, 'espaces', 'B2'), certificateSha256: c1.sha });
    await b.call('access.selectAccount', { accountId: w.camille.id });
    expect((await b.call('sync.status')).point).toMatchObject({ url: first.url, certificateSha256: c1.sha });
    expect(await b.call('sync.node')).toMatchObject({ state: 'registered' });
  });
});
