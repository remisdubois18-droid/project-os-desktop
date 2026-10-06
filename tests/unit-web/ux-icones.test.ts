/**
 * Chantier U — icônes (décision Q-22) et charte appliquée : chaque entrée principale du menu a une icône (déclarée dans
 * `components/icons.tsx`, ou le repli neutre pour une rubrique d'un autre module, signalé : `CHARTE.md` §6, règle 1,
 * MC86-U-7) ; l'icône est cachée aux lecteurs d'écran (aucun nom propre : ni `aria-label`, ni `role`, ni `title` ; non
 * focalisable), dessinée à la couleur du texte, d'un seul trait et d'une des deux tailles (MC86-U-4). Contrastes :
 * `tests/unit/ui-charte-contrastes.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hasMenuIcon, ICON_SIZE, MenuIcon, STROKE, StatusIcon } from '../../src/renderer/components/icons';
import { workspaceSections } from '../../src/renderer/features/registry';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';

describe('icônes du menu et des états', () => {
  it('une icône par entrée principale du menu ; repli neutre accepté et signalé pour une rubrique d’un autre module', () => {
    for (const e of SHELL_ENTRIES) expect(hasMenuIcon(e.key)).toBe(true);
    const fallback = workspaceSections()
      .map((s) => s.key)
      .filter((k) => !hasMenuIcon(k));
    if (fallback.length) console.warn(`Rubriques avec le repli neutre (icône à déclarer dans components/icons.tsx) : ${fallback.join(', ')}`);
    for (const k of fallback) expect(renderToStaticMarkup(createElement(MenuIcon, { entryKey: k }))).toContain('<svg');
  });

  it('cachée aux lecteurs d’écran, couleur du texte, un trait, deux tailles', () => {
    const menu = renderToStaticMarkup(createElement(MenuIcon, { entryKey: 'shell:my-work' }));
    expect(menu).toContain('aria-hidden="true"');
    expect(menu).toContain('stroke="currentColor"');
    expect(menu).toContain(`stroke-width="${STROKE}"`);
    expect(menu).toContain(`width="${ICON_SIZE.sm}"`);
    expect(menu).toContain('focusable="false"');
    expect(menu).not.toMatch(/aria-label|role=|<title/);
    const empty = renderToStaticMarkup(createElement(StatusIcon, { kind: 'empty', size: 'md' }));
    expect(empty).toContain(`width="${ICON_SIZE.md}"`);
    expect(empty).toContain('aria-hidden="true"');
  });
});

