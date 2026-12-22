/**
 * Audit du 21/12/2026, RCI-02 : remise à zéro de la barrière d'erreur de l'écran (`error-boundary.tsx`) et textes du repli.
 * Le comportement dans l'application assemblée est éprouvé par `tests/e2e/audit2112-barriere-erreur.spec.ts`.
 */
import { describe, expect, it, vi } from 'vitest';
import type { NavGroup } from '../../src/renderer/features/projects/projectNavAdapter';
import { entryTabOf, forgetNavTab, rememberNavTab } from '../../src/renderer/features/projects/projectNavAdapter';
import { ERROR_BOUNDARY_TEXT, ErrorBoundary } from '../../src/renderer/components/error-boundary';

const group = { key: 'tableau', label: 'Tableau de bord', tabs: [{ key: 'cockpit' }, { key: 'items' }, { key: 'history' }] } as unknown as NavGroup;

describe('RCI-02 — barrière d’erreur', () => {
  it('remise à zéro : réessayer remonte le contenu ; changer d’écran efface l’incident', () => {
    const b = new ErrorBoundary({ level: 'screen', resetKey: 'a', children: null });
    expect(b.state).toMatchObject({ failed: false, attempt: 0 });
    const failed = { ...b.state, ...ErrorBoundary.getDerivedStateFromError() };
    expect(failed.failed).toBe(true);
    // Même écran : l'incident reste affiché.
    expect(ErrorBoundary.getDerivedStateFromProps({ level: 'screen', resetKey: 'a', children: null }, failed)).toBeNull();
    // Autre écran : contenu réaffiché, à neuf.
    expect(ErrorBoundary.getDerivedStateFromProps({ level: 'screen', resetKey: 'b', children: null }, failed)).toEqual({ seenKey: 'b', failed: false, attempt: 1 });
    expect(ERROR_BOUNDARY_TEXT.window).toMatchObject({ title: 'Project OS a rencontré un problème', action: 'Recharger la fenêtre' });
    expect(ERROR_BOUNDARY_TEXT.screen.action).toBe('Réessayer cet écran');
  });

  it('V-10 : l’échec est annoncé à l’écran qui porte la barrière, et le repli d’une fiche garde sa fenêtre', () => {
    const onFail = vi.fn();
    const b = new ErrorBoundary({ level: 'dialog', onFail, frame: (panel) => ['fenêtre', panel], children: null });
    b.componentDidCatch(new Error('x'), { componentStack: '' });
    expect(onFail).toHaveBeenCalledTimes(1);
    b.state = { ...b.state, failed: true };
    expect((b.render() as unknown[])[0]).toBe('fenêtre');
  });

  it('V-10 : un onglet en panne n’est plus l’onglet de réouverture du projet ni de son espace', () => {
    rememberNavTab('p-panne', 'history', 'tableau');
    expect(entryTabOf('p-panne', group)).toBe('history');
    forgetNavTab('p-panne', 'history');
    expect(entryTabOf('p-panne', group)).toBe('cockpit');
    rememberNavTab('p-panne', 'items', 'tableau');
    forgetNavTab('p-panne', 'history');
    expect(entryTabOf('p-panne', group)).toBe('items');
  });
});
