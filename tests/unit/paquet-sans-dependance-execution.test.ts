/**
 * Recette Windows du 2026-11-14 (D-226) : `pdfjs-dist` déclaré dans `dependencies` (SCR-E5a, 2026-10-26) faisait
 * copier par electron-builder `node_modules/pdfjs-dist` dans `resources/app.asar` ; l'inspection du paquet
 * (`scripts/check-package.mjs`, règle 1 : seuls `dist/` et `package.json` à la racine de l'archive, aucune carte de
 * source) refusait alors l'installateur. Toutes les bibliothèques livrées sont regroupées dans `dist/` par la
 * construction (`scripts/build.mjs`) ou embarquées par `extraResources` : elles se déclarent en `devDependencies`.
 * Ce contrôle source garde la cause avant qu'un empaquetage, lent et absent des suites courantes, ne la révèle.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as Record<string, Record<string, string> | undefined>;
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { dependencies?: Record<string, string>; dev?: boolean; devOptional?: boolean }> };

describe('aucune dépendance d’exécution déclarée (le paquet ne livre que dist/ et package.json)', () => {
  it.each(['dependencies', 'optionalDependencies', 'bundleDependencies', 'bundledDependencies'])('package.json : %s vide ou absent', (field) => {
    const value = pkg[field];
    const names = Array.isArray(value) ? value : Object.keys(value ?? {});
    expect(names, `${field} : ${names.join(', ')} — à déclarer en devDependencies (regroupé par la construction)`).toEqual([]);
  });

  it('package-lock.json : la racine ne déclare aucune dépendance d’exécution', () => {
    expect(Object.keys(lock.packages['']?.dependencies ?? {})).toEqual([]);
  });

  it('package-lock.json : pdfjs-dist et sa dépendance facultative sont des dépendances de construction', () => {
    expect(lock.packages['node_modules/pdfjs-dist']?.dev).toBe(true);
    const canvas = lock.packages['node_modules/@napi-rs/canvas'];
    expect(canvas?.dev === true || canvas?.devOptional === true).toBe(true);
  });
});
