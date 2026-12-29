// D-1124 — conseil de clôturer puis d'archiver un très gros projet : seuil, statut, droits, et phrase montrée en tête du tableau de bord.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIG_PROJECT_ITEMS, bigProjectAdvice } from '../../src/core/domain/big-project';
import { BigProjectNote } from '../../src/renderer/features/projects/BigProjectNote';

const html = (n: number, project: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(BigProjectNote, { ctx: { project: { id: 'p1', status: 'active', ...project }, items: Array.from({ length: n }), showTab: () => undefined } as never }));

afterEach(() => vi.unstubAllGlobals());

describe('très gros projet', () => {
  it('ne dit rien sous le seuil, ni pour un projet archivé ou qui ne se modifie pas ici', () => {
    expect(bigProjectAdvice({ status: 'active', items: BIG_PROJECT_ITEMS - 1, writable: true })).toBeNull();
    expect(bigProjectAdvice({ status: 'archived', items: 50_000, writable: true })).toBeNull();
    expect(bigProjectAdvice({ status: 'active', items: 50_000, writable: false })).toBeNull();
    expect(html(BIG_PROJECT_ITEMS - 1)).toBe('');
    expect(html(BIG_PROJECT_ITEMS, { handedBack: { at: '2026-12-01', to: 'Alix' } })).toBe('');
  });

  it('en cours : clôturer puis archiver ; clôturé : archiver', () => {
    expect(bigProjectAdvice({ status: 'active', items: BIG_PROJECT_ITEMS, writable: true })).toBe('close');
    expect(bigProjectAdvice({ status: 'closed', items: BIG_PROJECT_ITEMS, writable: true })).toBe('archive');
    const active = html(BIG_PROJECT_ITEMS);
    expect(active).toMatch(/5\s000 éléments/);
    expect(active).toContain('clôturez-le puis archivez-le');
    expect(active).toContain('rien n’est effacé');
    expect(html(BIG_PROJECT_ITEMS, { status: 'closed' })).toContain('Il est clôturé : archivez-le');
  });

  it('« Ne plus le dire » est gardé pour ce projet seulement', () => {
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => (k.endsWith(':p1') ? '1' : null) } });
    expect(html(BIG_PROJECT_ITEMS)).toBe('');
    expect(html(BIG_PROJECT_ITEMS, { id: 'p2' })).not.toBe('');
  });
});
