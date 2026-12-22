/**
 * CH-72 tranche B.3 — UI-12 « Petite fenêtre et zoom » (cahier §3, recette R14) : contrôle statique de
 * `src/renderer/styles.css` et du repli du menu dans `WorkspaceLayout.tsx` (convention
 * `tests/unit/ui-charte-contrastes.test.ts`). Vérifié : menu repliable sous ~720 px (bouton « Menu », voile, media
 * query), tableaux en deux dimensions avec repères conservés (en-tête et première colonne `sticky`), calendrier
 * défilant dans son cadre, cibles ≥ 24 × 24 px avec confort ~36 px, en-têtes/commandes/formulaires qui passent à
 * la ligne ou en colonne, boîte de dialogue utile en fenêtre courte, et le repli par Échap avec retour de focus.
 *
 * Limites honnêtes (cahier UI-12 : « aucune conformité complète revendiquée ») : le rendu réel à 1366×768,
 * 1920×1080, échelle 150 %, zoom 200 % et le reflow à 320 px ne sont pas mesurés par cet essai statique.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../../src/renderer/styles.css'), 'utf8');
const layoutSource = readFileSync(join(__dirname, '../../src/renderer/shell/WorkspaceLayout.tsx'), 'utf8');

/** Bloc `@media` contenant `marker`, jusqu'à son accolade fermante. */
function mediaBlock(marker: string): string {
  const i = css.indexOf(marker);
  if (i < 0) return '';
  const slice = css.slice(i);
  const open = slice.indexOf('{');
  let depth = 0;
  for (let j = open; j < slice.length; j++) {
    if (slice[j] === '{') depth++;
    if (slice[j] === '}') depth--;
    if (depth === 0) return slice.slice(0, j + 1);
  }
  return slice;
}

describe('UI-12 — menu repliable au clavier', () => {
  it('les styles du repli n’existent que sous ~720 px : barre fixe, voile, bouton visible et ciblé', () => {
    // Le bouton « Menu » est montré à toute largeur depuis ERG-04 (accessibilite.css) ; le voile reste propre à la petite fenêtre.
    expect(css).toContain('.nav-toggle, .nav-scrim { display: none; }');
    const narrow = mediaBlock('@media (max-width: 720px)');
    expect(narrow).toContain('.layout { grid-template-columns: 1fr; }');
    expect(narrow).toContain('.sidebar');
    expect(narrow).toContain('position: fixed');
    expect(narrow).toContain('visibility: hidden');
    expect(narrow).toContain('.layout.nav-open .sidebar');
    expect(narrow).toContain('.layout.nav-open .nav-scrim');
    expect(narrow).toContain('.nav-toggle');
    expect(narrow).toContain('position: sticky');
    expect(narrow).toContain('min-height: 36px');
  });

  it('WorkspaceLayout câble le repli : état nav-open, Échap, focus rendu au bouton, voile et navigation referment', () => {
    expect(layoutSource).toContain("navOpen ? 'layout nav-open' : 'layout'");
    expect(layoutSource).toContain("e.key !== 'Escape' || !navOpenRef.current"); // D-348 : écouteur du DOM (le menu du projet est posé par un portail)
    expect(layoutSource).toContain('navToggleRef.current?.focus()');
    expect(layoutSource).toContain('aria-controls="workspace-menu"');
    expect(layoutSource).toContain('aria-expanded={menuVisible}'); // ERG-04 : montré à côté de la page, ou ouvert par-dessus en petite fenêtre
    expect(layoutSource).toContain('id="workspace-menu"');
    expect(layoutSource).toContain('nav-scrim');
    expect(layoutSource).toContain('setNavOpen(false)');
    // Focus déplacé dans le menu à l'ouverture.
    expect(layoutSource).toContain("querySelector<HTMLElement>('.nav-item')?.focus()");
    expect(layoutSource).not.toContain('localStorage');
  });
});

describe('UI-12 — tableaux en deux dimensions avec repères conservés', () => {
  it('le cadre du tableau défile dans les deux dimensions, en-tête et première colonne fixes', () => {
    expect(css).toMatch(/\.table-wrap \{[^}]*overflow: auto[^}]*max-height: 78vh/);
    expect(css).toContain('.table-wrap .table thead th { position: sticky; top: 0;');
    expect(css).toContain('.table-wrap .table thead th:first-child { z-index: 3; }');
    expect(css).toContain('.table-wrap .table tr > :first-child { position: sticky; left: 0;');
    // La cellule fixe garde une couleur opaque (celle de sa ligne : survol, sélection, dérogation).
    expect(css).toContain('.table-wrap .table tr > td:first-child { background: inherit; }');
    expect(css).toContain('.table-wrap .table tbody tr { background: var(--surface); }');
    expect(css).toContain('.table-wrap .table tbody tr:hover');
  });

  it('le calendrier défile dans son cadre plutôt que d’écraser les jours', () => {
    expect(css).toContain('.calendar-wrap { overflow-x: auto; }');
    expect(css).toMatch(/\.calendar-grid \{[^}]*min-width: 560px/);
    // La grille est bien rangée dans son cadre défilant (la barre d'outils ne défile pas avec).
    const view = readFileSync(join(__dirname, '../../src/renderer/features/projects/views/CalendarView.tsx'), 'utf8');
    expect(view).toContain('className="calendar-wrap"');
  });
});

describe('UI-12 — cibles et reflow', () => {
  it('cibles d’au moins 24 × 24 px ; confort ~36 px sur les commandes courantes', () => {
    expect(css).toContain('.btn { min-height: 36px; }');
    expect(css).toContain('.btn-sm { min-height: 24px; }');
    expect(css).toContain('.modal-close, .toast-close { min-width: 24px; min-height: 24px; }');
    expect(css).toContain('.th-sort { min-height: 24px; }');
    expect(css).toContain('.checkbox { min-height: 24px; }');
    expect(css).toContain('.calendar-chip { min-height: 24px;');
    expect(css).toContain('.timeline-bar { min-height: 24px;');
    expect(css).toMatch(/input:not\(\[type='checkbox'\]\):not\(\[type='radio'\]\), select \{ min-height: 36px/);
  });

  it('en-têtes, commandes et formulaires passent à la ligne ou en colonne plutôt que de déborder', () => {
    expect(css).toMatch(/\.page-header,[\s\S]*?\.modal-footer \{ flex-wrap: wrap; \}/);
    expect(css).toMatch(/\.tabs \{[^}]*flex-wrap: wrap/);
    const small = mediaBlock('@media (max-width: 640px)');
    expect(small).toContain('.form-grid { grid-template-columns: 1fr; }');
    expect(small).toContain('.menu-entry-edit');
    // Un champ « pleine ligne » le reste quel que soit le nombre de colonnes.
    expect(css).toContain('.span-2 { grid-column: 1 / -1; }');
    // Grilles fluides : jamais de débordement quand le conteneur rétrécit.
    expect(css).toContain('minmax(min(280px, 100%), 1fr)');
    expect(css).toContain('minmax(min(200px, 100%), 1fr)');
    // Titres longs coupés proprement plutôt que débordants.
    expect(css).toContain('overflow-wrap: anywhere');
  });

  it('fenêtre courte ou largeur réduite : dialogue et notifications restent atteignables', () => {
    const short = mediaBlock('@media (max-height: 560px)');
    expect(short).toContain('.modal { max-height: calc(100vh - 24px); }');
    const small = mediaBlock('@media (max-width: 480px)');
    expect(small).toContain('.toasts { left: 16px; }');
    expect(small).toContain('.modal-backdrop');
  });
});
