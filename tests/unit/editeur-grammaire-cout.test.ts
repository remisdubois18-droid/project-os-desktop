/**
 * EDITEUR, relance 1 — coût du découpage des liens : l'adresse d'un `](…)` partagé par plusieurs crochets ouvrants n'est jugée
 * qu'UNE fois par `rich-text-links.ts` (verdict gardé par adresse). Sans cela, `[a[a[a…](adresse refusée)` faisait juger la même
 * adresse (jusqu'à 2 048 signes, `new URL` compris) autant de fois qu'il y a de crochets.
 */
import { describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../src/core/domain/rich-text-links', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/domain/rich-text-links')>();
  return {
    ...real,
    safeRichLink: (raw: string) => {
      calls.n++;
      return real.safeRichLink(raw);
    },
  };
});
const { parseRichText } = await import('../../src/core/domain/rich-text');

describe('relance 1 : une adresse jugée une fois', () => {
  it('mille crochets ouvrants devant une même adresse refusée : un seul jugement', () => {
    // Adresse longue, acceptée par l'écriture brute, refusée après `new URL` (forme normalisée de plus de 2 048 signes).
    const address = `https://exemple.fr/${'é'.repeat(1000)}`;
    calls.n = 0;
    const blocks = parseRichText(`${'[a'.repeat(1000)}](${address})`);
    expect(blocks).toHaveLength(1);
    expect(JSON.stringify(blocks)).not.toContain('"link"');
    expect(calls.n).toBe(1);
  });
  it('une adresse sûre partagée : un seul jugement, et le premier crochet porte le lien', () => {
    calls.n = 0;
    const blocks = parseRichText(`${'[a'.repeat(50)}](https://exemple.fr/)`);
    expect(calls.n).toBe(1);
    expect(blocks[0]).toMatchObject({ kind: 'paragraph', spans: [{ kind: 'link', href: 'https://exemple.fr/' }] });
  });
  it('100 000 signes : `[a` répété devant une adresse refusée longue, sous 1,5 s', () => {
    const address = `https://exemple.fr/${'é'.repeat(1000)}`;
    const text = `${'[a'.repeat(49_000)}](${address})`;
    const t0 = performance.now();
    parseRichText(text);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
