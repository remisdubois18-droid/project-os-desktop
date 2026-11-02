/**
 * Chantier U — MC84-U-1 : un écran quitté pendant son chargement n'appelle plus le noyau (« Mon travail »,
 * « Réunions » ; LIV-20261006-0735-U). Rendu réel des écrans par `react-dom/server` ; les effets React sont relevés puis
 * joués à la main (montage), puis leurs nettoyages (démontage), pendant que `projects.list` attend. Une fois la liste
 * rendue, aucune lecture de projet ne doit partir. L'essai échoue si l'écran ne retire pas son chargement au démontage.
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

const calls: string[] = [];
let releaseProjects: () => void = () => undefined;

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    if (method === 'access.status') return { team: false, currentAccount: null };
    if (method === 'projects.list') {
      await new Promise<void>((resolve) => (releaseProjects = resolve));
      return [{ id: 'alpha', name: 'Alpha' }];
    }
    if (method === 'projects.get') return { method: { definition: { types: [], workflows: [] } } };
    return [];
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

(globalThis as unknown as { window: object }).window = {};

const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { MyWorkPage } = await import('../../src/renderer/features/my-work/MyWorkPage');
const { AllMeetingsPage } = await import('../../src/renderer/features/meetings/AllMeetingsPage');

const nav = { route: { kind: 'my-work' }, navigate: () => undefined } as never;

/** Monte l'écran (effets joués), le quitte (nettoyages joués) pendant que `projects.list` attend, puis libère la liste. */
async function leaveWhileLoading(page: () => ReactElement): Promise<string[]> {
  effects.length = 0;
  renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, page())));
  const cleanups = effects.map((fn) => fn()).filter((c): c is () => void => typeof c === 'function');
  await vi.waitFor(() => expect(calls).toContain('projects.list'));
  for (const c of cleanups) c();
  const before = calls.length;
  releaseProjects();
  await new Promise((r) => setTimeout(r, 20));
  return calls.slice(before);
}

beforeEach(() => {
  calls.length = 0;
});

describe('écran quitté pendant le chargement', () => {
  it('« Mon travail » : aucune lecture de projet après le départ', async () => {
    expect(await leaveWhileLoading(() => createElement(MyWorkPage))).toEqual([]);
  });

  it('« Réunions » : aucune lecture de projet après le départ', async () => {
    expect(await leaveWhileLoading(() => createElement(AllMeetingsPage))).toEqual([]);
  });
});
