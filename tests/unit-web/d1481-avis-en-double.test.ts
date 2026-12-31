/** D-1481 : l'avis des fiches entrées deux fois n'existe que s'il y en a ; il nomme les fiches et qui les a entrées, et garde celle que la personne choisit. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { twinCards, type TwinCards } from '../../src/core/domain/import-twins';
import { elements, find, renderWith, type FakeHooks } from '../fixtures/tableau-blanc/crochets';

const { fake, world } = await vi.hoisted(async () => ({
  fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks,
  world: { twins: [] as unknown, asked: [] as { title: string; message: string }[], sent: [] as [string, unknown][] },
}));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K) => ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[name] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect') };
});
vi.mock('../../src/renderer/api/client', () => ({ call: async (method: string, params: unknown) => { world.sent.push([method, params]); return { removed: 1 }; }, onAppEvent: () => () => undefined, toApiError: (e: unknown) => e }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: world.twins, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/components/use-runner', () => ({ useRunner: () => ({ run: (fn: () => Promise<unknown>) => fn(), error: null, busy: false }) }));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({ askConfirm: async (r: { title: string; message: string }) => { world.asked.push(r); return true; } }));

const { TwinCardsNotice } = await import('../../src/renderer/components/TwinCardsNotice');

const fiche = (id: string, createdBy: string, over: Partial<Item> = {}): Item => ({ id, ref: id.toUpperCase(), title: 'Invitation', typeKey: 'invite', state: 'venu', phase: null, fields: { nom: 'Eli' }, createdAt: `2031-01-0${id.at(-1)}T00:00:00.000Z`, createdBy, deletedAt: null, rev: 1, ...over }) as Item;
const texte = (node: unknown): string => (Array.isArray(node) ? node.map(texte).join('') : typeof node === 'string' || typeof node === 'number' ? String(node) : node && typeof node === 'object' ? texte((node as { props: { children?: unknown } }).props.children) : '');
const montre = (items: Item[], whyNot: string | null = null) =>
  renderWith(fake, TwinCardsNotice as (p: object) => unknown, { module: 'guests', project: { id: 'p1' } as Project, items, nameOf: (i: Item) => String(i.fields.nom), lead: (n: number) => `${n} en double`, whyNot: () => whyNot, openItem: () => undefined });

beforeEach(() => {
  fake.reset();
  Object.assign(world, { twins: [], asked: [], sent: [] });
});

describe('avis', () => {
  const items = [fiche('i1', 'Ana'), fiche('i2', 'Bo'), fiche('i3', 'Ana', { fields: { nom: 'Noa' } }), fiche('i4', 'Bo', { fields: { nom: 'Noa', courriel: 'n@exemple.test' } })];
  const born = [['a', 'i1'], ['a', 'i2'], ['b', 'i4'], ['b', 'i3']] as const;

  it('rien quand il n’y a pas de double, ou quand une fiche n’est pas montrée', () => {
    expect(montre(items)).toBeNull();
    fake.reset();
    world.twins = twinCards(born.slice(0, 2), items, () => false);
    expect(montre([items[0]!])).toBeNull();
  });
  it('nomme les fiches et leurs auteurs ; garder l’une dit que l’autre part, et n’envoie qu’elle', async () => {
    world.twins = twinCards(born, items, () => false);
    const vue = montre(items);
    expect(texte(vue)).toContain('Eli : I1 par Ana et I2 par Bo.');
    expect(texte(vue)).toContain('Elles ne disent plus la même chose : ouvrez-les avant de choisir.');
    (find(vue, 'aria-label', 'Garder I2, Eli').props.onClick as () => void)();
    await new Promise((r) => setTimeout(r, 0));
    expect(world.asked).toMatchObject([{ title: 'Garder I2 ?', message: expect.stringContaining('I1 ira à la corbeille') }]);
    expect(world.sent).toEqual([['guests.keepTwins', { projectId: 'p1', keep: [{ id: 'i2', over: ['i1'] }] }]]);
  });
  it('sans le droit de supprimer : l’avis reste, avec la raison, sans bouton', () => {
    world.twins = twinCards(born, items, () => false);
    const vue = montre(items, 'Demandez à la personne responsable du projet.');
    expect(texte(vue)).toContain('Demandez à la personne responsable du projet.');
    expect(elements(vue).filter((e) => String(e.props['aria-label'] ?? '').startsWith('Garder'))).toEqual([]);
  });
});

describe('fiches comparées', () => {
  const lien = (n: number) => `01a2cc5a-a183-766f-b5c0-2dc25ec1046${n}/photo.jpg`;
  it('une photo se compare par son nom, une visite en double vaut l’autre', () => {
    const visites = [fiche('v1', 'Ana', { typeKey: 'visite' }), fiche('v2', 'Bo', { typeKey: 'visite' })];
    const reserves = [fiche('r1', 'Ana', { fields: { visite: 'v1', photos: [lien(1)] } }), fiche('r2', 'Bo', { fields: { photos: [lien(2)], visite: 'v2' } })];
    const all = (extra: (id: string) => boolean): TwinCards[] => twinCards([['v', 'v1'], ['v', 'v2'], ['r', 'r1'], ['r', 'r2']], [...visites, ...reserves], extra);
    expect(all(() => false)).toEqual([{ ids: ['v1', 'v2'], same: true }, { ids: ['r1', 'r2'], same: true }]);
    expect(all((id) => id === 'r2').map((t) => t.same)).toEqual([true, false]);
  });
  it('une fiche prise dans deux doubles ne se réunit pas d’office ; une fiche à la corbeille n’en est pas un', () => {
    const items = [fiche('i1', 'Ana'), fiche('i2', 'Bo'), fiche('i3', 'Ana')];
    expect(twinCards([['a', 'i1'], ['a', 'i2'], ['b', 'i1'], ['b', 'i3']], items, () => false).map((t) => t.same)).toEqual([false, false]);
    expect(twinCards([['a', 'i1'], ['a', 'i2']], [items[0]!, { ...items[1]!, deletedAt: '2031-02-01' }], () => false)).toEqual([]);
  });
});
