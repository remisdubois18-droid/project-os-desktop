/**
 * Relecture d'ensemble, planning-11 — une contrainte ou une date limite choisie sans cliquer sur « Enregistrer » se perdait en fermant la fiche ; un
 * commentaire commencé aussi. Les deux déclarent la garde commune des saisies (`useDirtyGuard`), et la fiche les demande avant de se fermer.
 * Harnais de `audit2112-studio-editeur.test.ts` (crochets React tenus par l'essai, appels au noyau simulés), une mémoire par composant monté.
 */
import { isValidElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, MethodVersionRecord } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';

const fake = vi.hoisted(() => {
  type Slot = { has: boolean; value: unknown; deps?: readonly unknown[] | undefined; cleanup?: unknown };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    on: false,
    slots: [] as Slot[],
    i: 0,
    effects: [] as (() => void)[],
    calls: [] as { method: string; params: unknown }[],
    handlers: {} as Record<string, (params: Record<string, unknown>) => unknown>,
    slot(): Slot {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      return s;
    },
    useState(init: unknown): unknown {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        const pair: [unknown, (v: unknown) => void] = [typeof init === 'function' ? (init as () => unknown)() : init, (v) => void (pair[0] = typeof v === 'function' ? (v as (p: unknown) => unknown)(pair[0]) : v)];
        s.value = pair;
      }
      return [...(s.value as unknown[])];
    },
    useRef(init: unknown) {
      const s = f.slot();
      if (!s.has) Object.assign(s, { has: true, value: { current: init } });
      return s.value;
    },
    useMemo(make: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (!s.has || changed(s.deps, deps)) Object.assign(s, { has: true, value: make(), deps });
      return s.value;
    },
    useCallback: (fn: unknown, deps?: readonly unknown[]) => f.useMemo(() => fn, deps),
    useEffect(run: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (s.has && !changed(s.deps, deps)) return;
      Object.assign(s, { has: true, deps });
      f.effects.push(() => {
        if (typeof s.cleanup === 'function') (s.cleanup as () => void)();
        s.cleanup = run();
      });
    },
    useLayoutEffect: (run: () => unknown, deps?: readonly unknown[]) => f.useEffect(run, deps),
    useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
    /** Cadre de la fiche : les sections montées à part par l'essai y sont, comme à l'écran. */
    sheet: null as unknown,
    useContext: (context: unknown) => context === f.sheet || null,
    async call(method: string, params?: unknown): Promise<unknown> {
      f.calls.push({ method, params });
      const handler = f.handlers[method];
      if (!handler) throw new Error(`appel non prévu : ${method}`);
      return handler((params ?? {}) as Record<string, unknown>);
    },
  };
  return f;
});
vi.mock('react', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const names = ['useState', 'useRef', 'useMemo', 'useCallback', 'useEffect', 'useLayoutEffect', 'useSyncExternalStore', 'useContext'] as const;
  type Hook = (...a: unknown[]) => unknown;
  return { ...real, ...Object.fromEntries(names.map((n) => [n, (...a: unknown[]) => ((fake.on ? fake[n] : real[n]) as Hook)(...a)])) };
});
/** Question de la page : comptée, et répondue par l'essai. */
const page = vi.hoisted(() => ({ asked: 0, leaves: true }));
vi.mock('../../src/renderer/components/confirm-dialog', async (orig) => ({ ...(await orig<object>()), askConfirm: () => (page.asked++, Promise.resolve(page.leaves)) }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: (m: string, p?: unknown) => fake.call(m, p), onAppEvent: () => () => undefined }));

const { ItemSchedulingSection } = await import('../../src/renderer/features/projects/ItemSchedulingSection');
const { CommentsPanel, useCardComments } = await import('../../src/renderer/features/projects/CardComments');
const { ItemEditor } = await import('../../src/renderer/features/projects/ItemEditor');
const { ConfirmClose } = await import('../../src/renderer/components/ui');
const { afterLeaveSheet, confirmLeaveGuards, confirmLeaveScreen, dirtyGuards, guardsForLock, InSheet, registerDirtyGuard } = await import('../../src/renderer/components/leave-guard');
const { afterLeaveAnswer, typingWatch } = await import('../../src/renderer/components/window-typing');
fake.sheet = InSheet;
const { nextRank } = await import('../../src/renderer/components/typing-ledger');

type El = { type: unknown; props: Record<string, any> };
const findAll = (node: unknown, keep: (e: El) => boolean, out: El[] = []): El[] => {
  if (Array.isArray(node)) for (const n of node) findAll(n, keep, out);
  else if (isValidElement(node)) {
    const el = node as unknown as El;
    if (keep(el)) out.push(el);
    for (const v of Object.values(el.props)) findAll(v, keep, out);
  }
  return out;
};
const one = (node: unknown, keep: (e: El) => boolean): El => {
  const found = findAll(node, keep);
  expect(found).toHaveLength(1);
  return found[0]!;
};
const byTestId = (node: unknown, id: string) => one(node, (e) => e.props['data-testid'] === id);

/** Composant monté : `draw` le rend à nouveau et joue ses effets ; `close` le retire. */
function mount(render: () => unknown) {
  const slots: (typeof fake)['slots'] = [];
  return {
    draw(): El {
      Object.assign(fake, { slots, i: 0, on: true });
      let tree: El;
      try {
        tree = render() as El;
      } finally {
        fake.on = false;
      }
      for (const run of fake.effects.splice(0)) run();
      return tree;
    },
    close() {
      for (const s of slots) if (typeof s.cleanup === 'function') (s.cleanup as () => void)();
    },
  };
}
const mounted: { close(): void }[] = [];
const open = (render: () => unknown) => {
  const m = mount(render);
  mounted.push(m);
  m.draw();
  return m;
};
const settle = () => new Promise((r) => setTimeout(r, 0));

const def = simpleMethod;
const method = { key: def.key, version: def.version, name: def.name, definition: def } as unknown as MethodVersionRecord;
const task = (more: Partial<Item> = {}): Item =>
  ({ id: 'i5', projectId: 'p', typeKey: 'action', ref: 'A-5', title: 'Préparer', state: def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'action')!.workflow)!.initial, phase: null, parentId: null, fields: { debut: '2027-01-04', echeance: '2027-01-05' }, constraintType: null, constraintDate: null, deadline: null, rev: 1, deletedAt: null, origin: { kind: 'human' }, createdBy: 'Claire', createdAt: '2026-12-01T08:00:00Z', updatedBy: 'Claire', updatedAt: '2026-12-01T08:00:00Z', ...more }) as unknown as Item;

beforeEach(() => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('document', { activeElement: null, addEventListener: () => undefined, querySelector: () => null, getElementById: () => null });
  vi.stubGlobal('window', { setTimeout, clearTimeout, addEventListener: () => undefined, removeEventListener: () => undefined });
  fake.calls = [];
  fake.handlers = {
    'items.get': () => task(),
    'items.setScheduling': () => task({ deadline: '2027-01-08' }),
    'comment.list': () => ({ count: 1, comments: [{ id: 'c1', authorName: 'Claire', mine: true, text: 'À revoir', createdAt: '2026-12-01T08:00:00Z', editedAt: null, deletedAt: null }] }),
    'projects.get': () => ({ project: { id: 'p', name: 'Paie', status: 'active' }, method }),
    'items.availableTransitions': () => [],
    'history.list': () => [],
    'comment.edit': () => ({ count: 1, comments: [] }),
    'comment.add': () => ({ count: 2, comments: [] }),
  };
});
afterEach(() => {
  for (const m of mounted.splice(0)) m.close();
  expect(dirtyGuards()).toEqual([]);
  vi.unstubAllGlobals();
});

/** « Dates imposées et date limite » d'une tâche, avec les gestes de l'essai. */
function section(item = task()) {
  const m = open(() => ItemSchedulingSection({ item, def, items: [item] }));
  const inputs = () => findAll(m.draw(), (e) => (e.type === 'input' && e.props.type !== 'checkbox') || e.type === 'select');
  return {
    ...m,
    edit: () => {
      byTestId(m.draw(), 'item-scheduling-open').props.onClick();
      m.draw();
    },
    /** Dernier champ, hors cases « Demi-journées » : la date limite ; premier : la contrainte. */
    set: (at: 'first' | 'last', value: string) => {
      inputs().at(at === 'first' ? 0 : -1)!.props.onChange({ target: { value } });
      m.draw();
    },
    form: () => one(m.draw(), (e) => e.type === 'form'),
  };
}
const saved = () => fake.calls.filter((c) => c.method === 'items.setScheduling').map((c) => c.params);

/** Bloc « Commentaires » de la même tâche ; `act` : ses gestes. */
function comments() {
  let model!: ReturnType<typeof useCardComments>;
  const m = open(() => CommentsPanel({ model: (model = useCardComments('i5', 'p', false)) }));
  return { ...m, act: () => (m.draw(), model.actions) };
}

describe('planning-11 : « Dates imposées et date limite » déclare sa saisie', () => {
  it('formulaire ouvert sans rien changer : rien à perdre ; date limite choisie : à perdre, et la garde sait l’enregistrer', async () => {
    const s = section();
    s.edit();
    expect(dirtyGuards()).toHaveLength(0);
    s.set('last', '2027-01-08');
    const [guard, ...others] = dirtyGuards();
    expect(others).toEqual([]);
    expect(guard!.onLock).toBe('copy');
    expect(await guard!.save!()).toBe(true);
    expect(saved()).toEqual([{ id: 'i5', constraint: null, deadline: '2027-01-08', halves: { start: false, end: false } }]);
    s.draw();
    expect(dirtyGuards()).toHaveLength(0);
  });

  it('valeur remise comme avant, ou formulaire refermé par « Fermer » : rien à perdre', () => {
    const s = section(task({ deadline: '2027-01-08' }));
    s.edit();
    s.set('last', '2027-01-09');
    expect(dirtyGuards()).toHaveLength(1);
    s.set('last', '2027-01-08');
    expect(dirtyGuards()).toHaveLength(0);
    s.set('last', '');
    expect(dirtyGuards()).toHaveLength(1);
    findAll(s.draw(), (e) => e.type === 'button').at(-1)!.props.onClick();
    s.draw();
    expect(dirtyGuards()).toHaveLength(0);
  });

  it('contrainte sans sa date : la garde refuse d’enregistrer et la section dit pourquoi', async () => {
    const s = section();
    s.edit();
    s.set('first', 'snet');
    expect(await dirtyGuards()[0]!.save!()).toBe(false);
    expect(saved()).toEqual([]);
    expect(one(s.draw(), (e) => e.props.role === 'alert').props.children).toBeTruthy();
  });

  it('date à moitié tapée : la page rend un champ vide, la saisie compte quand même', async () => {
    const s = section();
    s.edit();
    (s.form().props.ref as { current: unknown }).current = { checkValidity: () => false };
    expect(dirtyGuards()).toHaveLength(1);
    expect(await dirtyGuards()[0]!.save!()).toBe(false);
    expect(saved()).toEqual([]);
    expect(one(s.draw(), (e) => e.props.role === 'alert').props.children).toContain('incomplète');
  });

  it('contrainte déjà réglée, formulaire ouvert sans rien changer : rien à perdre', () => {
    const s = section(task({ constraintType: 'snet', constraintDate: '2027-01-04', deadline: '2027-01-08' }));
    s.edit();
    expect(dirtyGuards()).toHaveLength(0);
  });
});

describe('planning-11 : le commentaire commencé déclare sa saisie', () => {
  it('écrit puis publié, ou vidé ; jamais publié par la garde (publier prévient des personnes)', async () => {
    const c = comments();
    await settle();
    c.act().setDraft('   ');
    c.draw();
    expect(dirtyGuards()).toHaveLength(0);
    c.act().setDraft('Prévoir deux salles');
    c.draw();
    expect(dirtyGuards()).toHaveLength(1);
    expect(dirtyGuards()[0]!.save).toBeUndefined();
    c.act().publish();
    await settle();
    c.draw();
    expect(dirtyGuards()).toHaveLength(0);
  });

  it('commentaire en cours de modification : à perdre seulement s’il a changé', async () => {
    const c = comments();
    await settle();
    c.act().startEdit('c1', 'À revoir');
    c.draw();
    expect(dirtyGuards()).toHaveLength(0);
    c.act().setEditText('À revoir lundi');
    c.draw();
    expect(dirtyGuards()).toHaveLength(1);
    c.act().cancelEdit();
    c.draw();
    expect(dirtyGuards()).toHaveLength(0);
  });
});

describe('D-1030 : le commentaire commencé est gardé en cas d’arrêt', () => {
  const PLACE = { versionId: 'v2', page: 3, x: 10, y: 20 };
  const kept = (content: object) => ({ id: 'k1', kind: 'comment' as const, subjectId: 'i5', baseVersion: 0, content: JSON.stringify(content) });
  const drafts = () => fake.calls.filter((c) => c.method === 'ui.keepDraft').map((c) => JSON.parse((c.params as { content: string }).content));
  beforeEach(() => {
    fake.handlers['ui.keepDraft'] = () => ({ id: 'k1', at: '' });
    fake.handlers['ui.discardDraft'] = () => null;
  });
  const ready = async () => {
    const c = comments();
    await settle();
    c.draw();
    return c;
  };

  it('verrouillage : la copie est écrite tout de suite et remplace celle des champs ; refusée, celle des champs reste', async () => {
    const c = await ready();
    c.act().setDraft('Prévoir deux salles');
    c.draw();
    const lock = guardsForLock().find((g) => g.onLock === 'save')!;
    expect(await lock.save!()).toBe(true);
    expect(drafts()).toEqual([{ text: 'Prévoir deux salles', topic: null, place: null, edit: null }]);
    const toCopy = () => guardsForLock().filter((g) => g.onLock === 'copy');
    expect(toCopy()).toEqual([]);
    fake.handlers['ui.keepDraft'] = () => Promise.reject(new Error('disque plein'));
    c.act().setDraft('Prévoir trois salles');
    c.draw();
    expect(await lock.save!()).toBe(true);
    expect(toCopy()).toHaveLength(1);
  });

  it('repris : l’endroit et la mention suivent le texte, rien n’est publié d’office ; publié, la copie part', async () => {
    const c = await ready();
    c.act().resume!(kept({ text: 'Prise à déplacer', topic: 'À propos de la version 2', place: PLACE, edit: null }));
    c.draw();
    expect(fake.calls.some((x) => x.method === 'comment.add')).toBe(false);
    expect(byTestId(c.draw(), 'comments-block')).toBeTruthy();
    c.act().publish();
    await settle();
    c.draw();
    await settle();
    expect(fake.calls.find((x) => x.method === 'comment.add')!.params).toEqual({ itemId: 'i5', text: 'À propos de la version 2 : Prise à déplacer', place: PLACE });
    expect(fake.calls.filter((x) => x.method === 'ui.discardDraft').map((x) => x.params)).toEqual([{ id: 'k1' }]);
  });

  it('commentaire repris pour le corriger : sa correction revient ; supprimé entre-temps, elle devient un texte à publier', async () => {
    const edit = (id: string) => kept({ text: '', topic: null, place: null, edit: { id, text: 'À revoir lundi' } });
    const c = await ready();
    c.act().resume!(edit('c1'));
    c.draw();
    c.act().saveEdit();
    await settle();
    expect(fake.calls.find((x) => x.method === 'comment.edit')!.params).toEqual({ id: 'c1', text: 'À revoir lundi' });
    const gone = await ready();
    gone.act().resume!(edit('parti'));
    gone.draw();
    gone.act().publish();
    await settle();
    expect(fake.calls.find((x) => x.method === 'comment.add')!.params).toEqual({ itemId: 'i5', text: 'À revoir lundi' });
  });
});

const target = { mode: 'edit', itemId: 'i5' } as const;
const editor = async (of: Parameters<typeof ItemEditor>[0]['target'] = target) => {
  const onClose = vi.fn();
  const m = open(() => ItemEditor({ target: of, method, items: [task()], projectId: 'p', onClose }));
  await settle();
  m.draw();
  const sheet = () => one(m.draw(), (e) => typeof e.props.onClose === 'function' && e.props.title !== undefined && e.props.footer !== undefined);
  return { ...m, onClose, sheet, close: () => sheet().props.onClose(), asked: () => findAll(m.draw(), (e) => e.type === ConfirmClose) };
};

describe('planning-11 : la fiche demande avant de se fermer', () => {
  it('rien en attente : elle se ferme ; saisie d’un écran du dessous : elle n’est pas à elle', async () => {
    const release = registerDirtyGuard({ since: nextRank(), dirty: () => true });
    const e = await editor();
    e.close();
    expect(e.asked()).toHaveLength(0);
    expect(e.onClose).toHaveBeenCalledTimes(1);
    release();
  });

  it('date limite non enregistrée : la fenêtre de sortie s’ouvre ; « Enregistrer et fermer » l’écrit, puis ferme', async () => {
    const e = await editor();
    const s = section();
    s.edit();
    s.set('last', '2027-01-08');
    e.close();
    expect(e.onClose).not.toHaveBeenCalled();
    const [ask] = e.asked();
    // Phrase générale : « Le reste est enregistré » serait faux.
    expect(ask!.props.message).toBeUndefined();
    ask!.props.onSave();
    await settle();
    expect(saved()).toEqual([{ id: 'i5', constraint: null, deadline: '2027-01-08', halves: { start: false, end: false } }]);
    expect(e.onClose).toHaveBeenCalledTimes(1);
  });

  it('enregistrement refusé : la fiche reste ouverte', async () => {
    const e = await editor();
    const s = section();
    s.edit();
    s.set('first', 'snet');
    e.close();
    e.asked()[0]!.props.onSave();
    await settle();
    expect(e.onClose).not.toHaveBeenCalled();
    expect(e.asked()).toHaveLength(0);
  });

  it('commentaire commencé : demandé, sans proposer de l’enregistrer ; « Abandonner » ferme', async () => {
    const e = await editor();
    const c = comments();
    c.act().setDraft('Prévoir deux salles');
    c.draw();
    e.close();
    expect(e.onClose).not.toHaveBeenCalled();
    expect(e.asked()[0]!.props.onSave).toBeUndefined();
    e.asked()[0]!.props.onDiscard();
    expect(e.onClose).toHaveBeenCalledTimes(1);
  });
});

describe('D-1385 : la fiche quittée autrement que par « Fermer » pose la même question', () => {
  beforeEach(() => void Object.assign(page, { asked: 0, leaves: true }));
  const limit = () => {
    const s = section();
    s.edit();
    s.set('last', '2027-01-08');
    return s;
  };

  it('tout ce que la fiche affiche est dans son cadre', async () => {
    const e = await editor();
    expect(e.draw()).toMatchObject({ type: InSheet, props: { value: true } });
  });

  it('fiche suivante, rien en attente : elle s’ouvre sans question', async () => {
    const e = await editor();
    const next = vi.fn();
    afterLeaveSheet(next);
    await settle();
    expect(next).toHaveBeenCalledTimes(1);
    expect(e.asked()).toHaveLength(0);
    expect(e.onClose).not.toHaveBeenCalled();
  });

  it('saisie en attente : une seule question, même si la touche est répétée ; « Continuer » garde la fiche, « Abandonner » passe à la suivante', async () => {
    const e = await editor();
    limit();
    const next = vi.fn();
    afterLeaveSheet(next);
    afterLeaveSheet(next);
    expect(e.asked()).toHaveLength(1);
    e.asked()[0]!.props.onContinue();
    await settle();
    expect(e.asked()).toHaveLength(0);
    expect(next).not.toHaveBeenCalled();
    afterLeaveSheet(next);
    e.asked()[0]!.props.onDiscard();
    await settle();
    expect(next).toHaveBeenCalledTimes(1);
    expect(e.onClose).not.toHaveBeenCalled();
    expect(page.asked).toBe(0);
  });

  it('« Enregistrer et fermer » écrit la saisie, puis passe à la fiche demandée', async () => {
    const e = await editor();
    limit();
    const next = vi.fn();
    afterLeaveSheet(next);
    e.asked()[0]!.props.onSave();
    await settle();
    expect(saved()).toEqual([{ id: 'i5', constraint: null, deadline: '2027-01-08', halves: { start: false, end: false } }]);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('texte tapé et pas envoyé : la question des textes commencés, une fois, sans celle des sections ensuite', async () => {
    const e = await editor();
    (one(e.draw(), (x) => (x.props.style as { display?: string } | undefined)?.display === 'contents').props.ref as { current: unknown }).current = {};
    const c = comments();
    c.act().setDraft('Prévoir deux salles');
    c.draw();
    let questions = 0;
    let accepts = false;
    typingWatch.set({
      typedIn: () => true,
      leave: async (stillLost, close) => {
        questions++;
        if (!stillLost() || accepts) afterLeaveAnswer(close);
      },
    });
    const next = vi.fn();
    afterLeaveSheet(next);
    await settle();
    expect(next).not.toHaveBeenCalled();
    accepts = true;
    afterLeaveSheet(next);
    await settle();
    typingWatch.set(null);
    expect(next).toHaveBeenCalledTimes(1);
    expect(questions).toBe(2);
    expect(e.asked()).toHaveLength(0);
  });

  it('écran quitté : la page demande pour elle, la fiche pour elle ; page refusée, la fiche ne demande rien', async () => {
    const e = await editor();
    limit();
    const drop = vi.fn();
    const release = registerDirtyGuard({ dirty: () => true, kept: { isSheltered: () => true, drop } });
    page.leaves = false;
    expect(await confirmLeaveScreen()).toBe(false);
    expect(e.asked()).toHaveLength(0);
    page.leaves = true;
    // Quittée pour la page, gardée pour la fiche : la page reste, sa copie aussi.
    const stays = confirmLeaveScreen();
    await settle();
    e.asked()[0]!.props.onContinue();
    expect(await stays).toBe(false);
    expect(drop).not.toHaveBeenCalled();
    e.draw();
    const left = confirmLeaveScreen();
    await settle();
    expect(page.asked).toBe(3);
    e.asked()[0]!.props.onDiscard();
    expect(await left).toBe(true);
    expect(drop).toHaveBeenCalledTimes(1);
    release();
  });

  it('rubrique changée : la fiche reste avec sa saisie, rien n’est demandé pour elle', async () => {
    const e = await editor();
    limit();
    expect(await confirmLeaveGuards()).toBe(true);
    expect(page.asked).toBe(0);
    expect(e.asked()).toHaveLength(0);
    expect(dirtyGuards()).toHaveLength(1);
  });

  it('création commencée, écran quitté : même question ; fiche retirée entre-temps, personne n’attend la réponse', async () => {
    const e = await editor({ mode: 'create', typeKey: 'action' });
    findAll(e.draw(), (x) => x.props.id === 'item-title')[0]!.props.onChange({ target: { value: 'Commander' } });
    e.draw();
    const left = confirmLeaveScreen();
    await settle();
    expect(page.asked).toBe(0);
    expect(e.asked()).toHaveLength(1);
    mounted.splice(0).forEach((m) => m.close());
    expect(await left).toBe(false);
  });
});
