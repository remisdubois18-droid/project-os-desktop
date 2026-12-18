/**
 * UI-SOMBRE — couleurs par variables CSS seulement : aucune couleur écrite en dur dans les feuilles de l'interface en dehors des
 * blocs de jetons de `styles.css` ; le thème sombre redéfinit chaque jeton de couleur du thème clair ; contrastes AA (4,5 pour le
 * texte, 3 pour les contours de contrôle) calculés sur les valeurs réelles des jetons, dans les deux thèmes.
 */
import { describe, expect, it } from 'vitest';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as {
  readFileSync(p: string, e: string): string;
  readdirSync(p: string, o: { recursive: true }): string[];
};
const root = cheminDe(new URL('../../src/renderer/', import.meta.url));
const sheets: Record<string, string> = {};
for (const f of fs.readdirSync(root, { recursive: true })) if (f.endsWith('.css')) sheets[`src/renderer/${f}`] = fs.readFileSync(root + f, 'utf8');
const styles = sheets['src/renderer/styles.css']!;

const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(|\b(?:white|black|red|green|blue|gray|grey|orange|yellow)\b\s*[;,})]/;

/** Contenu du bloc dont le sélecteur est exactement `selector`. */
function block(css: string, selector: string): string {
  const i = css.indexOf(`${selector} {`);
  if (i < 0) return '';
  const start = css.indexOf('{', i) + 1;
  return css.slice(start, css.indexOf('\n}', start));
}
const nocomment = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const LIGHT = block(nocomment(styles), ':root');
const DARK = block(nocomment(styles), ":root[data-theme='dark']");
const tokens = (b: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of b.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
};
// Apparence moderne (D-374) : seconde source de jetons, `apparence.css`, chargée après styles.css. Spécificités : son bloc
// clair (`html:root`) passe devant le `:root` de styles.css mais derrière son bloc sombre ; son bloc sombre passe devant tout.
const apparence = sheets['src/renderer/apparence.css']!;
const APP_LIGHT = block(nocomment(apparence), 'html:root');
const APP_DARK = block(nocomment(apparence), "html:root[data-theme='dark']");
const light = { ...tokens(LIGHT), ...tokens(APP_LIGHT) };
const dark = { ...tokens(LIGHT), ...tokens(APP_LIGHT), ...tokens(DARK), ...tokens(APP_DARK) };

/** Retire le repli des `var(--x, repli)` (parenthèses équilibrées) : un repli est la valeur d'avant le chantier, gardée à l'identique en clair. */
const sansReplis = (css: string): string => {
  let out = '';
  for (let i = 0; i < css.length; ) {
    if (!css.startsWith('var(', i)) { out += css[i++]; continue; }
    let d = 0, j = i + 3;
    for (; j < css.length; j++) { if (css[j] === '(') d++; if (css[j] === ')' && --d === 0) break; }
    const inner = css.slice(i + 4, j);
    out += `var(${inner.split(',')[0]})`;
    i = j + 1;
  }
  return out;
};
const strip = (css: string) => sansReplis(nocomment(css).replace(LIGHT, '').replace(DARK, '').replace(APP_LIGHT, '').replace(APP_DARK, ''));

describe('aucune couleur codée en dur', () => {
  const files = Object.entries(sheets).filter(([p]) => !p.includes('/features/backup/'));
  it('le relevé voit les feuilles', () => {
    expect(files.length).toBeGreaterThan(25);
    expect(Object.keys(tokens(LIGHT)).length).toBeGreaterThan(30);
    expect(Object.keys(tokens(APP_LIGHT)).length, 'jetons clairs de apparence.css').toBeGreaterThan(30);
    expect(Object.keys(tokens(APP_DARK)).length, 'jetons sombres de apparence.css').toBeGreaterThan(30);
    expect(Object.keys(tokens(DARK)).length).toBeGreaterThan(30);
  });
  // Seule exception (D-375) : l'aperçu des thèmes de la rubrique « Apparence » (`.theme-preview…`) dessine les deux thèmes
  // tels qu'ils sont, quel que soit le thème affiché ; ses couleurs sont donc fixes par nature.
  const sansApercuDesThemes = (css: string) => css.replace(/[^{}]*\.theme-preview[^{}]*\{[^}]*\}/g, '');
  it.each(files)('%s', (_path, css) => {
    const bad = strip(sansApercuDesThemes(css)).split('\n').filter((l) => COLOR.test(l));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

describe('le thème sombre redéfinit les jetons de couleur', () => {
  const isColor = (v: string) => COLOR.test(v) && !/^\d/.test(v);
  // Identiques dans les deux thèmes, volontairement : barre latérale déjà sombre, pages de document toujours claires.
  const SAME = /^--(sidebar-(text|subtext|muted|active-text|accent|link|focus)|paper(-text)?)$/;
  const colorTokens = Object.entries(tokens(LIGHT)).filter(([k, v]) => isColor(v) && !SAME.test(k)).map(([k]) => k);
  it.each(colorTokens)('%s', (k) => {
    expect(tokens(DARK)[k], `${k} absent du thème sombre`).toBeDefined();
  });
  // Jetons définis seulement en sombre : en clair, leur emploi garde le repli d'avant (clair strictement inchangé).
  const DARK_ONLY = ['--accent'];
  it("n'invente aucun jeton absent du thème clair, hors jetons à repli", () => {
    for (const k of Object.keys(tokens(DARK))) if (!DARK_ONLY.includes(k)) expect(tokens(LIGHT)[k], k).toBeDefined();
  });
  it.each(DARK_ONLY)('%s : défini seulement en sombre, chaque emploi garde un repli', (k) => {
    expect(tokens(LIGHT)[k], `${k} ne doit pas être défini en clair`).toBeUndefined();
    expect(tokens(DARK)[k]).toBeDefined();
    for (const [path, css] of Object.entries(sheets)) {
      for (const m of nocomment(css).matchAll(new RegExp(`var\\(${k}([,)])`, 'g'))) {
        if ((path.endsWith('/styles.css') || path.endsWith('/apparence.css')) && css.includes(`${k}:`) && m[1] === ')') continue;
        expect(m[1], `${path} : var(${k}) sans repli`).toBe(',');
      }
    }
  });
});

describe('apparence.css : son bloc sombre redéfinit chaque jeton de couleur de son bloc clair', () => {
  // Sans cela, la valeur claire de apparence.css passerait devant le bloc sombre de styles.css (spécificité plus forte).
  const isColor = (v: string) => COLOR.test(v) && !/^\d/.test(v);
  const ids = Object.entries(tokens(APP_LIGHT)).filter(([, v]) => isColor(v) || /rgba\(/.test(v)).map(([k]) => k);
  it('le relevé voit des jetons', () => expect(ids.length).toBeGreaterThan(30));
  it.each(ids)('%s', (k) => expect(tokens(APP_DARK)[k], `${k} absent du bloc sombre de apparence.css`).toBeDefined());
});

function rgb(v: string): [number, number, number] {
  let h = v.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
const lum = (v: string) => {
  const [r, g, b] = rgb(v).map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

const TEXT_ON: [string, string[]][] = [
  ['--text', ['--bg', '--surface', '--surface-2', '--primary-soft']],
  ['--text-2', ['--bg', '--surface', '--surface-2']],
  ['--muted', ['--bg', '--surface', '--surface-2']],
  ['--primary', ['--surface', '--bg', '--primary-soft', '--surface-2']],
  ['--danger', ['--surface', '--bg', '--danger-soft']],
  ['--warning', ['--surface', '--bg', '--warning-soft']],
  ['--success', ['--surface', '--bg', '--success-soft']],
  ['--info', ['--surface', '--info-soft']],
  ['--danger-text', ['--danger-soft']],
  ['--warning-text', ['--warning-soft']],
  ['--info-text', ['--info-soft']],
  ['--on-accent', ['--primary', '--primary-hover', '--success']],
  ['--sidebar-text', ['--sidebar-bg', '--sidebar-hover']],
  ['--sidebar-subtext', ['--sidebar-bg', '--sidebar-hover']],
  ['--sidebar-muted', ['--sidebar-bg']],
  ['--sidebar-active-text', ['--sidebar-active']],
  ['--sidebar-link', ['--sidebar-bg']],
  ['--paper-text', ['--paper']],
  // Apparence moderne (D-374) : barre du haut, références, texte des colonnes et cartes du Kanban.
  ['--topbar-text', ['--topbar-bg', '--topbar-hover']],
  ['--topbar-muted', ['--topbar-bg', '--topbar-hover']],
  ['--topbar-active-text', ['--topbar-active']],
  ['--ref-text', ['--ref-bg']],
  ['--text-2', ['--column-bg', '--surface-2']],
  ['--text', ['--column-bg']],
  ['--danger', ['--danger-soft']],
  ['--sidebar-subtext', ['--sidebar-active']],
];

describe.each([['clair', light], ['sombre', dark]] as const)('contrastes AA — thème %s', (_n, t) => {
  // Barres de frise « à faire » et « annulé » : blanc sur les deux jetons, vérifié dans les deux thèmes
  // (clair corrigé par UI-FRISE, D-255 ; anciennes valeurs #5b7fc7 à 3,96 et #9aa3b0 à 2,55).
  for (const bg of ['--timeline-todo', '--timeline-cancelled']) it(`--on-accent sur ${bg} ≥ 4,5`, () => expect(ratio(t['--on-accent']!, t[bg]!)).toBeGreaterThanOrEqual(4.5));
  for (const [fg, bgs] of TEXT_ON) {
    for (const bg of bgs) {
      it(`${fg} sur ${bg} ≥ 4,5`, () => {
        expect(t[fg], fg).toBeDefined();
        expect(t[bg], bg).toBeDefined();
        expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it('contour de contrôle ≥ 3 sur les fonds', () => {
    for (const bg of ['--surface', '--bg']) expect(ratio(t['--border-strong']!, t[bg]!)).toBeGreaterThanOrEqual(3);
  });
  for (const c of ['bleu', 'vert', 'jaune', 'orange', 'rouge', 'violet', 'rose', 'gris']) {
    it(`étiquette ${c} ≥ 4,5`, () => {
      expect(ratio(t[`--label-${c}-fg`]!, t[`--label-${c}-bg`]!)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
