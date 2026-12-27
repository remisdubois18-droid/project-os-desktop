/**
 * TABLEAU-BLANC TB-5 — « Tableau blanc » proposé dans « Nouveau schéma » (`kinds.ts`, `NewDiagramDialog.tsx`, passages
 * CH-276) : troisième choix, **après** « Procédure » (les e2e de SCHEMAS attendent « Carte d'idées » cochée par défaut) ;
 * libellé de sorte connu de l'éditeur ; la création envoie le tableau blanc vide du noyau (`emptyWhiteboard` : version 2,
 * aucun élément), jamais un schéma de carte ou de procédure. Le dialogue réel est joué par le moteur de crochets (TB-D13).
 */
import { describe, expect, it, vi } from 'vitest';
import { emptyDiagram, emptyWhiteboard } from '../../src/core/diagrams';
import { DIAGRAM_KIND_CHOICES, DIAGRAM_KIND_LABELS } from '../../src/renderer/features/diagrams/kinds';
import { elements, find, renderWith, type FakeHooks, type ReactNode } from '../fixtures/tableau-blanc/crochets';

const { fake, calls } = await vi.hoisted(async () => ({ fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks, calls: [] as { method: string; params: unknown }[] }));

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K) => ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[name] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect') };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: unknown) => {
    calls.push({ method, params });
    if (method === 'documents.readDiagramTemplate') return { content: emptyDiagram('procedure', 'Accueil') };
    return { item: { id: 'doc-9' } };
  },
}));
// Modèles du Studio (D-687) : une procédure.
vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: [{ id: 'm1', title: 'Accueil', kind: 'procedure' }] }) }));

const { NewDiagramDialog } = await import('../../src/renderer/features/diagrams/NewDiagramDialog');

describe('TB-5 — sorte « Tableau blanc »', () => {
  it('dernier choix, après « Organigramme » ; « Carte d’idées » reste le premier (choisi par défaut)', () => {
    expect(DIAGRAM_KIND_CHOICES.map((c) => c.kind)).toEqual(['mindmap', 'procedure', 'orgchart', 'whiteboard']);
    expect(DIAGRAM_KIND_CHOICES[3]!.label).toBe('Tableau blanc');
    expect(DIAGRAM_KIND_LABELS.whiteboard).toBe('Tableau blanc');
    expect(DIAGRAM_KIND_LABELS.mindmap).toBe('Carte d’idées');
  });

  it('créer un tableau blanc envoie le tableau blanc vide du noyau', async () => {
    fake.reset();
    calls.length = 0;
    let done: string | null = null;
    const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: { objectTypes: [{ key: 'doc', label: 'Document', traits: ['document'] }] } } } as never;
    const props = { ctx, onClose: () => undefined, onDone: (id: string) => void (done = id) };
    const render = () => renderWith(fake, NewDiagramDialog as unknown as (p: unknown) => ReactNode, props);
    let tree = render();
    const radios = elements(tree).filter((e) => e.props['name'] === 'diagrams-new-kind');
    expect(radios.map((r) => r.props['value'])).toEqual(['mindmap', 'procedure', 'orgchart', 'whiteboard']);
    expect(radios[0]!.props['checked']).toBe(true);
    (find(tree, 'id', 'diagrams-new-title').props.onChange as (e: unknown) => void)({ target: { value: '  Atelier du lundi  ' } });
    (radios[3]!.props.onChange as () => void)();
    tree = render();
    expect(elements(tree).find((e) => e.props['value'] === 'whiteboard')!.props['checked']).toBe(true);
    await (find(tree, 'id', 'diagrams-new').props.onSubmit as (e: unknown) => Promise<void>)({ preventDefault() {} });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.method).toBe('documents.createDiagram');
    expect(calls[0]!.params).toEqual({ projectId: 'p1', typeKey: 'doc', title: 'Atelier du lundi', content: emptyWhiteboard() });
    expect(done).toBe('doc-9');
  });

  it('une carte d’idées garde son contenu de départ (son titre comme idée centrale)', async () => {
    fake.reset();
    calls.length = 0;
    const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: { objectTypes: [{ key: 'doc', label: 'Document', traits: ['document'] }] } } } as never;
    const props = { ctx, onClose: () => undefined, onDone: () => undefined };
    const render = () => renderWith(fake, NewDiagramDialog as unknown as (p: unknown) => ReactNode, props);
    let tree = render();
    (find(tree, 'id', 'diagrams-new-title').props.onChange as (e: unknown) => void)({ target: { value: 'Carte' } });
    tree = render();
    await (find(tree, 'id', 'diagrams-new').props.onSubmit as (e: unknown) => Promise<void>)({ preventDefault() {} });
    expect((calls[0]!.params as { content: { kind: string; nodes: { label: string }[] } }).content).toMatchObject({ kind: 'mindmap', nodes: [{ label: 'Carte' }] });
  });

  it('un modèle du Studio n’est proposé que pour sa sorte, et son dessin part tel quel (D-688)', async () => {
    fake.reset();
    calls.length = 0;
    const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: { objectTypes: [{ key: 'doc', label: 'Document', traits: ['document'] }] } } } as never;
    const props = { ctx, onClose: () => undefined, onDone: () => undefined };
    const render = () => renderWith(fake, NewDiagramDialog as unknown as (p: unknown) => ReactNode, props);
    let tree = render();
    expect(elements(tree).some((e) => e.props['id'] === 'diagrams-new-template')).toBe(false);
    (find(tree, 'id', 'diagrams-new-title').props.onChange as (e: unknown) => void)({ target: { value: 'Guichet' } });
    (find(tree, 'value', 'procedure').props.onChange as () => void)();
    tree = render();
    (find(tree, 'id', 'diagrams-new-template').props.onChange as (e: unknown) => void)({ target: { value: 'modele:m1' } });
    tree = render();
    await (find(tree, 'id', 'diagrams-new').props.onSubmit as (e: unknown) => Promise<void>)({ preventDefault() {} });
    expect(calls.map((c) => c.method)).toEqual(['documents.readDiagramTemplate', 'documents.createDiagram']);
    expect(calls[1]!.params).toMatchObject({ title: 'Guichet', content: { kind: 'procedure', nodes: [{ label: 'Accueil' }] } });
  });
});
