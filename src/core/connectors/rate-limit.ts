/**
 * Quotas d'une source REST (fiche `connecteurs-familles` §2.5, tranche CF1a) : calcul pur.
 *
 * - `quotaOf` lit la réponse : `Retry-After` (secondes ou date HTTP), `RateLimit-Remaining` et `RateLimit-Reset`
 *   (secondes), ou l'en-tête unique `RateLimit: …, remaining=…, reset=…`, `X-RateLimit-Remaining` et `X-RateLimit-Reset`
 *   (secondes, ou date en secondes depuis 1970). Quota atteint : 429, ou 403 avec un reste annoncé à 0. Le quota restant
 *   vaut `null` s'il n'est pas annoncé : jamais déduit ni inventé.
 * - `rateDecision` : une seule attente, si elle tient en 10 s **et** dans le budget restant de la lecture ; sinon arrêt
 *   lisible (rien n'est conclu). Le lecteur n'attend qu'une fois par lecture.
 */

export const MAX_WAIT_MS = 10_000;

export interface Quota {
  /** 429, ou 403 avec un reste annoncé à 0. */
  limited: boolean;
  /** Attente demandée (`Retry-After`), en millisecondes ; `null` : aucune. */
  retryAfterMs: number | null;
  /** Requêtes restantes annoncées ; `null` : inconnu. */
  remaining: number | null;
  /** Délai jusqu'au renouvellement du quota, en millisecondes ; `null` : inconnu. */
  resetMs: number | null;
}

export type RateDecision = { kind: 'go' } | { kind: 'wait'; ms: number } | { kind: 'stop'; reason: string };

const intOf = (v: string | null | undefined): number | null => (v !== null && v !== undefined && /^\s*\d+\s*$/.test(v) ? Number(v.trim()) : null);

function retryAfterOf(v: string | null, now: number): number | null {
  if (v === null || v.trim() === '') return null;
  const secs = intOf(v);
  if (secs !== null) return secs * 1000;
  const at = Date.parse(v);
  return Number.isNaN(at) ? null : Math.max(0, at - now);
}

/** Paramètre d'un en-tête structuré `RateLimit: limit=100, remaining=50, reset=30`. */
const structured = (v: string | null, key: string): number | null => intOf(v === null ? null : (new RegExp(`(?:^|[,;\\s])${key}\\s*=\\s*(\\d+)`, 'i').exec(v)?.[1] ?? null));

export function quotaOf(status: number, headers: { get(name: string): string | null }, now: number): Quota {
  const one = headers.get('ratelimit');
  const remaining = intOf(headers.get('ratelimit-remaining')) ?? structured(one, 'remaining') ?? intOf(headers.get('x-ratelimit-remaining'));
  let resetMs: number | null = null;
  const reset = intOf(headers.get('ratelimit-reset')) ?? structured(one, 'reset');
  if (reset !== null) resetMs = reset * 1000;
  else {
    const x = intOf(headers.get('x-ratelimit-reset'));
    // Valeur au-delà de 10^9 : date en secondes depuis 1970 (GitHub) ; sinon délai en secondes.
    if (x !== null) resetMs = x > 1_000_000_000 ? Math.max(0, x * 1000 - now) : x * 1000;
  }
  return { limited: status === 429 || (status === 403 && remaining === 0), retryAfterMs: retryAfterOf(headers.get('retry-after'), now), remaining, resetMs };
}

/** Suite de la lecture après une réponse : continuer, attendre une fois, ou s'arrêter avec un motif lisible. */
export function rateDecision(quota: Quota, budgetLeftMs: number): RateDecision {
  if (!quota.limited) return { kind: 'go' };
  const wait = quota.retryAfterMs ?? quota.resetMs;
  if (wait === null) return { kind: 'stop', reason: 'Quota de l’outil atteint, sans délai annoncé : lecture arrêtée, rien n’est conclu ni écrit. Réessayez plus tard.' };
  if (wait > MAX_WAIT_MS || wait > budgetLeftMs) {
    return { kind: 'stop', reason: `Quota de l’outil atteint : il demande d’attendre ${Math.ceil(wait / 1000)} s, au-delà de l’attente permise (${MAX_WAIT_MS / 1000} s au plus, dans le temps de lecture restant) ; lecture arrêtée, rien n’est conclu ni écrit. Réessayez plus tard.` };
  }
  return { kind: 'wait', ms: wait };
}
