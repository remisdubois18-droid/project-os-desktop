/**
 * U-11 (coordination) — garde de sortie du Studio (MC71-UA-5, MC74-UC-1) : l'éditeur de brouillon pose sa garde au
 * montage et la retire au démontage ; brouillon non modifié → départ sans dialogue ; brouillon modifié → la même
 * confirmation que « Retour au catalogue », un refus fait rester. Rendu réel par `react-dom/server` ; les effets React
 * sont relevés puis joués à la main (montage), puis leurs nettoyages (démontage). Le parcours avec saisie, refus et
 * acceptation dans l'application assemblée : `tests/e2e/studio-garde-sortie.spec.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Effect = () => void | (() => void);
const effects: Effect[] = [];

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return { ...react, useEffect: (fn: Effect) => void effects.push(fn) };
});

// Lecture du brouillon jamais rendue : l'éditeur reste sur son indicateur de chargement, sans saisie.
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(() => new Promise(() => undefined)),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

// La confirmation est la fenêtre de l'application (W5-1) : réponse scriptée ; la boîte du système ne doit jamais être appelée.
const confirm = vi.fn<(message: string) => boolean>();
(globalThis as unknown as { window: object }).window = { confirm };
const askConfirm = vi.hoisted(() => vi.fn<(r: { message: string }) => Promise<boolean>>());
vi.mock('../../src/renderer/components/confirm-dialog', () => ({ askConfirm }));

const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { DraftEditor, confirmLeaveDraft, LEAVE_DRAFT_MESSAGE } = await import('../../src/renderer/features/studio/DraftEditor');

const editor = () => createElement(DraftEditor, { methodKey: 'user.essai', version: '1.0.0', onBack: () => undefined, onPublished: () => undefined });

/** Monte l'élément (effets joués) et rend les nettoyages, à jouer pour le démontage. */
function mount(element: ReactElement): (() => void)[] {
  effects.length = 0;
  renderToStaticMarkup(createElement(ToastProvider, null, element));
  return effects.map((fn) => fn()).filter((c): c is () => void => typeof c === 'function');
}

beforeEach(() => {
  confirm.mockReset();
  askConfirm.mockReset();
});

describe('éditeur de brouillon et garde de sortie', () => {
  it('pose sa garde au montage et la retire au démontage ; brouillon non modifié : départ sans dialogue', async () => {
    const guards: unknown[] = [];
    const nav = { route: { kind: 'section', key: 'studio' }, navigate: () => undefined, setLeaveGuard: (g: unknown) => void guards.push(g) };
    const cleanups = mount(createElement(NavigationContext.Provider, { value: nav as never }, editor()));
    expect(guards).toHaveLength(1);
    const guard = guards[0];
    expect(typeof guard).toBe('function');
    expect(await (guard as () => Promise<boolean>)()).toBe(true);
    expect(askConfirm).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    for (const c of cleanups) c();
    expect(guards).toHaveLength(2);
    expect(guards[1]).toBeNull();
  });

  it('sans fournisseur de navigation (rendu isolé) : aucun appel, aucune erreur', () => {
    const cleanups = mount(editor());
    expect(() => cleanups.forEach((c) => c())).not.toThrow();
  });
});

describe('confirmation de sortie (critère « brouillon modifié »)', () => {
  it('brouillon non modifié : on part sans dialogue', async () => {
    expect(await confirmLeaveDraft(false)).toBe(true);
    expect(askConfirm).not.toHaveBeenCalled();
  });

  it('brouillon modifié : la confirmation de « Retour au catalogue » ; refus → on reste, accord → on part', async () => {
    askConfirm.mockResolvedValueOnce(false);
    expect(await confirmLeaveDraft(true)).toBe(false);
    askConfirm.mockResolvedValueOnce(true);
    expect(await confirmLeaveDraft(true)).toBe(true);
    expect(askConfirm).toHaveBeenCalledTimes(2);
    expect(askConfirm.mock.calls[0]![0].message).toBe(LEAVE_DRAFT_MESSAGE);
    expect(confirm).not.toHaveBeenCalled();
    expect(LEAVE_DRAFT_MESSAGE).toBe('Des modifications ne sont pas enregistrées. Quitter l’éditeur sans les enregistrer ?');
  });
});
