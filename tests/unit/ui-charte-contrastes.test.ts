/**
 * Chantier U — charte appliquée (`docs/ergonomie/CHARTE.md` §2, décision Q-22 ; MC86-U-4) : contrastes recalculés
 * depuis les jetons de couleur de `:root` dans `src/renderer/jetons.css` (formule WCAG 2.2, luminance relative). Texte
 * ≥ 4,5 : 1 ; contours, focus et repères ≥ 3 : 1. Un jeton changé sous le seuil fait échouer l'essai.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../../src/renderer/jetons.css'), 'utf8');
const root = /:root\s*\{([\s\S]*?)\n\}/.exec(css)![1]!;
const tokens = new Map([...root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1]!, m[2]!.toLowerCase()]));

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const color = (name: string) => {
  const v = name.startsWith('#') ? name : tokens.get(name);
  if (!v) throw new Error(`jeton absent : --${name}`);
  return v;
};
const contrast = (fg: string, bg: string) => {
  const [x, y] = [luminance(color(fg)), luminance(color(bg))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('contrastes de la charte, depuis les jetons', () => {
  it('texte ≥ 4,5 : 1', () => {
    const pairs: [string, string][] = [
      ['text', 'surface'],
      ['text-2', 'surface'],
      ['muted', 'bg'],
      ['muted', 'surface'],
      ['primary', 'surface'],
      ['primary', 'bg'],
      ['primary', 'primary-soft'],
      ['#ffffff', 'primary'],
      ['#ffffff', 'primary-hover'],
      ['danger', 'danger-soft'],
      ['warning', 'warning-soft'],
      ['success', 'success-soft'],
      ['info', 'info-soft'],
      ['sidebar-text', 'sidebar-bg'],
      ['sidebar-text', 'sidebar-hover'],
      ['sidebar-active-text', 'sidebar-active'],
      ['sidebar-subtext', 'sidebar-bg'],
      ['sidebar-subtext', 'sidebar-active'],
      ['sidebar-muted', 'sidebar-bg'],
      ['sidebar-link', 'sidebar-bg'],
      // « Nouveau » est écrit avec `--sidebar-accent` (MC88-U-1) : seuil du texte.
      ['sidebar-accent', 'sidebar-bg'],
      ['sidebar-accent', 'sidebar-hover'],
      ['sidebar-accent', 'sidebar-active'],
      // Couleurs d'état sur blanc (MC88-U-5).
      ['danger', 'surface'],
      ['warning', 'surface'],
      ['success', 'surface'],
      ['info', 'surface'],
    ];
    for (const [fg, bg] of pairs) expect(contrast(fg, bg), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it('contours, focus et repères ≥ 3 : 1', () => {
    const pairs: [string, string][] = [
      ['border-strong', 'surface'],
      ['border-strong', 'surface-2'],
      ['border-strong', 'bg'],
      ['focus', 'surface'],
      ['focus', 'bg'],
      ['sidebar-focus', 'sidebar-bg'],
      ['sidebar-accent', 'sidebar-active'],
    ];
    for (const [fg, bg] of pairs) expect(contrast(fg, bg), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(3);
  });
});
