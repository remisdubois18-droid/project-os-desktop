/**
 * Contrôle automatique de la charte d'apparence (`docs/ergonomie/CHARTE.md`, constats RCI-12 et DSA-07 de l'audit du
 * 21/12/2026) : les feuilles de style de l'interface sont lues telles qu'écrites, sans navigateur. Remplace l'ancien essai
 * « thème clair identique », qui figeait des feuilles aujourd'hui rangées en couches.
 */
import { describe, expect, it } from 'vitest';

const nodeFs = 'node:fs';
const nodePath = 'node:path';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string, o: { recursive: true }): string[] };
const path = (await import(nodePath)) as { sep: string };

const ROOT = 'src/renderer/';
const files = fs.readdirSync(ROOT, { recursive: true }).map((f) => f.split(path.sep).join('/')).sort();
const read = (f: string) => fs.readFileSync(ROOT + f, 'utf8').replace(/\r\n/g, '\n');
/** Feuille sans commentaires, retours à la ligne gardés (les numéros de ligne restent justes). */
const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
const sheets = files.filter((f) => f.endsWith('.css')).map((f) => ({ f, css: bare(read(f)) }));

/** Feuilles rangées dans leur couche par `couches.css` : elles n'écrivent pas la couche elles-mêmes. */
const LAYERED_BY_IMPORT: Readonly<Record<string, string>> = {
  'jetons.css': 'jetons', 'styles.css': 'base', 'apparence.css': 'apparence', 'accessibilite.css': 'accessibilite',
};

/** Blocs de premier niveau d'une feuille : l'en-tête de chaque bloc et les instructions sans bloc. */
function topLevel(css: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let head = '';
  for (const c of css) {
    if (c === '{') { if (depth === 0) { out.push(head.trim()); head = ''; } depth += 1; continue; }
    if (c === '}') { depth -= 1; continue; }
    if (depth > 0) continue;
    if (c === ';') { out.push(head.trim()); head = ''; } else head += c;
  }
  expect(depth, 'accolades équilibrées').toBe(0);
  return out.filter(Boolean);
}

describe('charte — couches', () => {
  const couches = sheets.find((s) => s.f === 'couches.css')!.css;

  it('ordre des couches, et une feuille commune par couche', () => {
    expect(couches).toContain('@layer tiers, jetons, base, ecrans, apparence, accessibilite;');
    const imports = [...couches.matchAll(/@import '\.\/([^']+)' layer\((\w+)\);/g)].map((m) => [m[1], m[2]]);
    expect(Object.fromEntries(imports)).toEqual(LAYERED_BY_IMPORT);
  });

  it('couches.css est la première feuille chargée', () => {
    const first = /^import '([^']+\.css)'/m.exec(read('main.tsx'))![1];
    expect(first).toBe('./couches.css');
  });

  it('aucune règle hors couche : elle passerait devant toutes les autres', () => {
    for (const { f, css } of sheets) {
      if (f === 'couches.css' || f in LAYERED_BY_IMPORT) continue;
      for (const head of topLevel(css)) expect(head, f).toMatch(/^@layer (ecrans|apparence)$|^@import '@[^']+' layer\(tiers\)$/);
    }
  });

  it('les composants externes entrent par la couche « tiers », jamais par un import de code', () => {
    for (const f of files.filter((x) => /\.tsx?$/.test(x))) {
      const ext = [...read(f).matchAll(/^import '(@?[\w-][^'.]*[^']*\.css|@fontsource[^']*)'/gm)].map((m) => m[1]);
      if (f === 'main.tsx') expect(ext).toEqual(['@fontsource-variable/inter/wght.css']);
      else expect(ext, f).toEqual([]);
    }
  });

  it('plus de préfixe « html » pour gagner une priorité : la couche suffit', () => {
    for (const { f, css } of sheets) expect([...css.matchAll(/(?:^|[,{}\s])html(?::root|\[[^\]]*\])?\s+[.#:[a-z][^{;]*\{/g)].map((m) => m[0].trim()), f).toEqual([]);
  });
});
