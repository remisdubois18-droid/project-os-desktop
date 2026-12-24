/**
 * D-430 — service de connexion « Sign in with ChatGPT » simulé (aucun compte réel, aucun réseau extérieur), d'après la
 * documentation publique d'OpenAI telle que lue le 17/12/2026 : inscription dynamique (`dynamic_agent_client` → identifiant
 * attribué rendu au retour), PKCE S256, retour sur `http://127.0.0.1:<port>/auth/callback`, ressource
 * `https://api.openai.com/v1`, droit `chatgpt.tokens.use.direct`, jeton d'identité RS256 (JWKS publié), renouvellement
 * sans `scope`, jetons renouvelés à chaque passage.
 */
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface SiwcOptions {
  /** Droit d'usage de l'abonnement accordé (sinon absent de la réponse). */
  grantPlan: boolean;
  /** Jeton d'identité signé par une autre clé que celle publiée. */
  forgeIdToken: boolean;
  /** `nonce` du jeton d'identité remplacé. */
  wrongNonce: boolean;
  /** Réponse de jetons sans `scope` (droits accordés non dits). */
  omitScope: boolean;
  /** Délai avant la réponse à un renouvellement (ms). */
  refreshDelayMs: number;
  /** Retrait d'un jeton refusé par le service. */
  failRevoke: boolean;
}

export interface SimulatedSiwc {
  base: string;
  issuedClientId: string;
  /** Jeton d'accès actuellement valable. */
  accessToken(): string;
  /** Paramètres reçus par la dernière autorisation, et requêtes au point de jetons. */
  lastAuthorize: URLSearchParams | null;
  tokenRequests: URLSearchParams[];
  /** Demandes de retrait reçues. */
  revocations: URLSearchParams[];
  set(o: Partial<SiwcOptions>): void;
  /** Rôle du navigateur : suit l'adresse d'autorisation jusqu'au retour local. */
  approve(url: string): Promise<{ status: number }>;
  close(): Promise<void>;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url');

function jwt(key: KeyObject, kid: string, claims: Record<string, unknown>): string {
  const head = b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = b64u(JSON.stringify(claims));
  return `${head}.${body}.${b64u(sign('sha256', Buffer.from(`${head}.${body}`), key))}`;
}

export async function startSimulatedSiwc(): Promise<SimulatedSiwc> {
  const opts: SiwcOptions = { grantPlan: true, forgeIdToken: false, wrongNonce: false, omitScope: false, refreshDelayMs: 0, failRevoke: false };
  const published = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const issuedClientId = 'oaiapp_simule_0042';
  const codes = new Map<string, { challenge: string; redirectUri: string; clientId: string; nonce: string; resource: string }>();
  let generation = 1;
  let refresh = 'jeton-renouvellement-1';
  const sim: SimulatedSiwc = {
    base: '',
    issuedClientId,
    accessToken: () => `jeton-acces-${generation}`,
    lastAuthorize: null,
    tokenRequests: [],
    revocations: [],
    set: (o) => Object.assign(opts, o),
    approve: async (url) => {
      const res = await fetch(url, { redirect: 'manual' });
      const location = res.headers.get('location');
      if (res.status !== 302 || !location) return { status: res.status };
      const back = await fetch(location, { redirect: 'manual' });
      return { status: back.status };
    },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
  const json = (res: import('node:http').ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const server: Server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', sim.base);
    if (req.method === 'GET' && u.pathname === '/.well-known/jwks.json') {
      return json(res, 200, { keys: [{ ...published.publicKey.export({ format: 'jwk' }), kid: 'cle-1', use: 'sig', alg: 'RS256' }] });
    }
    if (req.method === 'GET' && u.pathname === '/.well-known/openid-configuration') {
      return json(res, 200, { issuer: sim.base, revocation_endpoint: `${sim.base}/api/accounts/oauth/revoke` });
    }
    if (req.method === 'POST' && u.pathname === '/api/accounts/oauth/revoke') {
      let raw = '';
      req.on('data', (c: Buffer) => (raw += c.toString('utf8')));
      req.on('end', () => {
        sim.revocations.push(new URLSearchParams(raw));
        json(res, opts.failRevoke ? 503 : 200, {});
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/api/accounts/authorize') {
      const q = u.searchParams;
      sim.lastAuthorize = q;
      const redirect = q.get('redirect_uri') ?? '';
      const ok =
        q.get('response_type') === 'code' &&
        q.get('code_challenge_method') === 'S256' &&
        /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/.test(redirect) &&
        q.get('resource') === 'https://api.openai.com/v1' &&
        /^urn:uuid:[0-9a-f-]{36}$/.test(q.get('ext_agent_host_id') ?? '') &&
        (q.get('scope') ?? '').split(' ').includes('chatgpt.tokens.use.direct') &&
        !!q.get('nonce') &&
        !!q.get('state') &&
        (q.get('client_id') === issuedClientId || (q.get('client_id') === 'dynamic_agent_client' && !!q.get('agent_name_hint')));
      if (!ok) return json(res, 400, { error: 'invalid_request' });
      const code = `code-${codes.size + 1}`;
      codes.set(code, { challenge: q.get('code_challenge')!, redirectUri: redirect, clientId: issuedClientId, nonce: q.get('nonce')!, resource: q.get('resource')! });
      const back = new URL(redirect);
      back.searchParams.set('code', code);
      back.searchParams.set('state', q.get('state')!);
      if (q.get('client_id') === 'dynamic_agent_client') back.searchParams.set('client_id', issuedClientId);
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (req.method === 'POST' && u.pathname === '/api/accounts/oauth/token') {
      let raw = '';
      req.on('data', (c: Buffer) => (raw += c.toString('utf8')));
      req.on('end', () => {
        const f = new URLSearchParams(raw);
        sim.tokenRequests.push(f);
        const tokens = () => {
          generation++;
          refresh = `jeton-renouvellement-${generation}`;
          return { access_token: sim.accessToken(), token_type: 'Bearer', expires_in: 3600, refresh_token: refresh };
        };
        if (f.get('resource') !== 'https://api.openai.com/v1' || f.get('client_id') !== issuedClientId) return json(res, 400, { error: 'invalid_request' });
        if (f.get('grant_type') === 'refresh_token') {
          if (f.has('scope') || f.get('refresh_token') !== refresh) return json(res, 400, { error: 'invalid_grant' });
          const answer = tokens();
          setTimeout(() => json(res, 200, answer), opts.refreshDelayMs);
          return;
        }
        const c = codes.get(f.get('code') ?? '');
        if (!c || f.get('redirect_uri') !== c.redirectUri || b64u(createHash('sha256').update(f.get('code_verifier') ?? '').digest()) !== c.challenge) return json(res, 400, { error: 'invalid_grant' });
        codes.delete(f.get('code')!);
        const claims = { iss: sim.base, aud: c.clientId, sub: 'compte-simule-1', email: 'camille@example.test', nonce: opts.wrongNonce ? 'autre' : c.nonce, exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) };
        const scope = ['openid', 'profile', 'email', 'offline_access', 'resource.invoke', ...(opts.grantPlan ? ['chatgpt.tokens.use.direct'] : [])].join(' ');
        return json(res, 200, { ...tokens(), ...(opts.omitScope ? {} : { scope }), id_token: jwt(opts.forgeIdToken ? other.privateKey : published.privateKey, 'cle-1', claims) });
      });
      return;
    }
    json(res, 404, { error: 'not_found' });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  sim.base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return sim;
}
