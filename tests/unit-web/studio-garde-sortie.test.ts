/**
 * U-11 (coordination) — garde de sortie du Studio (MC71-UA-5, MC74-UC-1) : l'éditeur de brouillon pose sa garde au
 * montage et la retire au démontage ; brouillon non modifié → départ sans dialogue ; brouillon modifié → la même
 * confirmation que « Retour au catalogue », un refus fait rester. Rendu réel par `react-dom/server` ; les effets React
 * sont relevés puis joués à la main (montage), puis leurs nettoyages (démontage). Le parcours avec saisie, refus et
 * acceptation dans l'application assemblée : `tests/e2e/studio-garde-sortie.spec.ts`.
 * RCI-05 (audit du 21/12/2026) : l'éditeur n'a plus de confirmation propre (`confirmLeaveDraft` retiré) ; il déclare sa garde au
 * registre commun (`useDirtyGuard`) et la navigation reçoit la confirmation commune (`confirmLeaveGuards`). Le brouillon
 * réellement modifié dans l'éditeur (saisie, « Retour aux méthodes », refus, accord) : `audit2112-studio-editeur.test.ts`.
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
vi.mock('../../src/renderer/api/client', async () => ({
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
const { DraftEditor } = await import('../../src/renderer/features/studio/DraftEditor');
const { dirtyGuards, registerDirtyGuard, LEAVE_FORM_MESSAGE } = await import('../../src/renderer/components/leave-guard');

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
    // La garde de l'éditeur est inscrite au registre commun, et propre tant que rien n'est modifié.
    expect(dirtyGuards()).toHaveLength(0);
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
  const mountWithNav = () => {
    const guards: unknown[] = [];
    const nav = { route: { kind: 'section', key: 'studio' }, navigate: () => undefined, setLeaveGuard: (g: unknown) => void guards.push(g) };
    const cleanups = mount(createElement(NavigationContext.Provider, { value: nav as never }, editor()));
    return { guard: guards[0] as () => Promise<boolean>, cleanups };
  };

  it('brouillon non modifié : on part sans dialogue', async () => {
    const { guard, cleanups } = mountWithNav();
    expect(await guard()).toBe(true);
    expect(askConfirm).not.toHaveBeenCalled();
    for (const c of cleanups) c();
  });

  it('brouillon modifié : la confirmation de « Retour au catalogue » ; refus → on reste, accord → on part', async () => {
    // La garde donnée à la navigation est la confirmation commune : une saisie « sale » au registre (ici une garde témoin ; le
    // brouillon modifié dans l'éditeur rendu : `audit2112-studio-editeur.test.ts`) ouvre la fenêtre de l'application.
    const { guard, cleanups } = mountWithNav();
    const off = registerDirtyGuard({ dirty: () => true });
    askConfirm.mockResolvedValueOnce(false);
    expect(await guard()).toBe(false);
    askConfirm.mockResolvedValueOnce(true);
    expect(await guard()).toBe(true);
    expect(askConfirm).toHaveBeenCalledTimes(2);
    expect(askConfirm.mock.calls[0]![0]).toEqual({
      title: 'Quitter sans enregistrer ?',
      message: LEAVE_FORM_MESSAGE,
      confirmLabel: 'Quitter sans enregistrer',
      cancelLabel: 'Continuer la saisie',
    });
    expect(confirm).not.toHaveBeenCalled();
    expect(LEAVE_FORM_MESSAGE).toBe('Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?');
    off();
    for (const c of cleanups) c();
    expect(dirtyGuards()).toHaveLength(0);
  });
});
