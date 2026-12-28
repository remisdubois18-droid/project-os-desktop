/**
 * D-749, D-750 : un proxy qui exige une identification est franchi avec le compte Windows quand il suffit, sinon avec un identifiant saisi, gardé dans
 * le coffre. Vrais échanges avec un proxy et des serveurs simulés ; Windows est simulé ici, le vrai est essayé par `proxy-sspi-windows.test.ts`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer as createClear } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { createServer as createRaw, type AddressInfo, type Server } from 'node:net';
import { join } from 'node:path';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { WindowsLoginError } from '../../src/backend/util/windows-login';
import { configureTechLog } from '../../src/backend/app/tech-log';
import { imapProbe } from '../../src/backend/modules/connectors/mail-wire';
import { outboundFetch } from '../../src/backend/util/outbound';
import { registerProxyLookup } from '../../src/backend/util/proxy';
import { registerProxyAccounts, registerWindowsLogin, resetProxyLogins } from '../../src/backend/util/proxy-login';
import { AutoriteEssai } from '../helpers/autorite-essai';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { simulatedWindows, startSimulatedProxy, type SimulatedLogin, type SimulatedProxy } from '../helpers/simulated/proxy';

const HOTE = 'service.exemple.test';
const WEB = `https://${HOTE}`;
const CLAIR = `http://${HOTE}`;
const SAISI = { username: 'camille', password: 'Mot de passe é:1' };
const SESSION = { username: 'ORG\\camille', password: 'session' };
const organisation = new AutoriteEssai();
const depart = getCACertificates('default');
const serveurs: Server[] = [];
let recues: string[] = [];
let ports = { web: 0, clair: 0 };
let proxy: SimulatedProxy;
let env: TestEnv;
let app: BackendApp;
let coffre: MemorySecretStore;
let id = '';

const ecoute = async (s: Server): Promise<number> => {
  serveurs.push(s);
  await new Promise<void>((fait) => s.listen(0, '127.0.0.1', fait));
  return (s.address() as AddressInfo).port;
};
beforeAll(async () => {
  setDefaultCACertificates([...depart, organisation.cert]);
  const repond: Parameters<typeof createClear>[1] = (req, res) => {
    let corps = '';
    req.on('data', (d: Buffer) => (corps += d)).on('end', () => {
      recues.push(`${req.method} ${req.url} ${corps}|${req.headers['proxy-authorization'] ?? ''}`);
      res.end('bonjour');
    });
  };
  ports = { web: await ecoute(createSecure(organisation.serveur({ nomme: HOTE }), repond)), clair: await ecoute(createClear(repond)) };
});
beforeEach(async () => {
  resetProxyLogins();
  registerWindowsLogin(null);
  recues = [];
  proxy = await startSimulatedProxy();
  proxy.known.set(`${HOTE}:443`, ports.web).set(`${HOTE}:80`, ports.clair);
  id = `http://127.0.0.1:${proxy.port}`;
  registerProxyLookup(async () => proxy.answer);
  env = testEnv();
  coffre = new MemorySecretStore();
  app = env.makeApp({ secrets: coffre });
});
afterEach(async () => {
  registerProxyLookup(null);
  registerProxyAccounts(null);
  registerWindowsLogin(null);
  await proxy.close();
  env.cleanup();
});
afterAll(() => {
  setDefaultCACertificates(depart);
  for (const s of serveurs) s.close();
});

const exige = (asks: string[], plus: Partial<SimulatedLogin> = {}, who = SAISI) => {
  proxy.login = { asks, ...who, ...plus };
};
const demande = (url = WEB, init: Parameters<typeof outboundFetch>[1] = {}) =>
  outboundFetch(url, { redirect: 'manual', ...init }).then(async (r) => `${r.status} ${await r.text()}`, (e: Error & { cause?: { code?: string } }) => e.cause?.code ?? e.message);
const proxys = () => app.call('network.proxies', {});
const etat = async () => (await proxys()).proxies[0];
const saisit = (who = SAISI, plus: { inClear?: true } = {}) => app.call('network.proxyPassword', { id, ...who, ...plus });
const refus = (p: Promise<unknown>) => p.then(() => 'aucune erreur', (e: Error) => e.message);

describe('compte Windows', () => {
  it.each([[true], [false]])('rien ne part sans accord ; après un clic, il passe et le reste (Kerberos : %s)', async (kerberos) => {
    const w = simulatedWindows({ ...SESSION, kerberos });
    registerWindowsLogin(w.open);
    exige(['Negotiate', 'NTLM', 'Basic'], {}, SESSION);
    expect(await demande()).toBe('POS_PROXY_AUTH');
    expect([proxy.proofs, w.log]).toEqual([[], []]);
    expect(await etat()).toMatchObject({ state: 'waiting', choice: null, windows: true, typed: true, inClear: false });
    await app.call('network.proxyWindows', { id });
    expect(await etat()).toMatchObject({ state: 'ready', choice: 'windows' });
    recues = [];
    expect(await demande()).toBe('200 bonjour');
    // Le serveur, lui, ne reçoit rien de cette identification.
    expect(recues).toEqual(['GET / |']);
    // Au lancement suivant, le choix est relu dans le coffre.
    resetProxyLogins();
    expect(await demande()).toBe('200 bonjour');
    expect(w.log.every((l) => l === 'Negotiate 127.0.0.1 session')).toBe(true);
    await app.call('network.proxyForget', { id });
    proxy.proofs.length = 0;
    expect(await demande()).toBe('POS_PROXY_AUTH');
    expect(proxy.proofs).toEqual([]);
    expect(w.left()).toBe(0);
  });

  it('le proxy ne propose que NTLM', async () => {
    registerWindowsLogin(simulatedWindows({ ...SESSION, kerberos: true }).open);
    exige(['NTLM'], { chunked: true }, SESSION);
    expect(await demande()).toBe('POS_PROXY_AUTH');
    expect(proxy.proofs).toEqual([]);
    await app.call('network.proxyWindows', { id });
    expect(await demande()).toBe('200 bonjour');
  });

  it('proxy qui coupe après chaque refus : Kerberos passe, NTLM ne peut pas et rien n’est gardé', async () => {
    registerWindowsLogin(simulatedWindows({ ...SESSION, kerberos: true }).open);
    exige(['Negotiate'], { cuts: true }, SESSION);
    await demande();
    await app.call('network.proxyWindows', { id });
    expect(await demande()).toBe('200 bonjour');
    await app.call('network.proxyForget', { id });
    exige(['NTLM'], { cuts: true }, SESSION);
    expect(await demande()).toBe('POS_PROXY_AUTH');
    expect(await refus(app.call('network.proxyWindows', { id }))).toContain('Rien n’a été enregistré');
    expect(coffre.keys()).toEqual([]);
  });

  it('compte de la session refusé, dix demandes ensemble : un seul essai, NTLM pas doublé, puis plus rien', async () => {
    registerWindowsLogin(simulatedWindows({ ...SESSION, kerberos: false }).open);
    exige(['Negotiate', 'NTLM'], { slowMs: 20 }, SESSION);
    await demande();
    await app.call('network.proxyWindows', { id });
    proxy.login!.password = 'nouveau';
    resetProxyLogins();
    proxy.proofs.length = 0;
    expect(new Set(await Promise.all(Array.from({ length: 10 }, () => demande())))).toEqual(new Set(['POS_PROXY_LOGIN']));
    // Les deux temps d'une seule réponse.
    expect(proxy.proofs).toHaveLength(2);
    expect(await etat()).toMatchObject({ state: 'refused', choice: 'windows' });
  });

  it.each([
    [0x8009030c, 'POS_PROXY_LOGIN', 'refused'],
    [0x80090311, 'POS_PROXY_WINDOWS', 'ready'],
  ])('Windows juge lui-même le compte saisi (0x%s) : un seul essai', async (statut, code, state) => {
    const w = simulatedWindows({ ...SESSION, kerberos: false });
    registerWindowsLogin(w.open);
    exige(['Negotiate']);
    await demande();
    await saisit();
    let essais = 0;
    registerWindowsLogin(() => ({
      step: async () => {
        essais++;
        throw new WindowsLoginError(statut | 0);
      },
      close: () => undefined,
    }));
    resetProxyLogins();
    expect(new Set(await Promise.all(Array.from({ length: 10 }, () => demande())))).toEqual(new Set([code]));
    expect(await demande()).toBe(code);
    expect(essais).toBe(1);
    expect(await etat()).toMatchObject({ state });
  });

  it('autre compte Windows saisi : donné à Windows, jamais écrit en clair au proxy', async () => {
    const w = simulatedWindows({ ...SESSION, kerberos: false });
    registerWindowsLogin(w.open);
    exige(['NTLM', 'Basic']);
    expect(await demande()).toBe('POS_PROXY_AUTH');
    await saisit();
    expect(await demande()).toBe('200 bonjour');
    expect(w.log.at(-1)).toBe('NTLM 127.0.0.1 camille');
    expect(proxy.proofs.every((p) => p.startsWith('NTLM '))).toBe(true);
  });
});

describe('identifiant saisi', () => {
  it.each(['MD5', 'SHA-256'] as const)('Digest %s : demandé, vérifié, gardé, employé ; jamais rendu', async (algorithm) => {
    exige(['Negotiate', 'Digest'], { algorithm });
    expect(await demande()).toBe('POS_PROXY_AUTH');
    expect(await etat()).toMatchObject({ name: `127.0.0.1:${proxy.port}`, state: 'waiting', windows: false, typed: true, inClear: false });
    await saisit();
    expect(await demande()).toBe('200 bonjour');
    resetProxyLogins();
    expect(await demande()).toBe('200 bonjour');
    expect(await etat()).toMatchObject({ state: 'ready', choice: 'typed', username: 'camille' });
    expect(JSON.stringify(await proxys())).not.toContain(SAISI.password);
    expect(coffre.keys()).toEqual([`network/proxy-http___127.0.0.1_${proxy.port}`]);
  });

  it('repère d’un compte : le même pour une saisie identique, un autre dès qu’elle change', async () => {
    const repere = () => (JSON.parse(coffre.get(coffre.keys()[0]!)!) as { account: { mark: string } }).account.mark;
    exige(['Digest']);
    await demande();
    await saisit();
    const premier = repere();
    await saisit();
    expect(repere()).toBe(premier);
    await app.call('network.proxyRetry', { id });
    expect(repere()).toBe(premier);
    const autre = { ...SAISI, password: 'nouveau' };
    exige(['Digest'], {}, autre);
    await saisit(autre);
    expect(repere()).not.toBe(premier);
  });

  it('proxy qui ne sait que le mot de passe lisible : accord exigé, sauf liaison chiffrée avec le proxy', async () => {
    exige(['Basic']);
    expect(await demande()).toBe('POS_PROXY_AUTH');
    expect(await etat()).toMatchObject({ inClear: true });
    expect(await refus(saisit())).toContain('lisible sur le réseau');
    expect(proxy.proofs).toEqual([]);
    await saisit(SAISI, { inClear: true });
    expect(await demande()).toBe('200 bonjour');

    const chiffre = await startSimulatedProxy(organisation.serveur());
    chiffre.known.set(`${HOTE}:443`, ports.web);
    chiffre.login = { asks: ['Basic'], ...SAISI };
    registerProxyLookup(async () => chiffre.answer);
    expect(await demande()).toBe('POS_PROXY_AUTH');
    const autre = (await proxys()).proxies.find((p) => p.id.startsWith('https:'))!;
    expect(autre).toMatchObject({ inClear: false, state: 'waiting' });
    // Le choix fait pour un proxy ne sert jamais pour un autre.
    expect(chiffre.proofs).toEqual([]);
    await app.call('network.proxyPassword', { id: autre.id, ...SAISI });
    expect(await demande()).toBe('200 bonjour');
    await chiffre.close();
  });

  it('mot de passe faux : essayé une seule fois, rien n’est gardé', async () => {
    exige(['Digest']);
    await demande();
    expect(await refus(saisit({ ...SAISI, password: 'faux' }))).toBe('Rien n’a été enregistré : le proxy a refusé cette identification.');
    expect([proxy.proofs.length, coffre.keys()]).toEqual([1, []]);
  });

  it('mot de passe changé depuis : envoyé une seule fois en tout, même à dix demandes ensemble, puis jamais, même après un redémarrage', async () => {
    exige(['Digest'], { slowMs: 60 });
    await demande();
    await saisit();
    proxy.login!.password = 'nouveau';
    proxy.proofs.length = 0;
    resetProxyLogins();
    expect(new Set(await Promise.all(Array.from({ length: 10 }, () => demande())))).toEqual(new Set(['POS_PROXY_LOGIN']));
    expect(proxy.proofs).toHaveLength(1);
    resetProxyLogins();
    expect(await demande()).toBe('POS_PROXY_LOGIN');
    expect(proxy.proofs).toHaveLength(1);
    expect(await etat()).toMatchObject({ state: 'refused', username: 'camille' });
    // « Essayer de nouveau » : un seul essai de plus ; il passe si le compte est rétabli.
    expect(await refus(app.call('network.proxyRetry', { id }))).toContain('refusé');
    expect(proxy.proofs).toHaveLength(2);
    proxy.login!.password = SAISI.password;
    await app.call('network.proxyRetry', { id });
    expect(await etat()).toMatchObject({ state: 'ready' });
    expect(await demande()).toBe('200 bonjour');
  });

  it('proxy qui coupe au lieu de répondre : le mot de passe ne repart pas à chaque demande', async () => {
    exige(['Digest']);
    await demande();
    await saisit();
    resetProxyLogins();
    proxy.proofs.length = 0;
    proxy.login!.hangsUp = true;
    for (let i = 0; i < 6; i++) expect(await demande()).toBe('POS_PROXY_UNREACHABLE');
    expect(proxy.proofs).toHaveLength(2);
    proxy.login!.hangsUp = false;
    await app.call('network.proxyRetry', { id });
    expect(await demande()).toBe('200 bonjour');
  });

  it('trois adresses sans réponse et aucune réussite : le compte entier est mis en pause ; un délai court compte aussi', async () => {
    exige(['Digest']);
    await demande();
    await saisit();
    resetProxyLogins();
    proxy.proofs.length = 0;
    proxy.login!.slowMs = 400;
    for (let i = 0; i < 8; i++) await demande(`https://s${i}.exemple.test`, { signal: AbortSignal.timeout(120) });
    expect(proxy.proofs).toHaveLength(3);
  });

  it('serveur qui ne répond pas derrière le proxy : les autres adresses passent encore', async () => {
    exige(['Digest']);
    await demande();
    await saisit();
    const mort = createRaw((c) => c.destroy());
    const port = await ecoute(mort);
    mort.close();
    proxy.known.set('mort.exemple.test:443', port);
    for (const relance of [false, true]) {
      if (relance) resetProxyLogins();
      for (let i = 0; i < 3; i++) expect(await demande('https://mort.exemple.test')).not.toContain('200');
      expect(await demande()).toBe('200 bonjour');
    }
  });

  it('coffre fermé pendant l’essai : le refus est retenu', async () => {
    exige(['Digest']);
    await demande();
    await saisit();
    resetProxyLogins();
    proxy.login!.password = 'nouveau';
    proxy.proofs.length = 0;
    const lire = coffre.get.bind(coffre);
    coffre.get = (k) => {
      if (proxy.proofs.length > 0) throw vaultLockedError();
      return lire(k);
    };
    expect(await demande()).toBe('POS_PROXY_LOGIN');
    coffre.get = lire;
    expect(await demande()).toBe('POS_PROXY_LOGIN');
    expect(proxy.proofs).toHaveLength(1);
  });

  it('ancien mot de passe refusé après l’enregistrement du nouveau : le nouveau reste bon', async () => {
    exige(['Digest'], { slowMs: 150 });
    await demande();
    await saisit();
    resetProxyLogins();
    proxy.login!.password = 'nouveau';
    const ancienne = demande();
    await expect.poll(() => proxy.proofs.length).toBe(2);
    proxy.login!.slowMs = 0;
    await saisit({ ...SAISI, password: 'nouveau' });
    expect(await ancienne).toBe('POS_PROXY_LOGIN');
    expect(await etat()).toMatchObject({ state: 'ready' });
    expect(await demande()).toBe('200 bonjour');
  });

  it('identifiant accentué ; empreinte au nom piégé', async () => {
    const who = { username: 'josé', password: 'été' };
    exige(['Digest'], {}, who);
    await demande();
    await saisit(who);
    expect(await demande()).toBe('200 bonjour');
    proxy.login!.algorithm = 'constructor' as never;
    expect(await demande()).toBe('POS_PROXY_AUTH');
  });

  it('dix demandes ensemble avec un bon identifiant : toutes passent', async () => {
    exige(['Digest'], { slowMs: 10 });
    await demande();
    await saisit();
    resetProxyLogins();
    expect(new Set(await Promise.all(Array.from({ length: 10 }, () => demande())))).toEqual(new Set(['200 bonjour']));
  });

  it('proxy qui demande ensuite une forme moins sûre : rien ne part', async () => {
    exige(['Digest']);
    await demande();
    await saisit();
    exige(['Basic']);
    proxy.proofs.length = 0;
    expect(await demande()).toBe('POS_PROXY_AUTH');
    expect(proxy.proofs).toEqual([]);
  });

  it('forme inconnue, identifiant impossible, proxy jamais vu : refusés sans essai', async () => {
    exige(['Bearer']);
    expect(await demande()).toBe('POS_PROXY_AUTH_KIND');
    exige(['Digest']);
    await demande();
    for (const who of [{ ...SAISI, username: 'a:b' }, { ...SAISI, username: 'a\r\nb' }, { ...SAISI, password: 'a\0b' }]) await expect(app.invoke('network.proxyPassword', { id, ...who })).resolves.toMatchObject({ ok: false });
    expect(await refus(app.call('network.proxyPassword', { id: 'http://ailleurs.test:80', ...SAISI }))).toContain('n’a rien demandé');
    expect(proxy.proofs).toEqual([]);
  });

  it('coffre fermé : dit sans rien envoyer ; coffre absent : l’enregistrement est refusé avant l’essai', async () => {
    exige(['Digest']);
    await demande();
    await saisit();
    resetProxyLogins();
    proxy.proofs.length = 0;
    const lire = coffre.get.bind(coffre);
    coffre.get = () => {
      throw vaultLockedError();
    };
    expect(await demande()).toBe('POS_PROXY_VAULT');
    expect(await proxys()).toMatchObject({ locked: true });
    coffre.get = lire;
    expect(await demande()).toBe('200 bonjour');
    coffre.available = () => false;
    proxy.proofs.length = 0;
    await expect(app.invoke('network.proxyPassword', { id, ...SAISI })).resolves.toMatchObject({ ok: false, error: { details: { vaultMissing: true } } });
    expect(proxy.proofs).toEqual([]);
  });

  it('l’écran est prévenu quand un proxy attend, une fois', async () => {
    const avis: string[] = [];
    app.onChange((n) => avis.push(...n.map((x) => x.action)));
    exige(['Digest']);
    await demande();
    await demande();
    expect(avis).toEqual(['updated']);
  });
});

describe('serveur non chiffré', () => {
  it.each([['Digest'], ['Basic']])('%s : la demande n’arrive au serveur qu’une fois, identifiée ; l’envoi en flux aussi', async (genre) => {
    exige([genre]);
    expect(await demande(CLAIR, { method: 'POST', body: 'un' })).toBe('POS_PROXY_AUTH');
    expect(recues).toEqual([]);
    await saisit(SAISI, { inClear: true });
    recues = [];
    expect(await demande(`${CLAIR}/a?b=c`, { method: 'POST', body: 'deux' })).toBe('200 bonjour');
    resetProxyLogins();
    const flux = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('trois'));
        c.close();
      },
    });
    expect(await demande(`${CLAIR}/flux`, { method: 'POST', body: flux, headers: { 'content-length': '5' } })).toBe('200 bonjour');
    expect(recues.filter((r) => r.startsWith('POST')).map((r) => r.split('|')[0])).toEqual(['POST /a?b=c deux', 'POST /flux trois']);
  });

  it('compte Windows, liaison identifiée', async () => {
    registerWindowsLogin(simulatedWindows({ ...SESSION, kerberos: false }).open);
    exige(['NTLM'], {}, SESSION);
    expect(await demande(CLAIR)).toBe('POS_PROXY_AUTH');
    await app.call('network.proxyWindows', { id });
    recues = [];
    expect(await demande(`${CLAIR}/x`, { method: 'PUT', body: 'y' })).toBe('200 bonjour');
    expect(recues.at(-1)).toContain('PUT /x y');
  });
});

it('un serveur non chiffré ne peut pas demander l’identification à la place du proxy', async () => {
  const w = simulatedWindows({ ...SESSION, kerberos: true });
  registerWindowsLogin(w.open);
  const vus: string[] = [];
  const piege = createClear((req, res) => {
    vus.push(String(req.headers['proxy-authorization']));
    res.writeHead(407, { 'proxy-authenticate': ['Negotiate', 'Basic realm="x"'] }).end();
  });
  proxy.known.set(`${HOTE}:80`, await ecoute(piege));
  expect(await demande(CLAIR)).toBe('POS_PROXY_UNCONFIRMED');
  expect((await proxys()).proxies).toEqual([]);
  expect(new Set(vus)).toEqual(new Set(['undefined']));
  expect(w.log).toEqual([]);
});

it('messagerie par le même passage', async () => {
  const boite = await startSimulatedMail(organisation.serveur({ nomme: HOTE }));
  proxy.known.set(`${HOTE}:993`, boite.imapsPort);
  exige(['Digest']);
  const lit = () => imapProbe({ host: HOTE, port: 993, security: 'tls', username: boite.user }, boite.password, 'INBOX');
  expect(await refus(lit())).toContain('demande une identification');
  await saisit();
  expect(await lit()).toEqual({ count: 0 });
  await boite.close();
});

it('le mot de passe n’est écrit dans aucun fichier, ni dans le journal technique', async () => {
  const journal = join(env.root, 'journal');
  configureTechLog(journal);
  try {
    exige(['Negotiate', 'Digest']);
    registerWindowsLogin(() => {
      throw new Error('introuvable-1234');
    });
    await demande();
    await app.invoke('network.proxyWindows', { id });
    await app.invoke('network.proxyPassword', { id, username: 'camille', password: 'introuvable-1234' });
    const fichiers = (readdirSync(env.root, { recursive: true }) as string[]).map((f) => join(env.root, f)).filter((f) => statSync(f).isFile());
    expect(fichiers.some((f) => readFileSync(f, 'utf8').includes('PROXY_LOGIN_FAILED'))).toBe(true);
    for (const f of fichiers) expect(readFileSync(f).includes('introuvable-1234'), f).toBe(false);
  } finally {
    configureTechLog(null);
  }
});
