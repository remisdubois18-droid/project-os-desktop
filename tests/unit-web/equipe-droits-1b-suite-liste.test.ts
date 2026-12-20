/**
 * EQUIPE-DROITS, étape 1b-suite, point 3 (1b-R1-D5 (1), suite de la décision (f) ; UC-08, UC-16) — le nombre dit au-dessus de la vue Liste :
 * « N éléments » pour qui lit chaque élément du projet, « N éléments que vous lisez » sinon, rien tant que l'aide n'est pas lue, texte de la
 * copie reçue inchangé. Rendu statique de la vraie `ListView` (`react-dom/server`, sans DOM) : l'aide commune et les lectures de l'écran
 * (options, filtre, colonnes de module, actions) sont données. L'aide elle-même est essayée contre le vrai serveur
 * (`tests/integration/equipe-droits-1b-r1-ecrans.test.ts`) ; le parcours réel par `tests/e2e/equipe-droits-1b-suite-lecteur-partiel.spec.ts`.
 * Prénoms : Wil (lit 2 éléments sur 3), Léa (lit tout).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import listSource from '../../src/renderer/features/projects/views/ListView.tsx?raw';

const aide = vi.hoisted(() => ({ value: null as boolean | null, asked: [] as { id: string; copy?: true | undefined }[] }));

vi.mock('../../src/renderer/features/projects/reads-each-item', async (original) => ({
  ...(await original<typeof import('../../src/renderer/features/projects/reads-each-item')>()),
  useReadsEachItem: (project: { id: string; copy?: true | undefined }) => (aide.asked.push(project), aide.value),
}));
vi.mock('../../src/renderer/features/projects/projectNavAdapter', () => ({
  useViewTableOptions: () => ({ options: { query: '', hideClosed: false, sort: { key: 'ref', dir: 1 } }, set: () => undefined, resetNote: null }),
}));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _types: unknown, rows: unknown[]) => ({ kept: rows, active: false, archived: 0, labels: { limited: false, state: null }, frameProps: {}, barProps: {} }),
}));
vi.mock('../../src/renderer/features/projects/views/module-columns', () => ({ useModuleColumnValues: () => ({ data: undefined, error: null }), ModuleCellView: () => null }));
// Statut cliquable (PAR-06, chantier D5) : essayé à part (`d5-fiche-element.test.ts`).
vi.mock('../../src/renderer/features/projects/ListStateCell', () => ({ ListStateCell: () => null }));
vi.mock('../../src/renderer/features/projects/views/view-actions', () => ({ ViewActions: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
// F1 (D-384) : la barre du filtre porte la recherche et le compte de la Liste (prop `inline`) ; la maquette les rend.
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: ({ inline }: { inline?: unknown }) => inline ?? null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));

const { ListView } = await import('../../src/renderer/features/projects/views/ListView');

const def = {
  name: 'Essai',
  objectTypes: [{ key: 'action', label: 'Action', refPrefix: 'A', fields: [], traits: [] }],
  workflows: [],
  phases: [],
  views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action'] }],
};
const item = (n: number) => ({ id: `i${n}`, projectId: 'p1', typeKey: 'action', ref: `A-${n}`, title: `Élément ${n}`, state: null, fields: {}, rank: `r${n}`, deletedAt: null, rev: 1 });
const render = (count: number, copy = false): string => {
  const ctx = { project: { id: 'p1', name: 'Travaux', status: 'active', ...(copy ? { copy: true } : {}) }, method: { definition: def }, items: Array.from({ length: count }, (_, k) => item(k + 1)), openItem: () => undefined };
  return renderToStaticMarkup(createElement(ListView, { view: def.views[0], ctx } as never));
};
/** Texte du nombre, dans la barre d'outils de la liste. */
const countOf = (html: string): string => /<span class="muted small"[^>]*data-testid="list-item-count"[^>]*>([^<]*)<\/span>/.exec(html)?.[1] ?? 'ABSENT';

beforeEach(() => {
  aide.value = null;
  aide.asked.length = 0;
});

describe('1b-suite, point 3 : nombre d’éléments de la vue Liste', () => {
  it('Wil, qui lit 2 éléments sur 3 : « 2 éléments que vous lisez »', () => {
    aide.value = false;
    const html = render(2);
    expect(countOf(html)).toBe('2 éléments que vous lisez');
    expect(html).toContain('Élément 2');
  });

  it('Léa, qui lit tout, et le poste seul (l’aide répond oui) : « 3 éléments », sans mention', () => {
    aide.value = true;
    const html = render(3);
    expect(countOf(html)).toBe('3 éléments');
    expect(html).not.toContain('que vous lisez');
    expect(countOf(render(1))).toBe('1 élément');
    expect(countOf(render(0))).toBe('Aucun élément');
  });

  it('avant la lecture de l’aide : aucun nombre (ni « 3 éléments », ni la mention)', () => {
    const html = render(3);
    expect(countOf(html)).toBe('');
    expect(html).not.toMatch(/\d+ éléments?(?! \d)/);
    expect(html).not.toContain('que vous lisez');
  });

  it('copie reçue : le texte de la copie, inchangé, quelle que soit la réponse de l’aide', () => {
    const texts = [null, false, true].map((v) => ((aide.value = v), countOf(render(2, true))));
    expect(texts).toEqual(Array(3).fill('2 éléments visibles dans votre périmètre'));
  });

  it('l’aide est demandée pour le projet de la vue ; la Liste n’ajoute aucun appel direct', () => {
    aide.value = true;
    render(3);
    expect(aide.asked).toEqual([expect.objectContaining({ id: 'p1' })]);
    expect(listSource).toContain('const readsEach = useReadsEachItem(ctx.project);');
    expect(listSource).not.toMatch(/(?<![.\w])call\(/);
  });
});
