/**
 * Tests de l'interface sans navigateur (`tests/unit-web/` : typés avec la configuration de l'interface, exécutés par
 * Vitest et rendus par `react-dom/server`).
 * Pré-câblage P3-7 (panneaux de module, `ui.panel` des extensions) : contexte minimal, ordre, rien tant que le compte
 * actif est inconnu, clé liée au compte.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ModulePanelList } from '../../src/renderer/features/projects/module-panel-list';
import type { ModulePanel, ModulePanelContext } from '../../src/renderer/features/types';

const ctx: ModulePanelContext = { placement: 'project', projectId: 'p1', openItem: () => undefined };

function panel(key: string, seen?: ModulePanelContext[]): ModulePanel {
  return {
    key,
    order: 0,
    placements: ['project'],
    render: (c) => {
      seen?.push(c);
      return createElement('p', { 'data-panel': key }, `panneau ${key}`);
    },
  };
}

describe('panneaux de module (P3-7)', () => {
  it('ne rend rien sans panneau ou tant que le compte actif est inconnu', () => {
    expect(renderToStaticMarkup(createElement(ModulePanelList, { accountKey: 'local', ctx, panels: [] }))).toBe('');
    expect(renderToStaticMarkup(createElement(ModulePanelList, { accountKey: null, ctx, panels: [panel('a')] }))).toBe('');
  });

  it('rend les panneaux dans l’ordre donné, dans une section de l’emplacement', () => {
    const html = renderToStaticMarkup(createElement(ModulePanelList, { accountKey: 'account:x', ctx, panels: [panel('a'), panel('b')] }));
    expect(html).toContain('data-module-panels="project"');
    expect(html.indexOf('data-panel="a"')).toBeLessThan(html.indexOf('data-panel="b"'));
  });

  it('transmet un contexte minimal : emplacement, projet et navigation seulement', () => {
    const seen: ModulePanelContext[] = [];
    renderToStaticMarkup(createElement(ModulePanelList, { accountKey: 'local', ctx, panels: [panel('a', seen)] }));
    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0]!).sort()).toEqual(['openItem', 'placement', 'projectId']);
    expect(seen[0]!.projectId).toBe('p1');
  });

  it('échappe le texte fourni par un panneau (aucun HTML interprété)', () => {
    const hostile: ModulePanel = { key: 'h', order: 0, placements: ['workspace'], render: () => createElement('p', null, '<img src=x onerror=alert(1)>') };
    const html = renderToStaticMarkup(createElement(ModulePanelList, { accountKey: 'local', ctx: { ...ctx, placement: 'workspace', projectId: null }, panels: [hostile] }));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});
