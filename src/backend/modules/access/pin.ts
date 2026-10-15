/**
 * Empreinte locale d'un code de compte (SEC-B-15, chantier CH-96) : seule une **empreinte dérivée** du code
 * (scrypt, sel aléatoire par code) est conservée dans le coffre du poste (`SecretStore`, clé `access/pin.<id>`),
 * jamais le code en clair, jamais dans l'espace ni dans une donnée répliquée.
 *
 * Paramètres de l'émission POSENC d'avant le 2026-10-15 : scrypt N = 2^15, r = 8, p = 1, sel de 16 octets,
 * empreinte de 32 octets — gardés pour le code local (décision 4C du propriétaire : seuls les fichiers chiffrés
 * passent à N = 2^17 ; le code est vérifié à chaque choix de compte et freiné par `pinFailures`). Ils sont **recopiés ici volontairement** : les modules backend sont
 * isolés (`lint:boundaries` refuse `modules/access` → `modules/backup`) — c'est l'« équivalent approuvé » de la
 * mission. Les bornes de lecture (anti enregistrement hostile : N, r, p, mémoire, tailles) suivent
 * `POSENC_LIMITS`.
 *
 * Forme de l'enregistrement (JSON, ≈ 200 octets) :
 *   { "v": 1, "algo": "scrypt", "N": 32768, "r": 8, "p": 1, "salt": "<base64>", "hash": "<base64>" }
 *
 * Un enregistrement illisible ou hors bornes lève `VALIDATION` (jamais traité comme « pas de code » : ce serait
 * un contournement silencieux — un compte administrateur peut alors retirer le code, voir `clearAccountCode`).
 * La comparaison est en temps constant (`timingSafeEqual`).
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { PosError } from '../../../core/contracts/errors';

/** Paramètres du KDF à l'émission (scrypt ≈ 128·N·r ≈ 32 Mio, ~100 ms par dérivation). */
export const PIN_KDF = { N: 2 ** 15, r: 8, p: 1, saltBytes: 16, hashBytes: 32 } as const;

/** Bornes acceptées à la lecture d'un enregistrement (jamais de dérivation démesurée). */
export const PIN_LIMITS = {
  kdfN: 2 ** 20,
  kdfR: 8,
  kdfP: 8,
  kdfMaxMem: 512 * 1024 * 1024,
  saltMin: 16,
  saltMax: 64,
  hashBytes: 32,
  recordBytes: 4 * 1024,
} as const;

interface PinRecord {
  v: number;
  algo: string;
  N: number;
  r: number;
  p: number;
  salt: string;
  hash: string;
}

const unreadable = () =>
  new PosError('VALIDATION', 'Le code de ce compte sur ce poste est illisible ou d’une forme inconnue : aucun code n’est accepté. Un compte administrateur peut le retirer (« Code » de la fiche compte).', {
    accountCode: 'unreadable',
  });

const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);

/** Analyse stricte et bornée d'un enregistrement ; toute entorse est refusée. */
function parseRecord(stored: string): PinRecord {
  if (typeof stored !== 'string' || stored.length === 0 || stored.length > PIN_LIMITS.recordBytes) throw unreadable();
  let raw: unknown;
  try {
    raw = JSON.parse(stored);
  } catch {
    throw unreadable();
  }
  const h = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!h || h.v !== 1 || h.algo !== 'scrypt') throw unreadable();
  const N = int(h.N);
  const r = int(h.r);
  const p = int(h.p);
  if (N === null || r === null || p === null) throw unreadable();
  // Puissance de deux (exigence scrypt) et bornes de lecture : un enregistrement hostile ne doit ni allouer
  // ni calculer sans borne (mêmes bornes que POSENC_LIMITS).
  if (N < 2 || N > PIN_LIMITS.kdfN || (N & (N - 1)) !== 0) throw unreadable();
  if (r < 1 || r > PIN_LIMITS.kdfR || p < 1 || p > PIN_LIMITS.kdfP) throw unreadable();
  if (typeof h.salt !== 'string' || typeof h.hash !== 'string') throw unreadable();
  let salt: Buffer;
  let hash: Buffer;
  try {
    salt = Buffer.from(h.salt, 'base64');
    hash = Buffer.from(h.hash, 'base64');
  } catch {
    throw unreadable();
  }
  if (salt.length < PIN_LIMITS.saltMin || salt.length > PIN_LIMITS.saltMax) throw unreadable();
  if (hash.length !== PIN_LIMITS.hashBytes) throw unreadable();
  return { v: 1, algo: 'scrypt', N, r, p, salt: h.salt, hash: h.hash };
}

const derive = (code: string, rec: Pick<PinRecord, 'N' | 'r' | 'p' | 'salt'>): Buffer =>
  scryptSync(code, Buffer.from(rec.salt, 'base64'), PIN_KDF.hashBytes, {
    N: rec.N,
    r: rec.r,
    p: rec.p,
    maxmem: PIN_LIMITS.kdfMaxMem,
  });

/**
 * Empreinte d'un code à conserver dans le coffre du poste (sel neuf à chaque pose : deux postes, ou deux poses,
 * ne produisent jamais la même empreinte — un empreinte ne dit rien d'un autre code identique).
 */
export function makePinVerifier(code: string): string {
  const rec: PinRecord = {
    v: 1,
    algo: 'scrypt',
    N: PIN_KDF.N,
    r: PIN_KDF.r,
    p: PIN_KDF.p,
    salt: randomBytes(PIN_KDF.saltBytes).toString('base64'),
    hash: '',
  };
  rec.hash = derive(code, rec).toString('base64');
  return JSON.stringify(rec);
}

/**
 * Vrai si `code` correspond à l'empreinte `stored` (comparaison en temps constant). Un enregistrement illisible
 * lève `VALIDATION` — jamais `false` silencieux (ce serait indistinguable d'un mauvais code pour l'appelant, et
 * un contournement s'il était traité comme « pas de code »).
 */
export function verifyPin(code: string, stored: string): boolean {
  const rec = parseRecord(stored);
  const candidate = derive(code, rec);
  const expected = Buffer.from(rec.hash, 'base64');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
