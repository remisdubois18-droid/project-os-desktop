/**
 * Aide (audit du 21/12/2026, NOV-02, choix du propriétaire) : l'onglet « État de vérification » est retiré de l'application ;
 * l'annexe technique `docs/guide/etats.md` reste dans le dépôt, pour l'équipe du produit. L'Aide ne montre ni sigle de cas
 * d'usage, ni numéro de décision, ni mention de vérification sous Linux, sur aucun de ses onglets fixes.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const nav = { route: { kind: 'help' }, navigate: () => undefined } as unknown as Parameters<typeof NavigationContext.Provider>[0]['value'];
const render = (panel: 'start' | 'comment' | 'fonctions' | 'guide') =>
  renderToStaticMarkup(createElement(NavigationContext.Provider, { value: nav }, createElement(HelpPage, { initialPanel: panel })));

describe('Aide : plus d’onglet « État de vérification »', () => {
  it('aucun onglet ne porte ce nom', () => {
    const html = render('start');
    expect(html).not.toContain('État de vérification');
    expect(html).toContain('Comment faire…');
    expect(html).toContain('Guide complet');
  });

  it.each(['start', 'comment', 'fonctions', 'guide'] as const)('onglet %s : ni UC-, ni D-, ni « vérifié (Linux) »', (panel) => {
    const html = render(panel);
    expect(html).not.toMatch(/\bUC-\d|\bD-\d{2,}|vérifié \(Linux\)|vérifié sous Linux|STATUS\.md|\.spec\.ts/);
  });
});
