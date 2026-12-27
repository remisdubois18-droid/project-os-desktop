/**
 * documents-10 (relecture d'ensemble de la version 2) : un geste fait pendant l'enregistrement d'un tableau blanc, d'une carte
 * d'idées ou d'une procédure n'est pas dans la version enregistrée. Il doit rester « modifié, non enregistré » : « Enregistrer »
 * actif, « Fermer » qui pose la question, enregistrement suivant depuis la nouvelle version. La fonction passée à la garde de
 * sortie (fermeture de la fenêtre, verrouillage) répond « non » tant qu'il reste quelque chose à enregistrer.
 * Composants réels, joués sans navigateur par le petit moteur de crochets de la fixture.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { whiteboardOutline, type DiagramModel } from '../../src/core/diagrams';
import { find, flush, keyEvent, renderWith, type FakeHooks, type ReactNode } from '../fixtures/tableau-blanc/crochets';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

interface Sent {
  params: { baseVersion: number; content: { nodes: { id: string; x: number; itemId?: string }[] } };
  done(): void;
  fail(): void;
}
const { fake, world } = await vi.hoisted(async () => ({
  fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks,
  world: { sent: [] as unknown[], reading: null as unknown, asked: 0, guard: null as { dirty: boolean; save: (() => Promise<boolean>) | undefined } | null },
}));
const sent = () => world.sent as Sent[];

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K, fallback: K | 'useLayoutEffect' = name) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[fallback] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useLayoutEffect: either('useEffect', 'useLayoutEffect') };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (method: string, params: { baseVersion: number }) => {
    if (method === 'documents.readDiagram') return Promise.resolve(world.reading);
    if (method !== 'documents.saveDiagramVersion') throw new Error(`Appel inattendu : ${method}`);
    // La réponse attend que l'essai la donne : le geste se fait entre l'envoi et elle.
    return new Promise((resolve, reject) => {
      world.sent.push({ params, done: () => resolve({ item: { id: 'doc-1', title: 'Atelier' }, versions: [{ version: params.baseVersion }, { version: params.baseVersion + 1 }] }), fail: () => reject(new Error('disque plein')) });
    });
  },
}));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({ ...(await orig<object>()), useDirtyGuard: (dirty: boolean | (() => boolean), save: () => Promise<boolean>) => void (world.guard = { get dirty() { return typeof dirty === 'function' ? dirty() : dirty; }, save }) }));
vi.mock('../../src/renderer/components/confirm-dialog', async (orig) => ({ ...(await orig<object>()), askConfirm: () => Promise.resolve(void (world.asked += 1)).then(() => false) }));

const { default: WhiteboardEditor } = await import('../../src/renderer/features/diagrams/WhiteboardEditor');
const { DiagramEditor } = await import('../../src/renderer/features/diagrams/DiagramEditor');
import type { EditorExtras } from '../../src/renderer/features/diagrams/DiagramEditor';

type BranchAction = Parameters<NonNullable<EditorExtras['nodeActions']>>[0];
const ctx = { project: { id: 'p1', name: 'Projet', status: 'active' }, items: [], method: { definition: { objectTypes: [], views: [] } } } as never;
const settle = async () => {
  for (let k = 0; k < 20; k++) await Promise.resolve();
};

async function mount(kind: 'whiteboard' | 'mindmap' | 'procedure') {
  const content = kind === 'whiteboard' ? sampleWhiteboard() : kind === 'mindmap' ? sampleMindmap() : sampleProcedure();
  const read = { documentId: 'doc-1', versionId: 'v3', version: 3, latestVersion: 3, title: 'Atelier', content, outline: kind === 'whiteboard' ? whiteboardOutline(sampleWhiteboard()) : '' };
  world.reading = read;
  const state = { closed: 0, branch: null as BranchAction | null };
  const onClose = () => void (state.closed += 1);
  const extras: EditorExtras = { nodeActions: (p) => ((state.branch = p), null) };
  const component = (kind === 'whiteboard' ? WhiteboardEditor : DiagramEditor) as unknown as (p: unknown) => ReactNode;
  const props = kind === 'whiteboard' ? { ctx, documentId: 'doc-1', opened: { read, skipped: [], newerFormat: null, mayWrite: true }, onClose, message: '', announce: () => undefined } : { ctx, documentId: 'doc-1', onClose, extras };
  const testId = kind === 'whiteboard' ? 'whiteboard-editor' : 'diagram-editor';
  let tree = renderWith(fake, component, props);
  const step = async () => {
    flush(fake);
    await settle();
    tree = renderWith(fake, component, props);
    flush(fake);
    tree = renderWith(fake, component, props);
  };
  await step();
  const root = () => find(tree, 'data-testid', testId).props;
  return {
    state,
    step,
    root,
    prop: (id: string, name: string) => find(tree, 'data-testid', id).props[name],
    press: async (key: string, mods: Parameters<typeof keyEvent>[1] = {}) => {
      (root()['onKeyDown'] as (e: unknown) => void)(keyEvent(key, mods));
      await step();
    },
    click: async (id: string) => {
      (find(tree, 'data-testid', id).props['onClick'] as () => void)();
      await step();
    },
    choose: async (id: string) => {
      (find(tree, 'data-plan-node', id).props['onClick'] as (e: unknown) => void)({ ctrlKey: false, metaKey: false });
      await step();
    },
  };
}

/** Deux éléments de chaque modèle : le premier bouge avant l'enregistrement, le second pendant. */
const CASES = [
  { kind: 'whiteboard', first: 'e1', second: 'e4' },
  { kind: 'mindmap', first: 'n2', second: 'n4' },
  { kind: 'procedure', first: 's2', second: 's4' },
] as const;

beforeEach(() => {
  fake.reset();
  world.sent = [];
  world.asked = 0;
  world.guard = null;
});

describe.each(CASES)('documents-10 : geste pendant l’enregistrement ($kind)', ({ kind, first, second }) => {
  it('reste « modifié » : « Enregistrer » actif, « Fermer » demande, l’enregistrement suivant part de la nouvelle version', async () => {
    const ed = await mount(kind);
    await ed.choose(first);
    await ed.press('ArrowRight', { alt: true });
    await ed.press('s', { ctrl: true });
    expect(sent()).toHaveLength(1);
    await ed.choose(second);
    await ed.press('Delete');
    sent()[0]!.done();
    await ed.step();

    expect(sent()[0]!.params.content.nodes.some((n) => n.id === second)).toBe(true);
    expect(ed.root()['data-version']).toBe(4);
    expect(ed.root()['data-dirty']).toBe('true');
    expect(world.guard!.dirty).toBe(true);
    expect(ed.prop('diagram-save', 'disabled')).toBe(false);
    await ed.click('diagram-close');
    expect(world.asked).toBe(1);
    expect(ed.state.closed).toBe(0);

    await ed.press('s', { ctrl: true });
    expect(sent()[1]!.params.baseVersion).toBe(4);
    expect(sent()[1]!.params.content.nodes.some((n) => n.id === second)).toBe(false);
    sent()[1]!.done();
    await ed.step();
    expect(ed.root()['data-version']).toBe(5);
    expect(ed.root()['data-dirty']).toBe('false');
    expect(ed.prop('diagram-save', 'disabled')).toBe(true);
    await ed.click('diagram-close');
    expect(world.asked).toBe(1);
    expect(ed.state.closed).toBe(1);
  });

  it('garde de sortie et verrouillage : « non » tant qu’il reste un geste à enregistrer, « oui » quand tout l’est', async () => {
    const ed = await mount(kind);
    await ed.choose(first);
    await ed.press('ArrowRight', { alt: true });
    const answer = world.guard!.save!();
    await ed.step();
    await ed.choose(second);
    await ed.press('ArrowRight', { alt: true });
    sent()[0]!.done();
    await expect(answer).resolves.toBe(false);
    await ed.step();
    expect(world.guard!.dirty).toBe(true);

    const again = world.guard!.save!();
    await ed.step();
    sent()[1]!.done();
    await expect(again).resolves.toBe(true);
    await ed.step();
    expect(world.guard!.dirty).toBe(false);
  });

  it('un texte en cours de saisie, fondu par l’enregistrement lui-même, ne compte pas comme un geste de plus', async () => {
    const ed = await mount(kind);
    await ed.choose(first);
    const id = kind === 'whiteboard' ? 'whiteboard-element-text' : 'diagrams-node-label';
    (find(renderNow(ed), 'id', id).props['onChange'] as (e: unknown) => void)({ target: { value: 'Nouveau nom' } });
    await ed.step();
    // Aucun rendu entre le texte fondu et la réponse : la garde appelle hors d'un geste.
    const answer = world.guard!.save!();
    sent()[0]!.done();
    await expect(answer).resolves.toBe(true);
    await ed.step();
    expect(ed.root()['data-dirty']).toBe('false');
  });

  it('enregistrement refusé : tout reste « modifié », version de base inchangée', async () => {
    const ed = await mount(kind);
    await ed.choose(first);
    await ed.press('ArrowRight', { alt: true });
    const answer = world.guard!.save!();
    sent()[0]!.fail();
    await expect(answer).resolves.toBe(false);
    await ed.step();
    expect(ed.root()['data-dirty']).toBe('true');
    expect(ed.root()['data-version']).toBe(3);
  });
});

/** Arbre du dernier rendu. */
const renderNow = (ed: Awaited<ReturnType<typeof mount>>): ReactNode => ({ type: 'div', props: ed.root() });

describe('documents-10 : « Créer une tâche depuis cette branche » enregistre aussi le schéma', () => {
  const linked = (m: DiagramModel): DiagramModel => ({ ...m, nodes: m.nodes.map((n) => (n.id === 'n2' ? { ...n, itemId: 'tache-0009' } : n)) });

  it('un geste fait pendant la création reste à l’écran et « modifié » ; seul le lien créé est repris', async () => {
    const ed = await mount('mindmap');
    await ed.choose('n2');
    const branch = ed.state.branch!;
    const base = branch.current()!;
    await ed.choose('n4');
    await ed.press('Delete');
    branch.saved(linked(base), 4, 'v4', base);
    await ed.step();
    expect(ed.root()['data-version']).toBe(4);
    expect(ed.root()['data-dirty']).toBe('true');
    await ed.press('s', { ctrl: true });
    const { baseVersion, content } = sent()[0]!.params;
    expect(baseVersion).toBe(4);
    expect(content.nodes.map((n) => n.id)).toEqual(['n1', 'n2', 'n3']);
    expect(content.nodes[1]!.itemId).toBe('tache-0009');
  });

  it('aucun geste entre-temps : le schéma enregistré est celui de l’écran', async () => {
    const ed = await mount('mindmap');
    await ed.choose('n2');
    const branch = ed.state.branch!;
    const base = branch.current()!;
    branch.saved(linked(base), 4, 'v4', base);
    await ed.step();
    expect(ed.root()['data-version']).toBe(4);
    expect(ed.root()['data-dirty']).toBe('false');
  });
});
