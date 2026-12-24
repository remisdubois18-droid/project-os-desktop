/**
 * documents-12 (relecture d'ensemble de la version 2) : après « Ajouter une idée libre » (ou « Ajouter une étape libre »), le
 * libellé est prêt à être tapé, comme après « Ajouter une branche ». Le focus restait sur le bouton : chaque espace et Entrée
 * du nom tapé ajoutait une idée. Composant réel, joué sans navigateur par le petit moteur de crochets de la fixture.
 */
import { expect, it, vi } from 'vitest';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { elements, find, flush, keyEvent, renderWith, type FakeHooks, type ReactNode } from '../fixtures/tableau-blanc/crochets';

const { fake, world } = await vi.hoisted(async () => ({ fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks, world: { reading: null as unknown } }));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K, fallback: K | 'useLayoutEffect' = name) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[fallback] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useLayoutEffect: either('useEffect', 'useLayoutEffect') };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => world.reading }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({ ...(await orig<object>()), useDirtyGuard: () => undefined }));

const { DiagramEditor } = await import('../../src/renderer/features/diagrams/DiagramEditor');
const ctx = { project: { id: 'p1', name: 'Projet', status: 'active' }, items: [], method: { definition: { objectTypes: [], views: [] } } } as never;

it.each([
  { name: 'carte d’idées', content: sampleMindmap(), label: 'Idée libre' },
  { name: 'procédure', content: sampleProcedure(), label: 'Étape libre' },
])('$name : le libellé du nœud libre ajouté est sélectionné, prêt à être tapé ; Entrée le valide', async ({ content, label }) => {
  fake.reset();
  world.reading = { documentId: 'doc-1', versionId: 'v3', version: 3, latestVersion: 3, title: 'Schéma', content, outline: '' };
  let tree: ReactNode;
  let focused: string[] = [];
  /** Un rendu, puis ses effets ; le champ du libellé est branché à sa référence, comme le ferait la page. */
  const step = () => {
    tree = renderWith(fake, DiagramEditor as unknown as (p: unknown) => ReactNode, { ctx, documentId: 'doc-1', onClose: () => undefined });
    const field = elements(tree).find((e) => e.props['id'] === 'diagrams-node-label');
    if (field) (field.props['ref'] as { current: unknown }).current = { focus: () => focused.push(`focus ${String(field.props['value'])}`), select: () => focused.push('tout sélectionné') };
    flush(fake);
  };
  step();
  for (let k = 0; k < 20; k++) await Promise.resolve();
  step();
  focused = [];

  (find(tree, 'data-testid', 'diagram-add-free').props['onClick'] as () => void)();
  step();
  expect(focused).toEqual([`focus ${label}`, 'tout sélectionné']);

  // Ce qui est tapé va dans le libellé.
  (find(tree, 'id', 'diagrams-node-label').props['onChange'] as (e: unknown) => void)({ target: { value: 'Voir avec le bureau' } });
  step();
  (find(tree, 'id', 'diagrams-node-label').props['onKeyDown'] as (e: unknown) => void)(keyEvent('Enter', { tag: 'INPUT' }));
  step();
  const names = elements(tree).filter((e) => e.props['data-plan-node'] !== undefined);
  expect(names).toHaveLength(content.nodes.length + 1);
  expect(find(tree, 'id', 'diagrams-node-label').props['value']).toBe('Voir avec le bureau');
});
