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
  'jetons.css': 'jetons', 'styles.css': 'base', 'apparence.css': 'apparence', 'accessibilite.css': 'accessibilite', 'cadre.css': 'accessibilite', 'menus.css': 'accessibilite', 'outils.css': 'accessibilite', 'reglages.css': 'accessibilite', 'clavier.css': 'accessibilite', 'serre.css': 'accessibilite', 'petite-fenetre.css': 'accessibilite',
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
      // Une police par page d'entrée : l'application et la petite fenêtre d'ajout (D-747).
      if (f === 'main.tsx' || f === 'quick-add.tsx') expect(ext).toEqual(['@fontsource-variable/inter/wght.css']);
      else expect(ext, f).toEqual([]);
    }
  });

  it('plus de préfixe « html » pour gagner une priorité : la couche suffit', () => {
    for (const { f, css } of sheets) expect([...css.matchAll(/(?:^|[,{}\s])html(?::root|\[[^\]]*\])?\s+[.#:[a-z][^{;]*\{/g)].map((m) => m[0].trim()), f).toEqual([]);
  });
});

/** Jetons déclarés par `jetons.css`, et variables qu'un écran déclare lui-même (feuille ou attribut `style`). */
const TOKENS = new Set([...sheets.find((s) => s.f === 'jetons.css')!.css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
const code = files.filter((f) => /\.tsx?$/.test(f)).map((f) => ({ f, css: bare(read(f)) }));
const LOCAL = new Set([...sheets, ...code].flatMap(({ css }) => [...css.matchAll(/(--[\w-]+)['"\]]*\s*:|setProperty\('(--[\w-]+)'/g)].map((m) => m[1] ?? m[2]!)));

describe('charte — jetons', () => {
  it('aucun jeton inconnu, et aucune valeur de repli derrière un jeton du produit', () => {
    for (const { f, css } of [...sheets, ...code]) {
      for (const m of css.matchAll(/var\((--[\w-]+)\s*(,)?/g)) {
        expect(LOCAL.has(m[1]!), `${f} : ${m[1]} n’est défini nulle part`).toBe(true);
        expect(TOKENS.has(m[1]!) && Boolean(m[2]), `${f} : ${m[1]} a une valeur de repli`).toBe(false);
      }
    }
  });
});

describe('charte — texte (ERG-13, DSA-06)', () => {
  const jetons = sheets.find((s) => s.f === 'jetons.css')!.css;
  const px = (name: string) => Number(new RegExp(`--${name}: (?:calc\\((\\d+)rem / 14\\)|(\\d+));`).exec(jetons)!.slice(1).find(Boolean));

  it('cinq tailles, trois graisses, rien sous 12 px', () => {
    expect([...jetons.matchAll(/--size-(\w+):/g)].map((m) => px(`size-${m[1]}`))).toEqual([12, 14, 16, 20, 24]);
    expect([...jetons.matchAll(/--weight-(\w+):/g)].map((m) => px(`weight-${m[1]}`))).toEqual([400, 560, 650]);
  });

  it('les feuilles n’écrivent une taille ou une graisse que par un jeton', () => {
    for (const { f, css } of sheets) {
      for (const m of css.matchAll(/(?:^|[\s;{])(font-size|font-weight|font)\s*:\s*([^;}]+)/g)) {
        const value = m[2]!.trim();
        const allowed = value === 'inherit' || /^var\(--(size|weight)-\w+\)$/.test(value)
          // Page imprimée et feuille de la clé de secours : en points. Losange d'un jalon : texte masqué par une taille nulle, lu par l'infobulle.
          || (['components/print/print.css', 'components/recovery/recovery.css'].includes(f) && /^\d+pt(?: !important)?$/.test(value))
          // Page Word montrée comme sur le papier (D-755) : c'est le texte du document, en points à l'échelle de la page.
          || (['features/documents/template-editor/paper.css', 'components/rich-editor/page/page-editor.css'].includes(f) && /^(calc\((\d+|var\(--size\)) \* var\(--pt(, 1pt)?\)\)|bold)$/.test(value))
          || (['features/documents/template-editor/deck-frame.css', 'features/documents/template-editor/free-slide.css'].includes(f) && /^[\d.]+cqw$/.test(value))
          // Base des cinq tailles, en rem : la seule taille en pixels (le réglage « Taille du texte » la remplace).
          || (f === 'styles.css' && value === '14px') || (f === 'accessibilite.css' && /^1[68]px$/.test(value))
          || (f === 'features/projects/milestones/milestones.css' && value === '0');
        expect(allowed, `${f} : ${m[1]}: ${value}`).toBe(true);
      }
    }
  });

  it('le code n’écrit une taille ou une graisse que par un jeton', () => {
    for (const { f, css } of code) {
      if (f === 'shell/text-size-panel.tsx') continue; // aperçu des trois tailles offertes par le réglage
      // Diapositive libre (D-693) : le texte du document suit la largeur de la diapositive, en points de PowerPoint ; ce n'est pas du texte d'écran.
      const slide = /^features\/documents\/template-editor\/(FreeSlide|FreeBlocks|SlideMini)\.tsx$/.test(f);
      for (const m of css.matchAll(/font(?:Size|Weight):\s*([^,}\n]+)/g)) if (!slide || !/^points\([\w.]+(?: \?\? \d+)?\)$/.test(m[1]!.trim())) expect(m[1]!.trim(), f).toMatch(/^'var\(--(size|weight)-\w+\)'$/);
    }
  });
});

describe('charte — dates (ERG-21)', () => {
  it('une date ne se met en forme que dans components/dates.ts', () => {
    for (const { f, css } of code) {
      if (f === 'components/dates.ts') continue;
      expect(/toLocale(?:Date|Time)String|Intl\.DateTimeFormat\([^)]*\b(?:month|day):|dateStyle|timeStyle|new Date\([^()]*\)\.toLocaleString/.test(css), f).toBe(false);
    }
  });
});

describe('charte — icônes (DSA-19)', () => {
  it('aucun caractère ne sert d’icône dans le code ni dans une feuille', () => {
    // Repères d'une lecture dessinée (feuille de route ▲ ◆) : du texte lu avec sa légende, pas une icône.
    for (const { f, css } of [...sheets, ...code]) expect(css.match(/[▸▾▴✓✔⌕✕✗★☆⚠⛔↶↷❚●☰]|\n\s*×\s*\n|>×</u)?.[0], f).toBeUndefined();
  });
});
