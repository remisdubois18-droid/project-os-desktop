/**
 * D-344 (constat SEC-08) — mémoire des aperçus faits (usage unique, quinze minutes, même compte) et destination d'une
 * IA : seule une adresse de boucle locale est « ce poste » ; toute autre (réseau local compris) est masquée.
 */
import { describe, expect, it } from 'vitest';
import { PREVIEW_MAX, PREVIEW_TTL_MS, PreviewMemory } from '../../src/backend/modules/providers/preview-memory';
import { checkEndpoint } from '../../src/core/providers/endpoint';

describe('PreviewMemory', () => {
  it('un aperçu sert une fois', () => {
    const m = new PreviewMemory<string>();
    m.remember('f1', 'jeton');
    expect(m.take('f1')).toBe('jeton');
    expect(m.take('f1')).toBeNull();
    expect(m.take('inconnue')).toBeNull();
  });

  it('expire au bout de quinze minutes', () => {
    let now = 1_000_000;
    const m = new PreviewMemory<true>(() => now);
    m.remember('f', true);
    now += PREVIEW_TTL_MS + 1;
    expect(m.take('f')).toBeNull();
  });

  it('un autre compte ne reprend pas l’aperçu', () => {
    const m = new PreviewMemory<true>();
    m.remember('f', true, 'compte-a');
    expect(m.take('f', 'compte-b')).toBeNull();
    m.remember('f', true, 'compte-a');
    expect(m.take('f', 'compte-a')).toBe(true);
  });

  it('garde au plus PREVIEW_MAX aperçus, le plus ancien oublié d’abord', () => {
    const m = new PreviewMemory<number>();
    for (let i = 0; i <= PREVIEW_MAX; i += 1) m.remember(`f${i}`, i);
    expect(m.take('f0')).toBeNull();
    expect(m.take(`f${PREVIEW_MAX}`)).toBe(PREVIEW_MAX);
  });
});

describe('destination d’une IA', () => {
  it.each([['http://localhost:11434'], ['http://127.0.0.1:1234/v1'], ['http://[::1]:11434']])('%s : ce poste', (url) => {
    expect(checkEndpoint(url).loopback).toBe(true);
  });

  it.each([['http://192.168.1.20:11434'], ['http://10.0.0.5:11434'], ['http://poste-collegue.local:11434'], ['http://ollama.localhost:11434'], ['https://api.anthropic.com']])(
    '%s : hors du poste, donc masqué',
    (url) => {
      expect(checkEndpoint(url, true).loopback).toBe(false);
    },
  );
});
