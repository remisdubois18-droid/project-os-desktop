/**
 * MC23-L-2 : `--chantier` reconnaît la lettre quelle que soit sa casse (`l` = `L`) ; une lettre inconnue est refusée avec
 * un message, jamais un contrôle vide en silence (avant : `--chantier l` écartait tout constat, verdict « aucun
 * chevauchement » et code 0).
 */
import { describe, expect, it } from 'vitest';
import { run } from '../../scripts/controle/check-overlaps.mjs';

describe('check-overlaps --chantier : portée', () => {
  it('lettre en minuscule : même portée qu’en majuscule', () => {
    const lower = run(['--chantier', 'l', '--statique']);
    const upper = run(['--chantier', 'L', '--statique']);
    expect(lower.output).toContain('Portée : chantier L');
    expect(lower.output).toBe(upper.output);
  });

  it('lettre inconnue : refus explicite', () => {
    expect(() => run(['--chantier', 'zz', '--statique'])).toThrow(/Chantier inconnu : zz/);
  });
});
