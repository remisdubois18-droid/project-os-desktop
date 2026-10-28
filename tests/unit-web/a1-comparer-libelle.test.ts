/**
 * Chantier A1-MENU-SIMPLE, étape 4 : le bouton « Comparer » de la table des versions d'un document ne comparait pas
 * deux versions : il change seulement la version dont on lit les écarts avec les données de référence. Libellé corrigé.
 * Essai **de texte sur la source** de `DocumentView.tsx` : le composant n'est pas rendu seul (il appelle l'API du
 * poste) ; le rendu réel est vu par la capture de la table des versions (étape 6) et non par cet essai.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(__dirname, '../../src/renderer/features/documents/DocumentView.tsx'), 'utf8');
const bouton = /<Button\b[^<]*?setSelectedVersion\(v\.id\)[\s\S]*?>\s*([^<>{}]+?)\s*<\/Button>/.exec(source);

describe('bouton de la table des versions (A1)', () => {
  it('le bouton qui change la version lue existe et ne dit plus « Comparer »', () => {
    expect(bouton).not.toBeNull();
    expect(bouton![1]).toBe('Voir les écarts avec les données');
    expect(bouton![0]).not.toMatch(/Comparer/);
  });

  it('le nom accessible contient le libellé visible et le numéro de version', () => {
    expect(bouton![0]).toContain('aria-label={`Voir les écarts avec les données (version ${v.version})`}');
  });

  it('le panneau et le reste de la table ne changent pas', () => {
    expect(source).toContain('Écarts avec les données de référence (version');
    expect(source).toContain('aria-label={`Consulter la version ${v.version}`}');
  });
});
