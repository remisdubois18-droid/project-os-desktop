/** SONDAGES, tranche 3 — feuille de style des écrans : seulement les jetons de `jetons.css`, aucun ajout à la feuille commune. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/renderer/features/surveys/surveys.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const common = readFileSync('src/renderer/jetons.css', 'utf8');

describe('SONDAGES — feuille de style', () => {
  it('aucune couleur écrite en dur', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla)\(/);
  });

  it('chaque jeton employé existe dans la feuille commune ; celle-ci ne porte aucune règle des sondages', () => {
    const used = [...new Set([...css.matchAll(/var\((--[a-z-]+)\)/g)].map((m) => m[1]!))];
    expect(used.length).toBeGreaterThan(5);
    for (const token of used) expect(common, token).toContain(`${token}:`);
    expect(common).not.toMatch(/\.survey/);
  });
});
