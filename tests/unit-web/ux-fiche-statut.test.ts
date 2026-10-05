/**
 * Chantier U — fiche d'un élément, bouton de statut avec saisie non enregistrée (R2, MC69-U-4, MC71-UB-3, UB-4,
 * MC72-U-4) : enregistrer d'abord sauf refus certain ; texte « selon l'élément » pour `partial` ; droit inconnu traité
 * comme le cas ordinaire.
 */
import { describe, expect, it } from 'vitest';
import { dirtyTransitionHint, saveBeforeTransition } from '../../src/renderer/features/projects/ItemEditor';

describe('statut avec saisie non enregistrée', () => {
  it('enregistre d’abord, sauf refus certain', () => {
    expect(saveBeforeTransition(true, 'yes')).toBe(true);
    expect(saveBeforeTransition(true, 'partial')).toBe(true);
    expect(saveBeforeTransition(true, undefined)).toBe(true);
    expect(saveBeforeTransition(true, 'no')).toBe(false);
    expect(saveBeforeTransition(false, 'yes')).toBe(false);
  });

  it('texte : refus certain, selon l’élément, cas ordinaire (droit inconnu compris)', () => {
    expect(dirtyTransitionHint('no')).toContain('ne peut pas enregistrer');
    expect(dirtyTransitionHint('partial')).toContain('Selon l’élément');
    expect(dirtyTransitionHint('partial')).not.toContain('ne peut pas');
    expect(dirtyTransitionHint(undefined)).toContain('les enregistre d’abord');
    expect(dirtyTransitionHint('yes')).toBe(dirtyTransitionHint(undefined));
  });
});
