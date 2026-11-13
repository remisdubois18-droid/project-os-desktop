/** W4-3 (revue g47 `sauvegarde-coffre-2`) : le contrôle de mots des essais w3-4 voit ce que voit celui de W3-1. */
import { describe, expect, it } from 'vitest';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

const trouve = (texte: string): string[] => motsInterdits(texte).map(([nom]) => nom);

describe('contrôle de mots des essais w3-4', () => {
  it('apostrophe droite devant une lettre accentuée', () => {
    expect(trouve("l'élément")).toContain('apostrophe droite dans un mot');
    expect(trouve("qu'à")).toContain('apostrophe droite dans un mot');
    expect(trouve("l'Écran")).toContain('apostrophe droite dans un mot');
    expect(trouve('l’élément')).toEqual([]);
  });
  it('clés techniques et identifiants', () => {
    expect(trouve('A-2 → A-1 (depends_on)').length).toBeGreaterThan(0);
    expect(trouve('builtin.simple@1.6.0').length).toBeGreaterThan(0);
    expect(trouve('document 3f2a9c1e-5b7d-4e1a-9c3b-1a2b3c4d5e6f').length).toBeGreaterThan(0);
  });
  it('anglais courant et « (s) », « dérogation », « Phase »', () => {
    expect(trouve('Loading').length).toBeGreaterThan(0);
    expect(trouve('Failed to save').length).toBeGreaterThan(0);
    expect(trouve('fichier(s)')).toContain('« (s) »');
    expect(trouve('la dérogation')).toContain('« dérogation »');
    expect(trouve('Phase 2')).toContain('« Phase » pour une étape');
  });
  it('un texte propre ne lève rien', () => {
    expect(trouve('Sauvegarde et restauration — 3 documents, créée le 12/11/2026 à 12:00.')).toEqual([]);
  });
});
