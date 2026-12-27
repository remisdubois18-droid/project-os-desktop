/**
 * Ce qu'un proxy demande pour laisser passer (`Proxy-Authenticate`) et les réponses qui se calculent ici : mot de passe simple (Basic, RFC 7617) et
 * empreinte (Digest, RFC 7616). Negotiate et NTLM sont calculés par Windows (`windows-login.ts`).
 */
import { createHash, randomBytes } from 'node:crypto';

/** Du plus sûr au moins sûr : le premier possible est pris. */
export const PROXY_SCHEMES = ['negotiate', 'ntlm', 'digest', 'basic'] as const;
export type ProxyScheme = (typeof PROXY_SCHEMES)[number];

export interface Challenge {
  scheme: ProxyScheme;
  /** Jeton de Negotiate ou NTLM ; `null` : première demande, ou refus de la réponse précédente. */
  token: string | null;
  params: Readonly<Record<string, string>>;
}

const TOKEN = "[!#$%&'*+.^_`|~0-9A-Za-z-]+";
const PARAM = new RegExp(`^(${TOKEN})[ \\t]*=[ \\t]*(?:"((?:[^"\\\\]|\\\\.)*)"|(${TOKEN}))[ \\t]*(?:,|$)`);
const START = new RegExp(`^(${TOKEN})(?:[ \\t]+|(?=,)|$)`);
const BLOB = /^([A-Za-z0-9+/_~.-]+={0,2})[ \t]*(?:,|$)/;

/** Demandes lues dans l'ordre ; un genre inconnu est passé, un texte illisible arrête la lecture. */
export function parseChallenges(values: readonly string[]): Challenge[] {
  const out: Challenge[] = [];
  for (const value of values) {
    // Un caractère de commande n'a rien à faire là, et ses valeurs repartent vers le proxy.
    if (/[\0-\x08\x0a-\x1f\x7f]/.test(value)) continue;
    let rest = value.slice(0, 64 * 1024).trim();
    while (rest !== '') {
      rest = rest.replace(/^[ \t,]+/, '');
      const name = START.exec(rest);
      if (!name) break;
      rest = rest.slice(name[0].length);
      const params: Record<string, string> = Object.create(null) as Record<string, string>;
      let token: string | null = null;
      if (!PARAM.test(rest)) {
        const blob = BLOB.exec(rest);
        // « Negotiate, NTLM » : ce qui suit la virgule est une autre demande.
        if (blob && !name[0].endsWith(name[1]!)) {
          token = blob[1]!;
          rest = rest.slice(blob[0].length);
        }
      }
      for (let p = PARAM.exec(rest); p; p = PARAM.exec(rest)) {
        params[p[1]!.toLowerCase()] ??= p[2] !== undefined ? p[2].replace(/\\(.)/g, '$1') : p[3]!;
        rest = rest.slice(p[0].length).replace(/^[ \t,]+/, '');
      }
      const scheme = name[1]!.toLowerCase() as ProxyScheme;
      if (PROXY_SCHEMES.includes(scheme)) out.push({ scheme, token, params });
    }
  }
  return out;
}

export const basicProof = (username: string, password: string): string => `Basic ${Buffer.from(`${username}:${password}`, 'utf8').toString('base64')}`;

const quoted = (s: string): string => `"${s.replace(/[\\"]/g, '\\$&')}"`;

const HASHES = new Map([['md5', 'md5'], ['sha-256', 'sha256']]);

/** Réponse Digest ; `null` : forme non gérée (empreinte inconnue, `auth-int` seul). */
export function digestProof(c: Challenge, who: { username: string; password: string }, ask: { method: string; uri: string }, count = 1, cnonce = randomBytes(16).toString('hex')): string | null {
  const { realm = '', nonce, opaque, qop, algorithm } = c.params;
  const hash = HASHES.get((algorithm ?? 'MD5').toLowerCase());
  if (nonce === undefined || hash === undefined) return null;
  if (qop !== undefined && !qop.split(',').some((q) => q.trim().toLowerCase() === 'auth')) return null;
  const h = (s: string | Buffer) => createHash(hash).update(s).digest('hex');
  const nc = count.toString(16).padStart(8, '0');
  // `realm` : octets reçus, tels quels.
  const a1 = h(Buffer.concat([Buffer.from(`${who.username}:`), Buffer.from(realm, 'latin1'), Buffer.from(`:${who.password}`)]));
  const a2 = h(`${ask.method}:${ask.uri}`);
  const response = qop === undefined ? h(`${a1}:${nonce}:${a2}`) : h(`${a1}:${nonce}:${nc}:${cnonce}:auth:${a2}`);
  // En-tête en octets latins : un nom accentué y est écrit en UTF-8, comme dans l'empreinte.
  const name = Buffer.from(who.username, 'utf8').toString('latin1');
  return [
    `Digest username=${quoted(name)}`,
    `realm=${quoted(realm)}`,
    `nonce=${quoted(nonce)}`,
    `uri=${quoted(ask.uri)}`,
    `response="${response}"`,
    ...(algorithm === undefined ? [] : [`algorithm=${algorithm}`]),
    ...(opaque === undefined ? [] : [`opaque=${quoted(opaque)}`]),
    ...(qop === undefined ? [] : ['qop=auth', `nc=${nc}`, `cnonce="${cnonce}"`]),
  ].join(', ');
}
