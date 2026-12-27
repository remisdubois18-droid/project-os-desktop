/**
 * TL2, étape 1 : le menu partagé (`components/Menu.tsx`), rendu statique. Le comportement au clavier et à la souris est prouvé par
 * `tests/e2e/tl2-menus-tableau-colonne.spec.ts` ; ici : les rôles, les attributs, l'entrée désactivée et sa raison, et le fait
 * qu'un appelant qui ne passe aucune option obtient le même balisage qu'avant.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MenuButton } from '../../src/renderer/components/Menu';

const plain = [
  { key: 'a', label: 'Première', onSelect: () => undefined },
  { key: 'b', label: 'Seconde', onSelect: () => undefined },
];

describe('menu partagé : appelants actuels', () => {
  it('fermé, sans option : le balisage reste celui de l’ancien menu (pas d’aria-controls sur une liste absente)', () => {
    const html = renderToStaticMarkup(createElement(MenuButton, { label: 'Autre élément…', entries: plain }));
    expect(html).toMatch(/^<div class="menu-anchor"><button type="button" class="btn btn-secondary" aria-haspopup="menu" aria-expanded="false">Autre élément… <svg[^>]*sign-open[^>]*>.*<\/svg><\/button><\/div>$/);
  });

  it('ouvert, sans option : rôles menu et menuitem, une entrée par ligne, aucune entrée désactivée', () => {
    const html = renderToStaticMarkup(createElement(MenuButton, { label: 'Autre élément…', entries: plain, defaultOpen: true }));
    expect(html).toContain('role="menu"');
    expect(html.match(/role="menuitem"/g)).toHaveLength(2);
    expect(html).not.toContain('aria-disabled');
    expect(html).not.toContain('position:fixed');
  });
});

describe('menu partagé : options facultatives', () => {
  const entries = [
    { key: 'a', label: 'Renommer', onSelect: () => undefined, testId: 'e-a' },
    { key: 'b', label: 'Clôturer', onSelect: () => undefined, disabled: 'Toutes les étapes doivent d’abord être passées.', separatorBefore: true },
  ];
  const html = renderToStaticMarkup(createElement(MenuButton, { label: 'Menu', ariaLabel: 'Menu du tableau', entries, defaultOpen: true, floating: true, testId: 'b-menu' }));

  it('le bouton annonce la liste qu’il commande', () => {
    const id = /aria-controls="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`id="${id}"`);
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('data-testid="b-menu"');
    expect(html).toContain('aria-label="Menu du tableau"');
  });

  it('l’entrée désactivée reste atteignable (pas d’attribut disabled), dit pourquoi, et la raison est reliée', () => {
    const item = /<button[^>]*aria-disabled="true"[^>]*>/.exec(html)?.[0] ?? '';
    expect(item).not.toContain(' disabled');
    const by = /aria-describedby="([^"]+)"/.exec(item)?.[1];
    expect(by).toBeTruthy();
    expect(html).toMatch(new RegExp(`id="${by}"[^>]*>Toutes les étapes doivent d’abord être passées\\.`));
  });

  it('séparateur et identifiant d’essai', () => {
    expect(html).toContain('role="separator"');
    expect(html).toContain('data-testid="e-a"');
  });

  it('flottant : la liste est en position fixe (jamais coupée par le défilement du tableau)', () => {
    expect(html).toContain('position:fixed');
  });
});
