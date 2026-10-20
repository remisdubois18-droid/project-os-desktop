/**
 * Quotas d'une source REST (fiche `connecteurs-familles` §2.5, tranche CF1a), essai R-6 (partie pure) : lecture des
 * en-têtes de quota et décision d'attendre ou de s'arrêter. La partie jouée contre le serveur simulé est dans
 * `tests/integration/connectors-rest.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { MAX_WAIT_MS, quotaOf, rateDecision } from '../../src/core/connectors/rate-limit';

const H = (h: Record<string, string> = {}) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });
const NOW = Date.parse('2026-10-20T10:00:00Z');

describe('R-6 : lecture du quota (`quotaOf`)', () => {
  it('quota non annoncé : `null`, jamais 0 ni déduit', () => {
    expect(quotaOf(200, H(), NOW)).toEqual({ limited: false, retryAfterMs: null, remaining: null, resetMs: null });
  });

  it('`RateLimit-Remaining`, `X-RateLimit-Remaining` et l’en-tête unique `RateLimit` lus', () => {
    expect(quotaOf(200, H({ 'ratelimit-remaining': '42', 'ratelimit-reset': '30' }), NOW)).toMatchObject({ remaining: 42, resetMs: 30_000 });
    expect(quotaOf(200, H({ 'x-ratelimit-remaining': '7' }), NOW).remaining).toBe(7);
    expect(quotaOf(200, H({ ratelimit: 'limit=100, remaining=50, reset=5' }), NOW)).toMatchObject({ remaining: 50, resetMs: 5000 });
    expect(quotaOf(200, H({ 'x-ratelimit-reset': String(NOW / 1000 + 60) }), NOW).resetMs).toBe(60_000);
  });

  it('`Retry-After` en secondes ou en date HTTP', () => {
    expect(quotaOf(429, H({ 'retry-after': '1' }), NOW)).toMatchObject({ limited: true, retryAfterMs: 1000 });
    expect(quotaOf(429, H({ 'retry-after': new Date(NOW + 5000).toUTCString() }), NOW).retryAfterMs).toBe(5000);
  });

  it('403 avec `X-RateLimit-Remaining: 0` : quota atteint ; 403 sans quota épuisé : non', () => {
    expect(quotaOf(403, H({ 'x-ratelimit-remaining': '0' }), NOW).limited).toBe(true);
    expect(quotaOf(403, H(), NOW).limited).toBe(false);
    expect(quotaOf(403, H({ 'x-ratelimit-remaining': '3' }), NOW).limited).toBe(false);
  });
});

describe('R-6 : décision (`rateDecision`)', () => {
  it('`Retry-After: 1` → une attente de 1 s', () => {
    expect(rateDecision(quotaOf(429, H({ 'retry-after': '1' }), NOW), 300_000)).toEqual({ kind: 'wait', ms: 1000 });
  });

  it('`Retry-After: 30` → arrêt lisible, jamais une attente au-delà de 10 s', () => {
    const d = rateDecision(quotaOf(429, H({ 'retry-after': '30' }), NOW), 300_000);
    expect(d).toEqual({ kind: 'stop', reason: expect.stringMatching(/^Quota de l’outil atteint : il demande d’attendre 30 s, au-delà de l’attente permise \(10 s au plus/) });
    expect(MAX_WAIT_MS).toBe(10_000);
  });

  it('attente plus longue que le budget restant → arrêt', () => {
    expect(rateDecision(quotaOf(429, H({ 'retry-after': '5' }), NOW), 2000).kind).toBe('stop');
  });

  it('quota atteint sans délai annoncé → arrêt ; quota non atteint → continuer', () => {
    expect(rateDecision(quotaOf(403, H({ 'x-ratelimit-remaining': '0' }), NOW), 300_000)).toEqual({ kind: 'stop', reason: expect.stringMatching(/^Quota de l’outil atteint, sans délai annoncé/) });
    expect(rateDecision(quotaOf(200, H({ 'x-ratelimit-remaining': '0' }), NOW), 300_000)).toEqual({ kind: 'go' });
  });
});
