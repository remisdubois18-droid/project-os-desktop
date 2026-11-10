/**
 * SM-15 (4) — aucun niveau ni valeur propre à une organisation dans le code livré par ce lot, et pureté du noyau : `criticality.ts`
 * n'importe ni React, ni le client d'API, ni un module d'écran (règle du lot : seuls les essais de `tests/unit-web` importent un
 * module d'écran). Lecture des sources (commentaires compris : un exemple en commentaire est aussi un exemple).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RACINE = join(__dirname, '..', '..');
const lire = (chemin: string): string => readFileSync(join(RACINE, chemin), 'utf8');

/** Noms de niveaux et d'organisations qu'aucun fichier du lot ne doit porter (liste fermée ; mots entiers, sans accent ni casse). */
const INTERDITS = ['standard', 'elevee', 'critique', 'faible', 'moyen', 'moyenne', 'haute', 'basse', 'majeur', 'mineur', 'bloquante', 'urgent', 'exempleville', 'dsi', 'structure', 'low', 'medium', 'high'];
const sansAccent = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const FICHIERS_DU_LOT = ['src/core/studio/criticality.ts', 'src/renderer/features/studio/CriticalityEditor.tsx'];

describe('SM-15 (4) : aucun niveau ni valeur propre à une organisation', () => {
  for (const chemin of FICHIERS_DU_LOT) {
    it(`${chemin} ne nomme aucun niveau ni aucune organisation`, () => {
      const texte = sansAccent(lire(chemin));
      for (const mot of INTERDITS) expect(new RegExp(`\\b${mot}\\b`).test(texte), mot).toBe(false);
    });
  }
});

describe('SM-15 : le noyau de la criticité reste pur', () => {
  it('`criticality.ts` n’importe que des contrats et le noyau, jamais React, le client d’API ni un écran', () => {
    const source = lire('src/core/studio/criticality.ts');
    const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]!);
    for (const chemin of imports) {
      expect(chemin, chemin).toMatch(/^(\.\.\/(contracts|domain)\/|\.\/)/);
      expect(chemin).not.toMatch(/react|renderer|api\/client/);
    }
    expect(source).not.toMatch(/from\s+'react/);
  });
});
