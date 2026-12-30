/**
 * Relecture, défaut G-planning-2 (UC-16) : au Calendrier, en semaine, la pastille au bout d'une barre écrivait « 2 jours de retard » et le titre sur deux
 * lignes dans 24 px de haut, donc coupés. `calendar-frise.css` les garde sur une ligne, mais une règle de `outils.css`, couche qui passe devant,
 * remettait le retour à la ligne à toutes les pastilles de la semaine. Même faute le lundi, en mois aussi : la pastille d'une barre commencée la
 * semaine d'avant prenait plusieurs lignes et décalait les autres barres. Les feuilles sont lues telles qu'écrites, sans navigateur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { action, cell, context, def } from '../helpers/vues-planning';

vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: null, error: null, loading: false, failed: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/views/use-project-calendars', () => ({ DAYS_UNREAD: '', useProjectCalendars: () => ({ calendars: null, failed: false }) }));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _view: unknown, items: Item[]) => ({ kept: items, hidden: 0, archived: 0, active: false, allowed: items, viewEmpties: () => false, frameProps: {}, labels: {}, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] } }),
}));
let mode = 'week';
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [{ mode, anchor: '2027-01-08' }, () => undefined] }));
const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 9, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };
const read = (f: string) => fs.readFileSync(`src/renderer/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('les feuilles', () => {
  it('une pastille sur la ligne d’une barre tient en 24 px, sur une ligne, et son titre finit par « … »', () => {
    const frise = read('features/projects/views/calendar-frise.css');
    expect(frise).toMatch(/li\.is-lane > \.calendar-chip \{[^}]*height: 24px;[^}]*white-space: nowrap;/);
    expect(frise).toMatch(/li\.is-lane \.calendar-chip-title \{ overflow: hidden; text-overflow: ellipsis; \}/);
  });
  it('en semaine, seules les autres pastilles vont à la ligne', () => {
    // Couche « accessibilite » : devant celle de l'écran, quels que soient les sélecteurs.
    const front = ['accessibilite.css', 'cadre.css', 'outils.css', 'reglages.css'].map(read).join('\n');
    const wrapping = [...front.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /white-space\s*:/.test(m[2]!)).flatMap((m) => m[1]!.split(',').map((s) => s.trim()));
    expect(wrapping.filter((s) => s.includes('.calendar-chip'))).toEqual(['.calendar-week-grid li:not(.is-lane) > .calendar-chip']);
  });
});

describe('l’écran, en semaine et en mois', () => {
  const items = [
    action('A-1', '2027-01-04', '2027-01-07', { state: 'en_cours' }),
    action('A-2', '2026-12-30', '2027-01-04', { state: 'en_cours' }),
    action('A-3', null, '2027-01-04', { state: 'en_cours' }),
  ];
  const chip = (html: string, iso: string, ref: string) => cell(html, iso).split('<li').find((l) => l.includes(`data-item-ref="${ref}"`))!;

  it('la pastille au bout d’une barre est sur une ligne, le lundi aussi ; celle d’un seul jour garde sa hauteur', () => {
    for (mode of ['week', 'month']) {
      const html = renderToStaticMarkup(createElement(CalendarView, { view: def.views.find((v) => v.kind === 'calendar')!, ctx: context(items) }));
      expect(chip(html, '2027-01-07', 'A-1'), mode).toContain('class="is-lane is-lane-end"');
      expect(chip(html, '2027-01-07', 'A-1'), mode).toContain('2 jours de retard');
      // Barre commencée la semaine d'avant : sa ligne, avec son bord gauche et son titre, qui n'est écrit nulle part ailleurs cette semaine.
      expect(chip(html, '2027-01-04', 'A-2'), mode).toContain('class="is-lane"');
      expect(chip(html, '2027-01-04', 'A-3'), mode).not.toContain('is-lane');
    }
  });
});
