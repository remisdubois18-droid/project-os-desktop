/**
 * UI-FRISE (D-255) — contraste AA des barres de frise « à faire » et « annulé » en thème clair.
 * Les jetons sont lus dans `jetons.css` (blocs `:root` et `:root[data-theme='dark']`), aucune valeur recopiée sauf les références
 * « avant » du thème sombre et des autres barres, qui doivent rester inchangées.
 * `lum` et `ratio` reprennent la méthode de `ui-sombre-couleurs.test.ts` (non exportés là-bas : copie de la méthode, signalée au journal).
 */
import { describe, expect, it } from 'vitest';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const nodeCp = 'node:child_process';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };
const cp = (await import(nodeCp)) as { execFileSync(c: string, a: string[], o: { encoding: 'utf8' }): string };
const styles = fs.readFileSync(cheminDe(new URL('../../src/renderer/jetons.css', import.meta.url)), 'utf8');

const nocomment = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
function block(css: string, selector: string): string {
  const i = css.indexOf(`${selector} {`);
  if (i < 0) return '';
  const start = css.indexOf('{', i) + 1;
  return css.slice(start, css.indexOf('\n}', start));
}
const tokens = (b: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of b.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
};
const light = tokens(block(nocomment(styles), ':root'));
const dark = { ...light, ...tokens(block(nocomment(styles), ":root[data-theme='dark']")) };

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

/**
 * `--success` à la base `990da057` (avant UI-SOMBRE) : lu dans git quand l'historique est là ; sur un clone peu profond la base
 * manque, on retombe sur l'instantané ci-dessous (même valeur, relevée à la base). L'assertion reste la même dans les deux cas.
 */
const SUCCESS_INSTANTANE = '#17703a';
let SUCCESS_AVANT = SUCCESS_INSTANTANE;
try {
  SUCCESS_AVANT = cp.execFileSync('git', ['show', '990da057:src/renderer/styles.css'], { encoding: 'utf8' }).match(/--success:\s*([^;]+);/)![1]!.trim();
} catch { /* historique absent (clone peu profond) : instantané */ }

const BARRES = ['--timeline-todo', '--timeline-cancelled'] as const;

describe('frise : contraste des barres en thème clair', () => {
  it('le relevé voit les jetons', () => {
    for (const k of BARRES) { expect(light[k], k).toMatch(/^#[0-9a-f]{6}$/i); expect(dark[k], k).toMatch(/^#[0-9a-f]{6}$/i); }
    expect(light['--on-accent']).toBe('#ffffff');
  });
  it.each(BARRES)('--on-accent sur %s ≥ 4,5 (clair)', (k) => {
    expect(ratio(light['--on-accent']!, light[k]!)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(BARRES)('--on-accent sur %s ≥ 4,5 (sombre)', (k) => {
    expect(ratio(dark['--on-accent']!, dark[k]!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('frise : rien d’autre ne bouge', () => {
  it('thème sombre : valeurs d’avant', () => {
    expect(dark['--timeline-todo']).toBe('#8b93f8'); // D-374
    expect(dark['--timeline-cancelled']).toBe('#9aa6b8');
  });
  it('autres barres et texte : valeurs claires d’avant', () => {
    expect(light['--primary']).toBe('#4f46e5'); // D-374
    expect(light['--on-accent']).toBe('#ffffff');
    expect(ratio(light['--on-accent']!, light['--primary']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(light['--on-accent']!, light['--success']!)).toBeGreaterThanOrEqual(4.5);
  });
  it('--success inchangé en clair', () => {
    expect(light['--success']).toBe(SUCCESS_AVANT);
  });
  it('bordures des étiquettes grises inchangées (#6b7686 y reste en usage)', () => {
    expect(light['--label-gris-border']).toBe('#6b7686');
  });
});
