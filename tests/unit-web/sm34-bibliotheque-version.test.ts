/**
 * SM-34 (D-206, point ouvert « avec SM-34 ») — dans le dialogue de la bibliothèque, deux cartes de même nom (1.0.0 et 2.0.0)
 * ne se distinguaient que par le titre : le bouton « Ajouter à l’Espace de travail » portait le même nom accessible sur les deux. Le nom
 * accessible de l’ajout dit la version, comme celui de « Restaurer ». Lecture de source (le geste se prouve à l’e2e).
 */
import { describe, expect, it } from 'vitest';
import libraryDialogSource from '../../src/renderer/features/studio/LibraryDialog.tsx?raw';

describe('SM-34 — bibliothèque : la version est dite sur les deux cartes de même nom', () => {
  it('le nom accessible de « Ajouter à l’espace » porte la version', () => {
    expect(libraryDialogSource).toMatch(/aria-label=\{`Ajouter à l’Espace de travail « \$\{def\.name\} » v\$\{def\.version\}`\}/);
  });
  it('« Restaurer » la porte déjà (témoin)', () => {
    expect(libraryDialogSource).toMatch(/Restaurer « \$\{def\.name\} » v\$\{def\.version\}/);
  });
});
