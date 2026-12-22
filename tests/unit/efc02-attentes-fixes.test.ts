/**
 * EFC-02 (audit du 21/12/2026) : une attente fixe dans un parcours d'écran (`page.waitForTimeout`) rend le parcours lent sur
 * un poste rapide et rouge au hasard sur un poste chargé. Chacune doit dire pourquoi le temps doit vraiment passer
 * (commentaire `// attente voulue : …` sur la ligne ou juste au-dessus) ; sinon, attendre un état (élément visible, valeur
 * affichée, `expect.poll`). Le nombre total ne peut que baisser. Registre : tests/e2e/PARCOURS_INSTABLES.md.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Plafond relevé le 21/12/2026 (96 avant le chantier, 5 remplacées par une attente d'état). À baisser, jamais à monter. */
const PLAFOND = 91;
const E2E = join('tests', 'e2e');

function fichiers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? fichiers(p) : /\.ts$/.test(e.name) ? [p] : [];
  });
}

const attentes = fichiers(E2E).flatMap((f) => {
  const lignes = readFileSync(f, 'utf8').split('\n');
  return lignes.flatMap((l, i) => (/\.waitForTimeout\(/.test(l) ? [{ ou: `${relative('.', f).split(sep).join('/')}:${i + 1}`, justifiee: /attente voulue :/.test(l) || /attente voulue :/.test(lignes[i - 1] ?? '') }] : []));
});

describe('attentes fixes des parcours d’écran (EFC-02)', () => {
  it('chaque attente fixe dit pourquoi le temps doit passer (« // attente voulue : … »)', () => {
    expect(attentes.filter((a) => !a.justifiee).map((a) => a.ou)).toEqual([]);
  });
  it(`pas plus de ${PLAFOND} attentes fixes : une nouvelle attente se remplace par l'attente d'un état`, () => {
    expect(attentes.length).toBeGreaterThan(0);
    expect(attentes.length).toBeLessThanOrEqual(PLAFOND);
  });
});

describe('parcours de fumée vérifiés à chaque demande (P1, décision du propriétaire du 21/12/2026)', () => {
  const liste = readFileSync(join(E2E, 'fumee.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  it('liste courte de parcours existants, sans doublon', () => {
    expect(liste.length).toBeGreaterThan(3);
    expect(liste.length).toBeLessThanOrEqual(12);
    expect(new Set(liste).size).toBe(liste.length);
    for (const f of liste) expect(existsSync(f) && f.startsWith('tests/e2e/') && f.endsWith('.spec.ts'), f).toBe(true);
  });
  it('lancés par la tâche « parcours de fumée » des vérifications automatiques, dans l’application assemblée', () => {
    const wf = readFileSync('.github/workflows/verifications.yml', 'utf8');
    const tache = wf.slice(wf.indexOf('\n  fumee:\n'), wf.indexOf('\n  complet:\n'));
    expect(tache).toContain('name: parcours de fumée');
    expect(tache).toContain('run: node scripts/build.mjs');
    expect(tache).toContain("run: node scripts/run-e2e.mjs $(grep -v '^#' tests/e2e/fumee.txt) --trace off");
    expect(tache).toMatch(/timeout-minutes: 15\n/);
  });
});
