/** D-1266 : un délai de plus de cinq minutes est tenu. Le `fetch` de Node renonce avant : la demande part alors par une liaison directe. Serveur local. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { outboundFetch } from '../../src/backend/util/outbound';

const LONG = 600_000;
let server: Server;
let url: string;
let seen: { method: string; url: string; host: string; body: string }[] = [];
beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      seen.push({ method: req.method!, url: req.url!, host: req.headers.host!, body });
      if (req.url === '/muet') return;
      if (req.url === '/ailleurs') return void res.writeHead(302, { location: `${url}/v1` }).end();
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ reçu: body.length }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => (server.closeAllConnections(), server.close(() => r()))));
afterEach(() => {
  seen = [];
  vi.restoreAllMocks();
});

it('la même demande arrive au serveur, sans passer par `fetch`', async () => {
  const native = vi.spyOn(globalThis, 'fetch');
  const res = await outboundFetch(`${url}/v1?a=1`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"é":1}', redirect: 'manual', timeoutMs: LONG });
  expect([res.status, await res.json()]).toEqual([200, { reçu: 7 }]);
  expect(seen).toEqual([{ method: 'POST', url: '/v1?a=1', host: new URL(url).host, body: '{"é":1}' }]);
  expect(native).not.toHaveBeenCalled();
  // Un délai ordinaire garde `fetch`.
  await (await outboundFetch(`${url}/v1`, { redirect: 'manual', timeoutMs: 300_000 })).text();
  expect(native).toHaveBeenCalledTimes(1);
});

it('une redirection n’est pas suivie, un arrêt coupe l’attente, un serveur absent dit sa cause', async () => {
  expect((await outboundFetch(`${url}/ailleurs`, { redirect: 'manual', timeoutMs: LONG })).status).toBe(302);
  expect(seen).toHaveLength(1);
  const stop = new AbortController();
  const waiting = outboundFetch(`${url}/muet`, { redirect: 'manual', timeoutMs: LONG, signal: stop.signal });
  await vi.waitFor(() => expect(seen).toHaveLength(2));
  stop.abort();
  await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
  await expect(outboundFetch('http://127.0.0.1:1', { redirect: 'manual', timeoutMs: LONG })).rejects.toMatchObject({ cause: { code: 'ECONNREFUSED' } });
});
