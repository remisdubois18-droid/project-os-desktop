/**
 * Chantier M — règle commune « ce poste » (M2R1-K-2, essai V7 de la revue de K) : un nom `*.localhost` que le
 * résolveur du réseau fait pointer hors du poste n'est jamais traité comme « ce poste ». Résolution simulée
 * (`dns.lookup` remplacé pour les noms en `.localhost`) vers un serveur local écoutant sur une interface non interne ;
 * aucun réseau extérieur. Aucune clé ne part en http sans accord explicite de liaison non chiffrée.
 */
import dns from 'node:dns';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'cle-factice-LOOPBACK-QXZW-0003';
const ip = Object.values(networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;

let env: TestEnv | undefined;
let srv: Server | undefined;
const origLookup = dns.lookup;
afterEach(async () => {
  (dns as { lookup: unknown }).lookup = origLookup;
  env?.cleanup();
  env = undefined;
  if (srv) await new Promise((r) => srv!.close(r));
  srv = undefined;
});

describe('nom *.localhost résolu hors du poste', () => {
  // Sans interface réseau non interne, le cas ne peut pas être reproduit ici (le test unitaire couvre la règle).
  it.skipIf(!ip)('fournisseur : adresse http refusée sans accord explicite, destination « hors du poste », aucune requête reçue', async () => {
    const seen: string[] = [];
    srv = createServer((req, res) => {
      seen.push(`${req.method} ${req.url} ${String(req.headers.authorization)}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'modele-simule-a' }] }));
    });
    await new Promise<void>((r) => srv!.listen(0, ip, () => r()));
    const port = (srv.address() as AddressInfo).port;
    (dns as { lookup: unknown }).lookup = (host: string, opts: unknown, cb?: unknown) => {
      const done = (typeof opts === 'function' ? opts : cb) as (...a: unknown[]) => void;
      const o = (typeof opts === 'object' && opts) || {};
      if (String(host).endsWith('.localhost')) return (o as { all?: boolean }).all ? done(null, [{ address: ip, family: 4 }]) : done(null, ip, 4);
      return (origLookup as (...a: unknown[]) => unknown).call(dns, host, opts, cb);
    };
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
    const base = `http://modeles.localhost:${port}/v1`;
    // Création refusée, ou réglage non activable : jamais « ce poste », jamais de clé envoyée.
    const created = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a' }).then(
      (c) => ({ ok: true as const, c }),
      (e: unknown) => ({ ok: false as const, e }),
    );
    if (created.ok) {
      expect(created.c.destination).toMatch(/^hors du poste : modeles\.localhost/);
      // La clé peut être gardée dans le coffre du poste ; elle n'est jamais envoyée.
      await app.call('providers.setKey', { id: created.c.id, key: KEY });
      const t = await app.call('providers.test', { id: created.c.id });
      expect(t.ok).toBe(false);
      expect(JSON.stringify(t)).toMatch(/non chiffrée/);
      const c = await app.call('providers.get', { id: created.c.id });
      expect(c.activationBlockers.length).toBeGreaterThan(0);
      await expect(app.call('providers.enable', { id: c.id, rev: c.rev, consent: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    } else {
      expect(created.e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/refusée|non chiffrée/) });
    }
    expect(seen).toEqual([]);
  });
});
