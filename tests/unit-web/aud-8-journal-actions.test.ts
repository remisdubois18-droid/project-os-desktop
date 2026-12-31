/**
 * AUD-8 — libellés du Journal : toute action « module.verbe » écrite par un module du backend a un libellé lisible ; le
 * Journal n’affiche jamais le code technique (« communications.created »). Preuve : lecture du source des modules.
 */
import { describe, expect, it } from 'vitest';
import { journalActionText, UNKNOWN_ACTION_LABEL } from '../../src/core/journal/action-labels';

const MODULES = import.meta.glob('../../src/backend/modules/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('AUD-8 — libellés du Journal', () => {
  it('aucune action « module.verbe » écrite par un module ne s’affiche en code technique', () => {
    const bruts = new Set<string>();
    for (const source of Object.values(MODULES)) {
      for (const m of source.matchAll(/\baction: '([a-z_]+\.[a-z_.]+)'/g)) {
        const code = m[1]!;
        if (journalActionText(code) === UNKNOWN_ACTION_LABEL) bruts.add(code);
      }
    }
    expect([...bruts].sort()).toEqual([]);
  });

  it('les actions des communications se lisent « Communication »', () => {
    for (const a of ['communications.created', 'communications.updated', 'communications.archived', 'communications.restored']) {
      expect(journalActionText(a)).toBe('Communication');
    }
  });
});
