/** UI-SOMBRE — le réglage « Thème » : trois boutons radio, libellés français, le choix courant coché. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ThemeChoicePanel } from '../../src/renderer/shell/theme-panel';

describe('panneau du thème', () => {
  const html = renderToStaticMarkup(createElement(ThemeChoicePanel));
  it('trois choix nommés, « Clair » coché par défaut', () => {
    expect(html).toContain('<legend>Thème</legend>');
    for (const l of ['Clair', 'Sombre', 'Comme le système']) expect(html).toContain(l);
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).toMatch(/<input[^>]*value="clair"[^>]*>/);
    expect(html.match(/<input[^>]*>/g)!.filter((i) => i.includes("checked"))).toHaveLength(1);
    expect(html.match(/<input[^>]*>/g)!.find((i) => i.includes("checked"))).toContain("value=\"clair\"");
  });
});
