/**
 * Jeton d'API porté par un en-tête nommé (fiche CONN-S2c, UC-39) : le descripteur d'essai dit `tokenHeader`, le jeton du
 * coffre part dans cet en-tête **à la place** de `Authorization: Bearer`. Deux serveurs locaux (127.0.0.1) enregistrent
 * chaque requête reçue : l'origine configurée et une « autre origine » (cible des redirections). Un faux jeton
 * reconnaissable est cherché dans toutes les sorties (erreurs 401, réseau, redirection, étapes du test de connexion).
 * Garde-fous : (2) retour à la ligne refusé, (3) jamais envoyé ailleurs ni après une redirection, (4) jamais dans une sortie.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RemoteConfig } from '../../src/core/contracts/api/connectors';
import { exchangeTyped } from '../../src/backend/modules/connectors/remote';
import { probeRest, readRest } from '../../src/backend/modules/connectors/sources/rest';
import type { SourceReadContext } from '../../src/backend/modules/connectors/sources/index';
import { GENERIC_BASE_PATH, GENERIC_DESCRIPTOR, GENERIC_PROJECT, genericIssues } from '../helpers/simulated/rest-profiles/generique';

const TOKEN = 'JETON-FAUX-7f3a9c-NE-DOIT-JAMAIS-SORTIR';
const NAME = 'X-Redmine-API-Key';
const DESCRIPTOR = { ...GENERIC_DESCRIPTOR, tokenHeader: NAME };

interface Seen {
  path: string;
  headers: IncomingMessage['headers'];
}
interface Fake {
  server: Server;
  origin: string;
  seen: Seen[];
  mode: { kind: 'ok' | 'redirect' | 'unauthorized' | 'next-elsewhere'; to?: string };
}

async function startFake(): Promise<Fake> {
  const fake: Fake = { server: null as never, origin: '', seen: [], mode: { kind: 'ok' } };
  fake.server = createServer((req, res) => {
    fake.seen.push({ path: req.url ?? '', headers: { ...req.headers } });
    const m = fake.mode;
    if (m.kind === 'redirect') {
      res.writeHead(302, { location: m.to ?? '/' });
      return void res.end();
    }
    if (m.kind === 'unauthorized' || req.headers[NAME.toLowerCase()] !== TOKEN) {
      res.writeHead(401, { 'content-type': 'application/json' });
      return void res.end('{"message":"401"}');
    }
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (m.kind === 'next-elsewhere') headers.link = `<${m.to}${GENERIC_BASE_PATH}/projects/${GENERIC_PROJECT}/issues?page=2>; rel="next"`;
    res.writeHead(200, headers);
    res.end(JSON.stringify(genericIssues(2)));
  });
  await new Promise<void>((resolve) => fake.server.listen(0, '127.0.0.1', resolve));
  fake.origin = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
  return fake;
}

let home: Fake;
let other: Fake;
beforeAll(async () => {
  home = await startFake();
  other = await startFake();
});
afterAll(async () => {
  await Promise.all([home, other].map((f) => new Promise((r) => f.server.close(r))));
});
beforeEach(() => {
  for (const f of [home, other]) {
    f.seen.length = 0;
    f.mode = { kind: 'ok' };
  }
});

const remote = (over: Partial<RemoteConfig> = {}): RemoteConfig => ({
  kind: 'rest',
  url: `${home.origin}${GENERIC_BASE_PATH}`,
  auth: 'bearer',
  allowInsecure: true,
  source: { descriptor: DESCRIPTOR.id, version: 1, params: { projet: GENERIC_PROJECT } },
  ...over,
});
const ctx = (over: Partial<SourceReadContext> = {}): SourceReadContext => ({
  remote: remote(),
  secret: TOKEN,
  descriptor: DESCRIPTOR,
  values: { params: { projet: GENERIC_PROJECT } },
  linked: [],
  budget: { maxBytes: 1_000_000, deadline: Date.now() + 60_000 },
  ...over,
});

/** Tout ce qu'une sortie peut contenir : message, détails, texte sérialisé de l'erreur ou de la valeur. */
function dump(v: unknown): string {
  if (v instanceof Error) return `${v.name} ${v.message} ${JSON.stringify(v, Object.getOwnPropertyNames(v))}`;
  return JSON.stringify(v) ?? String(v);
}
const failure = async (f: () => Promise<unknown>): Promise<string> => {
  try {
    return dump(await f());
  } catch (e) {
    return dump(e);
  }
};

describe('CONN-S2c : le jeton part dans l’en-tête nommé, pas dans Authorization', () => {
  it('lecture : l’en-tête nommé porte le jeton, `authorization` est absent', async () => {
    const r = await readRest(ctx());
    expect(r.records).toBe(2);
    expect(home.seen.length).toBeGreaterThan(0);
    for (const s of home.seen) {
      expect(s.headers[NAME.toLowerCase()]).toBe(TOKEN);
      expect(s.headers.authorization).toBeUndefined();
    }
  });

  it('test de connexion : même comportement', async () => {
    const steps = await probeRest(ctx());
    expect(steps.every((s) => s.ok), dump(steps)).toBe(true);
    expect(home.seen[0]!.headers[NAME.toLowerCase()]).toBe(TOKEN);
    expect(home.seen[0]!.headers.authorization).toBeUndefined();
  });

  it('témoin : sans `tokenHeader`, le jeton part en `Authorization: Bearer` comme avant', async () => {
    const { tokenHeader: _t, ...plain } = DESCRIPTOR;
    void _t;
    home.mode = { kind: 'unauthorized' };
    await failure(() => readRest(ctx({ descriptor: plain })));
    expect(home.seen[0]!.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(home.seen[0]!.headers[NAME.toLowerCase()]).toBeUndefined();
  });

  it('connexion en Basic : `tokenHeader` est ignoré, le jeton n’y part pas', async () => {
    home.mode = { kind: 'unauthorized' };
    await failure(() => readRest(ctx({ remote: remote({ auth: 'basic', username: 'bob' }) })));
    expect(home.seen[0]!.headers[NAME.toLowerCase()]).toBeUndefined();
    expect(home.seen[0]!.headers.authorization).toMatch(/^Basic /);
  });
});

describe('garde-fou 2 : valeur sur plusieurs lignes refusée avant l’envoi', () => {
  for (const bad of [`${TOKEN}\nX-Evil: 1`, `${TOKEN}\r\nX-Evil: 1`, `${TOKEN}\r`]) {
    it(`refusée : ${JSON.stringify(bad.slice(-14))}`, async () => {
      const out = await failure(() => readRest(ctx({ secret: bad })));
      expect(out).toMatch(/retour à la ligne/);
      expect(out).not.toContain(TOKEN);
      expect(home.seen).toHaveLength(0);
    });
  }
});

describe('garde-fou 3 : le jeton ne part qu’à l’origine configurée, jamais après une redirection', () => {
  it('redirection vers une autre origine : non suivie, aucune requête reçue ailleurs', async () => {
    home.mode = { kind: 'redirect', to: `${other.origin}${GENERIC_BASE_PATH}/projects/${GENERIC_PROJECT}/issues` };
    const out = await failure(() => readRest(ctx()));
    expect(out).toMatch(/redirection/);
    expect(home.seen).toHaveLength(1);
    expect(other.seen).toHaveLength(0);
    expect(out).not.toContain(TOKEN);
  });

  it('redirection vers la même origine : non suivie non plus (une seule requête reçue)', async () => {
    home.mode = { kind: 'redirect', to: `${home.origin}${GENERIC_BASE_PATH}/projects/${GENERIC_PROJECT}/issues?x=1` };
    await failure(() => readRest(ctx()));
    expect(home.seen).toHaveLength(1);
  });

  it('page suivante désignée sur une autre origine : refusée avant l’envoi, le jeton n’y part pas', async () => {
    home.mode = { kind: 'next-elsewhere', to: other.origin };
    const out = await failure(() => readRest(ctx()));
    expect(out).toMatch(/adresse refusée/);
    expect(other.seen).toHaveLength(0);
    expect(out).not.toContain(TOKEN);
  });

  it('adresse d’un échange hors de l’origine configurée : refusée, aucune requête', async () => {
    const r = await exchangeTyped(remote(), TOKEN, 'GET', {}, undefined, `${other.origin}${GENERIC_BASE_PATH}/x`, { tokenHeader: NAME });
    expect(r.ok).toBe(false);
    expect(other.seen).toHaveLength(0);
  });
});

describe('garde-fou 4 : le jeton n’est dans aucune sortie (erreurs 401 et réseau, étapes du test)', () => {
  it('erreur 401 : lecture et test de connexion', async () => {
    home.mode = { kind: 'unauthorized' };
    const read = await failure(() => readRest(ctx()));
    const probe = await failure(() => probeRest(ctx()));
    expect(read).toMatch(/accès refusé/);
    expect(probe).toMatch(/accès refusé/);
    for (const out of [read, probe]) expect(out).not.toContain(TOKEN);
  });

  it('erreur réseau : serveur arrêté (connexion refusée)', async () => {
    const dead = await startFake();
    const url = `${dead.origin}${GENERIC_BASE_PATH}`;
    await new Promise((r) => dead.server.close(r));
    const read = await failure(() => readRest(ctx({ remote: remote({ url }) })));
    const probe = await failure(() => probeRest(ctx({ remote: remote({ url }) })));
    expect(read).toMatch(/injoignable/);
    for (const out of [read, probe]) expect(out).not.toContain(TOKEN);
  });

  it('jeton absent du coffre : message sans valeur', async () => {
    const out = await failure(() => readRest(ctx({ secret: null })));
    expect(out).toMatch(/Aucun jeton enregistré/);
    expect(home.seen).toHaveLength(0);
  });

  it('la configuration de la connexion et le descripteur ne contiennent jamais le jeton', () => {
    expect(JSON.stringify(remote())).not.toContain(TOKEN);
    expect(JSON.stringify(DESCRIPTOR)).not.toContain(TOKEN);
  });
});
