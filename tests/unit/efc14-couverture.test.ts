/**
 * EFC-14 (audit du 21/12/2026, autorisé par la coordination le 21/12) : couverture des essais unitaires mesurée
 * (`@vitest/coverage-v8`, MIT, même version que Vitest), publiée par dossier, sans seuil bloquant pour commencer.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dossierDe, parDossier, tableau } from '../../scripts/ci/couverture.mjs';

const c = (total: number, covered: number) => ({ total, covered });

describe('couverture par dossier', () => {
  it('regroupe sur deux niveaux sous src/', () => {
    expect(dossierDe('src/backend/modules/imports/mpp.ts')).toBe('src/backend/modules');
    expect(dossierDe('src/main/main.ts')).toBe('src/main');
    expect(dossierDe('src/core/x.ts')).toBe('src/core');
    expect(dossierDe('scripts/build.mjs')).toBe('autre');
  });
  it('additionne les lignes, fonctions et branches par dossier ; tableau avec le total en tête', () => {
    const resume = {
      total: { lines: c(30, 15), statements: c(30, 15), functions: c(6, 3), branches: c(10, 0) },
      [resolve('src/main/a.ts')]: { lines: c(10, 10), statements: c(10, 10), functions: c(2, 2), branches: c(4, 0) },
      [resolve('src/main/b.ts')]: { lines: c(10, 0), statements: c(10, 0), functions: c(2, 0), branches: c(4, 0) },
      [resolve('src/core/c.ts')]: { lines: c(10, 5), statements: c(10, 5), functions: c(2, 1), branches: c(2, 0) },
    };
    expect(parDossier(resume).get('src/main')!.lines).toEqual({ total: 20, covered: 10 });
    const t = tableau(resume);
    expect(t.split('\n')[2]).toBe('| **Total** | 50.0 % | 50.0 % | 0.0 % |');
    expect(t).toContain('| src/core | 50.0 % | 50.0 % | 0.0 % |');
    expect(t).toContain('| src/main | 50.0 % | 50.0 % | 0.0 % |');
  });
});

describe('composant et tâche de couverture', () => {
  it('@vitest/coverage-v8 fixé exactement, à la version de Vitest du verrou (package-lock.json)', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: Record<string, string> };
    const verrou = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version: string; license?: string }> };
    expect(pkg.devDependencies['@vitest/coverage-v8']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.devDependencies['@vitest/coverage-v8']).toBe(verrou.packages['node_modules/vitest']!.version);
    expect(verrou.packages['node_modules/@vitest/coverage-v8']).toMatchObject({ version: pkg.devDependencies['@vitest/coverage-v8'], license: 'MIT' });
  });
  it('tâche « couverture » : relevé publié, jamais bloquant, sans seuil', () => {
    const wf = readFileSync('.github/workflows/verifications.yml', 'utf8');
    const debut = wf.indexOf('\n  couverture:\n');
    const tache = wf.slice(debut, wf.indexOf('\n\n  ', debut + 1));
    expect(tache).toContain('--coverage.provider=v8');
    expect(tache).toContain('--coverage.reportOnFailure');
    expect(tache).toContain('node scripts/ci/couverture.mjs coverage/coverage-summary.json');
    expect(tache).not.toMatch(/thresholds|coverage\.threshold/);
  });
});
