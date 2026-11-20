/**
 * BAO-22, relance D-264, étape R-1 — onglet « Analyses » selon la méthode (`isAvailable` de l'onglet) et case du Studio
 * (emplacement `studioInserts`, onglet « Types d'objets »). Rendus réels (`react-dom/server`) ; la case est actionnée en
 * appelant son `onChange` réel (le composant n'a aucun état). Fichier `.test.ts` : la configuration n'inclut pas `.test.tsx`.
 * Clic réel dans l'application assemblée : `tests/e2e/bao22-analyses.spec.ts`.
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodVersionRecord } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import type { ProjectContext } from '../../src/renderer/features/types';

const calls = vi.hoisted(() => [] as string[]);
vi.mock('../../src/renderer/api/client', () => ({ call: (m: string) => void calls.push(m) }));
const { analysesFeature } = await import('../../src/renderer/features/analyses/index');
const { AnalysesStudioInsert } = await import('../../src/renderer/features/analyses/AnalysesStudioInsert');

const tab = analysesFeature.projectTabs![0]!;
const ctx = (definition: MethodDefinition, moduleData: Record<string, boolean> = {}): ProjectContext =>
  ({ method: { key: definition.key, version: definition.version, definition } as unknown as MethodVersionRecord, moduleData }) as unknown as ProjectContext;
const withBlock = (d: MethodDefinition, block: unknown): MethodDefinition => ({ ...structuredClone(d), modules: { ...(d.modules ?? {}), analyses: block } });
const userCopy = (d: MethodDefinition): MethodDefinition => ({ ...structuredClone(d), key: 'user.copie' });

describe('onglet « Analyses » selon la méthode', () => {
  it('méthode simple sans données : absent', () => {
    expect(tab.isAvailable(ctx(simpleMethod))).toBe(false);
    expect(tab.isAvailable(ctx(simpleMethod, { analyses: false }))).toBe(false);
  });
  it('méthode simple avec des analyses : présent (aucune donnée cachée)', () => {
    expect(tab.isAvailable(ctx(simpleMethod, { analyses: true }))).toBe(true);
  });
  it('pret.hybride@1.0.0 (méthode complète, sans bloc) : présent', () => {
    expect(hybride_1_0_0.modules?.analyses).toBeUndefined();
    expect(tab.isAvailable(ctx(hybride_1_0_0))).toBe(true);
  });
  it('méthode de l’espace avec le bloc : présent ; sans le bloc : absent', () => {
    expect(tab.isAvailable(ctx(withBlock(userCopy(simpleMethod), {})))).toBe(true);
    expect(tab.isAvailable(ctx(userCopy(simpleMethod)))).toBe(false);
    // Copie d'une méthode de la bibliothèque (clé `user.*`) dont la case a été décochée : absent. La copie faite par le Studio porte le
    // bloc d'office (`methods.createDraft`, relance R-1, demande D1 : `tests/integration/bao22-analyses.test.ts`).
    expect(tab.isAvailable(ctx(userCopy(hybride_1_0_0)))).toBe(false);
  });
});

/** Cherche, dans l'arbre rendu par le composant (sans état), la case à cocher. */
function findCheckbox(node: ReactNode): ReactElement<{ checked: boolean; disabled?: boolean; onChange: (e: unknown) => void }> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const f = findCheckbox(n);
      if (f) return f;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  const props = node.props as { type?: string; children?: ReactNode };
  if (node.type === 'input' && props.type === 'checkbox') return node as never;
  return findCheckbox(props.children);
}

describe('case du Studio', () => {
  it('déclarée dans l’onglet « Types d’objets »', () => {
    expect(analysesFeature.studioInserts!.map((i) => [i.key, i.target])).toEqual([['analyses-block', 'types']]);
  });

  it('libellé, phrase du propriétaire ; décochée sans bloc, cochée avec ; rien appliqué ni appelé au rendu', () => {
    const apply = vi.fn();
    const off = renderToStaticMarkup(createElement(AnalysesStudioInsert, { draft: structuredClone(simpleMethod), apply }));
    expect(off).toContain('Onglet « Analyses » dans les projets de cette méthode');
    expect(off).toContain('utile pour une méthode complète');
    expect(off).toContain('peut alourdir une méthode simple');
    expect(off).toMatch(/<input type="checkbox"(?![^>]*checked)[^>]*\/>/);
    const on = renderToStaticMarkup(createElement(AnalysesStudioInsert, { draft: withBlock(simpleMethod, {}), apply }));
    expect(on).toMatch(/<input type="checkbox" checked=""[^>]*\/>/);
    expect(apply).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('cocher ajoute `modules.analyses: {}` ; décocher le retire ; les autres blocs restent', () => {
    const apply = vi.fn();
    const draft = structuredClone(simpleMethod);
    findCheckbox(AnalysesStudioInsert({ draft, apply }))!.props.onChange({ target: { checked: true } });
    const added = apply.mock.calls[0]![0] as MethodDefinition;
    expect(added.modules?.analyses).toEqual({});
    findCheckbox(AnalysesStudioInsert({ draft: added, apply }))!.props.onChange({ target: { checked: false } });
    const removed = apply.mock.calls[1]![0] as MethodDefinition;
    expect(removed.modules?.analyses).toBeUndefined();
    expect(removed.modules).toEqual(simpleMethod.modules);
  });

  it('bloc refusé (clé de trop) : problème dit à l’écran', () => {
    const h = renderToStaticMarkup(createElement(AnalysesStudioInsert, { draft: withBlock(simpleMethod, { x: 1 }), apply: vi.fn() }));
    expect(h).toContain('la clé « x » n’est pas permise');
  });
});
