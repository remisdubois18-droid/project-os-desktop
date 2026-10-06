/**
 * Chantier U — icônes (décision Q-22) : chaque entrée principale du menu (entrées du cadre et rubriques des modules)
 * a une icône déclarée dans `components/icons.tsx` ; l'icône est cachée aux lecteurs d'écran (le texte reste le nom
 * accessible), dessinée à la couleur du texte, d'un seul trait et d'une des deux tailles.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hasMenuIcon, ICON_SIZE, MenuIcon, STROKE, StatusIcon } from '../../src/renderer/components/icons';
import { workspaceSections } from '../../src/renderer/features/registry';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';

describe('icônes du menu et des états', () => {
  it('une icône déclarée par entrée principale du menu', () => {
    const keys = [...SHELL_ENTRIES.map((e) => e.key), ...workspaceSections().map((s) => s.key)];
    expect(keys.filter((k) => !hasMenuIcon(k))).toEqual([]);
  });

  it('cachée aux lecteurs d’écran, couleur du texte, un trait, deux tailles', () => {
    const menu = renderToStaticMarkup(createElement(MenuIcon, { entryKey: 'shell:my-work' }));
    expect(menu).toContain('aria-hidden="true"');
    expect(menu).toContain('stroke="currentColor"');
    expect(menu).toContain(`stroke-width="${STROKE}"`);
    expect(menu).toContain(`width="${ICON_SIZE.sm}"`);
    const empty = renderToStaticMarkup(createElement(StatusIcon, { kind: 'empty', size: 'md' }));
    expect(empty).toContain(`width="${ICON_SIZE.md}"`);
    expect(empty).toContain('aria-hidden="true"');
  });
});
