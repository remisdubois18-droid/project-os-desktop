/**
 * TL3, étape 2b (UC-16) — « Mes cartes » : la personne de l'écran lue par `use-current-person.ts` est la même que celle de
 * « Mon travail » (`currentPerson`), même nom, même égalité stricte ; `features/projects` n'importe pas `features/my-work`. `call` simulé.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SOURCES = import.meta.glob('../../src/renderer/features/projects/views/use-{current-person,shared-filter}.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

type Fn = (method: string) => unknown;
let impl: Fn = () => null;
const calls: string[] = [];
let workspaceChanged: () => void = () => undefined;
vi.mock('../../src/renderer/api/client', async () => ({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    const r = impl(method);
    if (r instanceof Error) throw r;
    return r;
  }),
  onAppEvent: (_event: string, listener: () => void) => {
    workspaceChanged = listener;
    return () => undefined;
  },
  toApiError: (e: unknown) => e,
}));

import { currentPerson } from '../../src/renderer/features/my-work/data';
import { knownScreenScope, readScreenScope } from '../../src/renderer/features/projects/views/use-current-person';

beforeEach(() => {
  calls.length = 0;
});

const NO_PEOPLE = { people: [], distinct: [] };
const worlds: { name: string; fn: Fn }[] = [
  { name: 'nom de session', fn: (m) => (m === 'people.list' ? NO_PEOPLE : { name: '  Marie  ' }) },
  { name: 'nom vide', fn: (m) => (m === 'people.list' ? NO_PEOPLE : { name: '   ' }) },
  { name: 'lecture en échec', fn: () => new Error('boom') },
  // D-319 : la fiche « moi » de la liste des personnes passe avant le nom du profil.
  { name: 'fiche « moi »', fn: (m) => (m === 'people.list' ? { people: [{ id: 'p', name: 'Marie Durand', accountId: null, aliases: [], me: true }], distinct: [] } : { name: 'Marie' }) },
];

describe('personne de l’écran', () => {
  for (const w of worlds) {
    it(`même nom que « Mon travail » — ${w.name}`, async () => {
      impl = w.fn;
      const expected = await currentPerson();
      const got = await readScreenScope();
      expect(got.me).toBe(expected?.name ?? null);
    });
  }
  it('clé de compte : « local » (espace individuel, D-313), null si la lecture échoue', async () => {
    impl = worlds[0]!.fn;
    expect((await readScreenScope()).accountKey).toBe('local');
    impl = worlds[2]!.fn;
    expect(await readScreenScope()).toEqual({ me: null, accountKey: null });
    impl = worlds[3]!.fn;
    expect(await readScreenScope()).toEqual({ me: 'Marie Durand', accountKey: 'local' });
  });
  it('la dernière lecture sert à la vue suivante, jusqu’au changement d’espace ou à un échec', async () => {
    impl = worlds[3]!.fn;
    await readScreenScope();
    expect(knownScreenScope()).toEqual({ me: 'Marie Durand', accountKey: 'local' });
    workspaceChanged();
    expect(knownScreenScope()).toEqual({ me: null, accountKey: null });
    await readScreenScope();
    impl = worlds[2]!.fn;
    await readScreenScope();
    expect(knownScreenScope()).toEqual({ me: null, accountKey: null });
  });
  it('aucun import de features/my-work depuis features/projects/views', () => {
    expect(Object.keys(SOURCES)).toHaveLength(2);
    for (const [f, src] of Object.entries(SOURCES)) expect(src, f).not.toMatch(/features\/my-work|\.\.\/\.\.\/my-work/);
  });
});
