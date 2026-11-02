/**
 * TL3, étape 2b (UC-16) — « Mes cartes » : la personne de l'écran lue par `use-current-person.ts` est la même que celle de
 * « Mon travail » (`currentPerson`), même nom, même égalité stricte ; `features/projects` n'importe pas `features/my-work`. `call` simulé.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SOURCES = import.meta.glob('../../src/renderer/features/projects/views/use-{current-person,shared-filter}.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

type Fn = (method: string) => unknown;
let impl: Fn = () => null;
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    const r = impl(method);
    if (r instanceof Error) throw r;
    return r;
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

import { currentPerson } from '../../src/renderer/features/my-work/data';
import { readScreenScope } from '../../src/renderer/features/projects/views/use-current-person';

beforeEach(() => {
  calls.length = 0;
});

const worlds: { name: string; fn: Fn }[] = [
  { name: 'hors équipe, nom de session', fn: (m) => (m === 'access.status' ? { team: false } : { name: '  Marie  ' }) },
  { name: 'hors équipe, nom vide', fn: (m) => (m === 'access.status' ? { team: false } : { name: '   ' }) },
  { name: 'équipe, compte choisi', fn: (m) => (m === 'access.status' ? { team: true, currentAccount: { id: 'u1', name: 'Paul Durand' } } : { name: 'ignoré' }) },
  { name: 'équipe, sans compte choisi', fn: (m) => (m === 'access.status' ? { team: true, currentAccount: null } : { name: 'ignoré' }) },
  { name: 'lecture en échec', fn: () => new Error('boom') },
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
  it('clé de compte : « local » hors équipe, « account:<id> » en équipe, « account:none » sans compte, null si la lecture échoue', async () => {
    impl = worlds[0]!.fn;
    expect((await readScreenScope()).accountKey).toBe('local');
    impl = worlds[2]!.fn;
    expect((await readScreenScope()).accountKey).toBe('account:u1');
    impl = worlds[3]!.fn;
    expect((await readScreenScope()).accountKey).toBe('account:none');
    impl = worlds[4]!.fn;
    expect(await readScreenScope()).toEqual({ me: null, accountKey: null });
  });
  it('en équipe, le nom de session du poste n’est pas lu (comme currentPerson)', async () => {
    impl = worlds[2]!.fn;
    await readScreenScope();
    expect(calls).toEqual(['access.status']);
  });
  it('aucun import de features/my-work depuis features/projects/views', () => {
    expect(Object.keys(SOURCES)).toHaveLength(2);
    for (const [f, src] of Object.entries(SOURCES)) expect(src, f).not.toMatch(/features\/my-work|\.\.\/\.\.\/my-work/);
  });
});
