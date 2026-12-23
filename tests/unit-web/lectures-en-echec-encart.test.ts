/**
 * Encart commun des lectures en échec (reste de RCI-03, audit du 21/12/2026) : zones, texte et règles d'annonce. Le parcours dans
 * l'application assemblée est `tests/e2e/lectures-en-echec.spec.ts` ; la garde du code, `lectures-en-echec-garde.test.ts`.
 */
import { createElement, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/renderer/api/client';
import { ReadScope, ReadScopeContext, type ReadFailure } from '../../src/renderer/api/read-failures';
import { ErrorBoundary } from '../../src/renderer/components/error-boundary';
import { failureReasons, FailuresBanner, READ_FAILURES_HINT, READ_FAILURES_TITLE, ReadFailures } from '../../src/renderer/components/read-failures';

const failure = (message = 'Panne.', source: object = {}): ReadFailure => ({ source, error: new ApiError('INTERNAL', message), retry: () => undefined });
const nothing = () => undefined;

describe('zone de lecture', () => {
  it('retient chaque lecture une fois, remplace son échec par le plus récent, l’oublie quand elle réussit', () => {
    const scope = new ReadScope();
    const seen = vi.fn();
    scope.subscribe(seen);
    const first = failure('Panne 1.');
    scope.report(first, nothing);
    scope.report(first, nothing);
    expect(scope.failures()).toEqual([first]);
    expect(seen).toHaveBeenCalledTimes(1);
    const later = failure('Panne 2.', first.source);
    const other = failure();
    scope.report(later, nothing);
    scope.report(other, nothing);
    expect(scope.failures()).toEqual([later, other]);
    scope.withdraw(first.source);
    expect(scope.failures()).toEqual([other]);
  });

  it('la première fenêtre ouverte dans une zone qui l’attend affiche son encart ; la zone le reprend à la fermeture', () => {
    const around = new ReadScope(true);
    const dialog = new ReadScope();
    const second = new ReadScope();
    const close = around.hostIn(dialog);
    around.hostIn(second);
    expect(around.dialog()).toBe(dialog);
    close();
    expect(around.dialog()).toBeNull();
    // Une page n'attend pas de fenêtre : son encart ne la quitte jamais.
    const page = new ReadScope();
    page.hostIn(dialog);
    expect(page.dialog()).toBeNull();
  });

  describe('fermeture', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    it('rend ses lectures encore à l’écran à la zone qui l’entoure', () => {
      const dialog = new ReadScope();
      const move = vi.fn();
      const gone = vi.fn();
      const left = failure();
      dialog.report(failure(), move);
      dialog.report(left, gone);
      dialog.withdraw(left.source);
      dialog.leave();
      expect(dialog.failures()).toEqual([]);
      expect(dialog.isOpen).toBe(false);
      vi.runAllTimers();
      expect(move).toHaveBeenCalledTimes(1);
      expect(gone).not.toHaveBeenCalled();
    });
  });
});

describe('encart', () => {
  const html = (failures: ReadFailure[]) => renderToStaticMarkup(createElement(FailuresBanner, { failures }));

  it('une phrase, un seul « Réessayer » pour toutes les lectures ; les raisons identiques ne se répètent pas, trois au plus', () => {
    const page = html([failure('Disque plein.'), failure('Disque plein.'), failure('Dossier absent.')]);
    expect(page.split(READ_FAILURES_TITLE)).toHaveLength(2);
    expect(page).toContain(READ_FAILURES_HINT);
    expect(page.split('Réessayer')).toHaveLength(2);
    expect(page.split('Disque plein.')).toHaveLength(2);
    expect(page).toContain('Dossier absent.');
    expect(failureReasons(['a', 'b', 'c', 'd'].map((m) => failure(m)))).toEqual(['a', 'b', 'c']);
  });
  it('seule la phrase est annoncée d’office : une relecture qui échoue de nouveau ne la répète pas', () => {
    const page = html([failure()]);
    expect(page.match(/role="alert"/g)).toHaveLength(1);
    expect(page).toContain(`<strong role="alert">${READ_FAILURES_TITLE}</strong>`);
    expect(page).not.toMatch(/autofocus/i);
  });
  it('rien tant qu’aucune lecture n’est en échec', () => {
    const scope = new ReadScope();
    const render = () => renderToStaticMarkup(createElement(ReadScopeContext.Provider, { value: scope }, createElement(ReadFailures)));
    expect(render()).toBe('');
    scope.report(failure(), nothing);
    expect(render()).toContain(READ_FAILURES_TITLE);
  });
});

describe('zones posées par les barrières d’erreur', () => {
  let scope: ReadScope | null = null;
  const Probe = () => {
    scope = useContext(ReadScopeContext);
    return null;
  };
  it.each(['window', 'screen', 'dialog'] as const)('« %s » : ses lectures ont un encart', (level) => {
    scope = null;
    renderToStaticMarkup(createElement(ErrorBoundary, { level, children: createElement(Probe) }));
    expect(scope).toBeInstanceOf(ReadScope);
  });
});
