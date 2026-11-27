/**
 * TABLEAU-BLANC TB-3 — état intermédiaire de l'écran : un tableau blanc s'ouvre **en lecture seule** dans l'éditeur des
 * schémas, avec la phrase « ce poste ne modifie pas encore les tableaux blancs » et son plan (`outline` de
 * `documents.readDiagram`). La garde est posée au chargement, avant que le modèle n'entre dans l'éditeur de la carte et de
 * la procédure ; elle n'est pas une erreur de chargement. Rien n'est enregistré : `documents.saveDiagramVersion` n'est
 * jamais appelée et aucun geste d'édition n'est rendu.
 *
 * Le composant réel `DiagramEditor` est joué par un petit moteur de crochets (comme `cal-l-integration-ecrans`) : premier
 * rendu, effets (le chargement réel, sur un client simulé), second rendu ; le résultat est ensuite rendu en HTML par React.
 * Aucun environnement de navigateur n'est installé pour les essais : c'est la raison de ce montage (dit au journal).
 */
import { renderToStaticMarkup } from 'react-dom/server';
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

describe('TB-3 — un tableau blanc s’ouvre en lecture seule dans l’éditeur des schémas', () => {
  const outline = whiteboardOutline(sampleWhiteboard());

  it('phrase et plan montrés ; ni éditeur, ni bouton « Enregistrer » ; `documents.saveDiagramVersion` jamais appelée', async () => {
    const element = await open((method) => {
      if (method === 'documents.readDiagram') return reading(sampleWhiteboard(), outline);
      throw new Error(`Appel inattendu : ${method}`);
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('data-testid="diagram-whiteboard-readonly"');
    expect(html).toContain('Tableau de l’atelier');
    expect(html).toContain('ce poste ne modifie pas encore les tableaux blancs');
    expect(html).toContain('lecture seule');
    expect(html).toContain('version 3');
    // Le plan rendu par le service, ligne à ligne, dans l'ordre.
    const lines = outline.split('\n');
    expect(lines.length).toBeGreaterThan(8);
    let at = -1;
    for (const line of lines) {
      const text = line.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const found = html.indexOf(text, at + 1);
      expect(found, line).toBeGreaterThan(at);
      at = found;
    }
    expect(html).toContain('2 tracés à main levée, sans équivalent textuel');
    // Lecture seule : aucun geste d'édition, aucun éditeur de carte ou de procédure, aucune erreur de chargement.
    expect(html).not.toContain('data-testid="diagram-editor"');
    expect(html).not.toContain('data-testid="diagram-editor-error"');
    expect(html).not.toContain('diagram-save');
    expect(html).not.toContain('diagram-add');
    expect(html).not.toMatch(/Enregistrer|Ajouter une/);
    expect(html).not.toContain('tache-secrete-0001');
    expect(html).toContain('Retour aux schémas');
    expect(fake.calls.map((c) => c.method)).toEqual(['documents.readDiagram']);
    expect(fake.calls.some((c) => c.method === 'documents.saveDiagramVersion')).toBe(false);
  });

  it('un plan hostile reste du texte', async () => {
    const hostile = 'Note : <script>alert(1)</script>\n  <img src=x onerror=alert(1)>';
    const html = renderToStaticMarkup(await open((method) => (method === 'documents.readDiagram' ? reading(sampleWhiteboard(), hostile) : undefined)));
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toMatch(/<script|<img/i);
  });

  it('une carte d’idées garde son éditeur : la garde ne tient qu’à la sorte « tableau blanc »', async () => {
    const element = await open((method) => (method === 'documents.readDiagram' ? reading(sampleMindmap(), '') : undefined));
    const props = element.props as Record<string, unknown>;
    expect(props['data-testid']).toBe('diagram-editor');
    expect(props['data-diagram-kind']).toBe('mindmap');
  });
});
