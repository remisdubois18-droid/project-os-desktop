/**
 * Pré-câblage P-2 (NOUVEAU-V7-04) : actions des modules sur l'accueil sans espace ouvert (« Rejoindre une équipe »,
 * chantier P). Rendu par `react-dom/server` : rien sans action, ordre du registre respecté par l'appelant, section titrée
 * (repliée depuis A1 : le repli lui-même est dans `a1-accueil-replie.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WelcomeActionList } from '../../src/renderer/shell/welcome-actions';
import { welcomeActions } from '../../src/renderer/features/registry';
import type { WelcomeAction } from '../../src/renderer/features/types';

const action = (key: string, order = 0): WelcomeAction => ({ key, order, render: () => createElement('p', { 'data-action': key }, `action ${key}`) });

describe('actions de l’accueil (P-2)', () => {
  it('ne rend rien sans action', () => {
    expect(renderToStaticMarkup(createElement(WelcomeActionList, { actions: [] }))).toBe('');
  });

  it('rend chaque action dans une section titrée, dans l’ordre reçu', () => {
    const html = renderToStaticMarkup(createElement(WelcomeActionList, { actions: [action('a'), action('b')] }));
    expect(html).toContain('Autres façons de commencer');
    expect(html).toContain('<h2 id="welcome-actions-title">');
    expect(html.indexOf('data-action="a"')).toBeLessThan(html.indexOf('data-action="b"'));
  });

  it('repliée, la section annonce aussi l’export chiffré reçu, et l’action est bien déclarée', () => {
    const html = renderToStaticMarkup(createElement(WelcomeActionList, { actions: [action('a')] }));
    expect(html).toContain('Régler les accès enregistrés sur ce poste, ouvrir une archive de projet ou un export chiffré.');
    expect(welcomeActions().map((a) => a.key)).toContain('backup-export-open');
  });

  it('le registre trie les actions déclarées par ordre croissant', () => {
    const orders = welcomeActions().map((a) => a.order);
    expect(orders).toEqual([...orders].sort((x, y) => x - y));
  });
});
