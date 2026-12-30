/**
 * D-652 : les connecteurs, l'IA en ligne et la messagerie passent par le proxy réglé dans Windows. Proxy et serveurs simulés sur le poste de
 * l'essai, vrais certificats, vrai transport. Les noms en « .test » ne se trouvent pas depuis ce poste : une réponse prouve le passage par le proxy.
 */
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { createServer as createRaw, type AddressInfo, type Server } from 'node:net';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { gzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { postToChannel } from '../../src/backend/modules/connectors/channels/post';
import { googleSend } from '../../src/backend/modules/connectors/google/api';
import { imapProbe, smtpProbe, type MailServer } from '../../src/backend/modules/connectors/mail-wire';
import { downloadPreauthorized, graphSend } from '../../src/backend/modules/connectors/microsoft/graph';
import { refreshTokens } from '../../src/backend/modules/connectors/oauth';
import { exchange, exchangeTyped } from '../../src/backend/modules/connectors/remote';
import { askTool, type ToolAccess } from '../../src/backend/modules/connectors/writeback/exchange';
import { sendHttp } from '../../src/backend/modules/providers/http';
import { outboundFetch } from '../../src/backend/util/outbound';
import { registerProxyLookup } from '../../src/backend/util/proxy';
import type { RemoteConfig } from '../../src/core/contracts/api/connectors';
import { boundedFetch } from '../../src/core/providers/transport';
import { AutoriteEssai } from '../helpers/autorite-essai';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { startSimulatedProxy, type SimulatedProxy } from '../helpers/simulated/proxy';

const HOTE = 'service.exemple.test';
const WEB = `https://${HOTE}`;
const organisation = new AutoriteEssai();
const inconnue = new AutoriteEssai();
const depart = getCACertificates('default');
const serveurs: Server[] = [];
const recues: { methode: string; chemin: string; entetes: IncomingHttpHeaders; corps: string }[] = [];
let proxy: SimulatedProxy;
let demandees: string[] = [];
/** Port où personne n'écoute. */
let muet = 0;

async function ecoute<T extends Server>(s: T): Promise<number> {
  serveurs.push(s);
  await new Promise<void>((fait) => s.listen(0, '127.0.0.1', fait));
  return (s.address() as AddressInfo).port;
}
const repond: Parameters<typeof createServer>[1] = (req, res) => {
  const morceaux: Buffer[] = [];
  if (req.url?.startsWith('/refus')) return void res.writeHead(413).end('trop gros');
  // Réponse commencée avant la fin de l'envoi, terminée après.
  if (req.url?.startsWith('/tot')) {
    let n = 0;
    res.writeHead(200).write('recu ');
    return void req.on('data', (d: Buffer) => (n += d.length)).on('end', () => res.end(String(n)));
  }
  req.on('data', (d: Buffer) => morceaux.push(d));
  req.on('end', () => {
    recues.push({ methode: req.method ?? '', chemin: req.url ?? '', entetes: req.headers, corps: Buffer.concat(morceaux).toString() });
    const chemin = req.url ?? '';
    if (chemin.startsWith('/ailleurs')) return void res.writeHead(302, { location: '/arrivee' }).end();
    if (chemin.startsWith('/clair')) return void res.writeHead(302, { location: `http://${HOTE}/arrivee` }).end();
    if (chemin.startsWith('/vide')) return void res.writeHead(204).end();
    if (chemin.startsWith('/muet')) return;
    if (chemin.startsWith('/coupe')) return void res.writeHead(200, { 'content-length': '100' }).write('debut', () => res.destroy());
    if (chemin.startsWith('/zip-vide')) return void res.writeHead(200, { 'content-encoding': 'gzip' }).end();
    if (chemin.startsWith('/zip')) return void res.writeHead(200, { 'content-encoding': 'gzip' }).end(gzipSync('comprime'));
    res.writeHead(200, { etag: '"v1"' }).end('{"bonjour":true}');
  });
};
const fichier = (url = WEB): RemoteConfig => ({ kind: 'webdav', url: `${url}/suivi.csv`, auth: 'none' });
const message = (p: Promise<unknown>): Promise<string> => p.then(() => 'aucune erreur', (e: Error) => e.message);
const passe = (reponse: string | (() => string | Promise<string>)) =>
  registerProxyLookup(async (origine) => {
    demandees.push(origine);
    return typeof reponse === 'string' ? reponse : reponse();
  });

let ports: { web: number; clair: number; inconnu: number; autreNom: number };
beforeAll(async () => {
  setDefaultCACertificates([...depart, organisation.cert]);
  ports = {
    web: await ecoute(createSecure(organisation.serveur({ nomme: HOTE }), repond)),
    clair: await ecoute(createServer(repond)),
    inconnu: await ecoute(createSecure(inconnue.serveur({ nomme: HOTE }), repond)),
    autreNom: await ecoute(createSecure(organisation.serveur(), repond)),
  };
  const passage = createRaw();
  await new Promise<void>((fait) => passage.listen(0, '127.0.0.1', fait));
  muet = (passage.address() as AddressInfo).port;
  await new Promise((fait) => passage.close(fait));
});
beforeEach(async () => {
  proxy = await startSimulatedProxy();
  proxy.known.set(`${HOTE}:443`, ports.web).set(`${HOTE}:80`, ports.clair).set(`${HOTE}:8443`, ports.inconnu).set(`${HOTE}:9443`, ports.autreNom);
  passe(proxy.answer);
});
afterEach(async () => {
  registerProxyLookup(null);
  await proxy.close();
  recues.length = 0;
  demandees = [];
});
afterAll(async () => {
  setDefaultCACertificates(depart);
  await Promise.all(serveurs.map((s) => new Promise((fait) => {
    s.close(fait);
    (s as { closeAllConnections?: () => void }).closeAllConnections?.();
  })));
});

describe('passage par le proxy', () => {
  it('sans proxy branché, le serveur est introuvable ; avec lui, il répond', async () => {
    registerProxyLookup(null);
    expect(await exchangeTyped(fichier(), null, 'GET')).toMatchObject({ ok: false, failure: { kind: 'unreachable', sent: 'no' } });
    passe(proxy.answer);
    const r = await exchange(fichier(), null, 'GET');
    expect([r.status, r.headers.get('etag'), new TextDecoder().decode(r.body)]).toEqual([200, '"v1"', '{"bonjour":true}']);
  });

  it('serveur chiffré : le proxy ne voit que le nom et le port, ni chemin, ni jeton, ni contenu', async () => {
    const outil: RemoteConfig = { kind: 'rest', url: `${WEB}/api/`, auth: 'bearer' } as RemoteConfig;
    expect((await exchangeTyped(outil, 'jeton-secret', 'PUT', { 'if-match': '"v0"' }, 'contenu é', `${WEB}/api/fiche?cle=valeur`)).ok).toBe(true);
    expect(recues).toMatchObject([{ methode: 'PUT', chemin: '/api/fiche?cle=valeur', corps: 'contenu é', entetes: { 'if-match': '"v0"', authorization: 'Bearer jeton-secret', host: HOTE, 'content-length': '10' } }]);
    expect(proxy.asked).toEqual([`CONNECT ${HOTE}:443`]);
    expect(proxy.heads).toEqual([{ host: `${HOTE}:443` }]);
    // Windows ne reçoit que l'origine.
    expect(demandees).toEqual([WEB]);
  });

  it('serveur non chiffré : la demande est adressée au proxy', async () => {
    const r = await exchangeTyped(fichier(`http://${HOTE}`), null, 'PROPFIND', { depth: '0' }, '<x/>');
    expect(r.ok && r.response.status).toBe(200);
    expect(proxy.asked).toEqual([`PROPFIND http://${HOTE}/suivi.csv`]);
    expect(recues).toMatchObject([{ methode: 'PROPFIND', corps: '<x/>', entetes: { depth: '0', host: HOTE } }]);
  });

  it('proxy joint lui-même par une liaison chiffrée', async () => {
    const chiffre = await startSimulatedProxy(organisation.serveur());
    chiffre.known.set(`${HOTE}:443`, ports.web);
    passe(chiffre.answer);
    expect((await exchangeTyped(fichier(), null, 'GET')).ok).toBe(true);
    expect(chiffre.asked).toHaveLength(1);
    await chiffre.close();
    // Certificat du proxy non reconnu : aucun passage par lui.
    const faux = await startSimulatedProxy(inconnue.serveur());
    passe(faux.answer);
    expect(await exchangeTyped(fichier(), null, 'GET')).toMatchObject({ failure: { kind: 'refused-link', sent: 'no', code: 'POS_PROXY_UNREACHABLE' } });
    expect(faux.asked).toEqual([]);
    await faux.close();
  });

  it('le certificat du serveur reste contrôlé à travers le proxy', async () => {
    expect(await exchangeTyped(fichier(`${WEB}:8443`), null, 'PUT', {}, 'x')).toMatchObject({ failure: { kind: 'refused-link', sent: 'no', code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' } });
    expect(await exchangeTyped(fichier(`${WEB}:9443`), null, 'PUT', {}, 'x')).toMatchObject({ failure: { kind: 'refused-link', sent: 'no', code: 'ERR_TLS_CERT_ALTNAME_INVALID' } });
    expect(recues).toEqual([]);
  });

  it('même comportement que sans proxy : redirection, réponse vide, coupure, délai, taille, arrêt', async () => {
    const lit = (chemin: string, limites = { timeoutMs: 5000, maxBytes: 1000 }, signal?: AbortSignal) => boundedFetch(outboundFetch, { method: 'GET', url: `${WEB}${chemin}`, headers: {} }, { ...limites, signal });
    expect((await lit('/ailleurs')).status).toBe(302);
    expect(recues.map((r) => r.chemin)).toEqual(['/ailleurs']);
    expect(await lit('/vide')).toMatchObject({ status: 204, body: new Uint8Array() });
    await expect(lit('/coupe')).rejects.toMatchObject({ kind: 'network' });
    await expect(lit('/muet', { timeoutMs: 300, maxBytes: 1000 })).rejects.toMatchObject({ kind: 'timeout' });
    await expect(lit('/', { timeoutMs: 5000, maxBytes: 3 })).rejects.toMatchObject({ kind: 'too_large' });
    const arret = new AbortController();
    setTimeout(() => arret.abort(), 100);
    await expect(lit('/muet', undefined, arret.signal)).rejects.toMatchObject({ kind: 'cancelled' });
    expect(new TextDecoder().decode((await lit('/zip')).body)).toBe('comprime');
    expect(await lit('/zip-vide')).toMatchObject({ status: 200, body: new Uint8Array() });
  });

  it('en-tête impossible : refusé avant toute liaison, comme sans proxy', async () => {
    await expect(outboundFetch(`${WEB}/x`, { redirect: 'manual', headers: { authorization: 'Bearer a’b' } })).rejects.toThrow(TypeError);
    expect(proxy.asked).toEqual([]);
  });

  it('aucune liaison ne reste ouverte après les réponses', async () => {
    for (const chemin of ['/a', '/vide', '/ailleurs', '/zip']) await exchangeTyped(fichier(`${WEB}${chemin}`), null, 'GET');
    await expect.poll(() => proxy.open()).toBe(0);
  });

  it('réponse favorable commencée avant la fin de l’envoi : tout est envoyé', async () => {
    const r = await exchange(fichier(`${WEB}/tot`), null, 'PUT', {}, new Uint8Array(20 * 1024 * 1024));
    expect(new TextDecoder().decode(r.body)).toBe(`recu ${20 * 1024 * 1024}`);
  });

  it('gros envoi refusé avant la fin : la réponse du serveur est rendue sans attendre', async () => {
    const r = await exchangeTyped(fichier(`${WEB}/refus`), null, 'PUT', {}, new Uint8Array(20 * 1024 * 1024));
    expect(r.ok ? r.response.status : r.failure).toBe(413);
  });

  it('corps envoyé en flux', async () => {
    const corps = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('un'));
        c.enqueue(new TextEncoder().encode('deux'));
        c.close();
      },
    });
    await boundedFetch(outboundFetch, { method: 'POST', url: `${WEB}/audio`, headers: {}, bodyStream: corps, bodyLength: 6 }, { timeoutMs: 5000, maxBytes: 1000 });
    expect(recues).toMatchObject([{ corps: 'undeux', entetes: { 'content-length': '6' } }]);
  });

  it('téléchargement qui suit les redirections : jamais d’une adresse chiffrée vers une adresse en clair', async () => {
    expect((await outboundFetch(`${WEB}/ailleurs`, { redirect: 'follow' })).status).toBe(200);
    expect(recues.map((r) => r.chemin)).toEqual(['/ailleurs', '/arrivee']);
    await expect(outboundFetch(`${WEB}/clair`, { redirect: 'follow' })).rejects.toThrow('Redirection refusée');
    expect(proxy.asked.filter((a) => a.startsWith('GET'))).toEqual([]);
  });
});

describe('choix du chemin', () => {
  it('ce poste est toujours joint directement, sans question à Windows', async () => {
    expect((await exchangeTyped(fichier(`http://127.0.0.1:${ports.clair}`), null, 'GET')).ok).toBe(true);
    expect([demandees, proxy.asked]).toEqual([[], []]);
  });

  it('premier proxy éteint : le suivant sert ; une adresse que Windows laisse sans proxy est jointe directement', async () => {
    passe(`PROXY 127.0.0.1:${muet};${proxy.answer}`);
    expect((await exchangeTyped(fichier(), null, 'GET')).ok).toBe(true);
    expect(proxy.asked).toHaveLength(1);
    for (const reponse of ['DIRECT', '', `PROXY 127.0.0.1:${muet};DIRECT`]) {
      passe(reponse);
      expect(await exchangeTyped(fichier(), null, 'GET'), reponse).toMatchObject({ failure: { kind: 'unreachable', sent: 'no' } });
    }
    expect(proxy.asked).toHaveLength(1);
  });

  it('réglage illisible : liaison directe, l’application continue', async () => {
    passe(() => Promise.reject(new Error('illisible')));
    expect(await exchangeTyped(fichier(), null, 'GET')).toMatchObject({ failure: { kind: 'unreachable' } });
  });
});

describe('proxy qui ne laisse pas passer : rien n’est parti, et la cause est dite', () => {
  const IDENTIFICATION = 'le proxy de votre réseau demande une identification d’un genre que Project OS ne sait pas donner';

  it('identification, refus, serveur introuvable, coupure, proxy éteint, SOCKS', async () => {
    const issue = async () => {
      const r = await exchangeTyped(fichier(), null, 'PUT', {}, 'x');
      return r.ok ? r.response.status : r.failure;
    };
    const code = (c: string) => ({ kind: 'refused-link', sent: 'no', code: c });
    for (const refus of [407, 403, 502]) {
      proxy.refuse = refus;
      expect(await issue()).toEqual(code(refus === 407 ? 'POS_PROXY_AUTH_KIND' : `POS_PROXY_REFUSED_${refus}`));
    }
    proxy.refuse = null;
    proxy.cut = true;
    expect(await issue()).toEqual(code('POS_PROXY_UNREACHABLE'));
    passe(`PROXY 127.0.0.1:${muet}`);
    expect(await issue()).toEqual(code('POS_PROXY_UNREACHABLE'));
    passe('SOCKS5 127.0.0.1:1080');
    expect(await issue()).toEqual(code('POS_PROXY_KIND'));
    expect(recues).toEqual([]);
  });

  it('D-1272 : serveur non chiffré : la page de refus signée du proxy n’est pas prise pour la réponse du serveur', async () => {
    const clair = fichier(`http://${HOTE}`);
    const demande = () => exchangeTyped(clair, null, 'PUT', {}, 'x').then((r) => (r.ok ? r.response.status : r.failure));
    proxy.refuse = 403;
    // Sans signature, rien ne dit qui a répondu.
    expect(await demande()).toBe(403);
    proxy.signed = 'ERR_ACCESS_DENIED 0';
    expect(await demande()).toEqual({ kind: 'refused-link', sent: 'no', code: 'POS_PROXY_REFUSED_403' });
    expect(await message(exchange(clair, null, 'GET'))).toMatch(/: le proxy de votre réseau refuse cette adresse \(réponse 403\)\. Voyez avec votre service informatique\./);
    proxy.refuse = 503;
    proxy.signed = 'ERR_DNS_FAIL 0';
    expect(await message(exchange(clair, null, 'GET'))).toMatch(/le proxy de votre réseau n’a pas pu joindre ce serveur \(réponse 503\)/);
    // La demande a pu atteindre le serveur : l'issue reste celle d'une réponse, jamais « rien n'est parti ».
    proxy.refuse = 504;
    proxy.signed = 'ERR_READ_TIMEOUT 0';
    expect(await demande()).toBe(504);
    expect(recues).toEqual([]);
  });

  it('délai écoulé avant l’envoi : jamais une issue inconnue', async () => {
    const lent = { ...fichier(), timeoutSeconds: 1 };
    const rien = { failure: { kind: 'refused-link', sent: 'no', code: 'POS_PROXY_SLOW' } };
    proxy.mute = true;
    expect(await exchangeTyped(lent, null, 'PUT', {}, 'x')).toMatchObject(rien);
    passe(() => new Promise(() => undefined));
    expect(await exchangeTyped(lent, null, 'PUT', {}, 'x')).toMatchObject(rien);
    const arret = new AbortController();
    setTimeout(() => arret.abort(), 50);
    await expect(boundedFetch(outboundFetch, { method: 'POST', url: WEB, headers: {} }, { timeoutMs: 5000, maxBytes: 10, signal: arret.signal })).rejects.toMatchObject({ kind: 'cancelled' });
  });

  it('serveur non chiffré : la demande d’identification du proxy n’est pas prise pour la réponse du serveur', async () => {
    proxy.refuse = 407;
    expect(await exchangeTyped(fichier(`http://${HOTE}`), null, 'GET')).toMatchObject({ failure: { kind: 'refused-link', sent: 'no', code: 'POS_PROXY_AUTH' } });
  });

  it('connecteurs, connexion, canaux et IA', async () => {
    proxy.refuse = 407;
    const outil = { tool: 'Outil', remote: { kind: 'rest', url: `${WEB}/api/`, auth: 'none' }, secret: null, descriptor: {} } as unknown as ToolAccess;
    expect(await askTool(outil, { method: 'POST', path: ['fiches'], body: {} } as unknown as Parameters<typeof askTool>[1])).toEqual({ kind: 'not_sent', cause: `Outil : ${IDENTIFICATION}. Voyez avec votre service informatique.`, stop: true });
    expect(await message(exchange(fichier(), null, 'GET'))).toBe(`Serveur « ${HOTE} » : ${IDENTIFICATION}. Voyez avec votre service informatique. Rien n’a été envoyé ni modifié.`);
    const service = { authorizationEndpoint: `${WEB}/a`, tokenEndpoint: `${WEB}/t`, clientId: 'client', scopes: ['s'] } as unknown as Parameters<typeof refreshTokens>[0];
    expect(await message(refreshTokens(service, 'jeton-de-rafraichissement'))).toBe(`Service de connexion : ${IDENTIFICATION}.`);
    await expect(googleSend(WEB, 'jeton', { method: 'POST', target: '/drive/v3/files' })).rejects.toMatchObject({ sent: 'no', message: `Google : ${IDENTIFICATION}.` });
    await expect(graphSend(`${WEB}/v1.0/`, 'jeton', { method: 'POST', target: 'me/events' })).rejects.toMatchObject({ sent: 'no', message: `Microsoft Graph : ${IDENTIFICATION}.` });
    expect(await message(downloadPreauthorized(`${WEB}/f`, 1000))).toContain(IDENTIFICATION);
    expect(await postToChannel('slack', `${WEB}/hook`, '{}')).toEqual({ outcome: 'failed', error: `Slack : ${IDENTIFICATION}. Rien n’a été envoyé.` });
    expect(await message(sendHttp({ method: 'POST', url: `${WEB}/v1`, headers: {}, body: '{}' }, 5000))).toBe(`Fournisseur injoignable : ${IDENTIFICATION}. Voyez avec votre service informatique. Rien n’a été créé.`);
    proxy.refuse = null;
    expect((await sendHttp({ method: 'POST', url: `${WEB}/v1`, headers: {}, body: '{}' }, 5000)).status).toBe(200);
  });
});

describe('messagerie', () => {
  let boite: SimulatedMail;
  beforeEach(async () => {
    boite = await startSimulatedMail(organisation.serveur({ nomme: HOTE }));
    proxy.known.set(`${HOTE}:993`, boite.imapsPort).set(`${HOTE}:143`, boite.imapPort).set(`${HOTE}:587`, boite.smtpPort);
  });
  afterEach(() => boite.close());
  const imap = (security: MailServer['security'], host = HOTE, port = security === 'tls' ? 993 : 143): MailServer => ({ host, port, security, username: boite.user });

  it('lecture (TLS et STARTTLS) et envoi (STARTTLS) par le proxy', async () => {
    expect(await imapProbe(imap('tls'), boite.password, 'INBOX')).toEqual({ count: 0 });
    expect(await imapProbe(imap('starttls'), boite.password, 'INBOX')).toEqual({ count: 0 });
    boite.mode.smtpStarttlsAnnounced = true;
    await smtpProbe({ host: HOTE, port: 587, security: 'starttls', username: boite.user }, boite.password);
    expect(proxy.asked).toEqual([`CONNECT ${HOTE}:993`, `CONNECT ${HOTE}:143`, `CONNECT ${HOTE}:587`]);
  });

  it('le certificat du serveur de messagerie reste contrôlé', async () => {
    await boite.close();
    boite = await startSimulatedMail(inconnue.serveur({ nomme: HOTE }));
    boite.mode.smtpStarttlsAnnounced = true;
    proxy.known.set(`${HOTE}:993`, boite.imapsPort).set(`${HOTE}:143`, boite.imapPort).set(`${HOTE}:587`, boite.smtpPort);
    expect(await message(imapProbe(imap('tls'), boite.password, 'INBOX'))).toContain('certificat du serveur non reconnu');
    expect(await message(imapProbe(imap('starttls'), boite.password, 'INBOX'))).not.toBe('aucune erreur');
    expect(await message(smtpProbe({ host: HOTE, port: 587, security: 'starttls', username: boite.user }, boite.password))).toContain('certificat du serveur non reconnu');
    expect([...boite.imapLog, ...boite.smtpLog].filter((l) => /LOGIN|AUTH/.test(l))).toEqual([]);
  });

  it('passage ouvert puis coupé par un proxy qui filtre : la liaison directe est essayée', async () => {
    const coupeur = createRaw((c) => c.destroy());
    const port = await ecoute(coupeur);
    proxy.known.set(`${HOTE}:993`, port).set(`${HOTE}:143`, port).set(`${HOTE}:587`, port);
    const direct = /injoignable \((ENOTFOUND|EAI_AGAIN)\) ; le proxy/;
    for (const s of ['tls', 'starttls'] as const) expect(await message(imapProbe(imap(s), boite.password, 'INBOX'))).toMatch(direct);
    expect(await message(smtpProbe({ host: HOTE, port: 587, security: 'starttls', username: boite.user }, boite.password))).toMatch(direct);
  });

  it('proxy réservé au web : la liaison directe sert, comme avant ; si elle échoue aussi, les deux causes sont dites', async () => {
    proxy.refuse = 403;
    const causes = /injoignable \(\w+\) ; le proxy de votre réseau refuse cette adresse \(réponse 403\)\. Rien n’a été modifié\.$/;
    expect(await message(imapProbe(imap('tls'), boite.password, 'INBOX'))).toMatch(causes);
    expect(await message(smtpProbe({ host: HOTE, port: 587, security: 'starttls', username: boite.user }, boite.password))).toMatch(causes);
    // Serveur joint sans proxy : une adresse de ce réseau, ici ce poste.
    expect(await imapProbe({ ...imap('none', '127.0.0.1', boite.imapPort) }, boite.password, 'INBOX')).toEqual({ count: 0 });
  });
});
