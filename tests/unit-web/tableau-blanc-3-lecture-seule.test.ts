/**
 * TABLEAU-BLANC — ouverture d'un tableau blanc depuis l'éditeur des schémas. TB-3 (état intermédiaire) l'ouvrait en lecture
 * seule derrière une garde ; **TB-5** remplace la garde par un **renvoi** (passage CH-276) : la lecture déjà faite par
 * `DiagramEditor` est passée à l'éditeur du tableau blanc, chargé à la demande, sans seconde lecture ; une carte d'idées garde
 * son éditeur. Les deux essais de la garde sont remplacés (attentes anciennes citées au-dessus de chaque essai nouveau).
 *
 * Le composant réel `DiagramEditor` est joué par un petit moteur de crochets (comme `cal-l-integration-ecrans`) : premier
 * rendu, effets (le chargement réel, sur un client simulé), second rendu. Aucun environnement de navigateur n'est installé
 * pour les essais : c'est la raison de ce montage (TB-D13).
 */
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { whiteboardOutline } from '../../src/core/diagrams/whiteboard-outline';
import { sampleMindmap } from '../fixtures/schemas/models';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

interface Slot {
  has: boolean;
  value: unknown;
  deps?: readonly unknown[] | undefined;
}

const fake = vi.hoisted(() => {
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    on: false,
    slots: [] as Slot[],
    i: 0,
    effects: [] as (() => unknown)[],
    calls: [] as { method: string; params: unknown }[],
    answer: (_method: string, _params: unknown): unknown => undefined,
    reset() {
      f.slots = [];
      f.i = 0;
      f.effects = [];
      f.calls = [];
    },
    slot(): Slot {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      return s;
    },
    useState(init: unknown): [unknown, (v: unknown) => void] {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        const cell: [unknown] = [typeof init === 'function' ? (init as () => unknown)() : init];
        s.value = [cell, (v: unknown) => void (cell[0] = typeof v === 'function' ? (v as (p: unknown) => unknown)(cell[0]) : v)];
      }
      const [cell, setter] = s.value as [[unknown], (v: unknown) => void];
      return [cell[0], setter];
    },
    useRef(init: unknown) {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        s.value = { current: init };
      }
      return s.value;
    },
    useMemo(make: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.value = make();
        s.deps = deps;
      }
      return s.value;
    },
    useEffect(fn: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.deps = deps;
        f.effects.push(fn);
      }
    },
  };
  return f;
});

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K, fallback: K | 'useLayoutEffect' = name) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[fallback] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useLayoutEffect: either('useEffect', 'useLayoutEffect') };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: unknown) => {
    fake.calls.push({ method, params });
    return fake.answer(method, params);
  },
}));
vi.mock('../../src/renderer/components/permissions', async (orig) => ({ ...(await orig<object>()), permissionFor: async () => 'yes' }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({ ...(await orig<object>()), useDirtyGuard: () => undefined }));

const { DiagramEditor } = await import('../../src/renderer/features/diagrams/DiagramEditor');

const ctx = { project: { id: 'p1', name: 'Projet', status: 'active' }, items: [], method: { definition: { objectTypes: [], views: [] } } } as never;
const reading = (content: unknown, outline: string) => ({ documentId: 'doc-1', versionId: 'v3', version: 3, latestVersion: 3, title: 'Tableau de l’atelier', content, outline });

/** Premier rendu, effets (chargement), second rendu : l'élément que React afficherait une fois le schéma lu. */
async function open(answer: (method: string, params: unknown) => unknown): Promise<ReactElement> {
  fake.reset();
  fake.answer = answer;
  const props = { ctx, documentId: 'doc-1', onClose: () => undefined };
  const render = (): ReactElement => {
    fake.on = true;
    fake.i = 0;
    try {
      return (DiagramEditor as unknown as (p: typeof props) => ReactElement)(props);
    } finally {
      fake.on = false;
    }
  };
  render();
  for (const effect of fake.effects.splice(0)) effect();
  // Le chargement attend deux promesses (lecture, droit) : quelques tours de la file suffisent, sans délai mesuré.
  for (let k = 0; k < 20; k++) await Promise.resolve();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return render();
}

describe('TB-3, puis TB-5 — un tableau blanc est renvoyé à son propre éditeur', () => {
  const outline = whiteboardOutline(sampleWhiteboard());
  type Opened = { read: unknown; skipped: number[]; newerFormat: number | null; mayWrite: boolean };
  /** Élément de l'éditeur du tableau blanc dans l'arbre rendu (chargé à la demande : composant `lazy`). */
  const whiteboardOf = (node: unknown): { props: { opened: Opened; documentId: string; message: string; announce(m: string): void } } | null => {
    if (Array.isArray(node)) {
      for (const n of node) {
        const found = whiteboardOf(n);
        if (found) return found;
      }
      return null;
    }
    if (!node || typeof node !== 'object' || !('props' in node)) return null;
    const props = (node as { props: Record<string, unknown> }).props;
    if (props['opened'] !== undefined) return node as never;
    return whiteboardOf(props['children']);
  };

  // TB-5 (passage CH-276) : remplace l'essai de la garde de lecture seule de TB-3 (attente ancienne : « phrase et plan montrés ;
  // ni éditeur, ni bouton « Enregistrer » »). La lecture déjà faite est passée telle quelle, sans seconde lecture.
  it('renvoi vers l’éditeur du tableau blanc, chargé à la demande, avec la lecture déjà faite ; ni éditeur de carte, ni seconde lecture', async () => {
    const read = reading(sampleWhiteboard(), outline);
    const element = await open((method) => {
      if (method === 'documents.readDiagram') return read;
      throw new Error(`Appel inattendu : ${method}`);
    });
    const props = element.props as Record<string, unknown>;
    expect(props['data-testid']).toBe('diagram-whiteboard');
    expect(props['data-testid']).not.toBe('diagram-editor');
    const wb = whiteboardOf(element);
    expect(wb).not.toBeNull();
    expect(typeof (wb as unknown as { type: unknown }).type).toBe('object'); // composant `lazy`
    expect(wb!.props.opened.read).toBe(read);
    expect(wb!.props.opened).toMatchObject({ skipped: [], newerFormat: null, mayWrite: true });
    expect(wb!.props.documentId).toBe('doc-1');
    expect(fake.calls.map((c) => c.method)).toEqual(['documents.readDiagram']);
    expect(fake.calls.some((c) => c.method === 'documents.saveDiagramVersion')).toBe(false);
    // L'ancienne garde n'existe plus.
    expect(JSON.stringify(Object.keys(props))).not.toContain('readonly');
  });

  // TB-5 (passage CH-276) : remplace l'essai « un plan hostile reste du texte » de la garde (le plan est maintenant écrit par
  // l'éditeur du tableau blanc depuis le modèle ; essai `tableau-blanc-5-editeur`). Le refus du collage et du dépôt est
  // celui de l'éditeur des schémas, réemployé (CH-12) : la phrase est passée à l'éditeur du tableau blanc.
  // TB-7 (passage CH-287) : attente changée. Avant : « collage d'une image et dépôt d'un fichier refusés » (un seul fichier
  // collé ou déposé était refusé ici). Maintenant : **un seul fichier** passe à l'éditeur du tableau blanc, qui juge ses
  // octets ; plusieurs fichiers, un contenu mis en forme ou une adresse restent refusés ici, avec les mêmes phrases.
  it('collage et dépôt : plusieurs fichiers ou un contenu mis en forme refusés par l’éditeur des schémas, phrase passée au tableau blanc ; un seul fichier passe', async () => {
    const element = await open((method) => (method === 'documents.readDiagram' ? reading(sampleWhiteboard(), outline) : undefined));
    const props = element.props as Record<string, (e: unknown) => void>;
    let prevented = 0;
    const paste = (clipboardData: unknown) => ({ clipboardData, target: { tagName: 'DIV' }, preventDefault: () => void (prevented += 1) });
    // Un seul fichier : laissé à l'éditeur du tableau blanc (TB-7).
    props['onPasteCapture']!(paste({ types: ['Files'], files: { length: 1 }, getData: () => '' }));
    expect(prevented).toBe(0);
    props['onPasteCapture']!(paste({ types: ['Files'], files: { length: 2 }, getData: () => '' }));
    expect(prevented).toBe(1);
    props['onPasteCapture']!(paste({ types: ['text/html', 'Files'], files: { length: 1 }, getData: () => '' }));
    expect(prevented).toBe(2);
    const drop = (dataTransfer: unknown) => ({ type: 'drop', dataTransfer, preventDefault: () => void (prevented += 1), stopPropagation: () => undefined });
    props['onDropCapture']!(drop({ types: ['Files'], files: { length: 1 }, dropEffect: '' }));
    expect(prevented).toBe(2);
    props['onDropCapture']!(drop({ types: ['Files'], files: { length: 2 }, dropEffect: '' }));
    expect(prevented).toBe(3);
    expect(typeof props['onDragOverCapture']).toBe('function');
    fake.i = 0;
    fake.on = true;
    let again: unknown;
    try {
      again = (DiagramEditor as unknown as (p: unknown) => unknown)({ ctx, documentId: 'doc-1', onClose: () => undefined });
    } finally {
      fake.on = false;
    }
    // TB-7, relance 1 (m6) : attente changée. Avant : « Dépôt refusé : un schéma ne reçoit ni image, ni fichier, ni contenu
    // mis en forme. » ; plusieurs fichiers déposés sur un tableau blanc disent maintenant la phrase propre au tableau blanc.
    expect(whiteboardOf(again)!.props.message).toBe('Dépôt refusé : un seul fichier à la fois.');
  });

  it('une carte d’idées garde son éditeur : la garde ne tient qu’à la sorte « tableau blanc »', async () => {
    const element = await open((method) => (method === 'documents.readDiagram' ? reading(sampleMindmap(), '') : undefined));
    const props = element.props as Record<string, unknown>;
    expect(props['data-testid']).toBe('diagram-editor');
    expect(props['data-diagram-kind']).toBe('mindmap');
  });
});
