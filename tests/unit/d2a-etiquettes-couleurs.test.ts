/**
 * D2a, étape 4 (UC-37) : contrastes de la palette des étiquettes, recalculés **depuis `kanban-labels.css`** (formule WCAG 2.2,
 * luminance relative, comme `ui-charte-contrastes.test.ts`). Texte de la pastille sur son fond ≥ 4,5 : 1 ; contour de la
 * pastille sur le fond de la carte (`--surface`) ≥ 3 : 1. Depuis UI-SOMBRE (D-253), `kanban-labels.css` renvoie à des jetons
 * `--label-<couleur>-bg|fg|border` posés dans `jetons.css` : les valeurs du thème clair sont lues dans le premier bloc `:root`
 * de `jetons.css` ; le thème sombre est couvert par `ui-sombre-couleurs.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LABEL_COLORS } from '../../src/core/domain/labels';

const css = readFileSync(join(__dirname, '../../src/renderer/features/projects/views/kanban-labels.css'), 'utf8');
const styles = readFileSync(join(__dirname, '../../src/renderer/jetons.css'), 'utf8');
const surface = /--surface:\s*(#[0-9a-fA-F]{6})/.exec(styles)![1]!;
/** Premier bloc `:root` de `jetons.css` : le thème clair (le sombre vient après, sous `[data-theme]` ou `prefers-color-scheme`). */
const lightRoot = /:root\s*\{([^}]*)\}/.exec(styles)![1]!;

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const blockOf = (key: string) => new RegExp(`data-label-color=['"]${key}['"]\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1];
const hexOf = (block: string, name: string) => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)?.[1]?.toLowerCase();
/** Valeur d'un jeton du bloc : couleur écrite, ou `var(--label-…)` résolu dans le thème clair de `jetons.css`. */
const token = (block: string, name: string) => {
  const ref = new RegExp(`--${name}:\\s*var\\(--([a-z0-9-]+)\\)`).exec(block)?.[1];
  return ref ? hexOf(lightRoot, ref) : hexOf(block, name);
};

describe('palette des étiquettes : contrastes lus dans kanban-labels.css', () => {
  it('chaque couleur de la palette a un bloc complet (fond, texte, contour)', () => {
    for (const { key } of LABEL_COLORS) {
      const block = blockOf(key);
      expect(block, `bloc « ${key} »`).toBeTruthy();
      for (const name of ['label-bg', 'label-fg', 'label-border']) expect(token(block!, name), `${key} --${name}`).toBeTruthy();
    }
  });
  it('texte de la pastille sur son fond ≥ 4,5 : 1', () => {
    for (const { key } of LABEL_COLORS) {
      const block = blockOf(key)!;
      expect(contrast(token(block, 'label-fg')!, token(block, 'label-bg')!), key).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('contour de la pastille sur le fond de la carte ≥ 3 : 1', () => {
    for (const { key } of LABEL_COLORS) {
      const block = blockOf(key)!;
      expect(contrast(token(block, 'label-border')!, surface), key).toBeGreaterThanOrEqual(3);
    }
  });
  it('les huit couleurs se distinguent par leur fond', () => {
    const fonds = LABEL_COLORS.map(({ key }) => token(blockOf(key)!, 'label-bg'));
    expect(new Set(fonds).size).toBe(8);
  });
  it('un seul thème : aucune règle de thème sombre dans la feuille', () => {
    expect(css).not.toMatch(/prefers-color-scheme\s*:\s*dark|data-theme/);
  });
  it('le nom écrit est la règle : la feuille ne rend jamais le texte invisible', () => {
    expect(css).not.toMatch(/font-size\s*:\s*0(?![.\d])|color\s*:\s*transparent|text-indent\s*:\s*-/);
  });
});
