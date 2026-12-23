/** Dessins de l'accueil et des écrans vides (D-519) : cachés aux lecteurs d'écran, sans mot, ni rouge ni jaune ; l'état vide garde son texte et son action. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyDrawing, WelcomeDrawing } from '../../src/renderer/components/frise-drawing';
import { EmptyState } from '../../src/renderer/components/ui';
import { withoutTags } from '../helpers/texte-html';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

describe('dessins de l’accueil et des écrans vides', () => {
  it.each([['accueil', WelcomeDrawing], ['écran vide', EmptyDrawing]])('%s : caché, sans mot, couleurs du thème', (_nom, Drawing) => {
    const html = renderToStaticMarkup(createElement(Drawing));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
    expect(withoutTags(html)).toBe('');
    expect(html).not.toMatch(/fill=|stroke=|style=/);
  });

  it('le rouge et le jaune restent au blocage et au retard', () => {
    const css = fs.readFileSync('src/renderer/apparence.css', 'utf8');
    const regles = [...css.matchAll(/\.drawing-[^{]*\{[^}]*\}/g)].map((m) => m[0]).join('\n');
    expect(regles).toContain('--primary');
    expect(regles).not.toMatch(/--(danger|warning|late|bar-blocked)/);
  });

  it('écran vide : le dessin, puis le titre, le texte et l’action', () => {
    const html = renderToStaticMarkup(createElement(EmptyState, { title: 'Aucune réunion', action: 'Planifier', children: 'Rien de prévu.' }));
    expect(html).toMatch(/^<div class="empty"><svg.*<\/svg><p class="empty-title">Aucune réunion<\/p><div class="empty-text">Rien de prévu\.<\/div><div class="empty-action">Planifier<\/div><\/div>$/s);
  });
});
