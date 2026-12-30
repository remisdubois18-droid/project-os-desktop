/**
 * TABLEAU-BLANC TB-5 — éditeur du tableau blanc (`features/diagrams/WhiteboardEditor.tsx`), joué sans navigateur par le petit
 * moteur de crochets de la fixture (TB-D13) : le composant réel reçoit la lecture déjà faite par l'éditeur des schémas,
 * montre la barre, les outils, le plan textuel toujours présent, la zone `aria-live` ; les gestes au clavier (Alt + N puis
 * choix, F2, Alt + L, Alt + flèches, Suppr, Ctrl + Z, Ctrl + S) passent par les opérations pures revalidées par le noyau ;
 * enregistrer fait une nouvelle version (`baseVersion`) ; lecture seule sans droit ; exports sans `.vsdx` (TB-D15). Le crayon
 * n'a pas d'équivalent au clavier et l'écran le dit. Le geste réel à la souris est éprouvé par l'e2e de TB-5.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { whiteboardOutline, type WhiteboardModel } from '../../src/core/diagrams';
import { elements, find, flush, has, keyEvent, renderWith, type FakeHooks, type ReactNode } from '../fixtures/tableau-blanc/crochets';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const { fake, calls } = await vi.hoisted(async () => ({ fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks, calls: [] as { method: string; params: unknown }[] }));

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K, fallback: K | 'useLayoutEffect' = name) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[fallback] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useLayoutEffect: either('useEffect', 'useLayoutEffect') };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: unknown) => {
    calls.push({ method, params });
    if (method === 'documents.saveDiagramVersion') return { item: { id: 'doc-1', title: 'Tableau de l’atelier' }, versions: [{ version: 3 }, { version: 4 }] };
    throw new Error(`Appel inattendu : ${method}`);
  },
}));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({ ...(await orig<object>()), useDirtyGuard: () => undefined }));

const { ExportActions } = await import('../../src/renderer/features/diagrams/ExportActions');
const { default: WhiteboardEditor } = await import('../../src/renderer/features/diagrams/WhiteboardEditor');

const ctx = (status = 'active') => ({ project: { id: 'p1', name: 'Projet', status }, items: [], method: { definition: { objectTypes: [], views: [] } } }) as never;
const reading = (content: WhiteboardModel) => ({ documentId: 'doc-1', versionId: 'v3', version: 3, latestVersion: 3, latestVersionId: 'v3', title: 'Tableau de l’atelier', content, outline: whiteboardOutline(content) });

/** Monte l'éditeur ; `step()` rend de nouveau après un geste et rend l'arbre à jour. */
function mount(opts: { model?: WhiteboardModel; mayWrite?: boolean; status?: string } = {}) {
  fake.reset();
  calls.length = 0;
  let message = '';
  const props = () => ({
    ctx: ctx(opts.status),
    documentId: 'doc-1',
    opened: { read: reading(opts.model ?? sampleWhiteboard()), skipped: [], newerFormat: null, mayWrite: opts.mayWrite ?? true },
    onClose: () => undefined,
    message,
    announce: (m: string) => void (message = m),
  });
  const render = () => renderWith(fake, WhiteboardEditor as unknown as (p: unknown) => ReactNode, props());
  let tree = render();
  flush(fake);
  tree = render();
  return {
    get tree() {
      return tree;
    },
    get message() {
      return message;
    },
    step() {
      tree = render();
      flush(fake);
      tree = render();
      return tree;
    },
    html: () => renderToStaticMarkup(tree as never),
  };
}

const root = (tree: ReactNode) => find(tree, 'data-testid', 'whiteboard-editor');
const press = (ed: ReturnType<typeof mount>, key: string, mods: Parameters<typeof keyEvent>[1] = {}) => {
  const ev = keyEvent(key, mods);
  (root(ed.tree).props.onKeyDown as (e: unknown) => void)(ev);
  ed.step();
  return ev;
};
/** Modèle montré : celui que reçoit le canevas (chargé à la demande). */
const shown = (tree: ReactNode): WhiteboardModel => find(tree, 'data-testid', 'whiteboard-canvas-slot').props.model as WhiteboardModel;
const canvas = (tree: ReactNode) => find(tree, 'data-testid', 'whiteboard-canvas-slot').props as Record<string, (...a: unknown[]) => void> & { notice: string | null; selectedId: string | null };

/** Bouton d'un élément : au clavier (`detail` 0) il le pose, à la souris il prend l'outil. */
const pressTool = (ed: ReturnType<typeof mount>, shape: string, detail: 0 | 1) => (find(ed.tree, 'data-testid', `whiteboard-tool-${shape}`).props.onClick as (e: unknown) => void)({ detail });
/** Menu « Exporter » de l'écran, avec ses réglages, ouvert d'emblée. */
const exportsOpen = (ed: ReturnType<typeof mount>) => {
  const actions = elements(ed.tree).find((e) => e.type === ExportActions)!;
  return renderToStaticMarkup(createElement(ExportActions, { ...(actions.props as unknown as Parameters<typeof ExportActions>[0]), defaultOpen: true }));
};

describe('TB-5 — éditeur du tableau blanc : ce que montre l’écran', () => {
  it('barre, outils, plan toujours présent, zone `aria-live`, crayon sans équivalent clavier dit à l’écran', () => {
    const ed = mount();
    const html = ed.html();
    expect(root(ed.tree).props['data-diagram-kind']).toBe('whiteboard');
    expect(html).toContain('Tableau de l’atelier');
    expect(html).toMatch(/Tableau blanc · version 3/);
    expect(html).toMatch(/data-testid="diagram-announce"[^>]*|aria-live="polite"/);
    expect(html).toContain('aria-live="polite"');
    // Plan : ordre de lecture du noyau (de haut en bas, puis de gauche à droite), flèches, tracés.
    const plan = ['Texte : Atelier du 12', 'Rectangle : Accueil', 'Ellipse : Instruction', 'Note : À faire lundi', 'Losange : Complet ?'];
    let at = -1;
    for (const line of plan) {
      const k = html.indexOf(line, at + 1);
      expect(k, line).toBeGreaterThan(at);
      at = k;
    }
    expect(html).toContain('« Accueil » → « Instruction »');
    expect(html).toContain('2 tracés à main levée, sans équivalent textuel');
    // Outils et crayon.
    for (const tool of ['select', 'rect', 'ellipse', 'diamond', 'note', 'text', 'arrow', 'pen', 'eraser']) expect(html, tool).toContain(`data-testid="whiteboard-tool-${tool}"`);
    // D-592 : les réglages du crayon et sa note n'apparaissent qu'avec le crayon.
    expect(html).not.toContain('whiteboard-pen-note');
    // Le plan annonce les raccourcis.
    expect(html).toMatch(/aria-keyshortcuts="Alt\+N Alt\+L F2 Delete Alt\+ArrowLeft Alt\+ArrowRight Alt\+ArrowUp Alt\+ArrowDown Control\+Z Control\+S Control\+Y Control\+D Control\+A Control\+Space"/);
    // Aucun titre ni identifiant de tâche venu du contenu.
    expect(html).not.toContain('tache-secrete-0001');
  });

  it('exports : SVG, PDF et PNG, **jamais** `.vsdx` (TB-D15)', () => {
    const ed = mount();
    expect(ed.html()).toContain('data-testid="diagram-export"');
    // Les formats sont dans le menu « Exporter » : même composant et mêmes réglages que l'écran, menu ouvert.
    const html = exportsOpen(ed);
    for (const f of ['svg', 'pdf', 'png']) expect(html, f).toContain(`data-testid="diagram-export-${f}"`);
    expect(html).not.toContain('diagram-export-vsdx');
    expect(html).not.toMatch(/Visio/);
  });

  it('lecture seule sans droit d’écrire (ou projet non actif) : ni Enregistrer, ni Ajouter, ni outil de dessin', () => {
    for (const ed of [mount({ mayWrite: false }), mount({ status: 'archived' })]) {
      const html = ed.html();
      expect(html).toContain('lecture seule');
      expect(html).not.toContain('data-testid="diagram-save"');
      expect(html).not.toContain('data-testid="whiteboard-add"');
      expect(html).not.toContain('data-testid="whiteboard-tool-pen"');
      expect(canvas(ed.tree)['readOnly']).toBe(true as never);
      // Un geste au clavier ne change rien.
      press(ed, 'Delete', { tag: 'UL' });
      expect(shown(ed.tree).nodes).toHaveLength(5);
    }
  });
});

describe('TB-5 — gestes au clavier, par les opérations pures', () => {
  it('Alt + N, puis « Note » : la note est ajoutée, choisie, son texte s’édite sur plusieurs lignes ; Ctrl + Entrée valide', () => {
    const ed = mount();
    const ev = press(ed, 'n', { alt: true, code: 'KeyN' });
    expect(ev.prevented).toBe(true);
    pressTool(ed, 'note', 0);
    ed.step();
    const m = shown(ed.tree);
    expect(m.nodes).toHaveLength(6);
    const added = m.nodes[5]!;
    expect(added).toMatchObject({ id: 'n1', shape: 'note' });
    expect(canvas(ed.tree).selectedId).toBe('n1');
    expect(ed.message).toMatch(/ajouté\.$/);
    // Le champ du texte d'une note est une zone de plusieurs lignes ; Entrée y fait un retour à la ligne.
    const field = find(ed.tree, 'id', 'whiteboard-element-text');
    expect(field.type).toBe('textarea');
    (field.props.onChange as (e: unknown) => void)({ target: { value: '\nPremière ligne\nSeconde ligne\n\n' } });
    ed.step();
    const enter = keyEvent('Enter', { tag: 'TEXTAREA' });
    (find(ed.tree, 'id', 'whiteboard-element-text').props.onKeyDown as (e: unknown) => void)(enter);
    expect(enter.prevented).toBe(false);
    const ctrlEnter = keyEvent('Enter', { ctrl: true, tag: 'TEXTAREA' });
    (find(ed.tree, 'id', 'whiteboard-element-text').props.onKeyDown as (e: unknown) => void)(ctrlEnter);
    ed.step();
    // Lignes vides des deux bouts retirées par l'écran (R2 de la relecture de TB-4).
    expect(shown(ed.tree).nodes[5]!.label).toBe('Première ligne\nSeconde ligne');
    expect(ed.html()).toContain('Note : Première ligne');
    expect(root(ed.tree).props['data-dirty']).toBe('true');
  });

  it('note : des lignes vides ajoutées aux deux bouts seulement ne changent rien (ni refus annoncé, ni « modifié »)', () => {
    const ed = mount();
    (canvas(ed.tree).onSelect as (id: string) => void)('e4');
    ed.step();
    const field = find(ed.tree, 'id', 'whiteboard-element-text');
    (field.props.onChange as (e: unknown) => void)({ target: { value: '\n\nÀ faire lundi\nappeler la banque\nrelire le devis\n' } });
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-element-text').props.onKeyDown as (e: unknown) => void)(keyEvent('Enter', { ctrl: true, tag: 'TEXTAREA' }));
    ed.step();
    expect(canvas(ed.tree).notice).toBeNull();
    expect(ed.message).toBe('');
    expect(root(ed.tree).props['data-dirty']).toBe('false');
    expect(find(ed.tree, 'data-testid', 'diagram-save').props['disabled']).toBe(true);
  });

  it('Alt + N puis « Texte » ou « Rectangle » : champ de plusieurs lignes (D-1086) ; F2 met le texte de l’élément choisi en saisie', () => {
    const ed = mount();
    press(ed, 'n', { alt: true, code: 'KeyN' });
    pressTool(ed, 'text', 0);
    ed.step();
    expect(shown(ed.tree).nodes[5]).toMatchObject({ shape: 'text' });
    expect(find(ed.tree, 'id', 'whiteboard-element-text').type).toBe('textarea');
    (find(ed.tree, 'id', 'whiteboard-element-text').props.onChange as (e: unknown) => void)({ target: { value: 'Rappel\nsous une ligne\n' } });
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-element-text').props.onKeyDown as (e: unknown) => void)(keyEvent('Enter', { ctrl: true, tag: 'TEXTAREA' }));
    ed.step();
    expect(shown(ed.tree)).toMatchObject({ schemaVersion: 5 });
    expect(shown(ed.tree).nodes[5]!.label).toBe('Rappel\nsous une ligne');
    const f2 = press(ed, 'F2');
    expect(f2.prevented).toBe(true);
  });

  it('Alt + flèches déplacent l’élément choisi ; Suppr le retire ; Ctrl + Z annule, un geste à la fois', () => {
    const ed = mount();
    (canvas(ed.tree).onSelect as (id: string) => void)('e1');
    ed.step();
    press(ed, 'ArrowRight', { alt: true });
    expect(shown(ed.tree).nodes.find((n) => n.id === 'e1')).toMatchObject({ x: 20, y: 0 });
    press(ed, 'ArrowDown', { alt: true, shift: true });
    expect(shown(ed.tree).nodes.find((n) => n.id === 'e1')).toMatchObject({ x: 20, y: 100 });
    press(ed, 'Delete');
    expect(shown(ed.tree).nodes.some((n) => n.id === 'e1')).toBe(false);
    // La flèche qui touchait l'élément est partie avec lui.
    expect(shown(ed.tree).edges).toEqual([{ from: 'e2', to: 'e3', label: 'ensuite' }]);
    press(ed, 'z', { ctrl: true });
    expect(shown(ed.tree).nodes.find((n) => n.id === 'e1')).toMatchObject({ x: 20, y: 100 });
    expect(shown(ed.tree).edges).toHaveLength(2);
    press(ed, 'z', { ctrl: true });
    press(ed, 'z', { ctrl: true });
    expect(shown(ed.tree)).toEqual(sampleWhiteboard());
  });

  it('Alt + L mène au choix « Relier à » ; « Relier » tire une flèche de l’élément choisi vers un autre', () => {
    const ed = mount();
    (canvas(ed.tree).onSelect as (id: string) => void)('e4');
    ed.step();
    const ev = press(ed, 'l', { alt: true, code: 'KeyL' });
    expect(ev.prevented).toBe(true);
    (find(ed.tree, 'id', 'whiteboard-element-link').props.onChange as (e: unknown) => void)({ target: { value: 'e5' } });
    ed.step();
    (find(ed.tree, 'data-testid', 'whiteboard-link').props.onClick as () => void)();
    ed.step();
    expect(shown(ed.tree).edges).toContainEqual({ from: 'e4', to: 'e5' });
  });

  it('Ctrl + S enregistre une nouvelle version : `baseVersion` de la version ouverte, contenu revalidé du tableau blanc', async () => {
    const ed = mount();
    (canvas(ed.tree).onSelect as (id: string) => void)('e2');
    ed.step();
    press(ed, 'ArrowLeft', { alt: true });
    const ev = press(ed, 's', { ctrl: true });
    expect(ev.prevented).toBe(true);
    for (let k = 0; k < 10; k++) await Promise.resolve();
    ed.step();
    const save = calls.find((c) => c.method === 'documents.saveDiagramVersion');
    expect(save).toBeDefined();
    const params = save!.params as { documentId: string; baseVersion: number; content: WhiteboardModel };
    expect(params.documentId).toBe('doc-1');
    expect(params.baseVersion).toBe(3);
    expect(params.content.kind).toBe('whiteboard');
    expect(params.content.schemaVersion).toBe(2);
    expect(params.content.nodes.find((n) => n.id === 'e2')).toMatchObject({ x: 280 });
    expect(ed.message).toBe('Version 4 du tableau blanc enregistrée.');
    expect(root(ed.tree).props['data-version']).toBe(4);
    expect(root(ed.tree).props['data-dirty']).toBe('false');
    expect(calls.map((c) => c.method)).toEqual(['documents.saveDiagramVersion']);
  });
});

describe('TB-5 — gestes du canevas', () => {
  it('élément posé par un outil de forme : identifiant libre, outil remis sur « sélection »', () => {
    const ed = mount();
    pressTool(ed, 'ellipse', 1);
    ed.step();
    expect(canvas(ed.tree)['tool']).toBe('ellipse' as never);
    // À la souris, rien n'est posé tant que la place n'est pas choisie dans le dessin.
    expect(shown(ed.tree).nodes).toHaveLength(5);
    (canvas(ed.tree).onCreate as (s: string, x: number, y: number) => void)('ellipse', 40.4, 80.6);
    ed.step();
    expect(shown(ed.tree).nodes[5]).toMatchObject({ id: 'n1', shape: 'ellipse', x: 40, y: 81 });
    expect(canvas(ed.tree)['tool']).toBe('select' as never);
  });

  it('tracé du crayon : rangé avec un identifiant libre, la couleur et l’épaisseur choisies ; la phrase d’un refus précédent est effacée (R3)', () => {
    const ed = mount();
    // Un geste refusé : sa phrase s'affiche sous le canevas.
    (canvas(ed.tree).onLink as (a: string, b: string) => void)('e1', 'e2');
    ed.step();
    expect(canvas(ed.tree).notice).toMatch(/déjà reliés/);
    (find(ed.tree, 'data-testid', 'whiteboard-tool-pen').props.onClick as () => void)();
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-ink-color').props.onChange as (e: unknown) => void)({ target: { value: 'green' } });
    (find(ed.tree, 'id', 'whiteboard-ink-width').props.onChange as (e: unknown) => void)({ target: { value: 'thick' } });
    ed.step();
    (canvas(ed.tree).onStroke as (p: number[], n: string | null) => void)([0, 0, 50, 50, 100, 0], null);
    ed.step();
    const strokes = shown(ed.tree).strokes;
    expect(strokes).toHaveLength(3);
    expect(strokes[2]).toEqual({ id: 's1', color: 'green', width: 'thick', points: [0, 0, 50, 50, 100, 0] });
    expect(canvas(ed.tree).notice).toBeNull();
    // Gomme : le tracé est retiré entier ; Ctrl + Z le ramène.
    (canvas(ed.tree).onErase as (ids: string[], more: boolean) => void)(['s1'], false);
    ed.step();
    expect(shown(ed.tree).strokes).toHaveLength(2);
    press(ed, 'z', { ctrl: true });
    expect(shown(ed.tree).strokes).toHaveLength(3);
  });

  it('gomme : le texte en cours de saisie entre d’abord dans le tableau (relecture d’ensemble, documents-22)', () => {
    const ed = mount();
    (canvas(ed.tree).onSelect as (id: string) => void)('e1');
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-element-text').props.onChange as (e: unknown) => void)({ target: { value: 'Accueil rénové' } });
    ed.step();
    (canvas(ed.tree).onErase as (ids: string[], more: boolean) => void)(['t1'], false);
    ed.step();
    expect(shown(ed.tree).nodes.find((n) => n.id === 'e1')!.label).toBe('Accueil rénové');
    expect(shown(ed.tree).strokes.map((s) => s.id)).toEqual(['t2']);
    // Suite du même geste : un seul « Annuler » rend les deux tracés, le texte reste.
    (canvas(ed.tree).onErase as (ids: string[], more: boolean) => void)(['t2'], true);
    ed.step();
    press(ed, 'z', { ctrl: true });
    expect(shown(ed.tree).strokes).toHaveLength(2);
    expect(shown(ed.tree).nodes.find((n) => n.id === 'e1')!.label).toBe('Accueil rénové');
  });

  it('les tracés non touchés restent les mêmes objets d’un geste à l’autre (annulation sans copie, TB-4)', () => {
    const ed = mount();
    const before = shown(ed.tree).strokes;
    (canvas(ed.tree).onSelect as (id: string) => void)('e1');
    ed.step();
    press(ed, 'ArrowRight', { alt: true });
    const after = shown(ed.tree).strokes;
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
  });

  it('note reliée à une tâche : choix proposé pour une note seulement, seul l’identifiant est rangé', () => {
    const items = [{ id: 'tache-0001', ref: 'T-1', title: 'Appeler la banque', typeKey: 'task', deletedAt: null }];
    fake.reset();
    const props = {
      ctx: { project: { id: 'p1', name: 'P', status: 'active' }, items, method: { definition: { objectTypes: [{ key: 'task', traits: [] }], views: [] } } } as never,
      documentId: 'doc-1',
      opened: { read: reading(sampleWhiteboard()), skipped: [], newerFormat: null, mayWrite: true },
      onClose: () => undefined,
      message: '',
      announce: () => undefined,
    };
    const r = () => renderWith(fake, WhiteboardEditor as unknown as (p: unknown) => ReactNode, props);
    let tree = r();
    flush(fake);
    tree = r();
    (canvas(tree).onSelect as (id: string) => void)('e1');
    tree = r();
    expect(has(tree, 'id', 'whiteboard-element-task')).toBe(false);
    (canvas(tree).onSelect as (id: string) => void)('e4');
    tree = r();
    (find(tree, 'id', 'whiteboard-element-task').props.onChange as (e: unknown) => void)({ target: { value: 'tache-0001' } });
    tree = r();
    expect(shown(tree).nodes.find((n) => n.id === 'e4')).toMatchObject({ itemId: 'tache-0001', label: 'À faire lundi\nappeler la banque\nrelire le devis' });
  });
});
