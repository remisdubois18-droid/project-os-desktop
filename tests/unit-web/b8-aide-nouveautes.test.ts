/**
 * OPS-N01 (audit du 2026-12-16, chantier B8) : l'aide a un onglet « Nouveautés » qui montre `docs/guide/NOUVEAUTES.md`
 * (une entrée par version remise) ; la version installée et sa construction y sont lues par `app.info`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import nouveautes from '../../docs/guide/NOUVEAUTES.md?raw';
import pkg from '../../package.json';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';

describe('Aide › Nouveautés', () => {
  const html = renderToStaticMarkup(createElement(HelpPage, { initialPanel: 'nouveautes' }));

  it('onglet présent et sélectionné ; entrée de la version courante affichée', () => {
    expect(html).toContain('Nouveautés');
    expect(html).toContain('data-testid="help-nouveautes"');
    const heading = nouveautes.split('\n').find((l: string) => l.startsWith(`## ${pkg.version}`));
    expect(heading).toBeDefined();
    expect(html).toContain(heading!.slice(3).split(' — ')[0]);
  });

  it('chaque ligne de la version courante est affichée', () => {
    const block = nouveautes.split(/\n## /).find((b: string) => b.startsWith(`${pkg.version}`)) ?? '';
    const text = html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&gt;/g, '>').replace(/\s+/g, ' ');
    const items = block
      .split(/\n- /)
      .slice(1)
      .map((i: string) => i.split(/\n\s*\n/)[0]!.replace(/\s+/g, ' ').trim());
    expect(items.length).toBeGreaterThan(0);
    for (const i of items) expect(text).toContain(i);
  });
});
