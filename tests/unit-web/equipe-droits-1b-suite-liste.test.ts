/**
 * Nombre dit au-dessus de la vue Liste : « N éléments », texte propre à la copie reçue. Rendu statique de la vraie `ListView`
 * (`react-dom/server`, sans DOM) ; les lectures de l'écran (options, filtre, colonnes de module, actions) sont données.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import listSource from '../../src/renderer/features/projects/views/ListView.tsx?raw';

vi.mock('../../src/renderer/features/projects/projectNavAdapter', () => ({
  useViewTableOptions: () => ({ options: { query: '', hideClosed: false, sort: { key: 'ref', dir: 1 } }, set: () => undefined, resetNote: null }),
}));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _types: unknown, rows: unknown[]) => ({ kept: rows, active: false, allowed: [], viewEmpties: () => false, archived: 0, datePassed: new Set(), labels: { state: null }, frameProps: {}, barProps: { filter: { text: '', labelIds: [], noLabel: false, people: [], noPerson: false, due: [], done: 'all', mine: false } }, colors: { of: () => undefined, byId: new Map(), legend: [] } }),
}));
vi.mock('../../src/renderer/features/projects/views/module-columns', () => ({ useModuleColumnValues: () => ({ data: undefined, error: null }), ModuleCellView: () => null }));
vi.mock('../../src/renderer/features/projects/views/view-actions', () => ({ ViewActions: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
// F1 (D-384) : la barre du filtre porte la recherche et le compte de la Liste (prop `inline`) ; la maquette les rend.
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: ({ inline }: { inline?: unknown }) => inline ?? null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ListView } = await import('../../src/renderer/features/projects/views/ListView');

const def = {
  name: 'Essai',
  objectTypes: [{ key: 'action', label: 'Action', refPrefix: 'A', fields: [], traits: [] }],
  workflows: [],
  phases: [],
  views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action'] }],
};
const item = (n: number) => ({ id: `i${n}`, projectId: 'p1', typeKey: 'action', ref: `A-${n}`, title: `Élément ${n}`, state: null, fields: {}, rank: `r${n}`, deletedAt: null, rev: 1 });
const render = (count: number, copy = false, others = 1): string => {
  const ctx = { project: { id: 'p1', name: 'Travaux', status: 'active', ...(copy ? { copy: true } : {}) }, method: { definition: def }, items: [...Array.from({ length: count }, (_, k) => item(k + 1)), ...Array.from({ length: others }, (_, k) => ({ ...item(100 + k), typeKey: 'jalon' }))], openItem: () => undefined };
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(ListView, { view: def.views[0], ctx } as never)));
};
/** Texte du nombre, dans la barre d'outils de la liste. */
const countOf = (html: string): string => /<span class="muted small"[^>]*data-testid="list-item-count"[^>]*>([^<]*)<\/span>/.exec(html)?.[1] ?? 'ABSENT';

describe('nombre d’éléments de la vue Liste', () => {

  it('projet : « 3 éléments », « 1 élément », « Aucun élément »', () => {
    const html = render(3);
    expect(countOf(html)).toBe('3 éléments');
    expect(html).not.toContain('que vous lisez');
    expect(countOf(render(1))).toBe('1 élément');
    expect(countOf(render(0))).toBe('Aucun élément');
    // Le même nombre que celui du projet, déjà écrit sous son nom : pas répété.
    expect(countOf(render(3, false, 0))).toBe('ABSENT');
  });

  it('copie reçue : le texte de la copie', () => {
    expect(countOf(render(2, true))).toBe('2 éléments visibles dans votre périmètre');
  });

  it('la Liste n’ajoute aucun appel direct', () => {
    expect(listSource).not.toMatch(/(?<![.\w])call\(/);
  });
});
