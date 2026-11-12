/**
 * SM-34 (R6 de SM-29, D-210) — un seul jeu d'instruments de relevé (contraste, focus, débordement, fenêtre) : celui de
 * `tests/e2e/helpers/sm29-releves.ts`. La spec de qualité l'importe et n'en garde pas de copie. Essai de source.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const lire = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');

describe('SM-34 R6 — instruments de relevé : une seule copie', () => {
  const spec = lire('tests/qualite/studio-performance.spec.ts');
  it('la spec de qualité importe l’aide commune', () => {
    expect(spec).toMatch(/from '\.\.\/e2e\/helpers\/sm29-releves'/);
  });
  it.each(['CODE_CONTRASTE', 'CODE_FOCUS', 'CODE_DEBORDEMENT', 'function releveContraste', 'function releveFocus', 'function releveDebordement', 'function fenetre'])(
    'la spec ne définit plus %s',
    (nom) => {
      expect(spec).not.toMatch(new RegExp(`(const|let) ${nom}\\b|${nom.startsWith('function') ? nom : '$^'}`));
    },
  );
  it('l’aide commune porte les instruments', () => {
    const aide = lire('tests/e2e/helpers/sm29-releves.ts');
    for (const nom of ['CODE_CONTRASTE', 'releveContraste', 'releveFocus', 'releveDebordement', 'fenetre']) expect(aide).toContain(nom);
  });
});
