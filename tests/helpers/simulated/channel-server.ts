/**
 * Serveur simulé local des webhooks entrants (D-588) : 127.0.0.1, aucun canal réel. Il garde chaque demande reçue et répond
 * comme la documentation de chaque outil le dit (lue le 2026-12-24, voir `src/core/connectors/channels/tools.ts`).
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ChannelTool } from '../../../src/core/connectors/channels/tools';

export interface SimulatedChannels {
  port: number;
  /** Adresse d'un webhook de l'outil, avec un jeton reconnaissable (`SECRET`) que rien ne doit recopier. */
  address(tool: ChannelTool): string;
  received: { url: string; type: string; raw: string; body: Record<string, unknown> }[];
  /** Port de départ de chaque demande : deux demandes sur la même liaison ont le même. */
  from: number[];
  /** Réponse imposée à la prochaine demande ; `cut` coupe la liaison une fois le corps reçu. */
  next: { status: number; body?: string; headers?: Record<string, string> } | 'cut' | null;
  /** Attente avant la réponse, en millisecondes (serveur lent). */
  delayMs: number;
  close(): Promise<void>;
}

export const SECRET = 'jeton-simule-a-ne-jamais-montrer';
const PATHS: Record<ChannelTool, string> = {
  teams: `/workflows/abc/triggers/manual/paths/invoke?sig=${SECRET}`,
  slack: `/services/T000/B000/${SECRET}`,
  mattermost: `/hooks/${SECRET}`,
  rocketchat: `/hooks/id1/${SECRET}`,
  googlechat: `/v1/spaces/AAA/messages?key=cle&token=${SECRET}`,
  discord: `/api/webhooks/123/${SECRET}`,
  webhook: `/webhook/${SECRET}`,
};

export async function startSimulatedChannels(): Promise<SimulatedChannels> {
  const sim: SimulatedChannels = { port: 0, address: (tool) => `http://127.0.0.1:${sim.port}${PATHS[tool]}`, received: [], from: [], next: null, delayMs: 0, close: () => Promise.resolve() };
  const server = createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on('data', (d: Buffer) => parts.push(d));
    req.on('end', async () => {
      const raw = Buffer.concat(parts).toString('utf8');
      sim.from.push(req.socket.remotePort ?? 0);
      sim.received.push({ url: req.url ?? '', type: String(req.headers['content-type'] ?? ''), raw, body: JSON.parse(raw) as Record<string, unknown> });
      const forced = sim.next;
      sim.next = null;
      if (sim.delayMs) await new Promise((done) => setTimeout(done, sim.delayMs));
      if (forced === 'cut') return void req.socket.destroy();
      if (forced) return void res.writeHead(forced.status, forced.headers ?? {}).end(forced.body ?? '');
      const url = req.url ?? '';
      if (url.startsWith('/workflows')) return void res.writeHead(202).end();
      if (url.startsWith('/services')) return void res.writeHead(200, { 'content-type': 'text/html' }).end('ok');
      if (url.startsWith('/hooks/id1')) return void res.writeHead(200, { 'content-type': 'application/json' }).end('{"success":true}');
      if (url.startsWith('/hooks')) return void res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"name":"spaces/AAA/messages/1","id":"1"}');
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  sim.port = (server.address() as AddressInfo).port;
  sim.close = () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); });
  return sim;
}
