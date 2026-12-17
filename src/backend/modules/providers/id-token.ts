/**
 * Contrôle d'un jeton d'identité OpenID Connect signé RS256 (D-430, connexion avec le compte ChatGPT) : signature
 * vérifiée avec la clé publiée par le fournisseur (JWKS), émetteur, destinataire, échéance et `nonce` de la connexion.
 * Aucune dépendance : `node:crypto`. Un jeton refusé ne laisse rien en place (l'appelant n'écrit rien au coffre).
 */
import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';

export interface IdClaims {
  sub: string;
  email: string | null;
}

export class IdTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IdTokenError';
  }
}

const part = (s: string): Record<string, unknown> => {
  const v: unknown = JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('objet attendu');
  return v as Record<string, unknown>;
};

/**
 * Jeton accepté ou `IdTokenError`. `jwks` : document `{ keys: [...] }` lu auprès du fournisseur. Marge d'horloge de
 * 2 minutes sur l'échéance (poste un peu en avance).
 */
export function verifyIdToken(token: string, x: { jwks: unknown; issuer: string; audience: string; nonce: string; nowMs: number }): IdClaims {
  const bits = token.split('.');
  if (bits.length !== 3) throw new IdTokenError('Jeton d’identité illisible.');
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try {
    header = part(bits[0]!);
    claims = part(bits[1]!);
  } catch {
    throw new IdTokenError('Jeton d’identité illisible.');
  }
  if (header.alg !== 'RS256') throw new IdTokenError('Jeton d’identité signé par une méthode non admise.');
  const keys = (x.jwks && typeof x.jwks === 'object' && Array.isArray((x.jwks as { keys?: unknown }).keys) ? (x.jwks as { keys: unknown[] }).keys : []).filter(
    (k): k is JsonWebKey & { kid?: string } => !!k && typeof k === 'object' && (k as { kty?: unknown }).kty === 'RSA',
  );
  const key = keys.find((k) => typeof header.kid === 'string' && k.kid === header.kid) ?? (typeof header.kid === 'string' ? undefined : keys.length === 1 ? keys[0] : undefined);
  if (!key) throw new IdTokenError('Clé de signature du jeton d’identité inconnue.');
  let ok = false;
  try {
    const { kid: _kid, use: _use, alg: _alg, ...jwk } = key as JsonWebKey & { kid?: string; use?: string; alg?: string };
    ok = verify('sha256', Buffer.from(`${bits[0]}.${bits[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(bits[2]!, 'base64url'));
  } catch {
    ok = false;
  }
  if (!ok) throw new IdTokenError('Signature du jeton d’identité refusée.');
  if (claims.iss !== x.issuer) throw new IdTokenError('Jeton d’identité émis par un autre service.');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(x.audience)) throw new IdTokenError('Jeton d’identité destiné à une autre application.');
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < x.nowMs - 120_000) throw new IdTokenError('Jeton d’identité échu.');
  if (typeof claims.nonce !== 'string' || claims.nonce !== x.nonce) throw new IdTokenError('Jeton d’identité d’une autre connexion.');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new IdTokenError('Jeton d’identité sans compte.');
  return { sub: claims.sub, email: typeof claims.email === 'string' ? claims.email.slice(0, 320) : null };
}
