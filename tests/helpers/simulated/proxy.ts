/**
 * Proxy d'organisation simulé (D-652), sur le poste de l'essai. Il connaît des noms que ce poste ne sait pas trouver : une demande qui
 * arrive au serveur est donc bien passée par lui.
 */
import { createServer, request, type Server } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { connect, type AddressInfo, type Socket } from 'node:net';

export interface SimulatedProxy {
  port: number;
  /** Réponse de Windows qui désigne ce proxy. */
  answer: string;
  /** Port du poste de l'essai où mène chaque « nom:port ». */
  known: Map<string, number>;
  /** Réponse donnée à tout le monde à la place du passage (407, 403…). */
  refuse: number | null;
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

export async function startSimulatedProxy(tls?: { key: string; cert: string }): Promise<SimulatedProxy> {
  const open = new Set<Socket>();
  const p: SimulatedProxy = { port: 0, answer: '', known: new Map(), refuse: null, cut: false, mute: false, asked: [], heads: [], open: () => open.size, close: async () => undefined };
  const server: Server = tls ? (createSecure(tls) as unknown as Server) : createServer();
  server.on('connection', (s: Socket) => {
    open.add(s);
    s.on('close', () => open.delete(s));
    s.on('error', () => undefined);
  });
  server.on('request', (req, res) => {
    p.asked.push(`${req.method} ${req.url}`);
    p.heads.push(req.headers);
    if (p.refuse !== null) return void res.writeHead(p.refuse, p.refuse === 407 ? { 'proxy-authenticate': 'Negotiate' } : {}).end('refus du proxy');
    const u = new URL(req.url ?? '');
    const port = p.known.get(`${u.hostname}:${u.port || 80}`);
    if (port === undefined) return void res.writeHead(502).end();
    req.pipe(request({ host: '127.0.0.1', port, method: req.method, path: `${u.pathname}${u.search}`, headers: req.headers }, (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    }));
  });
  server.on('connect', (req, client: Socket) => {
    p.asked.push(`CONNECT ${req.url}`);
    p.heads.push(req.headers);
    client.on('error', () => undefined);
    if (p.mute) return;
    if (p.cut) return void client.destroy();
    if (p.refuse !== null) return void client.end(`HTTP/1.1 ${p.refuse} Refus\r\nContent-Length: 0\r\n\r\n`);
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
  });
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
