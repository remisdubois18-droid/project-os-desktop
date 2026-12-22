/**
 * CH-72 tranche B.3 — UI-12 « Petite fenêtre et zoom » (cahier §3, recette R14) : le cadre de l'espace porte un
 * menu repliable utilisable au clavier. Rendu statique par `react-dom/server` (convention des essais `ux-*`) :
 * le bouton « Menu » (`nav-toggle`) est rattaché à la barre par `aria-controls`/`aria-expanded`, le voile
 * (`nav-scrim`) est nommé et hors tabulation, le repli par Échap et le retour de focus sont câblés dans
 * `WorkspaceLayout`. Les règles CSS du repli (media queries, zones défilantes, cibles) sont vérifiées par
 * `tests/unit/ui-petite-fenetre-css.test.ts`.
 *
 * Limites honnêtes : l'interaction réelle (ouvrir, Échap, focus), le rendu à 1366×768 / zoom 200 % et le reflow
 * à 320 px ne sont pas joués ici — recette R14 ou e2e ultérieur. Aucune conformité WCAG 1.4.10 complète n'est
 * revendiquée (cahier UI-12).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { WorkspaceInfo } from '../../src/core/contracts/entities';

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return { ...actual, call: vi.fn(async () => ({})), onAppEvent: () => () => undefined };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { WorkspaceLayout } = await import('../../src/renderer/shell/WorkspaceLayout');

const workspace: WorkspaceInfo = {
  id: 'w-test',
  name: 'Espace test',
  directory: 'C:\\espaces\\test',
  formatVersion: 1,
  createdAt: '2026-10-12T00:00:00Z',
  modules: [],
  networkShare: false,
};

describe('UI-12 — menu repliable au clavier', () => {
  it('le bouton « Menu » pilote la barre latérale ; voile nommé, menu replié au départ', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(WorkspaceLayout, { workspace })));
    expect(html).toContain('class="nav-toggle"');
    // Sans fenêtre mesurable, la règle de la grande fenêtre s'applique : menu montré à côté de la page (ERG-04), non déplié par-dessus.
    expect(html).toMatch(/class="nav-toggle" aria-expanded="true"/);
    expect(html).not.toContain('nav-hidden');
    expect(html).toContain('aria-controls="workspace-menu"');
    expect(html).toContain('id="workspace-menu"');
    expect(html).toContain('class="nav-scrim"');
    expect(html).toContain('aria-label="Fermer le menu"');
    expect(html).toContain('tabindex="-1"');
    // Menu replié au départ : la classe d'ouverture est absente.
    expect(html).toContain('class="layout"');
    expect(html).not.toContain('layout nav-open');
    // Barre latérale et contenu toujours rendus.
    expect(html).toContain('class="sidebar"');
    expect(html).toContain('class="content"');
  });
});
