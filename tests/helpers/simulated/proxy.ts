/**
 * Proxy d'organisation simulé (D-652), sur le poste de l'essai. Il connaît des noms que ce poste ne sait pas trouver : une demande qui
 * arrive au serveur est donc bien passée par lui.
 */
import { createHash } from 'node:crypto';
import { createServer, request, type Server } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { connect, type AddressInfo, type Socket } from 'node:net';
import type { OpenWindowsLogin } from '../../../src/backend/util/windows-login';

/** Identification exigée par le proxy (D-749, D-750). */
export interface SimulatedLogin {
  /** Demandes écrites dans la réponse 407 : « Negotiate », « NTLM », « Digest », « Basic ». */
  asks: string[];
  username: string;
  password: string;
  /** Coupe la liaison après chaque 407. */
  cuts?: boolean;
  /** Coupe la liaison à la réception d'une réponse, sans la juger. */
  hangsUp?: boolean;
  /** Temps mis à juger une réponse. */
  slowMs?: number;
  /** Empreinte Digest demandée. */
  algorithm?: 'MD5' | 'SHA-256';
  /** Jugement d'un jeton Negotiate ou NTLM par le vrai Windows ; rend le jeton suivant, `true` : accepté, `false` : refusé. */
  accept?: (socket: Socket, scheme: string, token: Buffer) => Buffer | boolean;
  /** Page jointe au 407, envoyée par morceaux. */
  chunked?: boolean;
}

const NTLM = 'NTLMSSP\0';
const base64 = (s: string) => Buffer.from(s, 'latin1').toString('base64');

/**
 * Windows simulé : un ticket Kerberos nomme le proxy et la personne ; NTLM répond en deux temps. `kerberos: false` : Negotiate se rabat sur NTLM,
 * comme Windows hors du domaine. `log` : tout ce qui a été demandé.
 */
export function simulatedWindows(session: { username: string; password: string; kerberos: boolean }): { open: OpenWindowsLogin; log: string[]; left: () => number } {
  const log: string[] = [];
  let open = 0;
  return {
    log,
    left: () => open,
    open: (pkg, host, account) => {
      open++;
      const who = account ?? session;
      log.push(`${pkg} ${host} ${account ? account.username : 'session'}`);
      let closed = false;
      return {
        step: async (challenge) => {
          if (pkg === 'Negotiate' && session.kerberos && !challenge) return Buffer.from(`TICKET HTTP/${host} ${who.username}:${who.password}`, 'latin1');
          return Buffer.from(challenge ? `${NTLM}3 ${who.username}:${who.password}` : `${NTLM}1`, 'latin1');
        },
        close: () => {
          if (!closed) open--;
          closed = true;
        },
      };
    },
  };
}

export interface SimulatedProxy {
  port: number;
  /** Réponse de Windows qui désigne ce proxy. */
  answer: string;
  /** Port du poste de l'essai où mène chaque « nom:port ». */
  known: Map<string, number>;
  /** Réponse donnée à tout le monde à la place du passage (407, 403…). */
  refuse: number | null;
  /** Signature de Squid dans cette réponse (`X-Squid-Error`). */
  signed: string | null;
  /** Identification exigée ; `null` : aucune. */
  login: SimulatedLogin | null;
  /** Valeurs de `Proxy-Authorization` reçues. */
  proofs: string[];
  /** Coupe dès la demande, sans répondre. */
  cut: boolean;
  /** Accepte la liaison et ne répond jamais. */
  mute: boolean;
  /** Demandes reçues : « CONNECT nom:port » ou « GET http://… ». */
  asked: string[];
  /** En-têtes reçus par le proxy lui-même. */
  heads: Record<string, unknown>[];
  /** Liaisons encore ouvertes. */
  open(): number;
  close(): Promise<void>;
}

const digestAsk = (l: SimulatedLogin) => `Digest realm="Essai, \\"un\\"", nonce="n1", opaque="o,1", qop="auth-int, auth", algorithm=${l.algorithm ?? 'MD5'}`;
function digestGood(l: SimulatedLogin, method: string, uri: string, value: string): boolean {
  const f = Object.fromEntries([...value.matchAll(/(\w{1,20})=(?:"((?:[^"\\]|\\.){0,500})"|([^,\s]{1,500}))/g)].map((m) => [m[1], m[2]?.replace(/\\(.)/g, '$1') ?? m[3]])) as Record<string, string>;
  const h = (s: string) => createHash(l.algorithm === 'SHA-256' ? 'sha256' : 'md5').update(s).digest('hex');
  const wanted = h(`${h(`${l.username}:Essai, "un":${l.password}`)}:n1:${f.nc}:${f.cnonce}:auth:${h(`${method}:${uri}`)}`);
  return f.response === wanted && f.uri === uri && f.opaque === 'o,1' && f.username === Buffer.from(l.username).toString('latin1');
}

export async function startSimulatedProxy(tls?: { key: string; cert: string }): Promise<SimulatedProxy> {
  const open = new Set<Socket>();
  const p: SimulatedProxy = { port: 0, answer: '', known: new Map(), refuse: null, signed: null, login: null, proofs: [], cut: false, mute: false, asked: [], heads: [], open: () => open.size, close: async () => undefined };
  const identified = new WeakSet<Socket>();
  /** En-têtes du 407 à rendre, ou `null` si la demande passe. */
  const judge = async (socket: Socket, method: string, uri: string, proof: string | undefined): Promise<string[] | null> => {
    const login = p.login;
    if (!login) return null;
    if (proof) p.proofs.push(proof);
    if (identified.has(socket)) return null;
    if (proof && login.hangsUp) {
      socket.destroy();
      return [];
    }
    const good = `${login.username}:${login.password}`;
    const asked = { ...login };
    if (login.slowMs && proof) await new Promise((done) => setTimeout(done, login.slowMs));
    const again = (scheme: string, more = '') => login.asks.map((a) => (a === scheme && more ? `${a} ${more}` : a === 'Digest' ? digestAsk(login) : a === 'Basic' ? 'Basic realm="Essai"' : a));
    const [scheme = '', value = ''] = [proof?.split(' ')[0], proof?.slice(proof.indexOf(' ') + 1)];
    if (!proof || !login.asks.includes(scheme)) return again('');
    if (scheme === 'Basic') return Buffer.from(value, 'base64').toString('utf8') === good ? null : again('');
    if (scheme === 'Digest') return digestGood(asked, method, uri, value) ? null : again('');
    if (login.accept) {
      const verdict = login.accept(socket, scheme, Buffer.from(value, 'base64'));
      if (verdict !== true) return again(scheme, verdict ? verdict.toString('base64') : '');
      identified.add(socket);
      return null;
    }
    const token = Buffer.from(value, 'base64').toString('latin1');
    if (token === `${NTLM}1`) return login.cuts ? again('') : again(scheme, base64(`${NTLM}2`));
    if (token !== `${NTLM}3 ${good}` && !token.endsWith(` ${good}`)) return again('');
    identified.add(socket);
    return null;
  };
  const server: Server = tls ? (createSecure(tls) as unknown as Server) : createServer();
  server.on('connection', (s: Socket) => {
    open.add(s);
    s.on('close', () => open.delete(s));
    s.on('error', () => undefined);
  });
  server.on('request', async (req, res) => {
    p.asked.push(`${req.method} ${req.url}`);
    p.heads.push(req.headers);
    if (p.refuse !== null) return void res.writeHead(p.refuse, { ...(p.refuse === 407 ? { 'proxy-authenticate': 'Negotiate' } : {}), ...(p.signed ? { 'x-squid-error': p.signed } : {}) }).end('refus du proxy');
    const asks = await judge(req.socket, req.method ?? '', req.url ?? '', req.headers['proxy-authorization']);
    if (asks) return void res.writeHead(407, { 'proxy-authenticate': asks, ...(p.login?.cuts ? { connection: 'close' } : {}) }).end('refus du proxy');
    const u = new URL(req.url ?? '');
    const port = p.known.get(`${u.hostname}:${u.port || 80}`);
    if (port === undefined) return void res.writeHead(502).end();
    req.pipe(request({ host: '127.0.0.1', port, method: req.method, path: `${u.pathname}${u.search}`, headers: req.headers }, (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    }));
  });
  server.on('connect', (req, client: Socket) => {
    client.on('error', () => undefined);
    void passage(req, client);
  });
  const passage = async (req: { url?: string | undefined; headers: Record<string, unknown> }, client: Socket): Promise<void> => {
    p.asked.push(`CONNECT ${req.url}`);
    p.heads.push(req.headers);
    if (p.mute) return;
    if (p.cut) return void client.destroy();
    if (p.refuse !== null) return void client.end(`HTTP/1.1 ${p.refuse} Refus\r\nContent-Length: 0\r\n\r\n`);
    const asks = await judge(client, 'CONNECT', req.url ?? '', req.headers['proxy-authorization'] as string | undefined);
    if (asks) {
      const head = ['HTTP/1.1 407 Identification', ...asks.map((a) => `Proxy-Authenticate: ${a}`)];
      if (p.login?.cuts) return void client.end(`${head.join('\r\n')}\r\nConnection: close\r\nContent-Length: 5\r\n\r\nrefus`);
      if (p.login?.chunked) {
        client.write(`${head.join('\r\n')}\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nre`);
        setTimeout(() => client.write('fus\r\n0\r\n\r\n'), 20);
      } else client.write(`${head.join('\r\n')}\r\nContent-Length: 5\r\n\r\nrefus`);
      let got = '';
      const next = (d: Buffer) => {
        got += d.toString('latin1');
        if (!got.includes('\r\n\r\n')) return;
        client.removeListener('data', next);
        client.pause();
        const [first = '', ...fields] = got.split('\r\n\r\n')[0]!.split('\r\n');
        void passage({ url: first.split(' ')[1], headers: Object.fromEntries(fields.map((f) => [f.slice(0, f.indexOf(':')).toLowerCase(), f.slice(f.indexOf(':') + 1).trim()])) }, client);
      };
      client.on('data', next);
      return void client.resume();
    }
    const port = p.known.get(req.url ?? '');
    if (port === undefined) return void client.end('HTTP/1.1 502 Inconnu\r\nContent-Length: 0\r\n\r\n');
    const up = connect(port, '127.0.0.1');
    open.add(up);
    up.on('close', () => open.delete(up));
    up.on('error', () => client.destroy());
    up.on('close', () => client.destroy());
    client.on('close', () => up.destroy());
    // Premiers octets du serveur collés à la réponse du proxy : ils ne doivent pas se perdre.
    const start = (first: Buffer) => {
      clearTimeout(timer);
      up.removeListener('data', start);
      client.write(Buffer.concat([Buffer.from('HTTP/1.1 200 Connection established\r\nVia: 1.1 essai\r\n\r\n'), first]));
      up.pipe(client);
      client.pipe(up);
    };
    const timer = setTimeout(() => start(Buffer.alloc(0)), 40);
    up.once('data', start);
  };
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  p.port = (server.address() as AddressInfo).port;
  p.answer = `${tls ? 'HTTPS' : 'PROXY'} 127.0.0.1:${p.port}`;
  p.close = () =>
    new Promise((done) => {
      server.close(() => done());
      for (const s of open) s.destroy();
    });
  return p;
}
