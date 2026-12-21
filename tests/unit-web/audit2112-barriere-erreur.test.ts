/**
 * Audit du 21/12/2026, RCI-02 : remise à zéro de la barrière d'erreur de l'écran (`error-boundary.tsx`) et textes du repli.
 * Le comportement dans l'application assemblée est éprouvé par `tests/e2e/audit2112-barriere-erreur.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ERROR_BOUNDARY_TEXT, ErrorBoundary } from '../../src/renderer/components/error-boundary';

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

});
