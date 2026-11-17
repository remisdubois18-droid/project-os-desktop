/**
 * MC23-L-2 : `--chantier` reconnaît la lettre quelle que soit sa casse (`l` = `L`) ; une lettre inconnue est refusée avec
 * un message, jamais un contrôle vide en silence (avant : `--chantier l` écartait tout constat, verdict « aucun
 * chevauchement » et code 0).
 */
import { describe, expect, it } from 'vitest';
import { run } from '../../scripts/controle/check-overlaps.mjs';

// Chaque contrôle statique relit le registre et toutes les fiches (environ 10 s en 2026-10) : plusieurs appels par essai dépassent les 20 s par défaut.
describe('check-overlaps --chantier : portée', { timeout: 120_000 }, () => {
  it('lettre en minuscule : même portée qu’en majuscule', () => {
    const lower = run(['--chantier', 'l', '--statique']);
    const upper = run(['--chantier', 'L', '--statique']);
    expect(lower.output).toContain('Portée : chantier L');
    expect(lower.output).toBe(upper.output);
  });

  it('lettre inconnue ou partielle : refus explicite', () => {
    expect(() => run(['--chantier', 'zz', '--statique'])).toThrow(/Chantier inconnu : zz/);
    expect(() => run(['--chantier', 'CO', '--statique'])).toThrow(/Chantier inconnu : CO/);
    expect(run(['--chantier', 'coord', '--statique']).output).toContain('Portée : chantier COORD');
  });

  it('le contrôle d’un chantier garde ses constats, quelle que soit la casse (MC24-COORD-1)', () => {
    const all = run(['--statique']).findings ?? [];
    const lower = run(['--chantier', 'sd', '--statique']).findings ?? [];
    expect(lower.length).toBeGreaterThan(0);
    expect(lower).toEqual(run(['--chantier', 'SD', '--statique']).findings);
    // Ensemble exact, règle écrite ici sans l'outil : les constats du contrôle complet dont SD est l'un des
    // responsables, plus les défauts du registre ; ni plus ni moins (MC25-COORD-1).
    const expected = all.filter((f: { owners: string[]; code: string }) => f.owners.includes('SD') || f.code.startsWith('REGISTRE_'));
    // Garde contre une comparaison vide. Le nombre suit le registre : 74 constats au 2026-11-17 avant D-247, 7 après
    // la clôture de sept chantiers (D-248, doubles attributions retirées avec leurs chantiers clos).
    expect(expected.length).toBeGreaterThan(4);
    expect(lower).toEqual(expected);
  });

  it('valeur vide : refusée pour toute option, jamais prise pour l’option absente (MC24-COORD-2)', () => {
    for (const opt of ['--chantier', '--base', '--racine', '--registre']) {
      expect(() => run([opt, '', '--statique']), opt).toThrow(/Valeur manquante après/);
      expect(() => run([opt, '  ', '--statique']), opt).toThrow(/Valeur manquante après/);
    }
  });
});
