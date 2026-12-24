/**
 * Avertissements à l'écran : la fenêtre « Mettre à la corbeille » n'annonce que les dépendances qui seront vraiment signalées
 * (coherence-13), depuis la liste comme depuis la fiche ; celle de la clôture dit que vos rappels à date fixe restent (cycle-13).
 * Une rubrique mal réglée dit ce qui ne va pas sans l'adresse du réglage dans la méthode (cycle-14).
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elements, renderWith, type FakeHooks } from '../fixtures/tableau-blanc/crochets';

const { fake, read } = await vi.hoisted(async () => ({
  fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks,
  read: { data: {} as Record<string, unknown> },
}));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  return { ...real, useState: ((init: unknown) => (fake.on ? fake.useState(init) : real.useState(init))) as never };
});
/** Une lecture donne la réponse de l'aide ou du service qu'elle appelle. */
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: read.data[Object.keys(read.data).find((k) => String(fn).includes(k)) ?? ''], loading: false, error: null, failed: false, reload: () => undefined }),
}));
const asked: unknown[] = [];
const { answers } = vi.hoisted(() => ({ answers: {} as Record<string, unknown> }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async (method: string, params: unknown) => (asked.push([method, params]), answers[method]) }));

/** Fiche : l'élément est déjà lu ; on garde le geste de chaque bouton et la question posée. */
const sheet = vi.hoisted(() => ({ item: null as unknown, clicks: new Map<string, () => void>(), questions: [] as string[] }));
vi.mock('../../src/renderer/features/projects/use-item-autosave', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/features/projects/use-item-autosave')>();
  return {
    ...real,
    useItemAutosave: (_id: string, method: never) => ({ ...real.useItemAutosave(null, method, [], undefined), engine: { flush: async () => true, snapshot: () => ({ item: sheet.item }) }, snapshot: { ...real.useItemAutosave(null, method, [], undefined).snapshot, item: sheet.item } }),
  };
});
vi.mock('../../src/renderer/components/ui', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/components/ui')>();
  return {
    ...real,
    // Fiche : le pied de la fenêtre suffit (c'est là qu'est « Supprimer »).
    Modal: (p: Parameters<typeof real.Modal>[0]) => (sheet.item ? createElement('div', null, p.footer) : createElement(real.Modal, p)),
    Button: (p: Parameters<typeof real.Button>[0]) => {
      if (typeof p.children === 'string' && p.onClick) sheet.clicks.set(p.children, p.onClick as () => void);
      return createElement(real.Button, p);
    },
  };
});
vi.mock('../../src/renderer/components/confirm-dialog', async (orig) => ({ ...(await orig<object>()), askConfirm: async (q: { message: string }) => (sheet.questions.push(q.message), false) }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ListBulkBar } = await import('../../src/renderer/features/projects/tasks/ListBulkBar');
const { ClosureDialog } = await import('../../src/renderer/features/projects/ClosurePanel');
const { ItemEditor } = await import('../../src/renderer/features/projects/ItemEditor');
const { conflictsAfterDeletion } = await import('../../src/renderer/features/projects/removal-conflicts');
const { RaidTab } = await import('../../src/renderer/features/raid/RaidTab');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');
const { WorkloadTab } = await import('../../src/renderer/features/finance/WorkloadTab');
const { ProcurementTab } = await import('../../src/renderer/features/procurement/ProcurementTab');
const { computeBudget, computeWorkload, resolveFinanceConfig } = await import('../../src/core/finance');
const { computeProcurement } = await import('../../src/core/procurement/compute');
const { resolveProcurementConfig } = await import('../../src/core/procurement/config');
const { resolveRaidConfig } = await import('../../src/core/raid');
const { simpleMethod } = await import('../../src/core/methods/builtin');

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, el)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const end = (itemId: string, category: string) => ({ itemId, category, deleted: false, ref: itemId, title: itemId, projectId: 'p1', projectStatus: 'active' });
const item = (id: string) => ({ id, projectId: 'p1', typeKey: 'action', ref: id, title: id, state: 'a_faire', fields: {}, phase: null, deletedAt: null, rev: 1, origin: { kind: 'manual' }, createdAt: '2026-12-01T08:00:00.000Z', createdBy: 't', updatedAt: '2026-12-01T08:00:00.000Z', updatedBy: 't' });

beforeEach(() => {
  read.data = {};
  sheet.item = null;
  asked.length = 0;
});

describe('mettre des lignes à la corbeille', () => {
  /** Fenêtre ouverte par le geste « Mettre à la corbeille… » de la barre. */
  const dialog = () => {
    fake.reset();
    const props = { def: simpleMethod, items: [item('A-1')], all: [item('A-1')], labels: [], canDelete: true, gestures: { busy: false }, onClear: () => undefined };
    const more = elements(renderWith(fake, ListBulkBar as never, props)).find((e) => Array.isArray(e.props.entries))!.props.entries as { key: string; onSelect(): void }[];
    more.find((e) => e.key === 'delete')!.onSelect();
    const open = elements(renderWith(fake, ListBulkBar as never, props)).find((e) => e.props.kind === 'delete')!;
    return render(createElement(open.type as ComponentType<object>, open.props));
  };

  it('avertit du nombre de conflits à venir, et se tait s’il n’y en a pas', () => {
    // Un lien entrant existe toujours ; seul le nombre de conflits à venir compte.
    read.data = { 'links.list': [{ fromId: 'A-7', toId: 'A-1' }], conflictsAfterDeletion: 0 };
    expect(dialog()).not.toContain('en conflit');
    read.data = { 'links.list': [{ fromId: 'A-7', toId: 'A-1' }], conflictsAfterDeletion: 2 };
    expect(dialog()).toContain('Attention : 2 dépendances seront signalées en conflit');
  });

  it('le nombre vient des dépendances du projet, lues par le service du portefeuille', async () => {
    answers['portfolio.dependencies'] = { edges: [{ upstream: end('A-1', 'todo'), downstream: end('A-7', 'cancelled') }, { upstream: end('A-1', 'todo'), downstream: end('A-4', 'todo') }] };
    expect(await conflictsAfterDeletion('p1', ['A-1'])).toBe(1);
    expect(asked).toMatchObject([['portfolio.dependencies', { projectId: 'p1' }]]);
  });
});

describe('supprimer depuis la fiche', () => {
  /** Question posée par « Supprimer », l'élément qui attend étant dans l'état donné. */
  const question = async (waiting: string) => {
    sheet.item = item('A-1');
    sheet.clicks.clear();
    sheet.questions.length = 0;
    // Le lien entrant existe dans les deux cas.
    answers['links.list'] = [{ id: 'l1', kind: 'depends_on', fromId: 'A-7', toId: 'A-1' }];
    answers['portfolio.dependencies'] = { edges: [{ upstream: end('A-1', 'todo'), downstream: end('A-7', waiting) }] };
    render(createElement(ItemEditor, { target: { mode: 'edit', itemId: 'A-1' }, method: { definition: simpleMethod } as never, items: [item('A-1')] as never, projectId: 'p1', onClose: () => undefined }));
    sheet.clicks.get('Supprimer')!();
    await vi.waitFor(() => expect(sheet.questions).toHaveLength(1));
    return sheet.questions[0];
  };

  it('ne parle de conflit que si l’élément qui attend est encore ouvert', async () => {
    expect(await question('cancelled')).not.toContain('en conflit');
    expect(await question('done')).not.toContain('en conflit');
    expect(await question('todo')).toContain('Attention : 1 dépendance sera signalée en conflit');
  });
});

describe('rubrique mal réglée dans la méthode', () => {
  const wrong = {
    ...simpleMethod,
    modules: {
      raid: { problems: [{ typeKey: 'zzz' }] },
      finance: { budget: { types: [{ typeKey: 'zzz', plannedField: 'a' }] }, workload: { period: 'week', types: [{ typeKey: 'zzz', loadField: 'a' }] } },
      procurement: { contracts: [{ typeKey: 'zzz', initialAmountField: 'a' }] },
    },
  } as never;
  const finance = resolveFinanceConfig(wrong);
  const procurement = resolveProcurementConfig(wrong);
  const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: wrong }, items: [], moduleData: {}, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined };

  it.each([
    ['RAID', RaidTab, resolveRaidConfig(wrong).issues],
    ['Budget', BudgetTab, finance.issues],
    ['Charge', WorkloadTab, finance.issues],
    ['Marchés et achats', ProcurementTab, procurement.issues],
  ])('%s : chaque problème est dit, sans l’adresse du réglage', (_name, tab, issues) => {
    vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });
    read.data = { 'finance.budget': computeBudget(wrong, finance, []), 'finance.workload': computeWorkload(wrong, finance, []), 'procurement.summary': computeProcurement(wrong, procurement, [], '2026-12-23') };
    const page = render(createElement(tab as ComponentType<{ ctx: object }>, { ctx }));
    vi.unstubAllGlobals();
    expect(issues.length).toBeGreaterThan(0);
    for (const i of issues) expect(page).toContain(i.message);
    expect(page).not.toMatch(/modules\./);
  });
});

describe('clôturer le projet', () => {
  const at = (id: string, projectId: string | null, kind: 'at' | 'due') => ({ id, projectId, when: kind === 'at' ? { kind, at: '2027-01-04T08:00:00.000Z' } : { kind, daysBefore: 1, time: '09:00' } });

  it('compte vos rappels à date fixe de ce projet, même si rien n’est ouvert', () => {
    const page = () => render(createElement(ClosureDialog, { project: { id: 'p1', rev: 1 } as never, kinds: ['approved'], remaining: [], onClose: () => undefined }));
    read.data = { 'reminder.list': [at('r1', 'p1', 'at'), at('r2', 'p1', 'at'), at('r3', 'p1', 'due'), at('r4', 'p2', 'at'), at('r5', null, 'at')] };
    expect(page()).toContain('Vos 2 rappels à date fixe dans ce projet restent dans « Rappels » jusqu’à « Fait ».');
    read.data = { 'reminder.list': [at('r3', 'p1', 'due')] };
    expect(page()).not.toContain('à date fixe');
  });
});
