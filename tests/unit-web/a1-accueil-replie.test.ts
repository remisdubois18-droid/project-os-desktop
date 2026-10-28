/**
 * Chantier A1-MENU-SIMPLE, étape 3 : « Autres façons de commencer » est replié sur l'accueil. Un `details` de classe
 * `welcome-more`, fermé, dont le titre reste un `h2` dans le `summary` (les essais e2e le cherchent par son rôle), avec
 * une ligne d'explication visible fermé ; les actions sont dedans, dans l'ordre reçu ; sans action, rien.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WelcomeActionList } from '../../src/renderer/shell/welcome-actions';
import type { WelcomeAction } from '../../src/renderer/features/types';

const action = (key: string): WelcomeAction => ({ key, order: 0, render: () => createElement('p', { 'data-action': key }, `action ${key}`) });
const render = (actions: WelcomeAction[]) => renderToStaticMarkup(createElement(WelcomeActionList, { actions }));

describe('accueil : « Autres façons de commencer » replié', () => {
  it('sans action, rien', () => {
    expect(render([])).toBe('');
  });

  it('un details welcome-more fermé, titre h2 dans le summary, explication visible', () => {
    const html = render([action('a')]);
    expect(html).toContain('<details');
    expect(html).toContain('welcome-more');
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html).toMatch(/<summary[^>]*>[\s\S]*<h2[^>]*>Autres façons de commencer<\/h2>[\s\S]*<\/summary>/);
    // Ligne d'explication dans le summary (donc visible fermé).
    expect(html).toMatch(/<summary[\s\S]*<span class="welcome-more-hint[^"]*">[^<]+<\/span>[\s\S]*<\/summary>/);
    expect(html).toContain('data-welcome-actions');
  });

  it('les actions sont dans le details, dans l’ordre reçu', () => {
    const html = render([action('a'), action('b')]);
    const end = html.indexOf('</summary>');
    expect(html.indexOf('data-action="a"')).toBeGreaterThan(end);
    expect(html.indexOf('data-action="a"')).toBeLessThan(html.indexOf('data-action="b"'));
  });

  it('aucun « (s) » dans la source du composant', () => {
    expect(readFileSync(join(__dirname, '../../src/renderer/shell/welcome-actions.tsx'), 'utf8')).not.toMatch(/\(s\)/);
  });

  it('la phrase du coffre sur l’accueil ne parle ni de chiffrement ni de risque, et garde le bouton', () => {
    const src = readFileSync(join(__dirname, '../../src/renderer/features/vault/index.tsx'), 'utf8');
    const phrase = /<p>([^<]+)<\/p>/.exec(src)?.[1] ?? '';
    expect(phrase.length).toBeGreaterThan(10);
    expect(phrase).not.toMatch(/chiffr|risque|trac/i);
    expect(src).toContain('Coffre des secrets…');
  });
});
